import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false}});
after(()=>vite.close());
const {weightAdvice,warmupSets,muscleVolume,workoutReport,goalTrend}=await vite.ssrLoadModule('/components/fitness/intelligence.ts');
const {portion,searchFoods}=await vite.ssrLoadModule('/components/fitness/foodCatalog.ts');
const movement={name:'Bench',group:'Göğüs'};
const entry=(id,reps,kg=80,rir)=>({id,name:'Upper',completed:true,lifts:[{...movement,sets:[1,2,3].map(number=>({number,kg,reps,rir}))}]});
const date='2026-12-07';
const { previousExerciseSet } = await vite.ssrLoadModule('/components/fitness/trainingMetrics.ts');
const set = (kg, reps, number = 1) => ({ number, kg, reps });

test('weight advice lowers below six reps, stays hidden at six, and raises from seven', () => {
  assert.equal(weightAdvice(undefined, 2.5), undefined);
  assert.equal(weightAdvice({ number: 1, kg: 75, seconds: 8 }, 2.5), undefined);
  assert.equal(weightAdvice(set(undefined, 8), 2.5), undefined);
  assert.equal(weightAdvice(set(75, 6), 2.5), undefined);
  assert.deepEqual(weightAdvice(set(75, 5), 2.5), {
    kg: 72.5, direction: 'decrease', previousKg: 75, previousReps: 5,
  });
  for (const reps of [7, 8, 10]) {
    assert.deepEqual(weightAdvice(set(75, reps), 2.5), {
      kg: 77.5, direction: 'increase', previousKg: 75, previousReps: reps,
    });
  }
  assert.equal(weightAdvice(set(1, 5), 2.5).kg, 0);
  assert.equal(weightAdvice(set(75, 8), 0).kg, undefined);
});

test('previous set uses the newest matching workout and its last valid set', () => {
  const latest = set(75, 6, 2);
  const current = entry('current', 9, 100);
  const days = {
    '2026-11-10': { workouts: [entry('older', 8, 60)] },
    [date]: { workouts: [
      { id: 'recent', lifts: [{ ...movement, sets: [latest, set(70, 8), set(100, 0, 3)] }] },
      current,
    ] },
  };
  assert.equal(previousExerciseSet(days, date, movement, false, current.id), latest);
  assert.equal(previousExerciseSet(days, date, movement, true), undefined);
  assert.equal(previousExerciseSet(days, date, { ...movement, group: 'Sırt' }, false), undefined);
  assert.equal(previousExerciseSet(days, '2026-12-06', movement, false), days['2026-11-10'].workouts[0].lifts[0].sets[2]);
});

test('weekly muscle totals count recorded sets from an unfinished workout within the week', () => {
  const days = {
    '2026-12-06': { workouts: [entry('last-week', 8)] },
    '2026-12-07': { workouts: [{ ...entry('partial', 6), completed: false }] },
  };
  const weekly = muscleVolume(days, '2026-12-08', undefined, 2);
  assert.equal(weekly.find(row => row.group === 'Göğüs').done, 3);
});

test('warmups use two ramps for compound lifts and one for isolation', () => {
  assert.deepEqual(warmupSets(34, 'Chest Press Machine', 2.5), [{kg:28,reps:6},{kg:32,reps:3}]);
  assert.deepEqual(warmupSets(20, 'Cable Lateral Raise'), [{kg:15,reps:6}]);
  assert.deepEqual(warmupSets(20, 'Dumbbell Shoulder Press'), [{kg:16,reps:6},{kg:19,reps:3}]);
  const sets = warmupSets(80, 'Squat', 2.5);
  assert.equal(sets.length, 2);
  assert.ok(sets.every(s => s.kg < 80 && s.kg > 0 && s.kg % 2.5 === 0));
  assert.deepEqual(warmupSets(0, 'Press'), []);
  assert.deepEqual(warmupSets(10, 'Press', 10), []);
  assert.deepEqual(warmupSets(10, 'Press', 5), [{kg:5,reps:6}]);
});

test('work sets take priority over warmup records', () => {
  const previous = entry('prev', 8, 34);
  previous.lifts[0].sets.push({...set(28, 6, 4), warmup:true});
  assert.equal(previousExerciseSet({[date]:{workouts:[previous]}},date,movement,false).kg,34);
});
test('muscle and report count actual working sets',()=>{const a=entry('a',8);const days={[date]:{workouts:[a]}};assert.equal(muscleVolume(days,date).find(r=>r.group==='Göğüs').done,3);assert.equal(workoutReport(a,days,date).volume,1920);});
test('food search handles Turkish letters and portion conversion',()=>{const f=searchFoods('pirinc pismis')[0];assert.ok(f);assert.equal(portion(f,150).kcal,195);assert.equal(portion(f,-5),undefined);});
test('trend needs enough measurements and direction',()=>{assert.equal(goalTrend({},date,'weight',80).eta,undefined);const days={'2026-11-16':{measurement:{weight:100}},'2026-11-23':{measurement:{weight:99}},'2026-11-30':{measurement:{weight:98}},[date]:{measurement:{weight:97}}};assert.equal(goalTrend(days,date,'weight',95).eta,'2026-12-21');assert.equal(goalTrend(days,date,'weight',105).eta,undefined);});

test('same-day report recognizes earlier records before snapshot refresh',()=>{const prior=entry('prior',5),next=entry('next',8);assert.deepEqual(workoutReport(next,{[date]:{workouts:[prior]}},date).records,['Bench']);});

test('favorite portions scale every macro independently and preserve the saved meal', async () => {
  const { favoritePortion } = await vite.ssrLoadModule('/components/fitness/Nutrition.tsx');
  const meal = Object.freeze({ id: 'original', name: 'Kahvaltı · Yoğurt', kcal: 120, protein: 8, carbs: 7, fat: 4 });
  const copy = favoritePortion(meal, 1.5, 'new');
  assert.deepEqual(copy, { id: 'new', name: 'Kahvaltı · Yoğurt (1,5 porsiyon)', kcal: 180, protein: 12, carbs: 10.5, fat: 6 });
  assert.deepEqual(favoritePortion(meal, 1, 'second'), { ...meal, id: 'second' });
});
