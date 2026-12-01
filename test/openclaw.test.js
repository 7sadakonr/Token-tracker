import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { readOpenClaw } from '../src/sources/openclaw.js';

const newHome = () => mkdtempSync(join(tmpdir(), 'tt-claw-'));
const dbPath = (home, agent = 'main') => {
  const dir = join(home, '.openclaw/agents', agent, 'agent');
  mkdirSync(dir, { recursive: true });
  return join(dir, 'openclaw-agent.sqlite');
};
const event = (id, provider, usage, model = 'Alias/model-a') => ({ type: 'message', id,
  timestamp: '2026-11-30T08:00:00.000Z', message: { provider, model, usage, timestamp: 1000 } });
// rows: [sessionId, eventObjectหรือstringดิบ, compress?]
const makeDb = (home, rows) => {
  const db = new DatabaseSync(dbPath(home));
  db.exec('CREATE TABLE transcript_events (session_id TEXT, seq INTEGER, event_json TEXT, event_zstd BLOB, PRIMARY KEY (session_id, seq))');
  const ins = db.prepare('INSERT INTO transcript_events VALUES (?, ?, ?, ?)');
  rows.forEach(([sid, ev, zip], i) => {
    const text = typeof ev === 'string' ? ev : JSON.stringify(ev);
    ins.run(sid, i, zip ? null : text, zip ? zstdCompressSync(Buffer.from(text)) : null);
  });
  db.close();
};
const u = { input: 10, output: 2, cacheRead: 3, cacheWrite: 4 };

test('ไม่มี OpenClaw ได้ผลว่าง', () => {
  assert.deepEqual(readOpenClaw(newHome()), { records: [], errors: [] });
});

test('อ่านทั้งแถวปกติและแถว zstd ข้าม event ภายในของ OpenClaw', () => {
  const home = newHome();
  makeDb(home, [
    ['s1', event('e1', 'acme', u)],
    ['s1', event('e2', 'acme', u), true],
    ['s1', event('e3', 'openclaw', u, 'delivery-mirror')],
    ['s1', { type: 'session', id: 'x' }],
  ]);
  const { records, errors } = readOpenClaw(home);
  assert.deepEqual(errors, []);
  assert.deepEqual(records[0], { source: 'openclaw', id: 'main:e1:1000',
    ts: Date.parse('2026-11-30T08:00:00.000Z'), model: 'model-a',
    input: 10, output: 2, cacheRead: 3, cacheWrite: 4 });
  assert.deepEqual(records.map((r) => r.id), ['main:e1:1000', 'main:e2:1000']);
});

test('event เดียวกันใน session ที่ fork นับครั้งเดียว', () => {
  const home = newHome();
  makeDb(home, [['s1', event('e1', 'acme', u)], ['s2', event('e1', 'acme', u)]]);
  assert.equal(readOpenClaw(home).records.length, 1);
});

test('แถวเสียถูกนับเป็น error เดียว แถวดียังอ่านได้', () => {
  const home = newHome();
  makeDb(home, [['s1', '{bad'], ['s1', '{bad2'], ['s1', event('e1', 'acme', u)]]);
  const { records, errors } = readOpenClaw(home);
  assert.equal(records.length, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /อ่าน event ไม่ได้ 2 รายการ/);
});

test('schema เปลี่ยนหรือไฟล์เสีย ต้องรายงาน error', () => {
  const home = newHome();
  new DatabaseSync(dbPath(home, 'a')).close();
  writeFileSync(dbPath(home, 'b'), 'not a database');
  const { records, errors } = readOpenClaw(home);
  assert.deepEqual(records, []);
  assert.equal(errors.length, 2);
  for (const e of errors) assert.match(e, /^openclaw: /);
});

test('นับทุก provider จาก log โดยไม่ต้องมี config', () => {
  const home = newHome();
  makeDb(home, [
    ['s1', event('e1', 'acme', u)],
    ['s1', event('e2', 'another', u, 'model-b')],
    ['s1', event('e3', 'anthropic', u, 'claude-sonnet-5-5')],
    ['s1', event('e4', 'openrouter', u, 'anthropic/claude-sonnet-5-5')],
    ['s1', event('e5', 'openclaw', u, 'gateway-injected')],
    ['s1', event('e6', 'acme', u, '')],
  ]);
  const { records, errors } = readOpenClaw(home);
  assert.deepEqual(errors, []);
  assert.deepEqual(records.map((r) => r.model), ['model-a', 'model-b', 'claude-sonnet-5-5', 'claude-sonnet-5-5']);
});
