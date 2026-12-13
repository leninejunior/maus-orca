// `maus-orca init`: teach a project's agents to ask the owner through Orca.
import { readFile, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const START = '<!-- maus-orca:start -->';
export const END = '<!-- maus-orca:end -->';
const SNIPPET = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'AGENTS-snippet.md');

/** The snippet without its "paste this" title line. */
export async function snippetText(path = SNIPPET) {
  const raw = await readFile(path, 'utf8');
  return raw.replace(/^# .*\n+/, '').trim();
}

/** Pure: add the block to a file's text, or replace the one already there. */
export function upsertBlock(text, snippet) {
  const block = `${START}\n${snippet}\n${END}`;
  const s = text.indexOf(START);
  const e = text.indexOf(END);
  if (s !== -1 && e > s) return text.slice(0, s) + block + text.slice(e + END.length);
  const sep = text === '' ? '' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
  return text + sep + block + '\n';
}

const exists = (p) => access(p).then(() => true, () => false);

/** AGENTS.md by default; CLAUDE.md when it is the only one; both when both exist. */
export async function initProject({ dir = process.cwd(), files } = {}) {
  let targets = files;
  if (!targets || targets.length === 0) {
    const found = [];
    for (const f of ['AGENTS.md', 'CLAUDE.md']) if (await exists(join(dir, f))) found.push(f);
    targets = found.length ? found : ['AGENTS.md'];
  }
  const snippet = await snippetText();
  const out = [];
  for (const f of targets) {
    const p = join(dir, f);
    const before = (await exists(p)) ? await readFile(p, 'utf8') : '';
    const after = upsertBlock(before, snippet);
    if (after !== before) await writeFile(p, after);
    out.push({ type: 'init', file: p, changed: after !== before, created: before === '' });
  }
  return out;
}
