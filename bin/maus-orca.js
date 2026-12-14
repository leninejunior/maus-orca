#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { checkOnce } from '../src/run.js';
import { DEFAULT_NOTIFY } from '../src/core.js';
import { newQuestions, queueAnswer, deliverAnswers, stateDir } from '../src/desk.js';
import { join } from 'node:path';
import { initProject } from '../src/init.js';
import { runDoctor, writeHeartbeat } from '../src/doctor.js';
import { queueMessage, deliverMessages, newReplies } from '../src/outbox.js';

const HELP = `maus-orca — tell something when Orca agents finish, get stuck or need a person

Usage:
  maus-orca once  [options]   check once; print one JSON line per change, nothing if none
  maus-orca watch [options]   check every --interval seconds, forever

  maus-orca questions [--all] [--subject <regex>] [--kinds question,decision_gate,escalation] [--repo <project>]
                                        print questions nobody answered yet (new ones only)
  maus-orca answer <msg_id> <text...>  queue your answer (or --body-file <path|->)
  maus-orca desk [options]             run INSIDE an Orca terminal: delivers queued answers,
                                        reports new questions and agent changes (--exec/--webhook)
  maus-orca send --to <address> <text...>  queue a message to a run:<id>, dispatch:<id>, bot:<name>,
                                        term_<handle> or @group; the desk sends it
                                        [--subject] [--type status|handoff|question|escalation|decision_gate]
                                        [--priority normal|high|urgent] [--thread <msg_id>] [--body-file]
  maus-orca replies [--all] [--repo <project>]  print new replies to messages you sent
  maus-orca doctor                     check Orca, the desk and failed answers; exit 1 if something is wrong
  maus-orca init [--file AGENTS.md]   in a project folder: add (or update) the block that tells its
                                        agents to ask you with [owner]; idempotent

Options:
  --repo <project>      only this Orca project (its name as Orca shows it); each line carries "project"
  --types <list>        event types to report (default: ${DEFAULT_NOTIFY.join(',')})
                        all: started,working,blocked,waiting,done,gone
  --ignore <regex>      skip agents whose title matches (case-insensitive)
  --environment <name>  a paired remote Orca server (passed to the orca CLI)
  --state <file>        where the last snapshot is kept
                        (default: ~/.local/state/maus-orca/<environment>.json)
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
      all: { type: 'boolean' },
      kinds: { type: 'string' },
      subject: { type: 'string' },
      'body-file': { type: 'string' },
      file: { type: 'string', multiple: true },
      to: { type: 'string' },
      type: { type: 'string' },
      priority: { type: 'string' },
      thread: { type: 'string' },
      repo: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
} catch (e) {
  console.error(e.message + '\n\n' + HELP);
  process.exit(2);
}

const { values: v, positionals } = opts;
const mode = positionals[0];
if (v.help || !['once', 'watch', 'questions', 'answer', 'desk', 'init', 'doctor', 'send', 'replies'].includes(mode)) {
  console[v.help ? 'log' : 'error'](HELP);
  process.exit(v.help ? 0 : 2);
}

const checkArgs = {
  statePath: v.state,
  environment: v.environment,
  types: v.types ? v.types.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
  ignore: v.ignore,
  repo: v.repo,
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

async function readBody(from = 2) {
  if (v['body-file'] === '-') {
    let s = '';
    for await (const c of process.stdin) s += c;
    return s;
  }
  if (v['body-file']) return (await import('node:fs/promises')).readFile(v['body-file'], 'utf8');
  return positionals.slice(from).join(' ');
}

const kinds = v.kinds ? v.kinds.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ms = Math.max(5, Number(v.interval) || 30) * 1000;
const stamp = (e) => console.error(`${new Date().toISOString()} ${e.message}`);

try {
  if (mode === 'once') {
    const { events } = await checkOnce(checkArgs);
    for (const ev of events) console.log(JSON.stringify(ev));
  } else if (mode === 'questions') {
    for (const q of await newQuestions({ environment: v.environment, all: v.all, kinds, subject: v.subject, statePath: v.state, repo: v.repo })) console.log(JSON.stringify(q));
  } else if (mode === 'answer') {
    const id = positionals[1];
    const body = await readBody();
    if (!id || !body.trim()) {
      console.error('usage: maus-orca answer <msg_id> <text...>');
      process.exit(2);
    }
    console.log(JSON.stringify({ type: 'queued', id, file: await queueAnswer(id, body) }));
  } else if (mode === 'send') {
    const body = await readBody(1);
    if (!v.to || !body.trim()) {
      console.error('usage: maus-orca send --to <address> <text...>');
      process.exit(2);
    }
    const q = await queueMessage({ to: v.to, body, subject: v.subject, type: v.type, priority: v.priority, threadId: v.thread });
    console.log(JSON.stringify({ type: 'queued_message', ...q }));
  } else if (mode === 'replies') {
    for (const r of await newReplies({ environment: v.environment, all: v.all, repo: v.repo, statePath: v.state })) console.log(JSON.stringify(r));
  } else if (mode === 'doctor') {
    const res = await runDoctor({ environment: v.environment });
    for (const r of res) console.log(JSON.stringify(r));
    process.exit(res.every((r) => r.ok) ? 0 : 1);
  } else if (mode === 'init') {
    for (const r of await initProject({ dir: positionals[1] || process.cwd(), files: v.file })) console.log(JSON.stringify(r));
  } else if (mode === 'desk') {
    if (!process.env.ORCA_TERMINAL_HANDLE) {
      console.error('desk must run inside an Orca terminal (ORCA_TERMINAL_HANDLE is not set): Orca only accepts replies sent from one.');
      process.exit(2);
    }
    const tick = Math.min(ms, 10000);
    let last = 0;
    console.error(`maus-orca desk on ${process.env.ORCA_TERMINAL_HANDLE}: answers every ${tick / 1000}s, checks every ${ms / 1000}s`);
    for (;;) {
      try { for (const r of [...await deliverAnswers(), ...await deliverMessages()]) await deliver(r); await writeHeartbeat({ handle: process.env.ORCA_TERMINAL_HANDLE }); } catch (e) { stamp(e); }
      if (Date.now() - last >= ms) {
        last = Date.now();
        if (v.exec || v.webhook) {
          try { for (const q of await newQuestions({ environment: v.environment, kinds, subject: v.subject, statePath: join(stateDir(), 'questions-desk.json') })) await deliver(q); } catch (e) { stamp(e); }
          try { for (const ev of (await checkOnce(checkArgs)).events) await deliver(ev); } catch (e) { stamp(e); }
        }
      }
      await sleep(tick);
    }
  } else {
    for (;;) {
      try {
        const { events } = await checkOnce(checkArgs);
        for (const ev of events) await deliver(ev);
      } catch (e) {
        stamp(e);
      }
      await sleep(ms);
    }
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
