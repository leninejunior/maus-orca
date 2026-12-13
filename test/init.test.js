import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { upsertBlock, START, END } from '../src/init.js';

const bin = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'maus-orca.js');

test('upsertBlock appends once and replaces in place after', () => {
  const a = upsertBlock('# Rules\nbe nice\n', 'v1');
  assert.equal(a, `# Rules\nbe nice\n\n${START}\nv1\n${END}\n`);
  assert.equal(upsertBlock(a, 'v1'), a);
  const b = upsertBlock(a + 'tail\n', 'v2');
  assert.equal(b, `# Rules\nbe nice\n\n${START}\nv2\n${END}\ntail\n`);
});

test('init writes AGENTS.md, keeps what was there, and is idempotent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'maus-orca-init-'));
  writeFileSync(join(dir, 'CLAUDE.md'), '# Mine\nkeep me\n');
  const first = execFileSync(process.execPath, [bin, 'init', dir], { encoding: 'utf8' });
  assert.match(first, /"changed":true/);
  const text = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
  assert.ok(text.startsWith('# Mine\nkeep me\n'));
  assert.ok(text.includes('[owner]') && text.includes(START) && text.includes(END));
  assert.ok(!text.includes('Paste this'));
  assert.ok(!existsSync(join(dir, 'AGENTS.md')));
  const second = execFileSync(process.execPath, [bin, 'init', dir], { encoding: 'utf8' });
  assert.match(second, /"changed":false/);
  assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), text);
});

test('init creates AGENTS.md in an empty project', () => {
  const dir = mkdtempSync(join(tmpdir(), 'maus-orca-init-'));
  execFileSync(process.execPath, [bin, 'init', dir], { encoding: 'utf8' });
  assert.ok(readFileSync(join(dir, 'AGENTS.md'), 'utf8').startsWith(START));
});
