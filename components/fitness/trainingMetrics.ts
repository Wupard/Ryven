import { dayKey, Day, Lift, LiftSet, WorkoutEntry } from './data';

export function shiftDate(date: string, offset: number) {
  const result = new Date(date + 'T12:00:00');
  result.setDate(result.getDate() + offset);
  return dayKey(result);
}

export function movementKey(lift: Pick<Lift, 'group' | 'name'>) {
  return JSON.stringify([lift.group, lift.name]);
}

export function recordedSets(lift?: Lift): LiftSet[] {
  return lift && Array.isArray(lift.sets)
    ? lift.sets.filter(set => set && typeof set === 'object')
    : [];
}

export function recordedWorkouts(day?: Day): WorkoutEntry[] {
  return Array.isArray(day?.workouts) ? day.workouts.filter(Boolean) : [];
}

export function recordedLifts(workout?: WorkoutEntry): Lift[] {
  return Array.isArray(workout?.lifts)
    ? workout.lifts.filter(lift => typeof lift?.name === 'string' && typeof lift.group === 'string')
    : [];
}

export function recordedNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export function liftSessions(days: Record<string, Day> = {}, through: string, from = '') {
  return Object.entries(days).filter(([date]) => date >= from && date <= through)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([date, day]) => recordedWorkouts(day).flatMap(workout =>
      recordedLifts(workout).map(lift => ({ date, lift, workout }))));
}

export function findRecordedSet(sets: LiftSet[], number: number) {
  return sets.find(set => recordedNumber(set.number) === number);
}

export function weightIncrease(sets: LiftSet[], plannedSets: number, target: string, step: number) {
  const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec(target.trim());
  if (!match || step <= 0) return undefined;
  const lower = Number(match[1]);
  const upper = Number(match[2] ?? match[1]);
  if (lower < 1 || upper < lower || !Number.isSafeInteger(upper)) return undefined;

  const firstWeight = recordedNumber(findRecordedSet(sets, 1)?.kg);
  if (firstWeight === undefined || firstWeight <= 0) return undefined;
  for (let number = 1; number <= plannedSets; number++) {
    const set = findRecordedSet(sets, number);
    if (!set || !('reps' in set) || recordedNumber(set.kg) !== firstWeight) return undefined;
    const reps = recordedNumber(set.reps);
    if (reps === undefined || !Number.isInteger(reps) || reps < upper) return undefined;
  }
  const kg = Number((firstWeight + step).toFixed(2));
  if (Number.isFinite(kg) && kg > firstWeight) return { kg, upper, step };
}

export function estimatedMax(set: LiftSet) {
  const reps = 'reps' in set ? recordedNumber(set.reps) : undefined;
  const kg = recordedNumber(set.kg);
  if (reps === undefined || !Number.isInteger(reps) || reps < 1 || reps > 12 || kg === undefined || kg <= 0) return undefined;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export function bestSet(sets: LiftSet[]) {
  return sets.reduce<LiftSet | undefined>((best, set) => {
    if (!best) return set;
    const score = (entry: LiftSet) => estimatedMax(entry) ?? recordedNumber(entry.kg) ?? 0;
    if (score(set) !== score(best)) return score(set) > score(best) ? set : best;
    const count = (entry: LiftSet) => recordedNumber('reps' in entry ? entry.reps : entry.seconds) ?? 0;
    return count(set) > count(best) ? set : best;
  }, undefined);
}

const format = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
export const metric = (value: number) => format.format(value);
export function setCountLabel(set: LiftSet) {
  const timed = 'seconds' in set;
  const value = recordedNumber(timed ? set.seconds : set.reps);
  return value === undefined ? '—' : `${value} ${timed ? 'sn' : 'tekrar'}`;
}

export function setLabel(set: LiftSet) {
  const count = setCountLabel(set);
  const kg = recordedNumber(set.kg);
  return kg === undefined ? count : `${metric(kg)} kg × ${count}`;
}
