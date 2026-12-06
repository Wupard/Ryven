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
test('progression requires complete upper targets, respects RIR and configured step',()=>{
 const days={'2026-12-05':{workouts:[entry('a',8)]}};
 assert.equal(weightAdvice(days,date,movement,3,'5–8',2.5).kg,82.5);
 assert.equal(weightAdvice(days,date,movement,3,'5–8',0).kg,80);
 assert.equal(weightAdvice({'2026-12-05':{workouts:[entry('b',8,80,0)]}},date,movement,3,'5–8',2.5).kg,80);
 assert.equal(weightAdvice({},date,movement,3,'5–8',2.5),undefined);
 assert.equal(weightAdvice({'2026-11-01':{workouts:[entry('a',8)]}},date,movement,3,'5–8',2.5).kg,80);
});
test('warmups are unique and below working weight',()=>{const sets=warmupSets(80,2.5);assert.equal(sets.length,3);assert.ok(sets.every(s=>s.kg<80&&s.kg>0));assert.deepEqual(warmupSets(0,2.5),[]);assert.deepEqual(warmupSets(10,10),[]);});
test('muscle and report count actual working sets',()=>{const a=entry('a',8);const days={[date]:{workouts:[a]}};assert.equal(muscleVolume(days,date).find(r=>r.group==='Göğüs').done,3);assert.equal(workoutReport(a,days,date).volume,1920);});
test('food search handles Turkish letters and portion conversion',()=>{const f=searchFoods('pirinc pismis')[0];assert.ok(f);assert.equal(portion(f,150).kcal,195);assert.equal(portion(f,-5),undefined);});
test('trend needs enough measurements and direction',()=>{assert.equal(goalTrend({},date,'weight',80).eta,undefined);const days={'2026-11-16':{measurement:{weight:100}},'2026-11-23':{measurement:{weight:99}},'2026-11-30':{measurement:{weight:98}},[date]:{measurement:{weight:97}}};assert.equal(goalTrend(days,date,'weight',95).eta,'2026-12-21');assert.equal(goalTrend(days,date,'weight',105).eta,undefined);});

test('same-day report recognizes earlier records before snapshot refresh',()=>{const prior=entry('prior',5),next=entry('next',8);assert.deepEqual(workoutReport(next,{[date]:{workouts:[prior]}},date).records,['Bench']);});
