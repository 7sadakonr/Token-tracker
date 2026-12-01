# Token Tracker

A local web dashboard that shows how many tokens you have used through Claude Code and OpenClaw, split into local and cloud models. It reads the logs those tools already write. No API key, no configuration changes, and nothing leaves your machine.

The dashboard UI is in Thai.

## Run it

You need git and Node.js 22.15 or newer (24 LTS recommended). There is no `npm install` step.

```bash
git clone https://github.com/7sadakonr/Token-tracker.git
cd Token-tracker
npm start
```

Then open <http://127.0.0.1:4777>. The server listens on `127.0.0.1` only.

If port 4777 is taken, use another one:

```bash
PORT=4778 npm start
```

On Windows PowerShell use `$env:PORT=4778; npm start`. Windows and Linux are untested. If you run Claude Code or OpenClaw inside WSL, run this app inside WSL too.

The page refreshes every 60 seconds. The server re-reads the logs at most once every 30 seconds.

Run the tests with `npm test`.

## What the page shows

- **Total tokens** is input + output + cache read + cache write for the selected range (today, 7 days, or 30 days).
- **All / Local / Cloud** cards at the top show the total, share, requests, and model names of each group. The selected card is marked, and the whole page shows that group. All (Local + Cloud) is the default.
- **Daily chart:** click a bar (or focus it and press Enter or Space) to see that day's totals per model.
- **Hourly chart:** totals for all days in the range, grouped by hour of day in your local time (a sum, not an average), with the peak hour.
- **Model table:** model, group, tool, requests, and token counts.

## How local and cloud are detected

The logs do not record which server a request went to, so the group is **guessed from the model name**:

| Group | Rule |
|---|---|
| Cloud | The name belongs to a hosted API: `claude-*`, `gpt-*` (except `gpt-oss`), `o1` / `o3` / `o4`, `chatgpt-*`, `codex*`, `gemini*`, `grok*`, `sonar*`, Amazon Nova, `mistral-large` / `mistral-medium`, `deepseek-chat` / `deepseek-reasoner` |
| Local | Every other name |

A name with a self-hosting marker is always Local, even if it also matches a cloud name: `gguf`, `ggml`, `exl2`, `exl3`, `awq`, `gptq`, `mlx`, `nvfp4`, a quantization such as `q4_K_M` or `q8_0`, or an Ollama-style tag such as `:8b` or `:latest`.

The guess can be wrong. In particular, an open model served by a cloud provider (for example `llama-3-70b` through a hosted API) is counted as Local, and a self-hosted model named like a cloud one is counted as Cloud. The rules are in `src/record.js`.

## Where the data comes from

Both sources are opened read-only.

| Tool | Location |
|---|---|
| Claude Code | `~/.claude*/projects/**/*.jsonl` |
| OpenClaw | `~/.openclaw/agents/*/agent/openclaw-agent.sqlite` |

Everything is detected from these logs. The app does not read config files, tokens, or API keys. Every model is counted; the tools' own internal events are skipped.

If one source cannot be read, the page shows a warning and the other source keeps updating.

## What is stored

History is kept in `~/.token-tracker/usage.db`. It holds only the source, message id, time, model name, and token counts (input, output, cache read, cache write). **No chat content is stored.**

Stored rows remain after the original logs are deleted. To start over, stop the app and delete that file.

## Limitations

- It counts this machine only, and only Claude Code and OpenClaw. The numbers may differ from your provider's.
- Some requests are logged with all zeros. The page reports them separately.
- Claude Code deletes old logs according to `cleanupPeriodDays` (30 days by default). Usage from longer than that without opening the app is lost.
- Claude Code logs are read only from `.claude*` folders in your home directory.
- Transcripts that OpenClaw has archived are not read (open the app before they are archived to keep them).
