import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { zstdDecompressSync } from 'node:zlib';
import { toCount, normalizeModel, isCountedModel, dedupeRecords } from '../record.js';

export function readOpenClaw(home) {
  const records = [];
  const errors = [];
  const fail = (path, message) => errors.push(`openclaw: ${path}: ${message}`);
  const missing = (e) => e.code === 'ENOENT' || e.code === 'ENOTDIR';

  const agentsDir = join(home, '.openclaw', 'agents');
  let agents = [];
  try {
    agents = readdirSync(agentsDir);
  } catch (e) {
    if (!missing(e)) fail(agentsDir, e.message);
  }

  for (const agentId of agents) {
    const path = join(agentsDir, agentId, 'agent', 'openclaw-agent.sqlite');
    let db;
    try {
      statSync(path);
      db = new DatabaseSync(path, { readOnly: true });
      db.exec('PRAGMA busy_timeout = 2000');
      let broken = 0;
      for (const row of db.prepare('SELECT event_json, event_zstd FROM transcript_events').iterate()) {
        try {
          const record = toRecord(agentId, JSON.parse(row.event_json ?? zstdDecompressSync(row.event_zstd).toString()));
          if (record) records.push(record);
        } catch {
          broken++;
        }
      }
      if (broken) fail(path, `อ่าน event ไม่ได้ ${broken} รายการ`);
    } catch (e) {
      if (!missing(e)) fail(path, e.message);
    } finally {
      db?.close();
    }
  }

  return { records: dedupeRecords(records), errors };
}

function toRecord(agentId, event) {
  const message = event?.message;
  const usage = message?.usage;
  // provider ชื่อ openclaw คือ event ภายในของ OpenClaw เอง ไม่ใช่คำขอไปหา model
  if (!usage || typeof usage !== 'object' || message.provider === 'openclaw' || !isCountedModel(message.model)) return null;

  let ts = Date.parse(event.timestamp);
  if (Number.isNaN(ts)) ts = message.timestamp;
  if (!Number.isFinite(ts)) return null;

  return {
    source: 'openclaw',
    id: `${agentId}:${event.id}:${message.timestamp}`,
    ts,
    model: normalizeModel(message.model),
    input: toCount(usage.input),
    output: toCount(usage.output),
    cacheRead: toCount(usage.cacheRead),
    cacheWrite: toCount(usage.cacheWrite),
  };
}
