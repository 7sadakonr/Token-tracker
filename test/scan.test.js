import test from 'node:test';
import assert from 'node:assert/strict';
import { createScanner } from '../src/scan.js';

test('แหล่งที่พังไม่ขวางแหล่งอื่น', () => {
  const saved = [];
  const scanner = createScanner({
    store: { upsert: (r) => saved.push(...r) },
    readers: [
      { name: 'claude-code', read: () => { throw new Error('boom'); } },
      { name: 'openclaw', read: () => ({ records: [{ id: '1' }], errors: ['openclaw: x'] }) },
    ],
    now: () => 5000,
  });
  assert.deepEqual(scanner.scan(), { lastScan: 5000, errors: ['claude-code: boom', 'openclaw: x'] });
  assert.equal(saved.length, 1);
});

test('ไม่สแกนถี่กว่า minIntervalMs', () => {
  let t = 100000, calls = 0;
  const scanner = createScanner({
    store: { upsert() {} },
    readers: [{ name: 'a', read: () => { calls++; return { records: [], errors: [] }; } }],
    now: () => t,
  });
  scanner.scan(); t += 29999; scanner.scan();
  assert.equal(calls, 1);
  t += 1; scanner.scan();
  assert.equal(calls, 2);
});
