import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../src/summary.js';

const at = (d, h = 12, min = 0) => new Date(2026, 11, d, h, min).getTime(); // เดือน 11 = ธ.ค.
const rec = (id, ts, over = {}) => ({ source: 'claude-code', id, ts, model: 'model-a',
  input: 10, output: 2, cacheRead: 3, cacheWrite: 1, ...over });

test('today แบ่งที่เที่ยงคืนตามเวลาเครื่อง', () => {
  const s = summarize([
    rec('yesterday', at(9, 23, 59)), rec('start', at(10, 0, 0)),
    rec('end', at(10, 23, 59)), rec('tomorrow', at(11, 0, 0)),
  ], { range: 'today', now: at(10) });
  assert.equal(s.since, '2026-12-10');
  assert.equal(s.totals.requests, 2);
  assert.equal(s.totals.total, 32);
});

test('7d เติมวันว่างครบ', () => {
  const s = summarize([rec('a', at(4)), rec('old', at(3))], { range: '7d', now: at(10) });
  assert.deepEqual(s.daily.map((d) => d.date), ['2026-12-04', '2026-12-05', '2026-12-06',
    '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
  assert.equal(s.daily[0].input, 10);
  assert.equal(s.daily[1].input, 0);
  assert.equal(s.totals.requests, 1);
});

test('30d ข้ามเดือนได้', () => {
  const s = summarize([], { range: '30d', now: at(10) });
  assert.equal(s.since, '2026-11-11');
  assert.equal(s.daily.length, 30);
});

test('แยกแถวตาม model × source เรียงตาม total และนับคำขอที่ไม่มีตัวเลข', () => {
  const zero = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const s = summarize([
    rec('a', at(10), { source: 'openclaw' }),
    rec('b', at(10), { input: 100 }), rec('c', at(10), zero),
  ], { range: 'today', now: at(10) });
  assert.deepEqual(s.rows.map((r) => [r.model, r.source, r.total, r.requests, r.noUsage]),
    [['model-a', 'claude-code', 106, 2, 1], ['model-a', 'openclaw', 16, 1, 0]]);
  assert.equal(s.totals.noUsage, 1);
});

test('range ไม่รู้จัก', () => {
  assert.throws(() => summarize([], { range: 'year', now: at(10) }), RangeError);
  assert.throws(() => summarize([], { range: 'toString', now: at(10) }), RangeError);
});

test('แต่ละวันมียอดรวมและแถว model × source ของวันนั้น', () => {
  const s = summarize([
    rec('a', at(9), { model: 'model-b' }),
    rec('b', at(10), { source: 'openclaw' }),
    rec('c', at(10), { input: 100 }),
    rec('d', at(10), { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }),
  ], { range: '7d', now: at(10) });
  const [empty, ninth, tenth] = [s.daily[0], s.daily[5], s.daily[6]];
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.rows, []);
  assert.equal(ninth.total, 16);
  assert.deepEqual(ninth.rows.map((r) => [r.model, r.source, r.total]), [['model-b', 'claude-code', 16]]);
  assert.equal(tenth.total, 122);
  assert.deepEqual(tenth.rows.map((r) => [r.model, r.source, r.total, r.requests, r.noUsage]),
    [['model-a', 'claude-code', 106, 2, 1], ['model-a', 'openclaw', 16, 1, 0]]);
});

test('hourly มี 24 ช่องเสมอ', () => {
  const s = summarize([], { range: 'today', now: at(10) });
  assert.deepEqual(s.hourly.map((h) => h.hour), [...Array(24).keys()]);
  assert.ok(s.hourly.every((h) => h.total === 0 && h.requests === 0));
});

test('hourly แบ่งตามชั่วโมงเวลาเครื่อง', () => {
  const s = summarize([rec('a', at(10, 9, 59)), rec('b', at(10, 10, 0), { input: 100 })],
    { range: 'today', now: at(10) });
  assert.deepEqual([s.hourly[9], s.hourly[10]].map((h) => [h.input, h.output, h.cacheRead, h.cacheWrite, h.total, h.requests]),
    [[10, 2, 3, 1, 16, 1], [100, 2, 3, 1, 106, 1]]);
});

test('hourly รวมข้ามวันในช่วงที่เลือก และไม่นับนอกช่วง', () => {
  const s = summarize([rec('a', at(4, 9)), rec('b', at(10, 9)), rec('old', at(3, 9))],
    { range: '7d', now: at(10) });
  assert.equal(s.hourly[9].requests, 2);
  assert.equal(s.hourly[9].total, 32);
  assert.equal(s.hourly.reduce((sum, h) => sum + h.total, 0), s.totals.total);
});

const mixed = [
  rec('c', at(10, 9), { model: 'claude-sonnet-5-5', input: 100 }),
  rec('l', at(10, 10), { model: 'model-a-gguf' }),
  rec('u', at(10, 11), { model: 'model-a' }),
  rec('old', at(1), { model: 'claude-sonnet-5-5' }),
];

test('แยกยอด local กับ cloud และติดกลุ่มให้ทุกแถว', () => {
  const s = summarize(mixed, { range: 'today', now: at(10) });
  assert.equal(s.kind, 'all');
  assert.deepEqual(Object.entries(s.kinds).map(([k, b]) => [k, b.total, b.requests]),
    [['local', 32, 2], ['cloud', 106, 1]]);
  assert.equal(s.totals.total, 138);
  assert.deepEqual(s.rows.map((r) => [r.model, r.kind]),
    [['claude-sonnet-5-5', 'cloud'], ['model-a-gguf', 'local'], ['model-a', 'local']]);
});

test('เลือกกลุ่มแล้วยอด กราฟ และแถวเหลือเฉพาะกลุ่มนั้น แต่ยอดแยกกลุ่มยังครบ', () => {
  const s = summarize(mixed, { range: 'today', now: at(10), kind: 'local' });
  assert.equal(s.kind, 'local');
  assert.equal(s.totals.total, 32);
  assert.equal(s.daily[0].total, 32);
  assert.deepEqual(s.hourly.filter((h) => h.total).map((h) => h.hour), [10, 11]);
  assert.deepEqual(s.rows.map((r) => r.model), ['model-a-gguf', 'model-a']);
  assert.equal(s.kinds.cloud.total, 106);
});

test('kind ไม่รู้จัก', () => {
  assert.throws(() => summarize([], { range: 'today', now: at(10), kind: 'toString' }), RangeError);
});

test('แต่ละกลุ่มบอกชื่อ model เรียงจากใช้มากไปน้อย ไม่ซ้ำ แม้กำลังกรองกลุ่มอื่น', () => {
  const s = summarize([...mixed, rec('l2', at(10), { model: 'model-b-gguf', input: 500 }),
    rec('l3', at(10), { model: 'model-a', source: 'openclaw' })], { range: 'today', now: at(10), kind: 'cloud' });
  assert.deepEqual(s.kinds.local.models, ['model-b-gguf', 'model-a', 'model-a-gguf']);
  assert.deepEqual(s.kinds.cloud.models, ['claude-sonnet-5-5']);
});
