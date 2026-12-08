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
const firstSet = (kg, reps) => ({ number: 1, kg, reps });
const twoSessions = (kg, reps) => ({
  '2026-12-01': { workouts: [entry('older', 8, 20)] },
  '2026-12-05': { workouts: [entry('latest', reps, kg)] },
});
const suggest = (days, current, step = 2.5) => weightAdvice(days, date, movement, '6–8', step, current);
const proposed = advice => advice && [advice.kg, advice.reps];

test('first-set progression needs two records without a minimum number of days', () => {
  const days = twoSessions(20, 8);
  assert.deepEqual(proposed(suggest(days)), [22.5, 6]);
  assert.deepEqual(proposed(suggest(days, undefined, 5)), [25, 6]);
  assert.equal(suggest({ '2026-12-05': { workouts: [entry('only', 8, 20)] } }), undefined);
  const timed = { number: 1, seconds: 8, kg: 20 };
  assert.equal(suggest({ '2026-12-05': { workouts: [entry('only', 8, 20)] } }, { firstSet: timed }), undefined);
});

test('first set guides remaining loads and reaching the upper target increases the next starting load', () => {
  const days = twoSessions(20, 8);
  assert.deepEqual(proposed(suggest(days, { firstSet: firstSet(22.5, 6) })), [22.5, 6]);
  assert.deepEqual(proposed(suggest(days, { firstSet: firstSet(25, 4) })), [22.5, 6]);
  assert.deepEqual(proposed(suggest(days, { firstSet: firstSet(22.5, 8) })), [22.5, 8]);
  assert.deepEqual(proposed(suggest(twoSessions(22.5, 6))), [22.5, 7]);
  assert.deepEqual(proposed(suggest(twoSessions(22.5, 8))), [25, 6]);
  assert.deepEqual(proposed(suggest(twoSessions(25, 4))), [22.5, 6]);
});

test('a saved first set contributes once and can adapt with one earlier workout', () => {
  const workout = { ...entry('incomplete', 4, 25), completed: false };
  const days = { [date]: { workouts: [workout] } };
  const current = { workout, firstSet: workout.lifts[0].sets[0] };
  assert.equal(suggest(days, current), undefined);
  days['2026-12-05'] = { workouts: [entry('prior', 8, 20)] };
  assert.deepEqual(proposed(suggest(days, current)), [22.5, 6]);
});

test('weekly muscle totals count recorded sets from an unfinished workout within the week', () => {
  const days = {
    '2026-12-06': { workouts: [entry('last-week', 8)] },
    '2026-12-07': { workouts: [{ ...entry('partial', 6), completed: false }] },
  };
  const weekly = muscleVolume(days, '2026-12-08', undefined, 2);
  assert.equal(weekly.find(row => row.group === 'Göğüs').done, 3);
});

test('warmups are unique and below working weight',()=>{const sets=warmupSets(80,2.5);assert.equal(sets.length,3);assert.ok(sets.every(s=>s.kg<80&&s.kg>0));assert.deepEqual(warmupSets(0,2.5),[]);assert.deepEqual(warmupSets(10,10),[]);});
test('muscle and report count actual working sets',()=>{const a=entry('a',8);const days={[date]:{workouts:[a]}};assert.equal(muscleVolume(days,date).find(r=>r.group==='Göğüs').done,3);assert.equal(workoutReport(a,days,date).volume,1920);});
test('food search handles Turkish letters and portion conversion',()=>{const f=searchFoods('pirinc pismis')[0];assert.ok(f);assert.equal(portion(f,150).kcal,195);assert.equal(portion(f,-5),undefined);});
test('trend needs enough measurements and direction',()=>{assert.equal(goalTrend({},date,'weight',80).eta,undefined);const days={'2026-11-16':{measurement:{weight:100}},'2026-11-23':{measurement:{weight:99}},'2026-11-30':{measurement:{weight:98}},[date]:{measurement:{weight:97}}};assert.equal(goalTrend(days,date,'weight',95).eta,'2026-12-21');assert.equal(goalTrend(days,date,'weight',105).eta,undefined);});

test('same-day report recognizes earlier records before snapshot refresh',()=>{const prior=entry('prior',5),next=entry('next',8);assert.deepEqual(workoutReport(next,{[date]:{workouts:[prior]}},date).records,['Bench']);});
