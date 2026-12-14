// Which Orca project (repo) a message came from. Orca's messages name only the sender's
// terminal, so: terminal -> its worktree -> the repo that owns that worktree.
import { orca } from './desk.js';

/** Pure: map of sender handle (terminal or orca_session_id:<id>) -> project display name. */
export function projectIndex(terminals = [], repos = [], agents = []) {
  const byId = new Map(repos.map((r) => [r.id, r.displayName ?? r.name ?? null]));
  const byPath = repos
    .filter((r) => r.path)
    .map((r) => [r.path.replace(/\/+$/, ''), r.displayName ?? r.name ?? null])
    .sort((a, b) => b[0].length - a[0].length);
  const idx = new Map();
  for (const t of terminals) {
    if (!t?.handle) continue;
    const repoId = String(t.worktreeId ?? '').split('::')[0];
    let name = byId.get(repoId) ?? null;
    if (!name && t.worktreePath) {
      const hit = byPath.find(([p]) => t.worktreePath === p || t.worktreePath.startsWith(p + '/'));
      name = hit ? hit[1] : null;
    }
    if (name) idx.set(t.handle, name);
  }
  for (const a of agents) {
    const repoId = String(a?.worktreeId ?? '').split('::')[0];
    const name = a?.repo ?? byId.get(repoId) ?? null;
    if (a?.orcaSessionId && name) idx.set(`orca_session_id:${a.orcaSessionId}`, name);
  }
  return idx;
}

/** Pure: same project? Case and extra spaces do not matter. */
export function sameProject(a, b) {
  const n = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return !!a && !!b && n(a) === n(b);
}

/**
 * Pure: add `project` to each item from its sender. When the sender is gone, use the project of
 * the other messages in the same run, if they all agree. Otherwise null.
 */
export function tagProjects(items, idx, messages = []) {
  const byRun = new Map();
  for (const m of messages) {
    const run = m.run_id ?? m.runId;
    const p = idx.get(m.from_handle ?? m.from);
    if (!run || !p) continue;
    if (!byRun.has(run)) byRun.set(run, new Set());
    byRun.get(run).add(p);
  }
  return items.map((it) => {
    let project = idx.get(it.from) ?? null;
    const runs = byRun.get(it.run);
    if (!project && runs?.size === 1) project = [...runs][0];
    return { ...it, project };
  });
}

export async function loadProjectIndex({ orcaBin, environment } = {}) {
  const env = environment ? ['--environment', environment] : [];
  const safe = (args) => orca([...args, '--json', ...env], { orcaBin }).catch(() => null);
  const [t, r, a] = await Promise.all([safe(['terminal', 'list']), safe(['repo', 'list']), safe(['agent', 'list'])]);
  const arr = (x, key) => {
    const v = x?.result?.[key] ?? x?.result ?? [];
    return Array.isArray(v) ? v : [];
  };
  return projectIndex(arr(t, 'terminals'), arr(r, 'repos'), arr(a, 'agents'));
}

/** Tag items with their project and keep only `repo` when given. Never throws: unknown stays null. */
export async function withProjects(items, { orcaBin, environment, repo, messages = [] } = {}) {
  if (!items.length) return items;
  let idx = new Map();
  try {
    idx = await loadProjectIndex({ orcaBin, environment });
  } catch {}
  const tagged = tagProjects(items, idx, messages);
  return repo ? tagged.filter((x) => sameProject(x.project, repo)) : tagged;
}
