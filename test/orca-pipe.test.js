import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { orca } from '../src/desk.js';

test('orca: a command that exits before reading its input fails cleanly instead of crashing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mo-'));
  const fake = join(dir, 'orca');
  writeFileSync(fake, '#!/bin/sh\necho "no terminal" >&2\nexit 1\n');
  chmodSync(fake, 0o755);
  await assert.rejects(orca(['orchestration', 'send'], { orcaBin: fake, input: 'x'.repeat(4 * 1024 * 1024) }), /no terminal/);
});
