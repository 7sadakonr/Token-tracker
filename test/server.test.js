import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createNet } from 'node:net';
import { createApp } from '../src/server.js';

const start = async (t, over = {}) => {
  const app = createApp({
    store: { all: () => [] },
    scanner: { scan: () => ({ lastScan: 1, errors: ['openclaw: x'] }) },
    ...over,
  });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  return `http://127.0.0.1:${app.address().port}`;
};

test('summary รวม lastScan และ errors', async (t) => {
  const base = await start(t);
  const res = await fetch(`${base}/api/summary`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.range, 'today');
  assert.deepEqual(body.errors, ['openclaw: x']);
  assert.equal(body.lastScan, 1);
});

test('สถานะของ route', async (t) => {
  const base = await start(t);
  assert.equal((await fetch(`${base}/`)).status, 200);
  assert.equal((await fetch(`${base}/api/summary?range=year`)).status, 400);
  assert.equal((await fetch(`${base}/../package.json`)).status, 404);
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
});

test('ปฏิเสธ Host แปลกปลอม', async (t) => {
  const base = await start(t);
  const status = await new Promise((resolve) => {
    request(`${base}/api/summary`, { headers: { host: 'evil.example' } },
      (res) => { res.resume(); resolve(res.statusCode); }).end();
  });
  assert.equal(status, 403);
});

test('store พังได้ 500 พร้อมข้อความ', async (t) => {
  const base = await start(t, { store: { all: () => { throw new Error('db พัง'); } } });
  const res = await fetch(`${base}/api/summary`);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'db พัง' });
});

test('พอร์ตถูกใช้อยู่ บอกวิธีแก้', async (t) => {
  const blocker = createNet();
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  t.after(() => blocker.close());
  const { port } = blocker.address();
  const home = mkdtempSync(join(tmpdir(), 'tt-main-'));
  const child = spawnSync(process.execPath, ['src/main.js'],
    { env: { ...process.env, HOME: home, PORT: String(port) }, encoding: 'utf8', timeout: 10000 });
  assert.equal(child.status, 1);
  assert.match(child.stderr, new RegExp(`Port ${port} is already in use`));
});

test('kind ส่งต่อไปที่ summary และปฏิเสธค่าที่ไม่รู้จัก', async (t) => {
  const base = await start(t);
  assert.equal((await (await fetch(`${base}/api/summary?kind=cloud`)).json()).kind, 'cloud');
  for (const kind of ['other', 'unknown']) {
    assert.equal((await fetch(`${base}/api/summary?kind=${kind}`)).status, 400, kind);
  }
});

test('ข้อความผิดพลาดของ API เป็นภาษาอังกฤษ', async (t) => {
  const base = await start(t);
  for (const path of ['/nope', '/api/summary?range=year', '/api/summary?kind=other']) {
    const { error } = await (await fetch(`${base}${path}`)).json();
    assert.match(error, /^[\x20-\x7E]+$/, path);
  }
});
