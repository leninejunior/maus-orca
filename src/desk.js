// The owner's desk: questions agents ask through Orca, and the answers going back.
import { execFile } from 'node:child_process';
import { readFile, writeFile, mkdir, rename, readdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { existsSync, renameSync } from 'node:fs';

export const QUESTION_TYPES = ['question', 'decision_gate', 'escalation'];
const ID_RE = /^msg_[A-Za-z0-9]+$/;

export function stateDir() {
  const base = process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state');
  const dir = join(base, 'maus-orca');
  const legacy = join(base, 'orca-watch'); // name before 0.3.0
  if (!existsSync(dir) && existsSync(legacy)) {
    try { renameSync(legacy, dir); } catch { return legacy; }
  }
  return dir;
}

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
}

export function isMessageId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

/** Pure: questions still waiting for someone (no message replies to them) and not seen before. */
export function pendingQuestions(messages, seen = [], kinds = QUESTION_TYPES, subject = null) {
  const re = subject ? new RegExp(subject, 'i') : null;
  const list = Array.isArray(messages) ? messages : [];
  const answered = new Set(list.map((m) => m.thread_id ?? m.threadId).filter(Boolean));
  const seenSet = new Set(seen);
  return list
    .filter((m) => kinds.includes(m.type) && (!re || re.test(m.subject ?? '')) && !answered.has(m.id) && !seenSet.has(m.id))
    .map((m) => ({
      type: 'question',
      id: m.id,
      kind: m.type,
      run: m.run_id ?? m.runId ?? null,
      from: m.from_handle ?? m.from ?? null,
      to: m.to_handle ?? m.to ?? null,
      subject: m.subject ?? '',
      body: m.body ?? '',
      priority: m.priority ?? 'normal',
      at: m.created_at ?? m.createdAt ?? null,
    }))
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

export function orca(args, { orcaBin = process.env.ORCA_BIN || 'orca', input, timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const p = execFile(orcaBin, args, { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`${orcaBin} ${args.slice(0, 3).join(' ')} failed: ${(stderr || err.message).trim()}`));
      try {
        const out = JSON.parse(stdout);
        if (out && out.ok === false) return reject(new Error(out.error?.message || 'orca refused'));
        resolve(out);
      } catch (e) {
        reject(new Error(`could not read orca output: ${e.message}`));
      }
    });
    // orca may exit before reading its input; the exit error above is what counts, not EPIPE
    p.stdin.on('error', () => {});
    if (input !== undefined) p.stdin.end(input);
  });
}

export async function listInbox({ orcaBin, environment, limit = 200 } = {}) {
  const args = ['orchestration', 'inbox', '--limit', String(limit), '--full', '--json'];
  if (environment) args.push('--environment', environment);
  const out = await orca(args, { orcaBin });
  return out?.result?.messages ?? [];
}

export async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}

export async function writeJson(path, data) {
  await mkdir(join(path, '..'), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(data), { mode: 0o600 });
  await rename(tmp, path);
}

/** New questions since the last call (all pending ones with all=true). Remembers what it showed. */
export async function newQuestions({ orcaBin, environment, statePath, all = false, kinds, subject, repo } = {}) {
  const { withProjects } = await import('./projects.js');
  const path = statePath || join(stateDir(), `questions-${environment || 'local'}${repo ? '-' + slug(repo) : ''}.json`);
  const state = await readJson(path, { seen: [] });
  const messages = await listInbox({ orcaBin, environment });
  const found = await withProjects(pendingQuestions(messages, all ? [] : state.seen, kinds?.length ? kinds : QUESTION_TYPES, subject), { orcaBin, environment, repo, messages });
  const live = new Set(messages.map((m) => m.id));
  // keep the seen list short: forget ids that left the inbox window
  const seen = [...new Set([...state.seen.filter((id) => live.has(id)), ...found.map((q) => q.id)])];
  await writeJson(path, { seen });
  return found;
}

/** Leave an answer for the desk to deliver. Works from anywhere on this computer. */
export async function queueAnswer(id, body, { dir } = {}) {
  if (!isMessageId(id)) throw new Error(`not an Orca message id: ${id}`);
  if (!body || !String(body).trim()) throw new Error('empty answer');
  const d = dir || join(stateDir(), 'answers');
  await writeJson(join(d, `${id}.json`), { id, body: String(body), at: new Date().toISOString() });
  return join(d, `${id}.json`);
}

/** Desk side: reply to every queued answer. Must run inside an Orca terminal. */
export async function deliverAnswers({ orcaBin, dir } = {}) {
  const d = dir || join(stateDir(), 'answers');
  let files = [];
  try {
    files = (await readdir(d)).filter((f) => f.endsWith('.json'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  const results = [];
  for (const f of files) {
    const path = join(d, f);
    const a = await readJson(path, null);
    if (!a || !isMessageId(a.id)) continue;
    try {
      const out = await orca(['orchestration', 'reply', '--id', a.id, '--body-file', '-', '--json'], { orcaBin, input: a.body });
      await mkdir(join(d, 'sent'), { recursive: true });
      await rename(path, join(d, 'sent', f));
      results.push({ type: 'answered', id: a.id, replyId: out?.result?.messageId ?? null });
    } catch (e) {
      await mkdir(join(d, 'failed'), { recursive: true });
      await writeJson(join(d, 'failed', f), { ...a, error: e.message });
      await unlink(path);
      results.push({ type: 'answer_failed', id: a.id, error: e.message });
    }
  }
  return results;
}

