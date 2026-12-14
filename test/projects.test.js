import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { projectIndex, sameProject, tagProjects } from '../src/projects.js';
import { newQuestions } from '../src/desk.js';

const repos = [
  { id: 'r1', path: '/w/crm', displayName: 'CRM IMOBGOO' },
  { id: 'r2', path: '/w/parx', displayName: 'Parx' },
];

test('projectIndex: by repo id first, then by folder, unknown left out', () => {
  const idx = projectIndex(
    [
      { handle: 'term_a', worktreeId: 'r1::/w/crm-wt1', worktreePath: '/w/crm-wt1' },
      { handle: 'term_b', worktreeId: 'zz::/w/parx/sub', worktreePath: '/w/parx/sub' },
      { handle: 'term_c', worktreeId: 'zz::/w/parxy', worktreePath: '/w/parxy' },
      { handle: 'term_d' },
    ],
    repos,
  );
  assert.equal(idx.get('term_a'), 'CRM IMOBGOO');
  assert.equal(idx.get('term_b'), 'Parx');
  assert.equal(idx.has('term_c'), false);
  assert.equal(idx.has('term_d'), false);
});

test('sameProject ignores case and spaces, never matches empty', () => {
  assert.equal(sameProject('crm  imobgoo', 'CRM IMOBGOO'), true);
  assert.equal(sameProject('Parx', 'CRM IMOBGOO'), false);
  assert.equal(sameProject(null, 'x'), false);
});

test('tagProjects: sender terminal gone gives project null', () => {
  const out = tagProjects([{ from: 'term_a' }, { from: 'term_gone' }], new Map([['term_a', 'Parx']]));
  assert.deepEqual(out.map((x) => x.project), ['Parx', null]);
});

test('questions --repo: only that project, and the other project is not marked seen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mo-'));
  const inbox = [
    { id: 'msg_1', type: 'question', from_handle: 'term_a', subject: 'crm?', created_at: '1' },
    { id: 'msg_2', type: 'question', from_handle: 'term_b', subject: 'parx?', created_at: '2' },
  ];
  const terms = [
    { handle: 'term_a', worktreeId: 'r1::/w/crm' },
    { handle: 'term_b', worktreeId: 'r2::/w/parx' },
  ];
  writeFileSync(join(dir, 'inbox.json'), JSON.stringify({ ok: true, result: { messages: inbox } }));
  writeFileSync(join(dir, 'terms.json'), JSON.stringify({ ok: true, result: { terminals: terms } }));
  writeFileSync(join(dir, 'repos.json'), JSON.stringify({ ok: true, result: { repos } }));
  const fake = join(dir, 'orca');
  writeFileSync(fake, `#!/bin/sh
case "$1 $2" in
  "orchestration inbox") cat "${dir}/inbox.json" ;;
  "terminal list") cat "${dir}/terms.json" ;;
  "repo list") cat "${dir}/repos.json" ;;
esac
`);
  chmodSync(fake, 0o755);
  const crm = await newQuestions({ orcaBin: fake, statePath: join(dir, 'crm.json'), repo: 'crm imobgoo' });
  assert.deepEqual(crm.map((q) => [q.id, q.project]), [['msg_1', 'CRM IMOBGOO']]);
  const all = await newQuestions({ orcaBin: fake, statePath: join(dir, 'all.json') });
  assert.deepEqual(all.map((q) => q.project), ['CRM IMOBGOO', 'Parx']);
  assert.deepEqual(await newQuestions({ orcaBin: fake, statePath: join(dir, 'crm.json'), repo: 'CRM IMOBGOO' }), []);
  const parx = await newQuestions({ orcaBin: fake, statePath: join(dir, 'crm.json'), repo: 'Parx' });
  assert.deepEqual(parx.map((q) => q.id), ['msg_2']);
});

test('projectIndex: agents known only by session id get their repo', () => {
  const idx = projectIndex([], repos, [{ orcaSessionId: 's9', repo: 'Parx' }, { orcaSessionId: 's8', worktreeId: 'r1::/w/crm' }]);
  assert.equal(idx.get('orca_session_id:s9'), 'Parx');
  assert.equal(idx.get('orca_session_id:s8'), 'CRM IMOBGOO');
});

test('tagProjects: a closed terminal takes its run project, only when the run agrees', () => {
  const idx = new Map([['term_a', 'Parx'], ['term_b', 'CRM IMOBGOO']]);
  const msgs = [
    { run_id: 'run_1', from_handle: 'term_a' },
    { run_id: 'run_2', from_handle: 'term_a' },
    { run_id: 'run_2', from_handle: 'term_b' },
  ];
  const out = tagProjects([{ from: 'term_gone', run: 'run_1' }, { from: 'term_gone', run: 'run_2' }], idx, msgs);
  assert.deepEqual(out.map((x) => x.project), ['Parx', null]);
});
