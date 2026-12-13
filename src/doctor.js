// `maus-orca doctor`: is everything maus-orca depends on still there and still shaped the same?
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { orca, stateDir } from './desk.js';
import { extractAgents } from './core.js';

export const HEARTBEAT_MAX_AGE_MS = 60_000;

export function heartbeatPath(dir = stateDir()) {
  return join(dir, 'desk.json');
}

/** Called by the desk on every tick so doctor can tell it is alive. */
export async function writeHeartbeat({ handle, dir = stateDir(), now = Date.now() } = {}) {
  await mkdir(dir, { recursive: true });
  await writeFile(heartbeatPath(dir), JSON.stringify({ handle, pid: process.pid, at: new Date(now).toISOString() }), { mode: 0o600 });
}

/** Pure: the shape `orca orchestration inbox --full --json` must keep for maus-orca to work. */
export function checkInboxShape(out) {
  const msgs = out?.result?.messages;
  if (!Array.isArray(msgs)) return 'no result.messages array';
  for (const m of msgs.slice(0, 20)) {
    for (const k of ['id', 'type', 'subject']) if (!(k in m)) return `a message has no "${k}" field`;
    if (!('thread_id' in m)) return 'messages have no "thread_id" field (needed to know what was answered)';
  }
  return null;
}

/** Pure: is the desk's last heartbeat recent? */
export function checkHeartbeat(hb, now = Date.now()) {
  if (!hb) return 'the desk never ran here (start `maus-orca desk` in an Orca terminal)';
  const age = now - Date.parse(hb.at);
  if (!(age >= 0) || age > HEARTBEAT_MAX_AGE_MS) return `the desk last answered ${Math.round(age / 1000)}s ago; is its Orca terminal still open?`;
  return null;
}

export async function runDoctor({ orcaBin, environment, dir = stateDir(), now = Date.now() } = {}) {
  const env = environment ? ['--environment', environment] : [];
  const results = [];
  const add = (check, problem, detail) => results.push({ type: 'check', check, ok: !problem, ...(problem ? { problem } : {}), ...(detail ? { detail } : {}) });

  const major = Number(process.versions.node.split('.')[0]);
  add('node', major >= 20 ? null : `Node ${process.versions.node}; 20 or newer is needed`, process.versions.node);

  try {
    const agents = extractAgents(await orca(['agent', 'list', '--json', ...env], { orcaBin }));
    add('orca agents', null, `${agents.length} agents`);
  } catch (e) {
    add('orca agents', e.message);
  }

  try {
    const out = await orca(['orchestration', 'inbox', '--limit', '20', '--full', '--json', ...env], { orcaBin });
    add('orca inbox', checkInboxShape(out), `${out?.result?.messages?.length ?? 0} recent messages`);
  } catch (e) {
    add('orca inbox', e.message);
  }

  let hb = null;
  try { hb = JSON.parse(await readFile(heartbeatPath(dir), 'utf8')); } catch {}
  add('desk', checkHeartbeat(hb, now), hb?.handle);

  let failed = [];
  try { failed = (await readdir(join(dir, 'answers', 'failed'))).filter((f) => f.endsWith('.json')); } catch {}
  add('answers', failed.length ? `${failed.length} answer(s) could not be delivered; see ${join(dir, 'answers', 'failed')}` : null);
  let outFailed = [];
  try { outFailed = (await readdir(join(dir, 'outbox', 'failed'))).filter((f) => f.endsWith('.json')); } catch {}
  add('messages', outFailed.length ? `${outFailed.length} message(s) could not be sent; see ${join(dir, 'outbox', 'failed')}` : null);

  return results;
}
