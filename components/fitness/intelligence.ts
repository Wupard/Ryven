import type { Day, Lift, LiftSet, WorkoutEntry } from './data';
import { liftSessions, movementKey, recordedSets, recordedLifts, recordedNumber, shiftDate, estimatedMax } from './trainingMetrics';
import { accountPlan, type PlanDay } from './workoutPlan';

export type TargetSettings = { fat?: number; waist?: number; movement?: string; strengthKg?: number; strengthReps?: number; deadline?: string };
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round = (v: number) => Math.round(v * 100) / 100;
export function weightAdvice(days: Record<string, Day> | undefined, date: string, movement: Pick<Lift,'name'|'group'>, sets: number, target: string | undefined, step: number) {
  const m = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec((target ?? '').trim());
  if (!m || !Number.isInteger(sets) || sets < 1 || !Number.isFinite(step) || step < 0) return undefined;
  const low = Number(m[1]), high = Number(m[2] ?? m[1]);
  if (low < 1 || high < low || high > 100) return undefined;
  const history = liftSessions(days, date).filter(s => movementKey(s.lift) === movementKey(movement) && s.workout.completed !== false);
  const latest = history.at(-1);
  if (!latest) return undefined;
  const rows = recordedSets(latest.lift).filter(s => 'reps' in s && positive(recordedNumber(s.kg)) && positive(recordedNumber(s.reps)));
  if (!rows.length) return undefined;
  const kg = recordedNumber(rows[0].kg)!;
  const work = rows.filter(s => recordedNumber(s.kg) === kg);
  const all = work.length >= sets && Array.from({length:sets},(_,i)=>work.find(s=>s.number===i+1)).every(s=>s && 'reps' in s && s.reps>=high && (s.rir===undefined || s.rir>=1));
  const missed = work.length >= sets && work.slice(0,sets).filter(s => 'reps' in s && s.reps < low).length >= Math.ceil(sets/2);
  const previous = history.at(-2);
  const previousMiss = previous && recordedSets(previous.lift).filter(s => 'reps' in s && s.kg === kg && s.reps < low).length >= Math.ceil(sets/2);
  const stale = latest.date < shiftDate(date,-21);
  if (!stale && all && step > 0 && step <= kg * .1) return { kg: round(kg+step), low, high, date: latest.date, reason: 'Son seansta tüm çalışma setleri üst tekrar hedefine ulaştı. Artışı sadece formun uygunsa dene.' };
  if (!stale && missed && previousMiss && step > 0 && kg > step) return { kg: round(kg-step), low, high, date: latest.date, reason: 'İki seansta alt tekrar hedefi karşılanmadı. Bir kademe azaltmayı değerlendir.' };
  return { kg, low, high, date: latest.date, reason: stale ? 'Son kayıt 21 günden eski. Önce mevcut kapasiteni kontrol et.' : 'Ağırlığı koru; hedef aralıkta tekrar ve kontrollü formu geliştir.' };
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
