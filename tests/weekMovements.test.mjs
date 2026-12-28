import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
});
after(() => vite.close());

const { weekPlan, movementSlots, changeMovement } = await vite.ssrLoadModule('/components/fitness/weekMovements.ts');
const { accountPlan } = await vite.ssrLoadModule('/components/fitness/workoutPlan.ts');
const { startSession } = await vite.ssrLoadModule('/components/fitness/activeWorkout.ts');
const { weekOrder } = await vite.ssrLoadModule('/components/fitness/FlexWeek.tsx');
const date = '2026-12-29';
const replacement = { group:'Karın', options:['Ab Wheel'], sets:4, target:'12', startingKg:5 };
const plan = accountPlan();
const [first,second] = movementSlots(plan[1],1,{},date);
test('replacement follows the original training day after swaps and expires next Monday',()=>{
  const account = {fitness:{weekOrders:{'2026-12-28':[0,2,1,3,4,5,6]}}};
  const patch = changeMovement(account,date,1,first.key,first.exercise,replacement,'week');
  assert.equal(patch.workoutPlan,undefined);
  const sunday = '2027-01-03';
  const order = weekOrder(patch.fitness,sunday);
  const session = startSession(weekPlan(plan,patch.fitness,sunday)[order[2]],sunday,2);
  assert.equal(session.exercises[0].name,'Ab Wheel');
  assert.equal(session.exercises[0].rows.length,4);
  assert.equal(session.exercises[0].rows[0].kg,'5');
  assert.deepEqual(weekPlan(plan,patch.fitness,'2027-01-04'),plan);
});
test('weekly deletion keeps subsequent permanent changes aligned',()=>{
  const temp = changeMovement({},date,1,first.key,first.exercise,null,'week');
  const saved = {...temp,...changeMovement(temp,date,1,second.key,second.exercise,replacement,'permanent')};
  const template = accountPlan(saved.workoutPlan);
  assert.deepEqual(weekPlan(template,saved.fitness,date)[1].exercises[0],replacement);
  assert.deepEqual(template[1].exercises[0],first.exercise);
  assert.deepEqual(template[1].exercises[1],replacement);
});
test('explicit removal survives rear delt migration and conflicting edits are rejected',()=>{
  const rear = movementSlots(plan[1],1,{},date).find(s=>s.exercise.group==='Arka omuz');
  const patch = changeMovement({},date,1,rear.key,rear.exercise,null,'permanent');
  assert.equal(accountPlan(patch.workoutPlan)[1].exercises.length,plan[1].exercises.length-1);
  assert.throws(()=>changeMovement(patch,date,1,rear.key,rear.exercise,null,'week'));
  assert.throws(()=>changeMovement({},date,1,first.key,first.exercise,second.exercise,'week'));
});
