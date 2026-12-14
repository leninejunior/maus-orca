// The owner talking first: messages to agents, runs and Orca bots, and what comes back.
import { readdir, mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { orca, stateDir, listInbox, readJson, writeJson, slug } from './desk.js';
import { withProjects } from './projects.js';

const ADDRESS_RE = /^(run:|dispatch:|bot:|term_|orca_session_id:|@)[^\s]+$/;
export const SEND_TYPES = ['status', 'handoff', 'question', 'escalation', 'decision_gate'];

export function isAddress(to) {
  return typeof to === 'string' && ADDRESS_RE.test(to);
}

/** Pure: the orca arguments for one queued message. */
export function sendArgs(m) {
  const type = m.type || (m.to.startsWith('bot:') ? 'handoff' : 'status');
  const args = ['orchestration', 'send', '--to', m.to, '--subject', m.subject, '--type', type, '--body-file', '-', '--json'];
  if (m.priority) args.push('--priority', m.priority);
  if (m.threadId) args.push('--thread-id', m.threadId);
  return args;
}

/** Leave a message for the desk to send. Works from anywhere on this computer. */
export async function queueMessage({ to, body, subject, type, priority, threadId }, { dir } = {}) {
  if (!isAddress(to)) throw new Error(`not an Orca address: ${to} (use run:<id>, dispatch:<id>, bot:<name>, term_<handle> or @group)`);
  if (!body || !String(body).trim()) throw new Error('empty message');
  if (type && !SEND_TYPES.includes(type)) throw new Error(`type must be one of ${SEND_TYPES.join(', ')}`);
  if (priority && !['normal', 'high', 'urgent'].includes(priority)) throw new Error('priority must be normal, high or urgent');
  const text = String(body);
  const local = `out_${Date.now()}_${randomBytes(3).toString('hex')}`;
  const d = dir || join(stateDir(), 'outbox');
  const rec = { local, to, subject: subject || `[from owner] ${text.split('\n')[0].slice(0, 70)}`, body: text, type, priority, threadId, at: new Date().toISOString() };
  await writeJson(join(d, `${local}.json`), rec);
  return { local, file: join(d, `${local}.json`) };
}

/** Desk side: send everything queued. Must run inside an Orca terminal. */
export async function deliverMessages({ orcaBin, dir } = {}) {
  const d = dir || join(stateDir(), 'outbox');
  let files = [];
  try {
    files = (await readdir(d)).filter((f) => f.endsWith('.json'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const results = [];
  for (const f of files.sort()) {
    const path = join(d, f);
    const m = await readJson(path, null);
    if (!m || !isAddress(m.to)) continue;
    try {
      const out = await orca(sendArgs(m), { orcaBin, input: m.body });
      const id = out?.result?.messageId ?? null;
      await writeJson(join(d, 'sent', f), { ...m, id, sentAt: new Date().toISOString() });
      await unlink(path);
      results.push({ type: 'sent', local: m.local, id, to: m.to });
    } catch (e) {
      await mkdir(join(d, 'failed'), { recursive: true });
      await writeJson(join(d, 'failed', f), { ...m, error: e.message });
      await unlink(path);
      results.push({ type: 'send_failed', local: m.local, to: m.to, error: e.message });
    }
  }
  return results;
}

/** Pure: messages that answer something the owner sent and were not shown yet. */
export function pickReplies(messages, sentIds, seen = []) {
  const mine = new Set(sentIds);
  const old = new Set(seen);
  return messages
    .filter((m) => {
      const t = m.thread_id ?? m.threadId;
      return t && mine.has(t) && !mine.has(m.id) && !old.has(m.id);
    })
    .map((m) => ({ type: 'reply', id: m.id, to: m.thread_id ?? m.threadId, from: m.from_handle ?? m.from ?? null, run: m.run_id ?? m.runId ?? null, kind: m.type, subject: m.subject ?? '', body: m.body ?? '', at: m.created_at ?? m.createdAt ?? null }))
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/** New replies to the owner's messages since the last call. */
export async function newReplies({ orcaBin, environment, statePath, dir, all = false, repo } = {}) {
  const d = dir || join(stateDir(), 'outbox', 'sent');
  let sentIds = [];
  try {
    for (const f of (await readdir(d)).filter((x) => x.endsWith('.json'))) {
      const r = await readJson(join(d, f), null);
      if (r?.id) sentIds.push(r.id);
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  if (!sentIds.length) return [];
  const path = statePath || join(stateDir(), `replies-${environment || 'local'}${repo ? '-' + slug(repo) : ''}.json`);
  const state = await readJson(path, { seen: [] });
  const messages = await listInbox({ orcaBin, environment });
  const found = await withProjects(pickReplies(messages, sentIds, all ? [] : state.seen), { orcaBin, environment, repo, messages });
  const live = new Set(messages.map((m) => m.id));
  await writeJson(path, { seen: [...new Set([...state.seen.filter((id) => live.has(id)), ...found.map((r) => r.id)])] });
  return found;
}
