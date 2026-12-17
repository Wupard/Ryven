import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
});
after(() => vite.close());
const load = (file) => vite.ssrLoadModule('/components/fitness/' + file);
const { accountPlan, weeklyPlan } = await load('workoutPlan.ts');
const { rearDelts, withRearDelts } = await load('rearDelts.tsx');
const { startSession, sessionOrder, workoutEntry, selectExercise } = await load('activeWorkout.ts');
const { normalizePins, visiblePins } = await load('navigationPreferences.ts');
const { mergeSets, setRecord, validDate } = await load('postureSync.ts');
const { postureProgress, templates, postureStats } = await load('postureModel.ts');
const { loadLevel } = await load('BodyMap.tsx');
const { muscleVolume } = await load('intelligence.ts');
const { performanceHistory } = await load('performance.ts');
const { dayKey } = await load('data.ts');
const today = '2026-12-16',
  yesterday = '2026-12-15';

test('rest days, existing shoulders, weekly volume and repeated plan loads', () => {
  let total = 0;
  for (const day of weeklyPlan) {
    const rear = day.exercises.filter((e) => e.group === 'Arka omuz');
    if (!day.exercises.length) {
      assert.equal(rear.length, 0);
      continue;
    }
    assert.deepEqual(
      rear.map((e) => e.options[0]),
      rearDelts.map((e) => e.name),
    );
    assert.ok(rear.every((e) => e.restSeconds === 60 && e.target === '12–20'));
    total += rear.reduce((n, e) => n + e.sets, 0);
  }
  assert.equal(total, 12);
  assert.deepEqual(accountPlan(accountPlan(weeklyPlan)), accountPlan(weeklyPlan));
  const legs = {
    day: 'Pazar',
    name: 'Bacak',
    exercises: [
      { group: 'Omuz', sets: 3, options: ['Press'] },
      { group: 'Kalf', sets: 3, options: ['Calf Raise'] },
    ],
  };
  assert.deepEqual(
    withRearDelts([legs])[0].exercises.map((e) => e.group),
    ['Omuz', 'Arka omuz', 'Arka omuz', 'Kalf'],
  );
  assert.equal(
    withRearDelts([legs, legs, legs])
      .flatMap((d) => d.exercises)
      .filter((e) => e.group === 'Arka omuz')
      .reduce((n, e) => n + e.sets, 0),
    12,
  );
});

test('effective date survives replay, restart, different schedule and independent periods', () => {
  const completedAt = new Date(2026, 11, 16, 3).valueOf();
  assert.equal(dayKey(new Date(completedAt)), today);
  assert.equal(validDate('2026-12-17', today), false);
  assert.equal(validDate('2026-02-30', today), false);
  let account = { postureProgram: { version: 2, since: today } };
  for (const period of ['morning', 'evening']) {
    const steps = templates[period];
    account = mergeSets(account, today, [setRecord(today, period, steps[0], steps[0].sets)]);
    const record = {
      ...setRecord(yesterday, period, steps[0], 1),
      session: { steps, baseline: {}, source: today, completedAt, createdAt: completedAt + 2000 },
    };
    account = JSON.parse(JSON.stringify(mergeSets(account, today, [record])));
    assert.equal(mergeSets(account, today, [record]), account);
    assert.equal(account.fitness.days[yesterday].postureSessions[period].completedAt, completedAt);
  }
  const status = (d) => postureProgress(account, account.fitness.days[d], d);
  assert.ok(status(yesterday).every((r) => r.complete));
  assert.ok(status(today).every((r) => !r.complete && r.sets === 0));
  assert.equal(postureStats(account, today).streak, 1);
  const steps = templates.morning;
  const record = {
    ...setRecord(today, 'morning', steps[0], 1),
    session: { steps, baseline: {}, source: today, completedAt, createdAt: completedAt + 3000 },
  };
  account = mergeSets(account, today, [record]);
  assert.deepEqual(
    status(today).map((r) => r.complete),
    [true, false],
  );
});

test('five persistent pins and one contextual destination without mutation', () => {
  const all = ['workout', 'progress', 'nutrition', 'dashboard', 'posture', 'app'];
  const pins = normalizePins(JSON.parse(JSON.stringify([...all, all[0]])), all);
  assert.deepEqual(pins, all.slice(0, 5));
  assert.deepEqual(visiblePins(pins, 'app'), [...all.slice(0, 4), 'app']);
  assert.deepEqual(visiblePins(pins, 'workout'), all.slice(0, 5));
  assert.deepEqual(visiblePins([], 'app'), ['app']);
});

test('session ordering is derived, reversible and preserves set identity and history', () => {
  const program = weeklyPlan[1];
  const active = startSession(program, today, 1);
  const first = active.exercises[0];
  const complete = (row) => Object.assign(row, { done: true, kg: '45', count: '8' });
  complete(first.rows[0]);
  assert.equal(sessionOrder(active.exercises)[0], first);
  first.rows.forEach(complete);
  const restored = JSON.parse(JSON.stringify(active));
  assert.equal(sessionOrder(restored.exercises).at(-1).id, first.id);
  assert.equal(selectExercise(restored, first.id).index, 0);
  assert.equal(workoutEntry({ ...restored, finish: Date.now() }).lifts[0].sets[0].kg, 45);
  first.rows[0].done = false;
  assert.equal(sessionOrder(active.exercises)[0], first);
  assert.equal(startSession(program, today, 1).exercises[0].name, first.name);
});

const day = (kg, reps, name = 'Bench Press', group = 'Göğüs') => ({
  workouts: [{ id: name, name, lifts: [{ group, name, sets: [{ number: 1, kg, reps }] }] }],
});
test('heat levels reflect direct sets on the rear deltoid', () => {
  assert.deepEqual([0, 1, 4, 7, 10, 13, 100].map(loadLevel), [0, 1, 2, 3, 4, 5, 5]);
  const days = { [today]: { workouts: rearDelts.flatMap((e) => day(4, 14, e.name, e.group).workouts) } };
  assert.equal(muscleVolume(days, today).find((r) => r.group === 'Arka omuz').done, 2);
  assert.equal(performanceHistory(days, today).weekly.set.max, undefined);
});
test('Monday boundary, warmups, actual records, equal-load reps and Epley', () => {
  const prior = '2026-12-13';
  const history = (kg, reps) => performanceHistory({ [prior]: day(75, 8), [today]: day(kg, reps) }, today);
  assert.equal(history(75, 7).weekly, undefined);
  assert.equal(history(75, 9).weekly.kind, 'Tekrar');
  assert.equal(history(80, 3).weekly.kind, 'Ağırlık');
  assert.equal(history(80, 3).weekly.set.max, 88);
  assert.equal(history(80, 3).weekly.prior.max, 95);
  assert.equal(history(80, 15).weekly.set.max, undefined);
  const warm = day(100, 5);
  warm.workouts[0].lifts[0].sets[0].warmup = true;
  assert.equal(performanceHistory({ [today]: warm }, today).weekly, undefined);
  assert.equal(performanceHistory({ [today]: day(100, 5) }, today).weekly.prior, undefined);
});
