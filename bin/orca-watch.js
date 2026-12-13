#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { checkOnce } from '../src/run.js';
import { DEFAULT_NOTIFY } from '../src/core.js';

const HELP = `orca-watch — tell something when Orca agents finish, get stuck or need a person

Usage:
  orca-watch once  [options]   check once; print one JSON line per change, nothing if none
  orca-watch watch [options]   check every --interval seconds, forever

Options:
  --types <list>        event types to report (default: ${DEFAULT_NOTIFY.join(',')})
                        all: started,working,blocked,waiting,done,gone
  --ignore <regex>      skip agents whose title matches (case-insensitive)
  --environment <name>  a paired remote Orca server (passed to the orca CLI)
  --state <file>        where the last snapshot is kept
                        (default: ~/.local/state/orca-watch/<environment>.json)
  --interval <seconds>  watch mode only (default: 30)
  --exec <command>      watch mode: run this shell command per event, event JSON on stdin
  --webhook <url>       watch mode: POST each event as JSON
  -h, --help

The first run only records a baseline and reports nothing.
Exit codes: 0 ok, 1 error, 2 bad usage.`;

let opts;
try {
  opts = parseArgs({
    allowPositionals: true,
    options: {
      types: { type: 'string' },
      ignore: { type: 'string' },
      environment: { type: 'string' },
      state: { type: 'string' },
      interval: { type: 'string', default: '30' },
      exec: { type: 'string' },
      webhook: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
} catch (e) {
  console.error(e.message + '\n\n' + HELP);
  process.exit(2);
}

const { values: v, positionals } = opts;
const mode = positionals[0];
if (v.help || !['once', 'watch'].includes(mode)) {
  console[v.help ? 'log' : 'error'](HELP);
  process.exit(v.help ? 0 : 2);
}

const checkArgs = {
  statePath: v.state,
  environment: v.environment,
  types: v.types ? v.types.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
  ignore: v.ignore,
};

async function deliver(ev) {
  const line = JSON.stringify(ev);
  console.log(line);
  if (v.webhook) {
    try {
      const res = await fetch(v.webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: line });
      if (!res.ok) console.error(`webhook answered ${res.status}`);
    } catch (e) {
      console.error(`webhook failed: ${e.message}`);
    }
  }
  if (v.exec) {
    await new Promise((resolve) => {
      const p = spawn(v.exec, { shell: true, stdio: ['pipe', 'inherit', 'inherit'] });
      p.on('error', (e) => { console.error(`exec failed: ${e.message}`); resolve(); });
      p.on('close', (code) => { if (code) console.error(`exec exited ${code}`); resolve(); });
      p.stdin.end(line + '\n');
    });
  }
}

if (mode === 'once') {
  try {
    const { events } = await checkOnce(checkArgs);
    for (const ev of events) console.log(JSON.stringify(ev));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
} else {
  const ms = Math.max(5, Number(v.interval) || 30) * 1000;
  for (;;) {
    try {
      const { events } = await checkOnce(checkArgs);
      for (const ev of events) await deliver(ev);
    } catch (e) {
      console.error(`${new Date().toISOString()} ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, ms));
  }
}
