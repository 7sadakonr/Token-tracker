import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { toCount, normalizeModel, isCountedModel, dedupeRecords } from '../record.js';

export function readClaudeCode(home, cache = new Map()) {
  const records = [];
  const errors = [];
  const fail = (path, e) => errors.push(`claude-code: ${path}: ${e.message}`);

  const list = (dir) => {
    try {
      return readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') fail(dir, e);
      return [];
    }
  };

  // เดินเองแทน readdirSync recursive เพื่อให้โฟลเดอร์ที่อ่านไม่ได้ไม่ทำให้ที่เหลือหายไปด้วย
  const walk = (dir) => {
    for (const entry of list(dir)) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && entry.name.endsWith('.jsonl')) readCached(path);
    }
  };

  const readCached = (path) => {
    try {
      // stat ก่อนอ่าน: ถ้าไฟล์ถูกเขียนต่อระหว่างอ่าน รอบหน้าจะอ่านใหม่
      const { mtimeMs, size } = statSync(path);
      let hit = cache.get(path);
      if (!hit || hit.mtimeMs !== mtimeMs || hit.size !== size) {
        hit = { mtimeMs, size, records: parse(readFileSync(path, 'utf8')) };
        cache.set(path, hit);
      }
      for (const record of hit.records) records.push(record);
    } catch (e) {
      fail(path, e);
    }
  };

  for (const entry of list(home)) {
    if (entry.name.startsWith('.claude')) walk(join(home, entry.name, 'projects'));
  }

  return { records: dedupeRecords(records), errors };
}

function parse(content) {
  const records = [];
  for (const line of content.split('\n')) {
    if (!line.includes('"usage"')) continue;

    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue; // บรรทัดเสียหรือเขียนไม่จบ
    }

    const { id: messageId, model, usage } = event?.message ?? {};
    const id = messageId || event?.uuid;
    const ts = Date.parse(event?.timestamp);
    if (!usage || typeof usage !== 'object' || !id || Number.isNaN(ts)) continue;
    if (!isCountedModel(model)) continue;

    records.push({
      source: 'claude-code',
      id,
      ts,
      model: normalizeModel(model),
      input: toCount(usage.input_tokens),
      output: toCount(usage.output_tokens),
      cacheRead: toCount(usage.cache_read_input_tokens),
      cacheWrite: toCount(usage.cache_creation_input_tokens),
    });
  }
  return records;
}
