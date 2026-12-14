import { execFile } from 'node:child_process';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { diff, extractAgents, filterEvents } from './core.js';
import { sameProject } from './projects.js';
import { stateDir } from './desk.js';

export function defaultStatePath(environment) {
  return join(stateDir(), `${environment || 'local'}.json`);
}

export function listAgents({ orcaBin = process.env.ORCA_BIN || 'orca', environment = null, timeoutMs = 30000 } = {}) {
  const args = ['agent', 'list', '--json'];
  if (environment) args.push('--environment', environment);
  return new Promise((resolve, reject) => {
    execFile(orcaBin, args, { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`${orcaBin} ${args.join(' ')} failed: ${(stderr || err.message).trim()}`));
      try {
        resolve(extractAgents(JSON.parse(stdout)));
      } catch (e) {
        reject(new Error(`could not read agent list: ${e.message}`));
      }
    });
  });
}

async function readState(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

async function writeState(path, snapshot) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(snapshot), { mode: 0o600 });
  await rename(tmp, path); // atomic: a crash never leaves half a file
}

/** One check: read the last snapshot, list agents, save the new snapshot, return filtered events. */
export async function checkOnce({ statePath, environment, types, ignore, orcaBin, repo } = {}) {
  const path = statePath || defaultStatePath(environment);
  const previous = await readState(path);
  const agents = await listAgents({ orcaBin, environment });
  const { events, snapshot } = diff(previous, agents);
  await writeState(path, snapshot);
  let out = filterEvents(events, { types, ignore });
  if (repo) out = out.filter((e) => sameProject(e.repo, repo));
  return { baseline: previous === null, events: out, agents: agents.length };
}
