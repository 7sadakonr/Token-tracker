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
    'data-kind="all"', 'data-kind="local"', 'data-kind="cloud"',
    'No usage in this range', 'Cannot reach the server', 'This machine only',
    'Total tokens', 'Show whole range', 'No usage on this day', 'Click a bar to see models',
    'By hour', 'Hourly table', 'Daily table', 'Peak', 'guessed from model names', 'Cache write', 'Viewing', 'Local + Cloud',
    'OpenClaw', 'Last scan']) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /unknown/);
});

test('ข้อความบนหน้าเว็บเป็นภาษาอังกฤษทั้งหมด', () => {
  assert.match(html, /<html lang="en">/);
  // คอมเมนต์ในโค้ดไม่ได้แสดงบนหน้าเว็บ
  const shown = html.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '$1');
  assert.deepEqual(shown.split('\n').filter((line) => /[\u0E00-\u0E7F]|th-TH/.test(line)), []);
});
