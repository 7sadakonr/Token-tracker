import { totalTokens, classifyModel, KINDS } from './record.js';

export const RANGES = { today: 1, '7d': 7, '30d': 30 };

const FIELDS = ['input', 'output', 'cacheRead', 'cacheWrite'];

const emptyBucket = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, requests: 0, noUsage: 0 });

const dateKey = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((n) => String(n).padStart(2, '0')).join('-');

function add(bucket, record) {
  for (const field of FIELDS) bucket[field] += record[field];
  const total = totalTokens(record);
  bucket.total += total;
  bucket.requests += 1;
  if (total === 0) bucket.noUsage += 1;
}

// รวม record เข้าแถวของ model × source
function addRow(rows, record) {
  const key = JSON.stringify([record.model, record.source]);
  if (!rows.has(key)) {
    rows.set(key, { model: record.model, source: record.source, kind: classifyModel(record.model), ...emptyBucket() });
  }
  add(rows.get(key), record);
}

const byTotal = (rows) => [...rows.values()].sort((a, b) => b.total - a.total);

export function summarize(records, { range, now, kind = 'all' }) {
  if (!Object.hasOwn(RANGES, range)) throw new RangeError(`ไม่รู้จัก range: ${range}`);
  if (kind !== 'all' && !KINDS.includes(kind)) throw new RangeError(`ไม่รู้จัก kind: ${kind}`);

  // สร้างวันจากปฏิทินเวลาเครื่อง ไม่ลบด้วยจำนวนมิลลิวินาที (บางวันไม่ได้ยาว 24 ชั่วโมง)
  const today = new Date(now);
  const days = new Map();
  for (let back = RANGES[range] - 1; back >= 0; back--) {
    const date = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));
    days.set(date, { date, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, rows: new Map() });
  }

  // ยอดรวมของทุกวันในช่วง แยกตามชั่วโมงเวลาเครื่อง
  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, ...emptyBucket() }));

  const totals = emptyBucket();
  const rows = new Map();
  // ยอดแยกกลุ่มนับครบทุกกลุ่มเสมอ ส่วนยอดอื่นนับเฉพาะกลุ่มที่เลือก
  const kinds = Object.fromEntries(KINDS.map((name) => [name, emptyBucket()]));
  for (const record of records) {
    const day = days.get(dateKey(new Date(record.ts)));
    if (!day) continue;
    const group = classifyModel(record.model);
    add(kinds[group], record);
    if (kind !== 'all' && group !== kind) continue;
    add(hourly[new Date(record.ts).getHours()], record);
    for (const field of FIELDS) day[field] += record[field];
    day.total += totalTokens(record);
    addRow(day.rows, record);
    add(totals, record);
    addRow(rows, record);
  }

  const daily = [...days.values()].map((day) => ({ ...day, rows: byTotal(day.rows) }));
  return {
    range,
    kind,
    kinds,
    since: daily[0].date,
    totals,
    daily,
    hourly,
    rows: byTotal(rows),
  };
}
