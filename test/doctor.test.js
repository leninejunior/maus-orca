import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkInboxShape, checkHeartbeat, writeHeartbeat } from '../src/doctor.js';

const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'maus-orca.js');

test('inbox shape: accepts what maus-orca reads, names what is missing', () => {
  assert.equal(checkInboxShape({ ok: true, result: { messages: [] } }), null);
  assert.equal(checkInboxShape({ result: { messages: [{ id: 'msg_1', type: 'question', subject: 's', thread_id: null }] } }), null);
  assert.match(checkInboxShape({ result: { items: [] } }), /result.messages/);
  assert.match(checkInboxShape({ result: { messages: [{ id: 'msg_1', type: 'question', subject: 's' }] } }), /thread_id/);
});

test('heartbeat: fresh is fine, old or missing is a problem', () => {
  const now = Date.parse('2026-12-13T21:00:00Z');
  assert.equal(checkHeartbeat({ at: '2026-12-13T20:59:50Z' }, now), null);
  assert.match(checkHeartbeat({ at: '2026-12-13T20:50:00Z' }, now), /600s ago/);
  assert.match(checkHeartbeat(null, now), /never ran/);
});

function fake(dir, inbox) {
  const f = join(dir, 'orca');
  writeFileSync(join(dir, 'inbox.json'), JSON.stringify(inbox));
  writeFileSync(f, `#!/bin/sh
case "$1 $2" in
  "agent list") echo '{"ok":true,"result":{"agents":[{"title":"a"}]}}' ;;
  "orchestration inbox") cat "${dir}/inbox.json" ;;
esac
`);
  chmodSync(f, 0o755);
  return f;
}

function doctor(env) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [bin, 'doctor'], { env, encoding: 'utf8' }) };
  } catch (e) {
    return { code: e.status, out: e.stdout };
  }
}

test('doctor CLI: exit 0 when all is well, 1 with the problem named otherwise', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'maus-orca-doc-'));
  const orca = fake(dir, { ok: true, result: { messages: [] } });
  const env = { ...process.env, ORCA_BIN: orca, XDG_STATE_HOME: dir };

  let r = doctor(env);
  assert.equal(r.code, 1);
  assert.match(r.out, /"check":"desk","ok":false/);

  await writeHeartbeat({ handle: 'term_x', dir: join(dir, 'maus-orca') });
  r = doctor(env);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /"check":"orca agents","ok":true,"detail":"1 agents"/);

  mkdirSync(join(dir, 'maus-orca', 'answers', 'failed'), { recursive: true });
  writeFileSync(join(dir, 'maus-orca', 'answers', 'failed', 'msg_1.json'), '{}');
  r = doctor(env);
  assert.equal(r.code, 1);
  assert.match(r.out, /1 answer\(s\) could not be delivered/);

  fake(dir, { ok: true, result: { list: [] } });
  writeFileSync(join(dir, 'maus-orca', 'answers', 'failed', 'msg_1.json'), '{}');
  r = doctor(env);
  assert.match(r.out, /"check":"orca inbox","ok":false,"problem":"no result.messages array"/);
});
