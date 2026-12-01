import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openStore(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout = 2000');
  db.exec(`CREATE TABLE IF NOT EXISTS usage (
    source TEXT NOT NULL, id TEXT NOT NULL, ts INTEGER NOT NULL, model TEXT NOT NULL,
    input INTEGER NOT NULL, output INTEGER NOT NULL,
    cache_read INTEGER NOT NULL, cache_write INTEGER NOT NULL,
    PRIMARY KEY (source, id))`);

  const insert = db.prepare(`INSERT INTO usage VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source, id) DO UPDATE SET
      ts = excluded.ts, model = excluded.model, input = excluded.input, output = excluded.output,
      cache_read = excluded.cache_read, cache_write = excluded.cache_write
    WHERE excluded.input + excluded.output + excluded.cache_read + excluded.cache_write
       >= usage.input + usage.output + usage.cache_read + usage.cache_write`);
  const select = db.prepare(`SELECT source, id, ts, model, input, output,
    cache_read AS cacheRead, cache_write AS cacheWrite FROM usage`);

  return {
    upsert(records) {
      db.exec('BEGIN');
      try {
        for (const r of records) {
          insert.run(r.source, r.id, r.ts, r.model, r.input, r.output, r.cacheRead, r.cacheWrite);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    // node:sqlite คืน object ที่ไม่มี prototype จึง spread เป็น object ธรรมดา
    all: () => select.all().map((row) => ({ ...row })),
    close: () => db.close(),
  };
}
