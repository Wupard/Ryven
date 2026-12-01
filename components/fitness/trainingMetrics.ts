import { dayKey, Day, Lift, LiftSet } from './data';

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

export function liftSessions(days: Record<string, Day> = {}, through: string) {
  return Object.entries(days).filter(([date]) => date <= through)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([date, day]) => (day.workouts ?? []).flatMap(workout =>
      (workout.lifts ?? []).filter(Boolean).map(lift => ({ date, lift, workout }))));
}

export function estimatedMax(set: LiftSet) {
  if (!('reps' in set) || !set.kg || set.reps < 1 || set.reps > 12) return undefined;
  return set.reps === 1 ? set.kg : set.kg * (1 + set.reps / 30);
}

export function bestSet(sets: LiftSet[]) {
  return sets.reduce<LiftSet | undefined>((best, set) => {
    if (!best) return set;
    const score = (entry: LiftSet) => estimatedMax(entry) ?? entry.kg ?? 0;
    if (score(set) !== score(best)) return score(set) > score(best) ? set : best;
    const count = (entry: LiftSet) => 'reps' in entry ? entry.reps : entry.seconds;
    return count(set) > count(best) ? set : best;
  }, undefined);
}

const format = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
export const metric = (value: number) => format.format(value);
export function setLabel(set: LiftSet) {
  const count = 'reps' in set ? `${set.reps} tekrar` : `${set.seconds} sn`;
  return set.kg === undefined ? count : `${metric(set.kg)} kg × ${count}`;
}
