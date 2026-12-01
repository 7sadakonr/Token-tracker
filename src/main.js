import { homedir } from 'node:os';
import { join } from 'node:path';
import { readClaudeCode } from './sources/claude-code.js';
import { readOpenClaw } from './sources/openclaw.js';
import { openStore } from './store.js';
import { createScanner } from './scan.js';
import { createApp } from './server.js';

const HOST = '127.0.0.1';
const home = homedir();
const port = Number(process.env.PORT) || 4777;

const store = openStore(join(home, '.token-tracker', 'usage.db'));
const cache = new Map();
const scanner = createScanner({
  store,
  readers: [
    { name: 'claude-code', read: () => readClaudeCode(home, cache) },
    { name: 'openclaw', read: () => readOpenClaw(home) },
  ],
});

for (const error of scanner.scan().errors) console.error(error);

const app = createApp({ store, scanner });
app.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE'
    ? `Port ${port} is already in use. Try PORT=${port + 1} npm start`
    : `Could not start the server: ${e.message}`);
  process.exit(1);
});
app.listen(port, HOST, () => console.log(`Open http://${HOST}:${port}`));
