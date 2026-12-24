import type { Day, Lift, LiftSet, WorkoutEntry } from './data';
import { liftSessions, movementKey, recordedSets, recordedLifts, recordedNumber, shiftDate, estimatedMax } from './trainingMetrics';
import { accountPlan, type PlanDay } from './workoutPlan';

export type TargetSettings = { fat?: number; waist?: number; movement?: string; strengthKg?: number; strengthReps?: number; deadline?: string };
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round = (v: number) => Math.round(v * 100) / 100;
export const weightTargetReps = 8;
export type WeightAdvice = { kg?: number; direction: 'decrease' | 'increase'; previousKg: number; previousReps: number };

export function weightAdvice(set: LiftSet | undefined, step: number): WeightAdvice | undefined {
  if (!set || !('reps' in set)) return undefined;
  const kg = recordedNumber(set.kg);
  const reps = recordedNumber(set.reps);
  if (!positive(kg) || !positive(reps) || !Number.isSafeInteger(reps) || reps === 6) return undefined;

  const direction = reps < 6 ? 'decrease' : 'increase';
  const suggestedKg = round(direction === 'decrease' ? Math.max(0, kg - step) : kg + step);
  return {
    direction, previousKg: kg, previousReps: reps,
    ...(positive(step) && Number.isFinite(suggestedKg) && suggestedKg !== kg ? { kg: suggestedKg } : {}),
  };
}

// Multi-joint lifts get a second, shorter ramp-up. Isolation work uses one set.
export function warmupSets(working: number, name: string, step = 1) {
  if (!positive(working)) return [];
  const compound = /\b(press|bench|squat|deadlift|rdl|row|pulldown|pull[- ]?up|dips?|hip thrust)\b/i.test(name);
  const plan = compound ? [[.82, 6], [.94, 3]] : [[.75, 6]];
  // A progression increment may not match the machine's actual stack (e.g. 34 kg).
  const unit = positive(step) && Math.abs(working / step - Math.round(working / step)) < 1e-6
    ? step : 1;
  const sets: { kg: number; reps: number }[] = [];
  for (const [fraction, reps] of plan) {
    const kg = round(Math.min(Math.round(working * fraction / unit), Math.ceil(working / unit) - 1) * unit);
    if (kg > 0 && kg < working && kg !== sets.at(-1)?.kg) sets.push({ kg, reps });
  }
  return sets;
}

export function validWorkingSets(lift: Lift) {
  return recordedSets(lift).filter(set => {
    const count = recordedNumber('seconds' in set ? set.seconds : set.reps);
    return !('warmup' in set && set.warmup) && !('warmUp' in set && set.warmUp)
      && !('completed' in set && set.completed === false)
      && positive(count) && Number.isSafeInteger(count)
      && (set.kg == null || !String(set.kg).trim() || (recordedNumber(set.kg) ?? -1) >= 0);
  });
}
export function matchesMuscleGroup(group: string, selected: string) {
  return group === selected || group.split(' / ').includes(selected);
}
export function muscleVolume(days: Record<string, Day> | undefined, date: string, plan?: readonly PlanDay[], period=7) {
  const groups = new Map<string,{group:string;done:number;planned:number}>();
  const get = (group:string) => { const row=groups.get(group) ?? {group,done:0,planned:0};groups.set(group,row);return row; };
  for (const day of accountPlan(plan)) for (const e of day.exercises) get(e.group).planned += e.sets;
  for (const { lift } of liftSessions(days, date, period ? shiftDate(date, 1 - period) : '')) get(lift.group).done += validWorkingSets(lift).length;
  return [...groups.values()].sort((a,b)=>b.done-a.done || a.group.localeCompare(b.group,'tr'));
}
export function workoutReport(workout: WorkoutEntry, days: Record<string, Day> | undefined, date: string) {
  const lifts = recordedLifts(workout), sets = lifts.flatMap(validWorkingSets);
  const dayWorkouts = days?.[date]?.workouts ?? [];
  const index = dayWorkouts.findIndex(w=>w.id===workout.id);
  const previous = liftSessions(days,date).filter(s=>s.workout.id!==workout.id && s.workout.completed!==false && (s.date<date || (index<0 || dayWorkouts.findIndex(w=>w.id===s.workout.id)<index)));
  const records = lifts.flatMap(lift=>{
    const prior=previous.filter(s=>movementKey(s.lift)===movementKey(lift)).flatMap(s=>validWorkingSets(s.lift)).flatMap(s=>estimatedMax(s,lift.name)??[]);
    const current=validWorkingSets(lift).flatMap(s=>estimatedMax(s,lift.name)??[]);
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
