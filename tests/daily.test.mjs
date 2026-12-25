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
  assert.equal(list.filter(item => item.period === 'morning').length, 7);
  assert.equal(list.filter(item => item.period === 'evening').length, 6);
  for (const item of list) assert.equal(item.period, item.id >= 717 ? 'evening' : 'morning');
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
  assert.equal(saved.order[0], 'progress');
  assert.ok(!saved.order.includes('record'));
  assert.deepEqual(saved.pinned, []);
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
    store: { account: model.migratePosture(account, tuesday), data: account.fitness ?? {}, status: 'ready' },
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

const { mergeSets, setRecord } = await load('postureSync');
const { pauseTimer, extendRest } = await vite.ssrLoadModule('/components/fitness/GuidedPosture.tsx');
const defaults = ids => ids.map(exercise => ({ exercise, seconds: 60 }));
const classic = {
  routines: { morning: defaults([0,1,2,3,4,5]), evening: defaults([2,3,4]) },
  postureSince: monday,
  postureReminders: { evening: '20:00' },
  posturePhotoKey: 'before',
  settings: { theme: 'dark' },
  fitness: { days: { [monday]: { posture: [0,1,2,3,4,5], postureRoutines: { evening: [2,3,4] } } } },
};
test('version 2 preserves legacy days and settings, and migrates implicit or explicit defaults once', () => {
  for (const account of [classic, {}]) {
    const next = model.migratePosture(account, tuesday);
    assert.equal(model.migratePosture(next, '2027-01-01'), next);
    assert.deepEqual(next, { ...account, postureProgram: { version: 2, since: tuesday } });
    assert.deepEqual(model.postureProgress(next, {}, monday).map(x => x.total), [6,3]);
    const periods = model.postureProgress(next, {}, tuesday);
    assert.deepEqual(periods.map(x => [x.total,x.target]), [[7,13],[8,16]]);
    const steps = periods.flatMap(x => x.steps);
    assert.equal(new Set(steps.map(s => s.exercise)).size, 15);
    assert.deepEqual(steps.map(s => s.seconds || s.reps), [12,10,12,10,10,15,30,30,30,12,30,15,15,30,12]);
    assert.deepEqual(steps.filter(s => s.sides).map(s => s.name),
      ['Dead Bug','Single Leg Balance','Hip Flexor Stretch','Clamshell','Calf Stretch']);
    assert.equal(steps.filter(s => s.seconds).length, 5);
    assert.equal(steps.every(s => s.rest === 60), true);
  }
  assert.equal(model.postureStats(model.migratePosture(classic, tuesday), tuesday).streak, 1);
});
test('started periods, legacy edits and dated rest days win over recommended defaults', () => {
  const edited = structuredClone(classic);
  edited.routines.morning[1].seconds = 45;
  edited.postureSchedule = { '1-evening': { [tuesday]: { steps: [] } } };
  const next = model.migratePosture(edited, tuesday);
  assert.equal(model.postureRoutine(next, 'morning', tuesday)[1].seconds, 45);
  assert.deepEqual(model.postureRoutine(next, 'evening', tuesday), []);
  assert.equal(model.postureRoutine(model.migratePosture(classic, monday), 'morning', monday).length, 6);
});
test('offline replay merges concurrent devices, retains unrelated records and ignores stale targets', () => {
  const [first, other] = model.templates.morning;
  const one = setRecord(tuesday, 'morning', first, 1);
  const partial = mergeSets(classic, tuesday, [one, one]);
  const day = partial.fitness.days[tuesday];
  const [morning] = model.postureProgress(partial, day, tuesday);
  assert.equal(morning.done, 0);
  assert.equal(morning.sets, 1);
  assert.equal(model.percentage(morning.sets, 29), 3);
  const remote = mergeSets(partial, tuesday, [setRecord(tuesday,'morning',other,2)]);
  const batch = JSON.parse(JSON.stringify([one,{ ...one, count: 2 }]));
  const synced = mergeSets(remote, tuesday, batch);
  assert.equal(mergeSets(synced, tuesday, batch), synced);
  assert.deepEqual(synced.fitness.days[tuesday].postureRoutines.morning, [other.exercise, first.exercise]);
  assert.equal(synced.fitness.days[monday], classic.fitness.days[monday]);
  assert.equal(mergeSets(partial, tuesday, [{ ...one, count: 2, target: 'edited' }]), partial);
  const full = mergeSets(synced, tuesday, model.slots.flatMap(p =>
    model.templates[p].map(x => setRecord(tuesday,p,x,x.sets))));
  assert.deepEqual(model.postureProgress(full, full.fitness.days[tuesday], tuesday).map(x => x.sets), [13,16]);
  assert.equal(model.postureStats(full,tuesday).streak, 2);
});
test('side changes precede rest, skip advances once, and the last set ends the exercise', () => {
  for (const x of [model.templates.morning[4], model.templates.evening[0]]) {
    const right = advance(x, initial);
    assert.deepEqual(right, { set: 1, side: 1, rep: 1 });
    const rest = advance(x, right);
    assert.equal(rest.rest, true);
    const next = advance(x, rest);
    assert.deepEqual(next, { ...initial, set: 2 });
    assert.equal(advance(x, advance(x, next)), undefined);
  }
  assert.equal(model.estimate(model.templates.evening[0]), 180);
  assert.equal(model.estimate(model.templates.morning[4]), 140);
  assert.equal(advance(model.templates.morning[3], initial), undefined);
});
test('rest extension, pause, serialization, resume and background expiry use absolute time', () => {
  const rest = { ...advance(model.templates.morning[0], initial), deadline: 61000 };
  assert.equal(remainingSeconds(rest.deadline, 1000), 60);
  const paused = pauseTimer(extendRest(rest,60), 11000);
  assert.equal(paused.seconds, 65);
  assert.equal(paused.deadline, undefined);
  const saved = JSON.parse(JSON.stringify(extendRest(paused,60)));
  assert.equal(saved.seconds, 80);
  const resumed = 100000 + saved.seconds * 1000;
  assert.equal(remainingSeconds(resumed, 130000), 50);
  assert.equal(remainingSeconds(resumed, 300000), 0);
});
test('tutorial buttons expose localized instructions and exercise-specific optional searches', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { TutorialButton, guides } = await vite.ssrLoadModule('/components/fitness/TutorialButton.tsx');
  for (const step of Object.values(model.templates).flat()) {
    assert.equal(guides.get(step.name).length, 5);
    const html = renderToStaticMarkup(createElement(TutorialButton, {step}));
    assert.match(html, /aria-haspopup="dialog"/);
    assert.match(html, /Nasıl yapılır/);
    assert.match(html, /<dialog/);
    assert.match(html, /Nefes/);
    assert.ok(html.includes(encodeURIComponent(step.name)));
  }
});
test('a later migration on another device keeps earlier offline sets', () => {
  const later = model.migratePosture({}, tuesday);
  const record = setRecord(monday,'morning',model.templates.morning[0],1);
  const result = mergeSets(later,tuesday,[record]);
  assert.equal(result.postureProgram.since,monday);
  assert.equal(model.postureProgress(result,result.fitness.days[monday],monday)[0].sets,1);
});

test('startup reserves about 70% for the logo, with a short minimum and a bounded fallback', async () => {
  const { introDuration } = await load('lifecycle');
  assert.equal(introDuration(10000), 7000);
  assert.equal(introDuration(4000), 2800);
  assert.equal(introDuration(300), 1200);
  assert.equal(introDuration(60000), 7000);
  assert.equal(introDuration(NaN), 7000);
  assert.equal(introDuration(0), 7000);
});

test('posture alarm plan uses Android weekdays and preserves the evening time', () => {
  const list = reminderPlan({ ...legacy, postureReminders: { morning: '25:06', evening: '21:30' } }, monday);
  assert.deepEqual(list.map(item => item.schedule.on.weekday), [2,3,4,5,6,7,1]);
  assert.ok(list.every(item => item.schedule.on.hour === 21 && item.schedule.on.minute === 30));
});
