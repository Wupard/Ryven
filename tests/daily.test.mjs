import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());

const load = file => vite.ssrLoadModule('/components/fitness/' + file + '.ts');
const { remainingSeconds, observeStartup } = await load('lifecycle');

test('session initialization times out, recovers, signs out and ignores late callbacks', async () => {
  const states = [];
  let emit;
  const stop = observeStartup(next => { emit = next; return () => states.push('stop'); },
    user => states.push(user), () => states.push('error'), 2);
  await new Promise(resolve => setTimeout(resolve, 10));
  emit('account'); emit(null); stop(); emit('old');
  assert.deepEqual(states, ['error', 'account', null, 'stop']);
});

test('rest on resume uses the current deadline and never goes negative', () => {
  assert.equal(remainingSeconds(5000, 1500), 4);
  assert.equal(remainingSeconds(7000, 5000), 2);
  for (const end of [undefined, NaN, Infinity, 5000, 4000]) assert.equal(remainingSeconds(end, 5000), 0);
});

const { scrollTracker } = await load('useAutoHideNavigation');
test('dock thresholds, direction reversal, nested scrolling, reset and preference', () => {
  const move = scrollTracker();
  assert.equal(move(22, 100), false);
  assert.equal(move(80, 100, true, true), false);
  assert.equal(move(24, 100), true);
  assert.equal(move(15, 100), true);
  assert.equal(move(8, 100), false);
  assert.equal(move(50, 100), true);
  assert.equal(move(80, 100, false), false);
  assert.equal(move(100, 0), false);
  assert.equal(move(99, 100), true);
  assert.equal(scrollTracker(99)(99, 100), false);
  assert.equal(move(-5, 100), false);
});
