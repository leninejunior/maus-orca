// Pure logic: compare two snapshots of Orca agents and report what changed.
// No I/O here, so it is easy to test.

export const STATES = ['working', 'blocked', 'waiting', 'done'];

// States that usually mean "a person or a coordinator should look now".
export const DEFAULT_NOTIFY = ['done', 'blocked', 'waiting', 'gone'];

/** Stable key for one agent. Terminal agents get a new session id after /clear,
 *  so fall back to the pane when there is no session id yet. */
export function agentKey(a) {
  return a.orcaSessionId || (a.paneKey ? `pane:${a.paneKey}` : null);
}

/** Reduce the CLI's agent record to the fields we keep between runs. */
export function slim(a) {
  return {
    key: agentKey(a),
    state: a.state ?? null,
    agent: a.agent ?? null,
    title: a.title ?? null,
    workspace: a.workspace ?? null,
    repo: a.repo ?? null,
    hostId: a.hostId ?? null,
    updatedAt: a.updatedAt ?? null,
  };
}

/** Turn `orca agent list --json` output (wrapped or not) into an array. */
export function extractAgents(parsed) {
  const body = parsed && typeof parsed === 'object' && 'result' in parsed ? parsed.result : parsed;
  const list = Array.isArray(body) ? body : body?.agents;
  if (!Array.isArray(list)) throw new Error('unexpected `orca agent list --json` shape: no agents array');
  return list;
}

/**
 * Compare the previous snapshot (map key -> slim agent, or null on first run)
 * with the current list of agents.
 * Returns { events, snapshot }.
 * - First run (previous === null): no events, only a baseline.
 * - An agent that changes state emits { type: <new state>, from, ... }.
 * - A new agent emits { type: 'started' } when working, or its state otherwise.
 * - An agent that disappears emits { type: 'gone', from }.
 */
export function diff(previous, agents, { now = Date.now() } = {}) {
  const snapshot = {};
  for (const a of agents) {
    const s = slim(a);
    if (!s.key) continue; // not reported to Orca yet
    snapshot[s.key] = s;
  }
  if (previous === null || previous === undefined) return { events: [], snapshot };

  const events = [];
  for (const [key, cur] of Object.entries(snapshot)) {
    const prev = previous[key];
    if (!prev) {
      events.push(event(cur.state === 'working' ? 'started' : cur.state, null, cur, now));
    } else if (prev.state !== cur.state) {
      events.push(event(cur.state, prev.state, cur, now));
    }
  }
  for (const [key, prev] of Object.entries(previous)) {
    if (!snapshot[key]) events.push(event('gone', prev.state, prev, now));
  }
  return { events, snapshot };
}

function event(type, from, a, now) {
  return { type, from, at: new Date(now).toISOString(), ...a };
}

/** Keep only events whose type is in `types` and whose title does not match `ignore`. */
export function filterEvents(events, { types = DEFAULT_NOTIFY, ignore = null } = {}) {
  const re = ignore ? new RegExp(ignore, 'i') : null;
  return events.filter((e) => types.includes(e.type) && !(re && re.test(e.title ?? '')));
}
