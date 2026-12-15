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
