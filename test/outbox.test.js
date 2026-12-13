import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isAddress, sendArgs, queueMessage, deliverMessages, pickReplies, newReplies } from '../src/outbox.js';

function fakeOrca(dir, { inbox = [], failSend = false } = {}) {
  const log = join(dir, 'calls.log');
  const fake = join(dir, 'orca');
  writeFileSync(join(dir, 'inbox.json'), JSON.stringify({ ok: true, result: { messages: inbox } }));
  writeFileSync(fake, `#!/bin/sh
echo "$@" >> "${log}"
case "$2" in
  inbox) cat "${dir}/inbox.json" ;;
  send) ${failSend ? `echo 'no terminal' >&2; exit 1` : `cat > "${dir}/send-body.txt"; echo '{"ok":true,"result":{"messageId":"msg_out1"}}'`} ;;
esac
`);
  chmodSync(fake, 0o755);
  return { fake, log };
}

test('isAddress takes Orca addresses only', () => {
  for (const ok of ['run:run_1', 'dispatch:d1', 'bot:Orca Atendoo'.replace(' ', '-'), 'term_abc', '@workers']) assert.equal(isAddress(ok), true, ok);
  for (const bad of ['', 'run:', 'hello', '../x', 'run:a b', null]) assert.equal(isAddress(bad), false, String(bad));
});

test('sendArgs: bot gets handoff by default, runs get status, extras passed on', () => {
  const bot = sendArgs({ to: 'bot:x', subject: 's' });
  assert.equal(bot[bot.indexOf('--type') + 1], 'handoff');
  const run = sendArgs({ to: 'run:r', subject: 's', priority: 'high', threadId: 'msg_9' });
  assert.equal(run[run.indexOf('--type') + 1], 'status');
  assert.equal(run[run.indexOf('--priority') + 1], 'high');
  assert.equal(run[run.indexOf('--thread-id') + 1], 'msg_9');
  assert.equal(sendArgs({ to: 'run:r', subject: 's', type: 'question' }).includes('question'), true);
});

test('queueMessage refuses bad address, empty text and unknown type', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mo-'));
  await assert.rejects(queueMessage({ to: 'nobody', body: 'hi' }, { dir }));
  await assert.rejects(queueMessage({ to: 'run:r', body: '  ' }, { dir }));
  await assert.rejects(queueMessage({ to: 'run:r', body: 'hi', type: 'worker_done' }, { dir }));
  assert.equal(existsSync(dir) ? readdirSync(dir).length : 0, 0);
});

test('deliverMessages sends the body, then moves the file to sent with the Orca id', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mo-'));
  const { fake, log } = fakeOrca(dir);
  const out = join(dir, 'outbox');
  await queueMessage({ to: 'run:run_1', body: 'pare o deploy\nmotivo: x' }, { dir: out });
  const res = await deliverMessages({ orcaBin: fake, dir: out });
  assert.deepEqual(res.map((r) => [r.type, r.id]), [['sent', 'msg_out1']]);
  assert.equal(readFileSync(join(dir, 'send-body.txt'), 'utf8'), 'pare o deploy\nmotivo: x');
  assert.match(readFileSync(log, 'utf8'), /send --to run:run_1 --subject \[from owner\] pare o deploy --type status/);
  const sent = readdirSync(join(out, 'sent'));
  assert.equal(JSON.parse(readFileSync(join(out, 'sent', sent[0]), 'utf8')).id, 'msg_out1');
  assert.equal(readdirSync(out).filter((f) => f.endsWith('.json')).length, 0);
});

test('deliverMessages keeps a failed send in failed with the error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mo-'));
  const { fake } = fakeOrca(dir, { failSend: true });
  const out = join(dir, 'outbox');
  await queueMessage({ to: 'bot:x', body: 'oi' }, { dir: out });
  const res = await deliverMessages({ orcaBin: fake, dir: out });
  assert.equal(res[0].type, 'send_failed');
  const f = readdirSync(join(out, 'failed'));
  assert.match(JSON.parse(readFileSync(join(out, 'failed', f[0]), 'utf8')).error, /no terminal/);
});

test('pickReplies: only answers to what the owner sent, new ones, oldest first', () => {
  const msgs = [
    { id: 'msg_out1', type: 'status', subject: 'mine' },
    { id: 'msg_b', type: 'status', thread_id: 'msg_out1', body: 'two', created_at: '2026-01-01T00:00:02Z' },
    { id: 'msg_a', type: 'status', thread_id: 'msg_out1', body: 'one', created_at: '2026-01-01T00:00:01Z' },
    { id: 'msg_c', type: 'status', thread_id: 'msg_other', body: 'not mine' },
    { id: 'msg_d', type: 'status', thread_id: 'msg_out1', body: 'seen' },
  ];
  assert.deepEqual(pickReplies(msgs, ['msg_out1'], ['msg_d']).map((r) => r.body), ['one', 'two']);
});

test('newReplies shows a reply once, --all again', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mo-'));
  const { fake } = fakeOrca(dir, { inbox: [{ id: 'msg_r', type: 'status', thread_id: 'msg_out1', body: 'feito' }] });
  const out = join(dir, 'outbox');
  await queueMessage({ to: 'run:r', body: 'faz' }, { dir: out });
  await deliverMessages({ orcaBin: fake, dir: out });
  const opts = { orcaBin: fake, dir: join(out, 'sent'), statePath: join(dir, 'replies.json') };
  assert.deepEqual((await newReplies(opts)).map((r) => r.body), ['feito']);
  assert.deepEqual(await newReplies(opts), []);
  assert.equal((await newReplies({ ...opts, all: true })).length, 1);
});

test('cli send: the words after the address become the message', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const { dirname } = await import('node:path');
  const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'maus-orca.js');
  const home = mkdtempSync(join(tmpdir(), 'mo-'));
  const out = execFileSync(process.execPath, [bin, 'send', '--to', 'run:run_1', 'segura', 'o', 'deploy'], { env: { ...process.env, XDG_STATE_HOME: home } }).toString();
  const q = JSON.parse(out);
  assert.equal(q.type, 'queued_message');
  const rec = JSON.parse(readFileSync(q.file, 'utf8'));
  assert.equal(rec.body, 'segura o deploy');
  assert.equal(rec.to, 'run:run_1');
});
