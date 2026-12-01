import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/store.js';

const path = () => join(mkdtempSync(join(tmpdir(), 'tt-store-')), 'nested', 'usage.db');
const rec = (over) => ({ source: 'claude-code', id: 'a', ts: 1, model: 'm',
  input: 10, output: 0, cacheRead: 0, cacheWrite: 0, ...over });

test('upsert ซ้ำไม่เพิ่มแถว และอัปเดตขึ้นเท่านั้น', () => {
  const s = openStore(path());
  s.upsert([rec()]);
  s.upsert([rec()]);
  s.upsert([rec({ input: 50, ts: 2 })]);
  s.upsert([rec({ input: 1, ts: 3 })]);
  assert.deepEqual(s.all(), [rec({ input: 50, ts: 2 })]);
  s.close();
});

test('id เดียวกันคนละ source เป็นคนละแถว', () => {
  const s = openStore(path());
  s.upsert([rec(), rec({ source: 'openclaw' })]);
  assert.equal(s.all().length, 2);
  s.close();
});

test('ประวัติอยู่ต่อหลังเปิดใหม่ แม้ log ต้นทางหายแล้ว', () => {
  const p = path();
  const first = openStore(p);
  first.upsert([rec()]);
  first.close();
  const second = openStore(p);
  second.upsert([]);
  assert.deepEqual(second.all(), [rec()]);
  second.close();
});
