import test from 'node:test';
import assert from 'node:assert/strict';
import { toCount, normalizeModel, isRealModel, classifyModel, totalTokens, dedupeRecords } from '../src/record.js';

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

test('isRealModel ข้ามเฉพาะชื่อว่างและ <synthetic>', () => {
  for (const name of ['model-a', 'claude-sonnet-5-5']) assert.equal(isRealModel(name), true, name);
  for (const name of ['<synthetic>', '', undefined, null, 7]) {
    assert.equal(isRealModel(name), false, String(name));
  }
});

const kindOf = (kind, names) => {
  for (const name of names) assert.equal(classifyModel(name), kind, name);
};

test('ชื่อของค่าย cloud ที่รู้จักเป็น cloud', () => {
  kindOf('cloud', ['claude-sonnet-5-5', 'us.anthropic.claude-sonnet-5-5-v1:0', 'gpt-5.5', 'chatgpt-4o-latest',
    'o3-mini', 'o1', 'codex-mini', 'gemini-3-pro', 'grok-4', 'sonar-pro', 'amazon.nova-pro-v1:0',
    'mistral-large-latest', 'deepseek-reasoner']);
});

test('ชื่อที่มีเครื่องหมายของ model ที่รันเองเป็น local', () => {
  kindOf('local', ['Llama-3-8B-GGUF', 'model-a-EXL3', 'model-b-NVFP4', 'model-nvfp4-test',
    'model-7b-AWQ', 'model-GPTQ', 'model-mlx-4bit', 'model.Q4_K_M', 'model-q8_0', 'llama3.1:8b',
    'model-coder:7b-instruct', 'mistral:latest', 'gpt-oss:20b', 'distill-claude-gguf']);
});

test('ชื่อที่ไม่ใช่ค่าย cloud ที่รู้จักเป็น local', () => {
  kindOf('local', ['model-a', 'gpt-oss-120b', 'llama-3-70b', 'llama-3:free', 'model-31b', 'model-coder', 'o2-model']);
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
