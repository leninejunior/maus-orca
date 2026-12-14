// End to end: run the real CLI against a fake `orca` that prints a fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'maus-orca.js');

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'maus-orca-'));
  const fixture = join(dir, 'agents.json');
  const fake = join(dir, 'orca');
  writeFileSync(fake, `#!/bin/sh\ncat "${fixture}"\n`);
  chmodSync(fake, 0o755);
  const set = (agents) => writeFileSync(fixture, JSON.stringify({ result: { agents } }));
  const run = (...args) =>
    execFileSync(process.execPath, [bin, 'once', '--state', join(dir, 'state.json'), ...args], {
      env: { ...process.env, ORCA_BIN: fake },
      encoding: 'utf8',
    });
  return { dir, set, run };
}

test('once: baseline, then one line per change, then silence', () => {
  const { dir, set, run } = setup();
  set([{ orcaSessionId: 's1', state: 'working', title: 'worker' }]);
  assert.equal(run(), '');
  assert.ok(existsSync(join(dir, 'state.json')));

  set([{ orcaSessionId: 's1', state: 'done', title: 'worker' }]);
  const lines = run().trim().split('\n');
  assert.equal(lines.length, 1);
  const ev = JSON.parse(lines[0]);
  assert.equal(ev.type, 'done');
  assert.equal(ev.from, 'working');

  assert.equal(run(), '');
});

test('once: a failing orca exits 1 and keeps state untouched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'maus-orca-'));
  const fake = join(dir, 'orca');
  writeFileSync(fake, '#!/bin/sh\necho boom >&2\nexit 3\n');
  chmodSync(fake, 0o755);
  assert.throws(
    () => execFileSync(process.execPath, [bin, 'once', '--state', join(dir, 's.json')], {
      env: { ...process.env, ORCA_BIN: fake }, stdio: 'pipe',
    }),
    (e) => e.status === 1 && /boom/.test(String(e.stderr)),
  );
  assert.equal(existsSync(join(dir, 's.json')), false);
});

test('bad usage exits 2', () => {
  assert.throws(
    () => execFileSync(process.execPath, [bin, 'nope'], { stdio: 'pipe' }),
    (e) => e.status === 2,
  );
});

test('once --repo: only changes in that project', () => {
  const { set, run } = setup();
  set([
    { orcaSessionId: 's1', state: 'working', title: 'a', repo: 'CRM IMOBGOO' },
    { orcaSessionId: 's2', state: 'working', title: 'b', repo: 'Parx' },
  ]);
  run('--repo', 'crm imobgoo');
  set([
    { orcaSessionId: 's1', state: 'done', title: 'a', repo: 'CRM IMOBGOO' },
    { orcaSessionId: 's2', state: 'done', title: 'b', repo: 'Parx' },
  ]);
  const lines = run('--repo', 'crm imobgoo').trim().split('\n');
  assert.deepEqual(lines.map((l) => JSON.parse(l).title), ['a']);
});
