import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
});
after(() => vite.close());
const { historyRecords, sessionStats, changeHistory } = await vite.ssrLoadModule('/components/fitness/workoutHistoryModel.ts');

const date = '2026-12-19';
const prior = '2026-12-17';
const workout = {
  id: 'push', name: 'Push', programId: 'p', completed: true, minutes: 31, durationSeconds: 1854,
  lifts: [{ group: 'Göğüs', name: 'Bench Press', sets: [{ number: 1, kg: 50, reps: 8, rir: 1 }] }],
};
const other = { id: 'pull', name: 'Pull' };
const active = { id: 'active', inProgress: true };
const legacy = { active: false, completed: true, exercises: [3] };
const days = {
  [prior]: { workouts: [other], water: true, workout: legacy },
  [date]: { workouts: [other, workout, active], meals: [{ id: 'meal' }] },
};
const log = { id: 'pr', date, type: 'workout', title: '1RM kaydı', details: '80 kg' };
const account = { fitness: { days, goals: { kcal: 2000 } }, historyLog: [log] };
const records = historyRecords(days, account.historyLog);
const push = records.find(r => r.id === 'push');

test('list completed sessions, legacy workouts and calculator records without active sessions', () => {
  assert.deepEqual(records.map(r => r.id), ['pull', 'push', 'pr', 'pull', prior]);
  assert.deepEqual(sessionStats(push), { lifts: workout.lifts, sets: 1, minutes: 31 });
});

test('keep the same slot, exact duration, program and adjacent sessions on edit', () => {
  const edit = { title: 'İtiş', date, minutes: 31, lifts: [{ name: 'Plank', group: 'Karın', sets: [{ number: 1, seconds: 45 }] }] };
  const { fitness } = changeHistory(account, push, edit);
  assert.deepEqual(fitness.days[date].workouts, [other, { ...workout, name: edit.title, lifts: edit.lifts }, active]);
  assert.equal(workout.name, 'Push');
  assert.equal(days[date].workouts[1], workout);
});

test('a date change moves just one session and keeps both days intact', () => {
  const edit = { date: prior, title: 'İtiş', minutes: 45 };
  const { fitness } = changeHistory(account, push, edit);
  assert.deepEqual(fitness.days[date], { workouts: [other, active], meals: days[date].meals });
  assert.deepEqual(fitness.days[prior], { ...days[prior], workouts: [other,
    { ...workout, name: edit.title, minutes: 45, durationSeconds: 2700 }] });
  assert.equal(fitness.goals, account.fitness.goals);
  assert.throws(() => changeHistory({ fitness }, push, edit));
});

test('deletion never changes another day and a stale edit cannot overwrite a newer record', () => {
  const { fitness } = changeHistory(account, push);
  assert.deepEqual(fitness.days[date].workouts, [other, active]);
  assert.equal(fitness.days[prior], days[prior]);
  const updated = changeHistory(account, push, { title: 'Yeni', date });
  assert.equal('durationSeconds' in updated.fitness.days[date].workouts[1], false);
  assert.throws(() => changeHistory(updated, push, { title: 'Eski', date }));
});

test('legacy and calculator entries retain their original data format', () => {
  const edit = { date, title: 'Yeni', details: '90 kg' };
  const { fitness } = changeHistory(account, records.find(r => r.source === 'workout'), edit);
  assert.deepEqual(fitness.days[date].workout, { ...legacy, name: 'Yeni' });
  assert.equal(fitness.days[prior].workout, undefined);
  assert.deepEqual(changeHistory(account, records.find(r => r.id === 'pr'), edit), { historyLog: [{ ...log, ...edit }] });
});

test('deletion and edits ignore Firestore field order but reject changed set data', () => {
  const snapshot = structuredClone(account);
  const session = snapshot.fitness.days[date].workouts[1];
  session.lifts[0].sets[0] = { reps: 8, rir: 1, number: 1, kg: 50 };
  assert.deepEqual(changeHistory(snapshot, push).fitness.days[date].workouts, [other, active]);
  const edit = { date, title: 'Yeni', minutes: 31 };
  assert.equal(changeHistory(snapshot, push, edit).fitness.days[date].workouts[1].name, edit.title);

  session.lifts[0].sets[0].kg = 60;
  assert.throws(() => changeHistory(snapshot, push), /Stale workout/);
  assert.throws(() => changeHistory(snapshot, push, edit), /Stale workout/);
});

test('editor merges missing plan slots, keeps alternatives and extras, and remembers removals only for this entry', async () => {
  const {editorLifts} = await vite.ssrLoadModule('/components/fitness/workoutHistoryModel.ts');
  const plan = [{id:'p', exercises:[
    {group:'Karın',options:['Plank'],timedOption:'Plank',sets:3},
    {group:'Göğüs',options:['Press','Bench Press'],sets:4}
  ]}];
  const extra={name:'Curl',group:'Kol',sets:[{number:1,reps:8}]};
  const entry={...workout,lifts:[...workout.lifts,extra]};
  const account={fitness:{days:{[date]:{workouts:[entry]}}}};
  const record=historyRecords(account.fitness.days)[0];
  const items=editorLifts(record,plan);
  assert.deepEqual(items.map(x=>x.lift.name),['Plank','Bench Press','Curl']);
  assert.equal(items[0].timed,true);
  assert.equal(items[0].plannedSets,3);
  assert.equal(items[1].lift.sets[0].kg,50);
  const saved=changeHistory(account,record,{date,title:entry.name,lifts:entry.lifts,excludedExercises:[items[0].planKey]});
  assert.equal(editorLifts(historyRecords(saved.fitness.days)[0],plan).length,2);
  assert.equal(editorLifts(record,plan).length,3);
});

test('session comparison skips drafts and separates exercise variants', async () => {
  const { latestCompletedRecord, previousComparableSession, comparisonRows } =
    await vite.ssrLoadModule('/components/fitness/workoutHistoryModel.ts');
  const old = { ...workout, id: 'old' };
  const current = { ...workout, id: 'current', lifts: [
    { ...workout.lifts[0], sets: [{ number: 1, kg: 50, reps: 9 }] },
    { name: 'Plank', group: 'Karın', sets: [{ number: 1, seconds: 30 }] }
  ] };
  const history = { [prior]: { workouts: [old] }, [date]: { workouts: [
    { ...old, id: 'partial', completed: false }, { ...old, id: 'different', programId: 'b' }, current,
    { ...old, id: 'later', inProgress: true }
  ] } };
  const selected = latestCompletedRecord(history[date], date, { id: 'p', name: 'Push', exercises: [] });
  assert.equal(selected.id, 'current');
  assert.equal(previousComparableSession(history, selected).id, 'old');
  const rows = comparisonRows(old, current);
  assert.equal(rows[0].before[0].reps, 8);
  assert.equal(rows[0].after[0].reps, 9);
  assert.deepEqual(rows[1].before, []);
  assert.equal(rows[1].after[0].seconds, 30);
  assert.equal(previousComparableSession({ [date]: { workouts: [current] } }, selected), undefined);
  assert.equal(previousComparableSession({ [date]: { workouts: [old, current] } }, selected).id, 'old');
  assert.equal(latestCompletedRecord({ workout: legacy }, date, { exercises: [] }).source, 'workout');
});

test('history search matches normalized movement names and respects the month filter', async () => {
  const { searchHistory } = await vite.ssrLoadModule('/components/fitness/workoutHistoryModel.ts');
  const record = { id: 'pull', date: '2026-12-23', title: 'Çekiş', source: 'workouts',
    original: { lifts: [{ name: 'Dumbbell Row', group: 'Sırt', sets: [] }] } };
  assert.deepEqual(searchHistory([record], '2026-11', 'sirt'), []);
  assert.deepEqual(searchHistory([record], '', 'olmayan'), []);
  assert.equal(searchHistory([record], '2026-12', 'cekis dambıl')[0].matchedLifts[0].name, 'Dumbbell Row');
  assert.equal(searchHistory([record], '', 'sirt')[0].record, record);
  assert.deepEqual(searchHistory([record], '', ' ')[0].matchedLifts, []);
});
