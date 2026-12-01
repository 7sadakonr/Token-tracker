import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { readClaudeCode } from '../src/sources/claude-code.js';

const newHome = () => mkdtempSync(join(tmpdir(), 'tt-claude-'));
const put = (home, rel, lines) => {
  const p = join(home, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
  return p;
};
const line = (id, model, usage, over = {}) => ({
  timestamp: '2026-11-30T08:00:00.000Z', message: { id, model, usage }, ...over });
const usage = (i, o, r = 0, w = 0) => ({ input_tokens: i, output_tokens: o,
  cache_read_input_tokens: r, cache_creation_input_tokens: w });

test('ไม่มีโฟลเดอร์ log เลย ได้ผลว่าง', () => {
  assert.deepEqual(readClaudeCode(newHome()), { records: [], errors: [] });
});

test('อ่านทุก config dir, แปลงฟิลด์, ตัด prefix model', () => {
  const home = newHome();
  put(home, '.claude-alt/projects/p/a.jsonl', [line('r1', 'vendor/model-b', usage(10, 2, 3, 4))]);
  put(home, '.claude/projects/p/s/subagents/b.jsonl', [line('r2', 'model-a', usage(1, 1))]);
  mkdirSync(join(home, '.claude-mem'));
  const { records, errors } = readClaudeCode(home);
  assert.deepEqual(errors, []);
  assert.deepEqual(records.find((r) => r.id === 'r1'), { source: 'claude-code', id: 'r1',
    ts: Date.parse('2026-11-30T08:00:00.000Z'), model: 'model-b',
    input: 10, output: 2, cacheRead: 3, cacheWrite: 4 });
  assert.equal(records.length, 2);
});

test('ข้อความเดียวหลายบรรทัดหลายไฟล์ นับครั้งเดียวด้วยค่าสูงสุด', () => {
  const home = newHome();
  put(home, '.claude/projects/p/a.jsonl', [line('r1', 'model-a', usage(0, 0)), line('r1', 'model-a', usage(100, 20))]);
  put(home, '.claude/projects/p/b.jsonl', [line('r1', 'model-a', usage(100, 5))]);
  const { records } = readClaudeCode(home);
  assert.equal(records.length, 1);
  assert.equal(records[0].output, 20);
});

test('นับ model claude-* ด้วย แต่ไม่นับ <synthetic>', () => {
  const home = newHome();
  put(home, '.claude/projects/p/a.jsonl', [
    line('1', 'claude-sonnet-5-5', usage(1, 1)), line('2', '<synthetic>', usage(0, 0))]);
  assert.deepEqual(readClaudeCode(home).records.map((r) => r.model), ['claude-sonnet-5-5']);
});

test('บรรทัดเสียหรือข้อมูลไม่ครบไม่ทำให้ล่ม', () => {
  const home = newHome();
  put(home, '.claude/projects/p/a.jsonl', [
    '{"message":{"usage":', 'null', '"usage"',
    line('noTime', 'model-a', usage(1, 1), { timestamp: 'x' }),
    line(undefined, 'model-a', usage(1, 1)),
    line('badUsage', 'model-a', { input_tokens: '7' }),
  ]);
  const { records } = readClaudeCode(home);
  assert.deepEqual(records.map((r) => [r.id, r.input, r.output]), [['badUsage', 0, 0]]);
  const h2 = newHome();
  put(h2, '.claude/projects/p/a.jsonl', [line(undefined, 'model-a', usage(1, 1), { uuid: 'u1' })]);
  assert.equal(readClaudeCode(h2).records[0].id, 'u1');
});

test('ไฟล์อ่านไม่ได้ถูกรายงาน และไฟล์อื่นยังอ่านได้', () => {
  const home = newHome();
  const bad = put(home, '.claude/projects/p/bad.jsonl', [line('1', 'model-a', usage(1, 1))]);
  put(home, '.claude/projects/p/ok.jsonl', [line('2', 'model-a', usage(1, 1))]);
  chmodSync(bad, 0o000);
  const { records, errors } = readClaudeCode(home);
  chmodSync(bad, 0o600);
  assert.deepEqual(records.map((r) => r.id), ['2']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^claude-code: .*bad\.jsonl/);
});

test('cache อ่านใหม่เมื่อไฟล์เปลี่ยน', () => {
  const home = newHome();
  const p = put(home, '.claude/projects/p/a.jsonl', [line('1', 'model-a', usage(1, 1))]);
  const cache = new Map();
  assert.equal(readClaudeCode(home, cache).records.length, 1);
  appendFileSync(p, JSON.stringify(line('2', 'model-a', usage(1, 1))) + '\n');
  assert.equal(readClaudeCode(home, cache).records.length, 2);
  assert.equal(cache.size, 1);
});

test('โฟลเดอร์ย่อยอ่านไม่ได้ถูกรายงาน ไม่เงียบ', () => {
  const home = newHome();
  const locked = dirname(put(home, '.claude/projects/locked/a.jsonl', [line('1', 'model-a', usage(1, 1))]));
  put(home, '.claude/projects/p/ok.jsonl', [line('2', 'model-a', usage(1, 1))]);
  chmodSync(locked, 0o000);
  const { records, errors } = readClaudeCode(home);
  chmodSync(locked, 0o700);
  assert.deepEqual(records.map((r) => r.id), ['2']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^claude-code: .*locked/);
});
