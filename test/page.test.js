import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('ไม่โหลดทรัพยากรภายนอก', () => {
  assert.doesNotMatch(html, /(src|href)\s*=\s*["']?https?:|@import|url\(\s*["']?https?:/i);
});

test('ไม่แทรกข้อมูลเป็น HTML', () => {
  assert.doesNotMatch(html, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test('มีช่วงเวลาครบ ข้อความว่าง และข้อจำกัด', () => {
  for (const s of ['data-range="today"', 'data-range="7d"', 'data-range="30d"',
    'ยังไม่มีข้อมูลในช่วงนี้', 'ติดต่อ server ไม่ได้', 'นับเฉพาะเครื่องนี้',
    'Token ทั้งหมด', 'ดูทั้งช่วง', 'ไม่มีข้อมูลในวันนี้', 'กดแท่งเพื่อดูราย model',
    'ตามชั่วโมง', 'ตารางรายชั่วโมง', 'พีค',
    'data-kind="local"', 'data-kind="cloud"', 'data-kind="all"', 'เดาจากชื่อ model', 'Cache write', 'กำลังดู', 'Local + Cloud']) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /unknown|ระบุไม่ได้/);
});
