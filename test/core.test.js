import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diff, extractAgents, filterEvents, agentKey } from '../src/core.js';

const a = (id, state, extra = {}) => ({ orcaSessionId: id, state, agent: 'claude', title: `t-${id}`, ...extra });

test('first run is only a baseline', () => {
  const { events, snapshot } = diff(null, [a('1', 'working'), a('2', 'done')]);
  assert.deepEqual(events, []);
  assert.equal(Object.keys(snapshot).length, 2);
});

test('state change emits the new state with from', () => {
  const { snapshot } = diff(null, [a('1', 'working')]);
  const { events } = diff(snapshot, [a('1', 'done')]);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'done');
  assert.equal(events[0].from, 'working');
  assert.equal(events[0].title, 't-1');
});

test('no change emits nothing', () => {
  const { snapshot } = diff(null, [a('1', 'working')]);
  assert.deepEqual(diff(snapshot, [a('1', 'working', { updatedAt: 99 })]).events, []);
});

test('new agent: started when working, its state otherwise', () => {
  const { snapshot } = diff(null, []);
  const { events } = diff(snapshot, [a('1', 'working'), a('2', 'blocked')]);
  assert.deepEqual(events.map((e) => e.type).sort(), ['blocked', 'started']);
});

test('disappeared agent emits gone', () => {
  const { snapshot } = diff(null, [a('1', 'working')]);
  const { events } = diff(snapshot, []);
  assert.equal(events[0].type, 'gone');
  assert.equal(events[0].from, 'working');
});

test('agent without session id falls back to pane, or is skipped', () => {
  assert.equal(agentKey({ paneKey: 'p1' }), 'pane:p1');
  assert.equal(agentKey({}), null);
  const { snapshot } = diff(null, [{ state: 'working' }]);
  assert.deepEqual(snapshot, {});
});

test('extractAgents accepts wrapped and bare shapes', () => {
  assert.equal(extractAgents({ result: { agents: [1] } }).length, 1);
  assert.equal(extractAgents({ agents: [1, 2] }).length, 2);
  assert.equal(extractAgents([1]).length, 1);
  assert.throws(() => extractAgents({ result: {} }));
});

test('filter keeps default types and drops ignored titles', () => {
  const evs = [
    { type: 'started', title: 'x' },
    { type: 'done', title: 'worker-1' },
    { type: 'blocked', title: 'Coordinator' },
  ];
  assert.deepEqual(filterEvents(evs).map((e) => e.type), ['done', 'blocked']);
  assert.deepEqual(filterEvents(evs, { ignore: '^coord' }).map((e) => e.type), ['done']);
  assert.deepEqual(filterEvents(evs, { types: ['started'] }).map((e) => e.type), ['started']);
});
