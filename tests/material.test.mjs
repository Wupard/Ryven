import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, ws: false } });
after(() => vite.close());
const metrics = await vite.ssrLoadModule('/components/fitness/trainingMetrics.ts');
const { accountPlan, planDayIndex } = await vite.ssrLoadModule('/components/fitness/workoutPlan.ts');
const { materialColors } = await vite.ssrLoadModule('/components/fitness/materialAppearance.ts');
const { sessionChoices, filterDays, strengthHistory, strengthComparison, strengthOverview, welcomePeriod, greeting, routineTime } = await vite.ssrLoadModule('/components/fitness/insights.ts');
const { calculateExtra } = await vite.ssrLoadModule('/components/fitness/calculations.ts');

const day = '2026-12-04';
const set = (number, kg, reps) => ({ number, kg, reps });
const lift = (name, sets, group = 'Sırt') => ({ name, group, sets });
const saved = (...lifts) => ({ workouts: [{ id: 'one', name: 'Kayıt', lifts }] });

test('1RM uses singles and Epley from 2 through 10 reps', () => {
  assert.equal(metrics.estimatedMax(set(1, 100, 1)), 100);
  assert.equal(metrics.estimatedMax(set(1, 90, 10)), 120);
  assert.equal(metrics.estimatedMax(set(1, 100, 11)), undefined);
  assert.equal(metrics.estimatedMax(set(1, 0, 5)), undefined);
  assert.equal(metrics.estimatedMax({ number: 1, kg: 10, seconds: 20 }), undefined);
});

test('two-week strength uses first and last valid sessions for each movement', () => {
  const row = (kg, group) => lift('Row', [set(1, kg, 1)], group);
  const days = {
    '2026-11-20': saved(row(200)),
    '2026-11-21': saved(row(10), row(20, 'Omuz'), lift('Press', [set(1, 40, 5)])),
    '2026-11-26': saved(row(30)),
    [day]: saved(row(20), row(10, 'Omuz'), lift('Press', [set(1, 0, 5), { number: 2, kg: 60, seconds: 20 }])),
    '2026-12-05': saved(row(200)),
  };
  assert.deepEqual(metrics.strengthChange(days, day), { change: 25, movements: 2 });
  assert.deepEqual(metrics.strengthChange({ [day]: days[day] }, day), { change: undefined, movements: 0 });
});

test('strength tracks increases, losses and equal estimates, including two sessions on the same day', () => {
  const workout = (id, kg) => ({ id, name: 'Kayıt', lifts: [lift('Row', [set(1, kg, 1)])] });
  for (const [first, latest, expected] of [[10, 20, 100], [20, 10, -50], [10, 10, 0]]) {
    const days = { [day]: { workouts: [workout('first', first), workout('latest', latest)] } };
    assert.deepEqual(metrics.strengthChange(days, day), { change: expected, movements: 1 });
  }
  assert.equal(metrics.sessionMax([set(1, 10, 1), set(2, 20, 1), set(3, 30, 11)]), 20);
  const valid = { date: '2026-11-21', max: 10 };
  const result = metrics.compareStrength([valid, { date: day }]);
  assert.equal(result.latest, valid);
  assert.equal(result.change, undefined);
});

test('30-day calendar distinguishes rest, partial, legacy completed, and current day', () => {
  const plan = accountPlan();
  const friday = plan[planDayIndex(day)];
  const records = {
    '2026-12-02': { workout: { active: false, completed: true, exercises: [] } },
    '2026-11-27': { workouts: [{ id: 'partial', name: friday.name, programDay: friday.day,
      lifts: [lift(friday.exercises[0].options[0], [set(1, 10, 5)], friday.exercises[0].group)] }] },
  };
  const calendar = metrics.workoutCalendar(records, plan, day);
  const status = date => calendar.find(item => item.date === date).status;
  assert.equal(calendar.length, 30);
  assert.equal(status(day), 'today');
  assert.equal(status('2026-12-03'), 'rest');
  assert.equal(status('2026-12-02'), 'complete');
  assert.equal(status('2026-12-01'), 'missing');
  assert.equal(status('2026-11-27'), 'partial');
  records[day] = { workouts: [{ id: 'done', name: 'Old program', programId: 'older', completed: true }] };
  assert.equal(metrics.workoutCalendar(records, plan, day).at(-1).status, 'complete');
});

test('weekly summary uses recorded time, valid repetitions and the heaviest recorded set', () => {
  const workouts = saved(lift('Row', [set(1, 40, 5), { number: 2, kg: 80, seconds: 5 }]),
    lift('Press', [set(1, 50, 6)])).workouts;
  workouts[0].minutes = 45;
  assert.deepEqual(metrics.weeklyTraining({ [day]: { workouts }, '2026-11-29': { workouts } }, day),
    { minutes: 45, reps: 11, record: { name: 'Press', kg: 50 } });
  assert.deepEqual(metrics.weeklyTraining({}, day), { minutes: undefined, reps: undefined, record: undefined });
});

test('native color roles require a full hex palette and are selected using the resolved mode', () => {
  const palette = {
    surface: '#000000', 'surface-container': '#000000', 'on-surface': '#ffffff', 'on-surface-variant': '#ffffff',
    outline: '#fff000', primary: '#fff000', 'on-primary': '#000000',
    'primary-container': '#000000', 'on-primary-container': '#ffffff',
    secondary: '#fff000', 'on-secondary': '#000000', 'secondary-container': '#000000', 'on-secondary-container': '#ffffff',
    tertiary: '#fff000', 'on-tertiary': '#000000', 'tertiary-container': '#000000', 'on-tertiary-container': '#ffffff',
  };
  assert.equal(materialColors({ dark: true, night: palette }, 'dark')['--md-primary'], '#fff000');
  assert.equal(materialColors({ dark: true, night: palette }, 'light'), undefined);
  assert.equal(materialColors({ dark: true, night: { ...palette, primary: 'red' } }, 'dark'), undefined);
});

test('active workout retains timed sets and stores the finished session only once', async () => {
  const { saveWorkoutEntry, startSession, workoutEntry } = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const session = startSession({ day: 'Cuma', name: 'Kuvvet', exercises: [
    { group: 'Sırt', options: ['Row'], sets: 2 },
    { group: 'Karın', options: ['Plank'], sets: 1, timedOption: 'Plank' },
  ] }, day, 4);
  session.exercises[0].rows[0] = { id: 'row', kg: '42.5', count: '8', done: true };
  session.exercises[1].rows[0] = { id: 'plank', kg: '', count: '35', done: true };
  session.finish = session.start + 93_000;
  const entry = workoutEntry(session);
  assert.equal(entry.id, session.id);
  assert.equal(entry.durationSeconds, 93);
  assert.deepEqual(entry.lifts.map(({ sets }) => sets), [
    [{ number: 1, kg: 42.5, reps: 8 }],
    [{ number: 1, seconds: 35 }],
  ]);
  const first = saveWorkoutEntry({ meals: [] }, entry);
  assert.equal(saveWorkoutEntry(first, entry), first);
  assert.deepEqual(first.meals, []);
});

test('first-set weight fills unfinished sets and preserves manual weights and repetitions', async () => {
  const { setActiveWeight } = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const rows = [
    { id: 'first', kg: '', count: '8', done: false },
    { id: 'second', kg: '', count: '6', done: false },
    { id: 'third', kg: '', count: '', done: false },
    { id: 'complete', kg: '40', count: '5', done: true },
  ];
  const filled = setActiveWeight(rows, 0, '55.5', false);
  assert.deepEqual(filled.map(row => [row.kg, row.count]), [['55.5', '8'], ['55.5', '6'], ['55.5', ''], ['40', '5']]);
  const changed = setActiveWeight(setActiveWeight(filled, 1, '50', false), 0, '60', false);
  assert.deepEqual(changed.map(row => row.kg), ['60', '50', '60', '40']);
});

test('pausing workout timing excludes the paused interval from the saved duration', async () => {
  const { setElapsedEnabled, startSession, workoutEntry } = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const program = { day: 'Cuma', name: 'Kuvvet', exercises: [{ group: 'Sırt', options: ['Row'], sets: 1 }] };
  const session = startSession(program, day, 4);
  session.exercises[0].rows[0] = { id: 'row', kg: '40', count: '8', done: true };
  const paused = setElapsedEnabled(session, false, session.start + 20_000);
  assert.equal(workoutEntry({ ...paused, finish: session.start + 90_000 }).durationSeconds, 20);
  const resumed = setElapsedEnabled(paused, true, session.start + 90_000);
  assert.equal(workoutEntry({ ...resumed, finish: session.start + 120_000 }).durationSeconds, 50);
  const untimed = startSession(program, day, 4, { elapsedEnabled: false, restEnabled: false, restSeconds: 45 });
  assert.equal(untimed.restDisabled, true);
  assert.equal(untimed.restSeconds, 45);
  const entry = workoutEntry({ ...untimed, exercises: session.exercises, finish: untimed.start + 180_000 });
  assert.equal(entry.durationSeconds, 0);
  assert.equal(entry.minutes, undefined);
});

test('previous-week set loading matches the exact date, muscle group and set type', () => {
  const press = { name: 'Press', group: 'Göğüs' };
  const valid = { number: '1', kg: '42.5', reps: '8' };
  const timed = { number: 2, seconds: 30 };
  const days = {
    '2026-11-27': {
      workouts: [
        ...saved(lift('Press', [valid, set(2, -1, 8), set(3, 20, 0)], 'Göğüs')).workouts,
        ...saved(lift('Press', [set(1, 90, 8)], 'Omuz'), lift('Press', [timed], 'Göğüs')).workouts,
      ],
    },
    '2026-12-03': saved(lift('Press', [set(1, 100, 8)], 'Göğüs')),
  };
  assert.deepEqual(metrics.previousWeekSets(days, day, press, false), [valid]);
  assert.deepEqual(metrics.previousWeekSets(days, day, press, true), [timed]);
  assert.deepEqual(metrics.previousWeekSets(days, '2026-12-03', press, false), []);
});

test('checked sets update one workout before finish and unchecking removes its unsaved set', async () => {
  const { saveWorkoutEntry, startSession, workoutEntry } = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const session = startSession({ day: 'Cuma', name: 'Kuvvet', exercises: [
    { group: 'Sırt', options: ['Row'], sets: 2 },
  ] }, day, 4);
  const [first, second] = session.exercises[0].rows;
  session.exercises[0].rows = [
    { ...first, kg: '65', count: '12', done: true },
    { ...second, kg: '72.5', count: '7', done: false },
  ];
  const pending = workoutEntry(session);
  assert.equal(pending.inProgress, true);
  assert.deepEqual(pending.lifts[0].sets, [{ number: 1, kg: 65, reps: 12 }]);
  const initial = saveWorkoutEntry({ meals: [] }, pending);
  session.exercises[0].rows[1].done = true;
  const expanded = saveWorkoutEntry(initial, workoutEntry(session));
  assert.equal(expanded.workouts.length, 1);
  assert.equal(expanded.workouts[0].lifts[0].sets.length, 2);
  const { setHistoryPoints } = await vite.ssrLoadModule('/components/fitness/trainingMetrics.ts');
  const points = setHistoryPoints([{ date: day, workout: 'Kuvvet', sets: expanded.workouts[0].lifts[0].sets }]);
  assert.deepEqual(points.map(({ weight, reps }) => [weight, reps]), [[65, 12], [72.5, 7]]);
  assert.match(points[1].detail, /72,5 kg × 7 tekrar/);

  session.exercises[0].rows[0].done = false;
  const saved = saveWorkoutEntry(expanded, workoutEntry({ ...session, finish: session.start + 1000 }));
  assert.equal(saved.workouts[0].completed, true);
  assert.equal(saved.workouts[0].inProgress, undefined);
  assert.deepEqual(saved.workouts[0].lifts[0].sets, [{ number: 2, kg: 72.5, reps: 7 }]);
  assert.equal(saveWorkoutEntry(saved, pending), saved);

  session.exercises[0].rows[1].done = false;
  assert.deepEqual(saveWorkoutEntry(initial, workoutEntry(session)).workouts, []);
});

test('saved and new shoulder press plans offer both options in one exercise', async () => {
  const { startSession, workoutEntry } = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const names = ['Machine Shoulder Press','Dumbbell Shoulder Press'];
  const friday = accountPlan()[4];
  const press = friday.exercises.find(e => e.options.includes(names[0]));
  assert.deepEqual(press.options, names);
  const old = accountPlan([{...friday, exercises:[{...press, options:[names[0]]}]}]);
  assert.deepEqual(accountPlan(old)[0].exercises[0].options, names);
  const session = startSession(old[0], day, 0);
  session.exercises[0].name = names[1];
  Object.assign(session.exercises[0].rows[0], {kg:'20',count:'8',done:true});
  assert.deepEqual(workoutEntry(session).lifts.map(lift => lift.name), [names[1]]);
});

test('startup restores only appearance values and keeps account preferences separate', async t => {
  const { readAppearance } = await vite.ssrLoadModule('/components/fitness/materialAppearance.ts');
  const storage = new Map();
  const prior = globalThis.localStorage;
  globalThis.localStorage = { getItem: key => storage.get(key) };
  t.after(() => { globalThis.localStorage = prior; });
  const choice = { theme: 'dark', palette: 'amber' };
  storage.set('ryven:appearance', JSON.stringify({ ...choice, language: 'en' }));
  storage.set('ryven:appearance:one', JSON.stringify(choice));
  assert.deepEqual(readAppearance(), choice);
  assert.deepEqual(readAppearance('one'), choice);
  assert.equal(readAppearance('two'), undefined);
  storage.set('ryven:appearance:one', '{');
  assert.equal(readAppearance('one'), undefined);
  storage.set('ryven:appearance', '{"theme":"dark","palette":"invalid"}');
  assert.equal(readAppearance(), undefined);
});

test('forgotten workouts finish once after five hours, retaining unmarked sets and original date', async () => {
  const { startSession, expireSession, recordSetEdit, workoutEntry, saveWorkoutEntry } =
    await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const original = startSession({ day: 'Cuma', name: 'Kuvvet', exercises: [
    { group: 'Sırt', options: ['Row'], sets: 2 },
    { group: 'Karın', options: ['Plank'], sets: 1, timedOption: 'Plank' },
  ] }, day, 4);
  original.start = Date.parse('2026-12-24T23:00:00Z');
  const due = original.start + 18_000_000;
  const edit = structuredClone(original);
  Object.assign(edit.exercises[0].rows[0], { kg: '42.5', count: '8' });
  edit.exercises[0].rows[1].kg = '42.5';
  edit.exercises[1].rows[0].count = '35';
  edit.restUntil = due + 30000;
  const session = recordSetEdit(original, edit, original.start + 120000);
  assert.equal(expireSession(session, due - 1), session);
  const result = expireSession(session, due);
  assert.equal(result.restUntil, undefined);
  assert.equal(result.date, day);
  assert.equal(expireSession(result, due + 60000), result);
  const entry = workoutEntry(result);
  assert.equal(entry.durationSeconds, 120);
  assert.deepEqual(entry.lifts.map(lift => lift.sets), [[{number:1, kg:42.5, reps:8}], [{number:1, seconds:35}]]);
  const saved = saveWorkoutEntry({}, entry);
  assert.equal(saveWorkoutEntry(saved, entry), saved);
  const empty = workoutEntry(expireSession(original, due + 86400000));
  assert.deepEqual(saveWorkoutEntry({}, empty), {});
  assert.deepEqual(saveWorkoutEntry({workouts:[{id: original.id, inProgress:true}]}, empty).workouts, []);
  const manual = { ...original, finish: original.start + 1000 };
  assert.equal(expireSession(manual, due), manual);
});

test('session filter includes both endpoints and isolates same-day workouts and working sets', () => {
  const row=lift('Row',[set(1,40,8),{...set(2,60,10),warmup:true}]);
  const days = {'2026-12-01':saved(row),[day]:{workouts:[
    {id:'a',lifts:[row]}, {id:'b',lifts:[lift('Curl',[set(1,10,6)])]},
  ]}};
  const choices=sessionChoices(days,'2026-12-01',day);
  assert.deepEqual(choices.map(c=>c.count), [1,1,1]);
  assert.equal(filterDays(choices,choices[0].key)[day].workouts[0].id,'b');
  assert.deepEqual(filterDays(choices,'')[day].workouts.map(w=>w.id),['a','b']);
  assert.deepEqual(sessionChoices(days,day,'2026-12-01'),[]);
});
test('30 days rank gains by movement using comparable endpoints and excluding live workouts',()=>{
  const sample=(kg,reps)=>saved(lift('Row',[set(1,kg,8)]),lift('Curl',[set(1,12,reps)]));
  const days={'2026-11-04':sample(1,1),'2026-11-05':sample(40,8),'2026-12-01':sample(42,9),[day]:sample(44,10)};
  days[day].workouts.push({...sample(100,15).workouts[0],inProgress:true});
  const result=strengthOverview(days,day);
  assert.deepEqual(result.rows.map(r=>r.name),['Curl','Row']);
  assert.equal(result.rows[0].change,25);
  assert.equal(result.rows[1].start.date,'2026-11-05');
  assert.ok(Math.abs(result.mean-17.5)<0.001);
  assert.equal(strengthOverview({[day]:sample(42,10)},day).pending.length,2);
});
test('local greeting and posture periods change at their boundaries',()=>{
  const hours = [0,5,6,11,12,13,14,17,18,21,22,23];
  assert.deepEqual(hours.map(welcomePeriod), ['night','night','morning','morning','noon','noon',
    'afternoon','afternoon','evening','evening','night','night']);
  assert.deepEqual([6,12,14,18,22].map(greeting),['Günaydın','İyi öğlenler','İyi günler','İyi akşamlar','İyi geceler']);
  assert.deepEqual([7,8,17,18].map(routineTime),['evening','morning','morning','evening']);
});
test('training, pace and body calculators validate inputs and display consistent units',()=>{
  assert.deepEqual(calculateExtra(0,[100,20]),['1 × 25 kg','1 × 15 kg']);
  assert.deepEqual(calculateExtra(0,[20,20]),['Yalnızca bar']);
  assert.deepEqual(calculateExtra(1,[50,8,4]),['1.600 kg']);
  assert.equal(calculateExtra(2,[100]).at(-1),'%95 · 95 kg');
  assert.equal(calculateExtra(3,[100])[1],'%60 · 60 kg × 6');
  assert.deepEqual(calculateExtra(4,[120,80]),['1,5 × vücut ağırlığı']);
  assert.deepEqual(calculateExtra(5,[5,26,15]),['5:15 dk/km']);
  assert.deepEqual(calculateExtra(6,[80,15]),['68 kg']);
  assert.deepEqual(calculateExtra(7,[90,180]),['0,5']);
  for(const [index,args] of [[0,[19,20]],[0,[51,20]],[1,[10,1.1,3]],[2,[NaN]],[4,[100,0]],[5,[5,0,60]],[6,[85,100]],[7,[0,0]]]) assert.throws(()=>calculateExtra(index,args));
});

test('home strength tracks full history and the final session of the previous calendar week',()=>{
  const sample=kg=>saved(lift('Row',[set(1,kg,8)]));
  const days={'2025-01-01':sample(20),'2026-11-23':sample(30),'2026-11-29':sample(40),
    '2026-11-30':sample(45),[day]:sample(50)};
  const row=[...strengthHistory(days,day).values()][0];
  assert.equal(strengthComparison(row,false).first.date,'2025-01-01');
  const weekly=strengthComparison(row,true);
  assert.equal(weekly.first.date,'2026-11-29');
  assert.ok(Math.abs(weekly.result.change-25)<0.001);
  assert.equal(strengthComparison({...row,samples:[row.samples[0],weekly.last]},true).result,undefined);
});

test('active set edits stay in the session and only completed copies count', async () => {
  const {startSession, editSessionSet, workoutEntry} = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
  const plan = {day:'Pazartesi',name:'Test',exercises:[{options:['Row'],group:'Sırt',sets:2}]};
  const session = startSession(plan, day, 0);
  const exercise = session.exercises[0];
  const [first,second] = exercise.rows;
  Object.assign(first,{kg:'42.5',count:'8',done:true});
  exercise.rows = editSessionSet(exercise.rows,first.id,'duplicate');
  const copy = exercise.rows[1];
  assert.notEqual(copy.id,first.id);
  assert.deepEqual([copy.kg, copy.count, copy.done],['42.5','8',false]);
  assert.equal(exercise.rows[2],second);
  assert.equal(workoutEntry(session).lifts[0].sets.length,1);
  exercise.rows = editSessionSet(exercise.rows,first.id,'delete');
  assert.equal(workoutEntry(session).lifts.length,0);
  assert.equal(exercise.rows[0],copy);
  exercise.rows = editSessionSet(exercise.rows,second.id,'delete');
  exercise.rows = editSessionSet(exercise.rows,copy.id,'delete');
  assert.equal(exercise.rows.length,0);
  assert.equal(startSession(plan,'2026-12-11',0).exercises[0].rows.length,2);
});

test('program icons target the selected movement without changing saved groups', async () => {
  const { exerciseFocus } = await vite.ssrLoadModule('/components/fitness/exerciseFocus.ts');
  const { MuscleIcon } = await vite.ssrLoadModule('/components/fitness/MuscleIcon.tsx');
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const targets = new Map();
  for (const day of accountPlan()) for (const { group, options } of day.exercises) {
    for (const name of options) {
      const label = exerciseFocus(group, name);
      const icon = renderToStaticMarkup(createElement(MuscleIcon, { muscle: label }));
      assert.match(icon, /<path d="M[^"]+" fill="url\(#[^"]+-active\)"/, name);
      targets.set(name, label);
    }
  }
  for (const [name, label] of Object.entries({
    'Machine Shoulder Press': 'Ön omuz', 'Cable Lateral Raise': 'Yan omuz',
    'Head-Supported Dumbbell Rear Delt Fly': 'Arka omuz',
    'Incline DB Chest Press': 'Üst göğüs', 'DB Chest Press': 'Orta göğüs',
    'High to Low Cable Fly': 'Alt göğüs', Dips: 'Alt göğüs',
    'Lat Pulldown': 'Kanat', 'Wide Grip Machine Row': 'Orta sırt',
    'Hip Thrust': 'Kalça', 'DB Romanian Deadlift': 'Arka bacak ve kalça',
    'Cable Crunch': 'Üst karın', 'Hanging Leg Raise': 'Alt karın ve kalça fleksörleri',
  })) assert.equal(targets.get(name), label, name);
  assert.equal(exerciseFocus('Göğüs', 'Özel hareket'), 'Göğüs');
  assert.equal(exerciseFocus('Omuz', 'YAN OMUZ AÇIŞ'), 'Yan omuz');
});

test('editing one exercise produces a valid Firestore plan when optional fields are blank', async () => {
  const {initializeApp, deleteApp} = await import('firebase/app');
  const {getFirestore, writeBatch, doc} = await import('firebase/firestore');
  const app = initializeApp({projectId:'demo-local'}, 'plan-save-test');
  try {
    const db = getFirestore(app);
    const saved = structuredClone(accountPlan());
    saved[1].exercises[0].restSeconds = 0;
    saved[1].exercises[0].weightStepKg = 0;
    const latest = accountPlan(saved);
    const friday = structuredClone(latest[4]);
    const pushdown = friday.exercises.find(item => item.options[0].includes('Pushdown'));
    pushdown.options = ['Triceps Pushdown'];
    delete pushdown.restSeconds;
    const workoutPlan = latest.map((day, i) => i === 4 ? friday : day);
    // The SDK validates the payload synchronously. Never commit this batch.
    writeBatch(db).set(doc(db, 'users/test'), {workoutPlan}, {mergeFields:['workoutPlan']});
    const restored = accountPlan(workoutPlan);
    assert.equal(restored[1].exercises[0].restSeconds, 0);
    assert.equal(restored[1].exercises[0].weightStepKg, 0);
    assert.ok(restored[4].exercises.some(item => item.options[0] === 'Triceps Pushdown' && item.restSeconds === undefined));
  } finally {
    await deleteApp(app);
  }
});
