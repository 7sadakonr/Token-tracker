export function toCount(value) {
  if (typeof value === 'number' && isFinite(value) && value >= 0 && Math.floor(value) === value) {
    return value;
  }
  return 0;
}

export function normalizeModel(name) {
  if (typeof name !== 'string') return '';
  const parts = name.split('/');
  const last = parts[parts.length - 1];
  return last || name;
}

// นับทุก model ที่ไม่ใช่ Claude ตัดสินจากชื่อใน log อย่างเดียว
// รองรับชื่อที่มี prefix ด้วย เช่น anthropic/claude-… หรือ us.anthropic.claude-…
export function isCountedModel(name) {
  return typeof name === 'string' && name !== '' && name !== '<synthetic>'
    && !/(^|[/.])claude-/.test(name);
}

export function totalTokens(record) {
  return record.input + record.output + record.cacheRead + record.cacheWrite;
}

export function dedupeRecords(records) {
  const map = new Map();
  for (const rec of records) {
    const key = `${rec.source}:${rec.id}`;
    const existing = map.get(key);
    if (!existing || totalTokens(rec) > totalTokens(existing)) {
      map.set(key, rec);
    }
  }
  return Array.from(map.values());
}
