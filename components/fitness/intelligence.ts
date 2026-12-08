import type { Day, Lift, LiftSet, WorkoutEntry } from './data';
import { findRecordedSet, liftSessions, movementKey, recordedSets, recordedLifts, recordedNumber, shiftDate, estimatedMax } from './trainingMetrics';
import { accountPlan, type PlanDay } from './workoutPlan';

export type TargetSettings = { fat?: number; waist?: number; movement?: string; strengthKg?: number; strengthReps?: number; deadline?: string };
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round = (v: number) => Math.round(v * 100) / 100;
export type WeightAdvice = { kg: number; reps: number; reason: string };

function firstWorkSet(set: LiftSet | undefined) {
  if (!set || !('reps' in set) || 'seconds' in set) return undefined;
  const kg = recordedNumber(set.kg), reps = recordedNumber(set.reps);
  if (kg === undefined || kg <= 0 || reps === undefined || !Number.isSafeInteger(reps) || reps < 1) return undefined;
  return { kg, reps };
}

export function weightAdvice(days: Record<string, Day> | undefined, date: string, movement: Pick<Lift, 'name' | 'group'>,
  target: string | undefined, step: number, current?: { firstSet?: LiftSet; workout?: WorkoutEntry }): WeightAdvice | undefined {
  if (!Number.isFinite(step) || step < 0) return undefined;
  const range = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec((target ?? '').trim());
  const low = range ? Number(range[1]) : 6;
  const high = range ? Number(range[2] ?? range[1]) : 8;
  if (low < 1 || high < low || high > 100) return undefined;

  const key = movementKey(movement);
  const byWorkout = new Map<WorkoutEntry, { kg: number; reps: number }>();
  for (const { lift, workout } of liftSessions(days, date)) {
    if (workout === current?.workout || movementKey(lift) !== key) continue;
    const first = firstWorkSet(findRecordedSet(recordedSets(lift), 1));
    if (first) byWorkout.set(workout, first);
  }
  const history = [...byWorkout.values()];
  const first = firstWorkSet(current?.firstSet);
  const latest = first ?? history.at(-1);
  if (!latest || history.length + Number(Boolean(first)) < 2) return undefined;

  if (latest.reps < low) {
    const decreased = round(latest.kg - step);
    const previous = [...history].reverse().find(set => set.kg < latest.kg && set.reps >= low);
    const kg = step > 0 && decreased > 0 ? decreased : previous?.kg;
    if (kg !== undefined && kg < latest.kg) return {
      kg, reps: low,
      reason: first ? 'İlk set alt hedefin altında kaldı. Kalan setlerde ağırlığı azalt.'
        : 'Son ilk set alt hedefin altında kaldı. Bu sette ağırlığı azalt.',
    };
    return { ...latest, reason: 'Tekrar önerisi bu ağırlıkta kaydettiğin ilk sete dayanıyor.' };
  }

  const increased = round(latest.kg + step);
  if (!first && latest.reps >= high && increased > latest.kg) return {
    kg: increased, reps: low, reason: 'Son antrenmanın ilk setinde üst hedefe ulaştın. Yeni ağırlıkla alt hedeften başla.',
  };
  return {
    kg: latest.kg,
    reps: Math.min(high, latest.reps + (first ? 0 : 1)),
    reason: first ? 'İlk set hedef aralığında. Kalan setlerde bu ağırlığı koru.'
      : 'Aynı ağırlıkta üst tekrar hedefine doğru ilerle.',
  };
}
export function warmupSets(working: number, step: number) {
  if (!positive(working) || !positive(step) || step >= working) return [];
  const values = working >= step*12 ? [[.4,8],[.6,5],[.8,2]] : [[.5,6],[.75,3]];
  const seen = new Set<number>();
  return values.flatMap(([fraction,reps]) => {
    const kg = round(Math.floor(working*fraction/step)*step);
    if (kg <= 0 || kg >= working || seen.has(kg)) return [];
    seen.add(kg); return [{kg,reps}];
  });
}
export function validWorkingSets(lift: Lift) {
  return recordedSets(lift).filter(s => positive(recordedNumber('reps' in s ? s.reps : s.seconds)));
}
export function matchesMuscleGroup(group: string, selected: string) {
  return group === selected || group.split(' / ').includes(selected);
}
export function muscleVolume(days: Record<string, Day> | undefined, date: string, plan?: readonly PlanDay[], period=7) {
  const groups = new Map<string,{group:string;done:number;planned:number}>();
  const get = (group:string) => { const row=groups.get(group) ?? {group,done:0,planned:0};groups.set(group,row);return row; };
  for (const day of accountPlan(plan)) for (const e of day.exercises) get(e.group).planned += e.sets;
  for (const { lift } of liftSessions(days, date, shiftDate(date, 1 - period))) get(lift.group).done += validWorkingSets(lift).length;
  return [...groups.values()].sort((a,b)=>b.done-a.done || a.group.localeCompare(b.group,'tr'));
}
export function workoutReport(workout: WorkoutEntry, days: Record<string, Day> | undefined, date: string) {
  const lifts = recordedLifts(workout), sets = lifts.flatMap(validWorkingSets);
  const dayWorkouts = days?.[date]?.workouts ?? [];
  const index = dayWorkouts.findIndex(w=>w.id===workout.id);
  const previous = liftSessions(days,date).filter(s=>s.workout.id!==workout.id && s.workout.completed!==false && (s.date<date || (index<0 || dayWorkouts.findIndex(w=>w.id===s.workout.id)<index)));
  const records = lifts.flatMap(lift=>{
    const prior=previous.filter(s=>movementKey(s.lift)===movementKey(lift)).flatMap(s=>validWorkingSets(s.lift)).flatMap(s=>estimatedMax(s)??[]);
    const current=validWorkingSets(lift).flatMap(s=>estimatedMax(s)??[]);
    return prior.length && current.length && Math.max(...current)>Math.max(...prior)+.01 ? [lift.name] : [];
  });
  return { exercises:lifts.length,sets:sets.length,reps:sets.reduce((n,s)=>n+('reps'in s?s.reps:0),0),volume:round(sets.reduce((n,s)=>n+('reps'in s?(recordedNumber(s.kg)??0)*s.reps:0),0)),minutes:workout.durationSeconds!==undefined?Math.round(workout.durationSeconds/60):workout.minutes,records };
}
export function goalTrend(days: Record<string,Day> | undefined,date:string,key:'weight'|'fat'|'waist',target?:number) {
  const values=Object.entries(days??{}).filter(([d,v])=>d<=date && positive(v.measurement?.[key])).sort(([a],[b])=>a.localeCompare(b)).map(([d,v])=>({date:d,value:v.measurement![key]!}));
  const current=values.at(-1);
  const recent=values.filter(v=>v.date>=shiftDate(date,-41));
  if(!current || !positive(target) || recent.length<4) return {current,eta:undefined as string|undefined,rate:undefined as number|undefined};
  const x=(d:string)=>Date.parse(d+'T00:00:00Z')/86400000;
  const start=x(recent[0].date);
  if(x(current.date)-start<14 || current.date<shiftDate(date,-7)) return {current,eta:undefined,rate:undefined};
  const xs=recent.map(v=>x(v.date)-start), ys=recent.map(v=>v.value);
  const mx=xs.reduce((a,b)=>a+b,0)/xs.length,my=ys.reduce((a,b)=>a+b,0)/ys.length;
  const slope=xs.reduce((n,v,i)=>n+(v-mx)*(ys[i]-my),0)/xs.reduce((n,v)=>n+(v-mx)**2,0);
  const remaining=(target-current.value)/slope;
  const eta=Number.isFinite(remaining)&&remaining>0&&remaining<=730?shiftDate(current.date,Math.ceil(remaining)):undefined;
  return {current,eta,rate:round(slope*7)};
}
