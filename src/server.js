import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { summarize, RANGES } from './summary.js';
import { KINDS } from './record.js';

const PAGE = new URL('../public/index.html', import.meta.url);

export function createApp({ store, scanner, now = Date.now }) {
  const server = createServer((req, res) => {
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };

    try {
      // กัน DNS rebinding: รับเฉพาะคำขอที่เรียกชื่อเครื่องนี้ตรง ๆ
      const { port } = server.address();
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) {
        return send(403, { error: 'Host ไม่ได้รับอนุญาต' });
      }
      if (req.method !== 'GET') return send(405, { error: 'รองรับเฉพาะ GET' });

      const [path, ...query] = req.url.split('?');
      if (path === '/') return send(200, readFileSync(PAGE), 'text/html; charset=utf-8');
      if (path !== '/api/summary') return send(404, { error: 'ไม่พบหน้านี้' });

      const params = new URLSearchParams(query.join('?'));
      const range = params.get('range') ?? 'today';
      if (!Object.hasOwn(RANGES, range)) return send(400, { error: 'range ต้องเป็น today, 7d หรือ 30d' });
      const kind = params.get('kind') ?? 'all';
      if (kind !== 'all' && !KINDS.includes(kind)) return send(400, { error: 'kind ต้องเป็น all, local, cloud หรือ unknown' });

      const status = scanner.scan();
      return send(200, { ...summarize(store.all(), { range, kind, now: now() }), ...status });
    } catch (e) {
      return send(500, { error: e.message });
    }
  });
  return server;
}
