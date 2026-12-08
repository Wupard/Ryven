import type { Day, Lift, LiftSet, WorkoutEntry } from './data';
import { findRecordedSet, liftSessions, movementKey, recordedSets, recordedLifts, recordedNumber, shiftDate, estimatedMax } from './trainingMetrics';
import { accountPlan, type PlanDay } from './workoutPlan';

export type TargetSettings = { fat?: number; waist?: number; movement?: string; strengthKg?: number; strengthReps?: number; deadline?: string };
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round = (v: number) => Math.round(v * 100) / 100;
type WeightSession = { date: string; kg: number; reps: number; readyToIncrease: boolean };
export type WeightAdvice = { kg: number; reps: number; reason: string };

function workingWeight(lift: Lift, sets: number, upperTarget: number | undefined) {
  const byWeight = new Map<number, { reps: number; rir?: number }[]>();
  const records = recordedSets(lift);
  for (let number = 1; number <= sets; number++) {
    const set = findRecordedSet(records, number);
    if (!set || !('reps' in set) || 'seconds' in set) continue;
    const kg = recordedNumber(set.kg), reps = recordedNumber(set.reps);
    if (kg === undefined || kg <= 0 || reps === undefined || !Number.isSafeInteger(reps) || reps < 1) continue;
    const work = byWeight.get(kg) ?? [];
    work.push({ reps, rir: recordedNumber(set.rir) });
    byWeight.set(kg, work);
  }
  // Prefer the load used for the most sets. A heavier single set is not the working load.
  const entry = [...byWeight].sort(([aKg, a], [bKg, b]) => b.length - a.length || aKg - bKg)[0];
  if (!entry) return undefined;
  const [kg, work] = entry;
  const reps = Math.min(...work.map(set => set.reps));
  return {
    kg, reps,
    readyToIncrease: upperTarget !== undefined && reps >= upperTarget && work.length === sets
      && work.every(set => set.rir === undefined || set.rir >= 1),
  };
}

export function weightAdvice(days: Record<string, Day> | undefined, date: string, movement: Pick<Lift, 'name' | 'group'>,
  sets: number, target: string | undefined, step: number): WeightAdvice | undefined {
  if (!Number.isInteger(sets) || sets < 1 || !Number.isFinite(step) || step < 0) return undefined;
  const range = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec((target ?? '').trim());
  const low = range ? Number(range[1]) : undefined;
  const high = range ? Number(range[2] ?? range[1]) : undefined;
  if (low !== undefined && high !== undefined && (low < 1 || high < low || high > 100)) return undefined;

  const movementId = movementKey(movement);
  const byDate = new Map<string, WeightSession>();
  for (const session of liftSessions(days, date, shiftDate(date, -41))) {
    if (movementKey(session.lift) !== movementId) continue;
    const work = workingWeight(session.lift, sets, high);
    if (work) byDate.set(session.date, { date: session.date, ...work });
  }
  const history = [...byDate.values()];
  const latest = history.at(-1);
  if (!latest || history[0].date > shiftDate(latest.date, -14) || latest.date < shiftDate(date, -21)) return undefined;

  const atWeight = history.filter(session => session.kg === latest.kg);
  const recentReps = atWeight.slice(-3).map(session => session.reps).sort((a, b) => a - b);
  const supportedReps = Math.min(latest.reps, recentReps[Math.floor((recentReps.length - 1) / 2)]);
  if (low !== undefined && high !== undefined && latest.reps < low) {
    const lastAtEachWeight = new Map(history.map(session => [session.kg, session]));
    const proven = [...lastAtEachWeight.values()].filter(session => session.kg < latest.kg && session.reps >= low)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (proven) return { kg: proven.kg, reps: Math.min(high, proven.reps), reason: 'Son ağırlıkta tekrar hedefi karşılanmadı. Öneri, daha önce hedefi karşıladığın bir ağırlığa dayanıyor.' };

    if (step > 0) {
      // Estimate a lower working weight from the reps achieved and round down by the equipment increment.
      const estimated = latest.kg * (30 + supportedReps) / (30 + low);
      const stepsDown = Math.ceil((latest.kg - estimated) / step);
      const kg = round(latest.kg - stepsDown * step);
      if (kg > 0 && kg < latest.kg) return { kg, reps: low, reason: 'Son ağırlıkta tekrar hedefi karşılanmadı. Daha düşük bir ağırlıkla alt hedefi dene.' };
    }
    return { kg: latest.kg, reps: supportedReps, reason: 'Tekrar önerisi bu ağırlıkta kaydedebildiğin tekrarlara dayanıyor.' };
  }

  const previous = history.at(-2);
  const increased = round(latest.kg + step);
  if (low !== undefined && previous?.kg === latest.kg && previous.readyToIncrease && latest.readyToIncrease
    && increased > latest.kg && step <= latest.kg * .1
    && latest.kg * (30 + supportedReps) >= increased * (30 + low)) {
    return { kg: increased, reps: low, reason: 'Son iki seansta üst tekrar hedefini karşıladın. Yeni ağırlıkla alt hedeften başla.' };
  }
  return { kg: latest.kg, reps: Math.min(high ?? supportedReps, supportedReps), reason: 'Öneri, bu ağırlıktaki son set kayıtlarına dayanıyor.' };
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
export function muscleVolume(days: Record<string, Day> | undefined, date: string, plan?: readonly PlanDay[], period=7) {
  const groups = new Map<string,{group:string;done:number;planned:number}>();
  const get = (group:string) => { const row=groups.get(group) ?? {group,done:0,planned:0};groups.set(group,row);return row; };
  for (const day of accountPlan(plan)) for (const e of day.exercises) get(e.group).planned += e.sets;
  for (const s of liftSessions(days,date,shiftDate(date,1-period))) if(s.workout.completed!==false) get(s.lift.group).done += validWorkingSets(s.lift).length;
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
