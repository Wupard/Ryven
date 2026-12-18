import { dayKey, type Day, type Lift } from './data';
import { validWorkingSets } from './intelligence';
import { estimatedMax, liftSessions, movementKey, recordedNumber, shiftDate } from './trainingMetrics';
import { planDayIndex } from './workoutPlan';

export type Effort = { date: string; kg?: number; reps: number; number: number; max?: number };
export type Result = { workout?: string; date: string; sets: Effort[]; records: PersonalRecord[] };
export type PersonalRecord = {
  kind: 'Ağırlık' | 'Tekrar' | 'Tahmini 1RM';
  set: Effort;
  prior?: Effort;
  key: string;
};
export type Movement = { name: string; group: string; results: Result[] };
export const keyOf = (lift: Pick<Lift, 'group' | 'name' | 'customId'>) =>
  lift.customId ? JSON.stringify([lift.group, lift.name, lift.customId]) : movementKey(lift);

export function performanceHistory(days: Record<string, Day> | undefined, today: string) {
  const movements = new Map<string, Movement>();
  const best = new Map<string, { weight?: Effort; max?: Effort; reps: Map<number | undefined, Effort> }>();
  const monday = shiftDate(today, -planDayIndex(today));
  let weekly: PersonalRecord | undefined;
  for (const { date, workout, lift } of liftSessions(days, today)) {
    if (dayKey(new Date(date + 'T12:00:00')) !== date || workout.inProgress || workout.completed === false)
      continue;
    const key = keyOf(lift);
    const movement = movements.get(key) ?? { group: lift.group, name: lift.name, results: [] as Result[] };
    const sets: Effort[] = validWorkingSets(lift).flatMap((s) => {
      const reps = 'reps' in s ? recordedNumber(s.reps) : undefined;
      const kg = recordedNumber(s.kg);
      if (
        (s.kg != null && String(s.kg).trim() && kg === undefined) ||
        ('completed' in s && s.completed === false) ||
        !reps ||
        !Number.isSafeInteger(reps) ||
        (kg ?? 0) < 0 ||
        ('warmUp' in s && s.warmUp)
      )
        return [];
      return [{ date, kg, reps, number: s.number, max: estimatedMax(s, lift.name) }];
    });
    if (!sets.length) continue;
    const prior = best.get(key) ?? { reps: new Map<number | undefined, Effort>() };
    const records: PersonalRecord[] = [];
    const weight = sets.filter((s) => s.kg).sort((a, b) => b.kg! - a.kg! || b.reps - a.reps)[0];
    const max = sets.filter((s) => s.max).sort((a, b) => b.max! - a.max!)[0];
    if (weight && weight.kg! > (prior.weight?.kg ?? 0)) {
      records.push({ kind: 'Ağırlık', set: weight, prior: prior.weight, key });
      prior.weight = weight;
    }
    const byLoad = new Map<number | undefined, Effort>();
    for (const s of sets) if (s.reps > (byLoad.get(s.kg)?.reps ?? 0)) byLoad.set(s.kg, s);
    for (const [kg, set] of byLoad) {
      const previous = prior.reps.get(kg);
      if (set.reps <= (previous?.reps ?? 0)) continue;
      if (previous || (!kg && !weight)) records.push({ kind: 'Tekrar', set, prior: previous, key });
      prior.reps.set(kg, set);
    }
    if (max && max.max! > (prior.max?.max ?? 0) + 0.01) {
      if (prior.max) records.push({ kind: 'Tahmini 1RM', set: max, prior: prior.max, key });
      prior.max = max;
    }
    if (date >= monday && records.length) {
      const candidate = records.find((r) => r.prior) ?? records[0];
      if (!weekly?.prior || candidate.prior) weekly = candidate;
    }
    movement.results.push({ date, sets, records, workout: workout.name });
    movements.set(key, movement);
    best.set(key, prior);
  }
  return { movements, weekly };
}
export type History = ReturnType<typeof performanceHistory>;
