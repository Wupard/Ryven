import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
});
after(() => vite.close());

const load = (file) => vite.ssrLoadModule('/components/fitness/' + file + '.ts');
const {totals} = await load('data');
const dashboard = await load('dashboardModel');
const model = await load('postureModel');
const { reminderPlan } = await load('postureReminders');
const { advance, initial } = await vite.ssrLoadModule('/components/fitness/GuidedPosture.tsx');
const { scrollTracker } = await load('useAutoHideNavigation');
const { remainingSeconds, observeStartup } = await load('lifecycle');

test('session initialization times out, recovers, signs out and ignores late callbacks', async () => {
  const states = [];
  let emit;
  const stop = observeStartup(
    (next) => {
      emit = next;
      return () => states.push('stop');
    },
    (user) => states.push(user),
    () => states.push('error'),
    2,
  );
  await new Promise((resolve) => setTimeout(resolve, 10));
  emit('account');
  emit(null);
  stop();
  emit('old');
  assert.deepEqual(states, ['error', 'account', null, 'stop']);
});

test('rest on resume uses the current deadline and never goes negative', () => {
  assert.equal(remainingSeconds(5000, 1500), 4);
  assert.equal(remainingSeconds(7000, 5000), 2);
  for (const end of [undefined, NaN, Infinity, 5000, 4000]) assert.equal(remainingSeconds(end, 5000), 0);
});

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

const monday = '2026-11-30',
  tuesday = '2026-12-01';
const legacy = {
  routines: { morning: [{ exercise: 0, seconds: 10 }], evening: [{ exercise: 1, seconds: 20 }] },
  postureSince: monday,
  fitness: {
    days: { [monday]: { posture: [0], postureRoutines: { evening: [1] } }, [tuesday]: { posture: [0] } },
  },
};
test('legacy morning and evening stay independent across midnight and month boundaries', () => {
  const stats = model.postureStats(legacy, tuesday);
  assert.equal(stats.weekly, 75);
  assert.equal(stats.monthly, 50);
  assert.equal(stats.streak, 1);
  assert.equal(stats.exercises, 3);
  assert.equal(model.postureStats(legacy, monday).completed, 2);
  assert.equal(model.postureStats(legacy, '2026-12-07').weekly, 0);
});
test('rest slots, scheduled changes and historical preservation', () => {
  const updated = {
    ...legacy,
    postureSchedule: { '1-evening': { [tuesday]: { steps: [] } }, '0-morning': { [tuesday]: { steps: [] } } },
  };
  assert.equal(model.postureStats(updated, tuesday).weekly, 100);
  assert.equal(model.postureStats(updated, tuesday).longest, 2);
  assert.equal(model.postureRoutine(updated, 'morning', monday).length, 1);
  assert.equal(model.postureRoutine(updated, 'morning', '2026-12-07').length, 0);
  assert.equal(model.percentage(0, 0), undefined);
  assert.equal(
    model.postureRoutine({ routines: { morning: [null, { exercise: 99 }] } }, 'morning').length,
    0,
  );
});
test('reminders have unique IDs, skip unscheduled days and disable independently', () => {
  const account = {
    ...legacy,
    postureReminders: { morning: '08:00', evening: '21:30' },
    postureSchedule: { '1-evening': { [tuesday]: { steps: [] } } },
  };
  const list = reminderPlan(account, monday);
  assert.equal(new Set(list.map((x) => x.id)).size, 13);
  assert.equal(reminderPlan({ ...account, postureReminders: { morning: '08:00' } }, monday).length, 7);
});
test('holds, sides and set progression survive serialization and skip never marks completion', () => {
  const x = model.step('test', '', 2, 2, '', 0, 5, true);
  assert.equal(model.estimate(x), 71);
  const second = advance(x, initial, true);
  const other = advance(x, JSON.parse(JSON.stringify(second)), true);
  assert.equal(other.side, 1);
  assert.equal(advance(x, other).set, 2);
  assert.equal(model.postureProgress(legacy, {}, monday)[0].done, 0);
});

test('old layouts drop the removed goals card without losing other preferences', () => {
  const saved = dashboard.layout({
    order: ['goals', 'strength', 'nutrition'],
    pinned: ['goals', 'strength'],
    hidden: ['nutrition'],
  });
  assert.deepEqual(saved.pinned, ['strength']);
  assert.deepEqual(saved.hidden, ['nutrition']);
  assert.equal(saved.order.includes('goals'), false);
  assert.equal(saved.order[0], 'strength');
});

test('period ranges count completed sessions separately from active days', () => {
  const days = {
    '2026-09-02': { workouts: [{ completed: true }] },
    '2026-09-03': { workout: { completed: true } },
    '2026-11-02': { workouts: [{ completed: true }] },
    '2026-11-25': { workouts: [{ completed: true }, { completed: true }] },
    '2026-12-01': { workouts: [{ completed: false }] },
    '2026-12-02': { workouts: [{ completed: true }] },
  };
  const reports = [7, 30, 90].map(n => dashboard.periodReport(days, tuesday, n));
  assert.deepEqual(reports.map(r => r.count), [2, 3, 4]);
  assert.deepEqual(reports.map(r => r.frequency), [1, 2, 3]);
});
test('nutrition clamps bars and reports excess separately from success', () => {
  assert.deepEqual(dashboard.nutritionStatus(2300, 2000), { value: 2000, over: true });
  for (const target of [undefined, 0, NaN, -10])
    assert.equal(dashboard.nutritionStatus(20, target), undefined);
});
test('dashboard restores missing cards and protects essential controls', () => {
  const saved = dashboard.layout({
    order: ['progress', 'progress', 'unknown'],
    hidden: ['goals', 'workout', 'strength'],
    pinned: ['record'],
  });
  assert.deepEqual(saved.hidden, ['strength']);
  assert.equal(saved.order[0], 'record');
  assert.deepEqual(dashboard.layout(JSON.parse(JSON.stringify(saved))), saved);
});
test('period progress filters dates and in-progress workouts', () => {
  const days = {
    [monday]: { measurement: { weight: 74 }, workouts: [{ completed: true }] },
    [tuesday]: { measurement: { weight: 73 }, workouts: [{ inProgress: true }] },
  };
  const result = dashboard.periodReport(days, tuesday, 7);
  assert.equal(result.count, 1);
  assert.equal(result.weight, -1);
  assert.equal(dashboard.periodReport(days, monday, 30).weight, undefined);
});

test('missing and malformed meal data cannot poison daily totals', () => {
  assert.deepEqual(totals([null,{kcal:'20',fat:-1},{kcal:10,protein:Infinity}]),{kcal:30,protein:0,fat:0,carbs:0});
});
test('repeated completion stays idempotent and removing it preserves the other period', async()=>{
 let account=structuredClone(legacy);
 const store={updateAccount:async fn=>{account={...account,...fn(account)};return true}};
 await model.setExercise(store,monday,'morning',0,true);
 await model.setExercise(store,monday,'morning',0,true);
 assert.deepEqual(account.fitness.days[monday].postureRoutines.morning,[0]);
 await model.setExercise(store,monday,'morning',0,false);
 assert.deepEqual(account.fitness.days[monday].postureRoutines.evening,[1]);
});

test('period summary recognizes finished legacy plan entries without counting drafts', () => {
  const plan = [{ day: 'Pazartesi', exercises: [{ group: 'Bacak', options: ['Squat'], sets: 1 }] }];
  const entry = { programDay: 'Pazartesi', lifts: [
    { name: 'Squat', group: 'Bacak', sets: [{ number: 1, reps: 10 }] },
  ] };
  const days = { [monday]: { workouts: [entry, { ...entry, inProgress: true }, { ...entry, lifts: [] }] } };
  assert.equal(dashboard.periodReport(days, monday, 7, plan).count, 1);
});

test('posture screens show rest days, saved progress and the correct exercise control', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { Posture } = await vite.ssrLoadModule('/components/fitness/PostureRoutines.tsx');
  const render = (account, initial) => renderToStaticMarkup(createElement(Posture, {
    store: { account, data: account.fitness ?? {}, status: 'ready' },
    date: monday, scope: 'test', reminderError: '', initial,
  }));
  const rest = render({ routines: { morning: [], evening: [] } });
  assert.match(rest, /Dinlenme günü/);
  assert.doesNotMatch(rest, /Rutini başlat|Postür fotoğrafları/);
  const partial = render({ fitness: { days: { [monday]: { posture: [0] } } } });
  assert.match(partial, /Devam et/);
  assert.match(partial, /8 dk kaldı/);
  const timed = render({}, 'morning');
  assert.match(timed, /role="timer">1:00/);
  assert.match(timed, /Rutin seçenekleri/);
  const reps = render({ postureSchedule: {
    '0-morning': { [monday]: { steps: [model.step('Wall Slide', 'Omuz', 2, 12, '')] } },
  } }, 'morning');
  assert.match(reps, /12 tekrar/);
  assert.doesNotMatch(reps, /role="timer"/);
});
