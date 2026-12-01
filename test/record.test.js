import test from 'node:test';
import assert from 'node:assert/strict';
import { toCount, normalizeModel, isCountedModel, totalTokens, dedupeRecords } from '../src/record.js';

const rec = (over) => ({ source: 'claude-code', id: 'a', ts: 1, model: 'm',
  input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ...over });

test('toCount รับเฉพาะจำนวนเต็มไม่ติดลบ', () => {
  assert.equal(toCount(12), 12);
  for (const bad of [undefined, null, '12', -1, 1.5, NaN, Infinity, {}]) assert.equal(toCount(bad), 0);
});

test('normalizeModel ตัด prefix ของ gateway', () => {
  assert.equal(normalizeModel('Alias/vendor/model-b'), 'model-b');
  assert.equal(normalizeModel('vendor/model-b'), 'model-b');
  assert.equal(normalizeModel('model-a'), 'model-a');
});

test('isCountedModel นับทุก model ที่ไม่ใช่ Claude', () => {
  for (const name of ['model-a', 'vendor/model-b', 'my-claude-clone']) {
    assert.equal(isCountedModel(name), true, name);
  }
  for (const name of ['claude-sonnet-5-5', 'anthropic/claude-sonnet-5-5',
    'us.anthropic.claude-sonnet-5-5-v1:0', '<synthetic>', '', undefined, null, 7]) {
    assert.equal(isCountedModel(name), false, String(name));
  }
});

test('totalTokens รวมครบสี่ช่อง', () => {
  assert.equal(totalTokens(rec({ input: 1, output: 2, cacheRead: 3, cacheWrite: 4 })), 10);
});

test('dedupeRecords เก็บตัวที่ผลรวมสูงสุดของแต่ละ source+id', () => {
  const out = dedupeRecords([
    rec({ input: 5, ts: 1 }), rec({ input: 9, ts: 2 }), rec({ input: 0, ts: 3 }),
    rec({ source: 'openclaw', input: 1 }),
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out.find((r) => r.source === 'claude-code'), rec({ input: 9, ts: 2 }));
});
