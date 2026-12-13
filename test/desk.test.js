import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pendingQuestions, isMessageId, queueAnswer } from '../src/desk.js';

const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'maus-orca.js');

const q = (id, extra = {}) => ({ id, type: 'question', run_id: 'run_1', from_handle: 'term_a', subject: `s-${id}`, body: 'b', created_at: `2026-01-01T00:00:0${id.slice(-1)}Z`, ...extra });

test('pendingQuestions: only unanswered questions, oldest first', () => {
  const msgs = [
    q('msg_2'),
    q('msg_1'),
    { id: 'msg_9', type: 'status', thread_id: 'msg_1', body: 'answer' },
    { id: 'msg_8', type: 'status', body: 'just news' },
    q('msg_3', { type: 'decision_gate' }),
  ];
  const out = pendingQuestions(msgs);
  assert.deepEqual(out.map((x) => x.id), ['msg_2', 'msg_3']);
  assert.equal(out[1].kind, 'decision_gate');
  assert.equal(out[0].run, 'run_1');
});

test('pendingQuestions: seen ids are skipped', () => {
  assert.deepEqual(pendingQuestions([q('msg_1'), q('msg_2')], ['msg_1']).map((x) => x.id), ['msg_2']);
});

test('isMessageId refuses paths and junk', () => {
  assert.equal(isMessageId('msg_ab12'), true);
  for (const bad of ['../etc/passwd', 'msg_', 'msg_a/b', '', null, 'term_x']) assert.equal(isMessageId(bad), false);
});

test('queueAnswer refuses a bad id or empty text', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ow-'));
  await assert.rejects(queueAnswer('../x', 'hi', { dir }));
  await assert.rejects(queueAnswer('msg_1', '   ', { dir }));
  assert.equal(readdirSync(dir).length, 0);
});

function fakeOrca(dir, inbox) {
  const log = join(dir, 'calls.log');
  const fake = join(dir, 'orca');
  writeFileSync(join(dir, 'inbox.json'), JSON.stringify({ ok: true, result: { messages: inbox } }));
  writeFileSync(fake, `#!/bin/sh
echo "$@" >> "${log}"
case "$2" in
  inbox) cat "${dir}/inbox.json" ;;
  reply) cat > "${dir}/reply-body.txt"; echo '{"ok":true,"result":{"messageId":"msg_reply"}}' ;;
esac
`);
  chmodSync(fake, 0o755);
  return { fake, log };
}

test('questions: shows new ones once, --all shows them again', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ow-'));
  const { fake } = fakeOrca(dir, [q('msg_1'), q('msg_2'), { id: 'msg_3', type: 'status', thread_id: 'msg_2' }]);
  const env = { ...process.env, ORCA_BIN: fake, XDG_STATE_HOME: dir };
  const run = (...a) => execFileSync(process.execPath, [bin, 'questions', ...a], { env, encoding: 'utf8' });
  const first = run().trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(first.map((x) => x.id), ['msg_1']);
  assert.equal(run(), '');
  assert.equal(run('--all').trim().split('\n').length, 1);
});

test('answer is queued, desk refuses outside an Orca terminal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ow-'));
  const env = { ...process.env, XDG_STATE_HOME: dir };
  delete env.ORCA_TERMINAL_HANDLE;
  const out = JSON.parse(execFileSync(process.execPath, [bin, 'answer', 'msg_1', 'sim,', 'pode'], { env, encoding: 'utf8' }));
  assert.equal(out.type, 'queued');
  assert.equal(JSON.parse(readFileSync(join(dir, 'maus-orca', 'answers', 'msg_1.json'), 'utf8')).body, 'sim, pode');
  assert.throws(() => execFileSync(process.execPath, [bin, 'desk'], { env, stdio: 'pipe' }), (e) => e.status === 2);
});

test('deliverAnswers replies through orca and files the answer as sent', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ow-'));
  const { fake, log } = fakeOrca(dir, []);
  const answers = join(dir, 'answers');
  await queueAnswer('msg_7', 'opção 2', { dir: answers });
  process.env.ORCA_BIN = fake;
  const { deliverAnswers } = await import('../src/desk.js');
  const res = await deliverAnswers({ dir: answers });
  delete process.env.ORCA_BIN;
  assert.deepEqual(res, [{ type: 'answered', id: 'msg_7', replyId: 'msg_reply' }]);
  assert.match(readFileSync(log, 'utf8'), /orchestration reply --id msg_7 --body-file -/);
  assert.equal(readFileSync(join(dir, 'reply-body.txt'), 'utf8'), 'opção 2');
  assert.equal(existsSync(join(answers, 'msg_7.json')), false);
  assert.equal(existsSync(join(answers, 'sent', 'msg_7.json')), true);
});

test('pendingQuestions: kinds narrows to owner escalations', () => {
  const out = pendingQuestions([q('msg_1'), q('msg_2', { type: 'escalation' })], [], ['escalation']);
  assert.deepEqual(out.map((x) => x.id), ['msg_2']);
});

test('pendingQuestions: subject regex picks owner questions', () => {
  const out = pendingQuestions([q('msg_1', { subject: '[owner] ship?' }), q('msg_2', { subject: 'agent chat' })], [], undefined, '^\\[owner\\]');
  assert.deepEqual(out.map((x) => x.id), ['msg_1']);
});

test('stateDir moves the old orca-watch folder to maus-orca once', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, existsSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { stateDir } = await import('../src/desk.js');
  const base = mkdtempSync(join(tmpdir(), 'maus-orca-state-'));
  mkdirSync(join(base, 'orca-watch'));
  writeFileSync(join(base, 'orca-watch', 'questions-maus.json'), '{"seen":["msg_a"]}');
  const old = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = base;
  try {
    assert.equal(stateDir(), join(base, 'maus-orca'));
    assert.ok(existsSync(join(base, 'maus-orca', 'questions-maus.json')));
    assert.ok(!existsSync(join(base, 'orca-watch')));
  } finally {
    if (old === undefined) delete process.env.XDG_STATE_HOME; else process.env.XDG_STATE_HOME = old;
  }
});
