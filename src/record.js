export function toCount(value) {
  if (typeof value === 'number' && isFinite(value) && value >= 0 && Math.floor(value) === value) {
    return value;
  }
  return 0;
}

export function normalizeModel(name) {
  if (typeof name !== 'string') return '';
  const parts = name.split('/');
  const last = parts[parts.length - 1];
  return last || name;
}

// ข้ามชื่อว่างและข้อความที่เครื่องมือสร้างเอง
export function isRealModel(name) {
  return typeof name === 'string' && name !== '' && name !== '<synthetic>';
}

// log ไม่ได้จดที่อยู่ server จึงเดาจากชื่อ model
// local: ชื่อมีรูปแบบไฟล์/การย่อขนาดของ model ที่รันเอง หรือ tag แบบ Ollama
const LOCAL = /(^|[-_.:])(gguf|ggml|exl[23]|awq|gptq|mlx|nvfp4|q[2-8](_k(_[sml])?|_[01])?)($|[-_.:])|:(latest|e?\d+(\.\d+)?[bm](-[\w.-]+)?)$/i;
// cloud: ชื่อของค่ายที่ให้บริการผ่าน API ของตัวเอง
const CLOUD = /(^|\.)claude-|^(chat)?gpt-(?!oss)|^o[134](-|$)|^codex|^gemini|^grok|^sonar|(^|\.)amazon\.nova|^mistral-(large|medium)|^deepseek-(chat|reasoner)/i;

export const KINDS = ['local', 'cloud'];

export function classifyModel(name) {
  // เครื่องหมาย local ชนะชื่อค่าย ส่วนชื่อที่ไม่เข้าทั้งสองแบบถือว่าเป็น model ที่รันเอง
  return !LOCAL.test(name) && CLOUD.test(name) ? 'cloud' : 'local';
}

export function totalTokens(record) {
  return record.input + record.output + record.cacheRead + record.cacheWrite;
}

export function dedupeRecords(records) {
  const map = new Map();
  for (const rec of records) {
    const key = `${rec.source}:${rec.id}`;
    const existing = map.get(key);
    if (!existing || totalTokens(rec) > totalTokens(existing)) {
      map.set(key, rec);
    }
  }
  return Array.from(map.values());
}
