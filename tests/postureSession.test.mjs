import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { act, createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false } });
const load = file => vite.ssrLoadModule('/components/fitness/' + file);
const { GuidedPosture } = await load('GuidedPosture.tsx');
const { usePostureSync } = await load('postureSync.ts');
const { templates } = await load('postureModel.ts');
const { window } = new JSDOM('<main></main>', { url: 'https://localhost' });
const { document, localStorage } = window;
Object.assign(globalThis, { window, document, localStorage, IS_REACT_ACT_ENVIRONMENT: true });
let plays = 0;
const assets = [];
globalThis.fetch = async url => {
  assets.push(url);
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
};
globalThis.AudioContext = class {
  state = 'running';
  destination = {};
  async resume() {}
  async decodeAudioData() { return {}; }
  createBufferSource() { return { connect() {}, start() { plays++; } }; }
};
after(async () => { window.close(); await vite.close(); });

const date = '2026-07-01';
const scope = 'test';
const period = 'morning';
const container = document.querySelector('main');
const primary = () => container.querySelector('.primary');
const text = () => container.textContent;
const renderSession = async (t, steps) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 6, 1, 3).getTime() });
  localStorage.clear();
  plays = 0;
  let account = { postureProgram: { version: 2, since: date } };
  let remote = account;
  let store;
  function Session() {
    store = usePostureSync({ account, status: 'ready', async updateAccount(change) {
      remote = { ...remote, ...change(remote) };
      return true; // transaction completes before the account listener runs
    } }, scope, date);
    return createElement(GuidedPosture, { store, scope, date, period, steps, exit() {} });
  }
  const root = createRoot(container);
  t.after(async () => { await act(() => root.unmount()); });
  let key = 0;
  const render = () => act(async () => root.render(createElement(StrictMode, null, createElement(Session, { key }))));
  await render();
  return {
    tick: ms => t.mock.timers.tick(ms),
    async press(times = 1) {
      t.mock.timers.tick(500);
      await act(async () => { for (let i = 0; i < times; i++) primary().click(); });
    },
    render,
    remount() { key++; return render(); },
    sync() { account = remote; return render(); },
    account: () => store.account,
    rest: () => store.rest,
    records: () => JSON.parse(localStorage.getItem(scope + ':posture-queue') || '[]'),
  };
};

test('rapid completion, delayed snapshot, skip between sets and exercises, full summary and one sound per set', async t => {
  const s = await renderSession(t, templates.morning.slice(0, 2));
  await s.press(5);
  assert.match(text(), /Dinlenmeyi Atla/);
  assert.equal(s.records().length, 1);
  assert.equal(plays, 1);
  assert.deepEqual(assets, ['/fitness/ryven-rest.wav']);
  await s.render();
  await s.remount();
  assert.match(text(), /Set 2\/2/);
  await s.sync();
  assert.equal(s.records().length, 0);
  await s.press(4);
  assert.equal(s.rest(), undefined);
  assert.match(text(), /Set 2\/2/);
  await s.press();
  assert.match(text(), /Sıradaki · Supine Chin Tuck/);
  assert.match(text(), /2\/13 set/);
  await s.press(3);
  assert.match(text(), /Set 1\/2/);
  assert.equal(plays, 2);
  await s.press();
  await s.press();
  await s.press(4);
  assert.match(text(), /rutini tamamlandı/);
  assert.equal(plays, 4);
  assert.equal(s.rest(), undefined);
  assert.equal(localStorage.getItem(scope + ':posture:' + date + ':' + period), null);
});

test('foreground reconciliation, simultaneous expiry and skip, stale callbacks and cold restore', async t => {
  const s = await renderSession(t, templates.morning.slice(0, 2));
  await s.press();
  s.tick(60000);
  await act(async () => {
    document.dispatchEvent(new window.Event('visibilitychange'));
    primary().click();
    window.dispatchEvent(new window.Event('pageshow'));
  });
  await act(async () => primary().click());
  assert.match(text(), /Set 2\/2/);
  assert.equal(plays, 1);
  await s.press();
  s.tick(65000);
  await act(async () => window.dispatchEvent(new window.Event('pageshow')));
  assert.match(text(), /Supine Chin Tuck/);
  assert.doesNotMatch(text(), /Dinlenme/);
  await s.press();
  s.tick(61000);
  await s.remount();
  assert.match(text(), /Set 2\/2/);
  assert.doesNotMatch(text(), /Dinlenme/);
  assert.equal(plays, 3);
});

test('natural timed set cue survives rerender and confirmation without duplicate audio', async t => {
  const s = await renderSession(t, [templates.morning.at(-1)]);
  await act(async () => container.querySelector('.routine-toggle').click());
  s.tick(30000);
  await act(async () => document.dispatchEvent(new window.Event('visibilitychange')));
  assert.equal(plays, 1);
  await s.remount();
  await s.press();
  assert.equal(plays, 1);
  s.tick(60000);
  await act(async () => document.dispatchEvent(new window.Event('visibilitychange')));
  assert.match(text(), /Set 2\/2/);
  assert.doesNotMatch(text(), /Dinlenme/);
});

test('complete the unmodified morning program including both sides and timed sets', async t => {
  const s = await renderSession(t, templates.morning);
  let total = 0;
  for (const exercise of templates.morning) {
    for (let set = 1; set <= exercise.sets; set++) {
      assert.equal(container.querySelector('h2').textContent, exercise.name);
      if (exercise.sides) {
        await s.press();
        assert.equal(plays, total);
      }
      if (exercise.seconds) {
        await act(async () => container.querySelector('.routine-toggle').click());
        s.tick(exercise.seconds * 1000);
        await act(async () => window.dispatchEvent(new window.Event('pageshow')));
      }
      await s.press();
      assert.equal(plays, ++total);
      await s.sync();
      if (total < 13) {
        assert.match(text(), /Dinlenmeyi Atla/);
        await s.press();
      }
    }
  }
  assert.match(text(), /7 \/ 7 hareket/);
  assert.equal(plays, 13);
});

for (const target of [date, '2026-06-30']) {
  test('save guided routine, sync and restore under ' + target, async t=>{
    const s = await renderSession(t, templates.morning.slice(0,1));
    await s.press();
    await s.sync();
    await s.press();
    await s.press();
    assert.match(text(), /Postür Tamamlandı/);
    const input = container.querySelector('input[type=date]');
    assert.equal(input.max,date);
    assert.equal(input.value,date);
    if (target !== date) await act(async()=>{
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,target);
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.equal(input.value,target);
    if (target !== date) assert.match(text(), /2026-06-30/);
    await s.press();
    await s.sync();
    await s.remount();
    const days=s.account().fitness.days;
    assert.ok(days[target].postureSessions.morning.completedAt < days[target].postureSessions.morning.createdAt);
    if (target!==date) assert.deepEqual(days[date].postureRoutines.morning,[]);
    assert.deepEqual(days[target].postureRoutines.morning,[20]);
  });
}

test('resume a partly recorded set before the current time slot and skip completed routines', async () => {
  const { nextRoutine, postureProgress, estimate } = await load('postureModel.ts');
  const day = { postureSessions: { morning: { steps: templates.morning }, evening: { steps: templates.evening } },
    postureSets: { evening: { [templates.evening[0].exercise]: 1 } } };
  const account = { fitness: { days: { [date]: day } } };
  const rows = postureProgress(account, day, date);
  assert.equal(nextRoutine(rows, 'morning', () => false).period, 'evening');
  const evening = rows.find(row => row.period === 'evening');
  assert.ok(evening.secondsLeft < evening.steps.reduce((sum, step) => sum + estimate(step), 0));
  assert.equal(nextRoutine(rows.map(row => ({ ...row, complete: true })), 'evening', () => true), undefined);
  const fresh = rows.map(row => ({ ...row, sets: 0 }));
  assert.equal(nextRoutine(fresh, 'morning', p => p === 'evening').period, 'evening');
  assert.equal(nextRoutine(fresh, 'morning', () => false).period, 'morning');
});
