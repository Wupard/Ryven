import equal from 'fast-deep-equal';
import type { FitnessData, FitnessStore } from './data';
import { accountPlan, planDayIndex, type PlannedExercise, type PlanDay } from './workoutPlan';
import { shiftDate } from './trainingMetrics';
import { sameItem } from './exerciseCatalog';

export type WeekEdit = { day: number; key: string; replacement: PlannedExercise | null };
export type MovementScope = 'week' | 'permanent';
export const weekStart = (date:string) => shiftDate(date, -planDayIndex(date));

function slots(day: PlanDay) {
  const counts = new Map<string, number>();
  return day.exercises.map((exercise, index) => {
    const identity = JSON.stringify([day.id ?? day.day, exercise.group, exercise.options]);
    const occurrence = counts.get(identity) ?? 0;
    counts.set(identity, occurrence + 1);
    return { exercise, index, key: JSON.stringify([identity, occurrence]) };
  });
}

export function movementSlots(day:PlanDay, index:number, data:FitnessData, date:string) {
  const edits = data.movementWeek?.start === weekStart(date) ? data.movementWeek.edits : [];
  return slots(day).flatMap(slot => {
    const edit = edits.find(e => e.day === index && e.key === slot.key);
    if (edit?.replacement === null) return [];
    return [{ ...slot, exercise: edit?.replacement ?? slot.exercise, temporary: !!edit }];
  });
}

export function weekPlan(plan:readonly PlanDay[], data:FitnessData, date:string) {
  return plan.map((day,i) => ({...day, exercises:movementSlots(day,i,data,date).map(s=>s.exercise)}));
}

export function changeMovement(account:FitnessStore['account'], date:string, day:number,
  key:string, expected:PlannedExercise, replacement:PlannedExercise|null, scope:MovementScope, manual=false) {
  const plan = accountPlan(account.workoutPlan);
  const fitness = account.fitness ?? {};
  const start = weekStart(date);
  const visible = movementSlots(plan[day], day, fitness, date);
  const source = visible.find(s => s.key === key);
  if (!source || !equal(source.exercise, expected))
    throw new Error('Program değişti. Hareketi yeniden seç.');
  const duplicate = (e:PlannedExercise) => replacement && e.options.some(name => sameItem(
    {name,group:e.group},{name:replacement.options[0],group:replacement.group}));
  if (visible.some(s=>s.key!==key && duplicate(s.exercise)) ||
      (scope==='permanent' && plan[day].exercises.some((e,i)=>i!==source.index && duplicate(e))))
    throw new Error('Bu hareket günün programında zaten var.');
  const edits = (fitness.movementWeek?.start===start ? fitness.movementWeek.edits : [])
    .filter(e=>e.day!==day || e.key!==key);
  const patch:Partial<FitnessStore['account']> = {};
  if (manual && replacement) {
    const item = {name:replacement.options[0],group:replacement.group};
    const list = account.exerciseCatalog ?? [];
    if (!list.some(entry=>sameItem(entry,item))) patch.exerciseCatalog = [...list,item];
  }
  if (scope==='week') edits.push({day,key,replacement});
  else {
    const exercises = [...plan[day].exercises];
    exercises.splice(source.index,1,...(replacement ? [replacement] : []));
    patch.workoutPlan = plan.map((d,i)=>i!==day ? d : {...d, exercises, customMovements:true,
      ...(!exercises.length ? {restDay:true as const,name:'Dinlenme'} : {})});
  }
  if (scope==='week' || source.temporary) patch.fitness = {...fitness,movementWeek:{start,edits}};
  return patch;
}
