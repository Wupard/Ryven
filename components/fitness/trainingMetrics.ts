import { dayKey, Day, Lift, LiftSet, WorkoutEntry } from './data';
import { completedExercises, planDayIndex, workoutMatchesPlan, type PlanDay } from './workoutPlan';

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

export function setHistoryPoints(sessions: { date: string; workout: string; sets: LiftSet[] }[]) {
  return sessions.flatMap(({ date, workout, sets }) => sets.flatMap(set => {
    const weight = recordedNumber(set.kg);
    const reps = 'reps' in set ? recordedNumber(set.reps) : undefined;
    const seconds = 'seconds' in set ? recordedNumber(set.seconds) : undefined;
    const count = seconds ?? reps;
    if (count === undefined || !Number.isSafeInteger(count) || count < 1) return [];
    return [{
      date, weight: weight !== undefined && weight >= 0 ? weight : undefined, reps, seconds,
      detail: `${workout} · ${set.number}. set · ${setLabel(set)}`,
    }];
  }));
}

export function findRecordedSet(sets: LiftSet[], number: number) {
  return sets.find(set => recordedNumber(set.number) === number);
}

export function lastMatchingSet(sets: LiftSet[], timed: boolean) {
  return sets.reduce<LiftSet | undefined>((latest, set) => {
    const count = recordedNumber('seconds' in set ? set.seconds : set.reps);
    const number = recordedNumber(set.number);
    const kg = recordedNumber(set.kg);
    if (('seconds' in set) !== timed || count === undefined || !Number.isSafeInteger(count) || count < 1
      || number === undefined || !Number.isSafeInteger(number) || number < 1
      || (set.kg != null && (kg === undefined || kg < 0))) return latest;
    return !latest || number >= Number(latest.number) ? set : latest;
  }, undefined);
}

export function previousExerciseSet(days: Record<string, Day> | undefined, date: string,
  movement: Pick<Lift, 'name' | 'group'>, timed: boolean, excludedWorkoutId?: string) {
  const key = movementKey(movement);
  const sessions = liftSessions(days, date);
  for (let index = sessions.length - 1; index >= 0; index--) {
    const { lift, workout } = sessions[index];
    if ((excludedWorkoutId !== undefined && workout.id === excludedWorkoutId) || movementKey(lift) !== key) continue;
    const set = lastMatchingSet(recordedSets(lift).filter(set => !('warmup' in set && set.warmup)), timed);
    if (set) return set;
  }
}

export function previousWeekSets(days: Record<string, Day> | undefined, date: string, movement: Pick<Lift, 'name' | 'group'>, timed: boolean) {
  const previous = days?.[shiftDate(date, -7)];
  for (const workout of [...recordedWorkouts(previous)].reverse()) {
    const lift = recordedLifts(workout).find(lift => lift.name === movement.name && lift.group === movement.group);
    const sets = recordedSets(lift).filter(set => {
      const count = recordedNumber('seconds' in set ? set.seconds : set.reps);
      const number = recordedNumber(set.number);
      return ('seconds' in set) === timed && count !== undefined && Number.isSafeInteger(count) && count > 0
        && number !== undefined && Number.isSafeInteger(number) && number > 0 && (recordedNumber(set.kg) ?? 0) >= 0;
    });
    if (sets.length) return sets;
  }
  return [];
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

export function supportsMax(name: string) {
  return /^(Row|Press|Bench|Bench Press|Barbell Bench Press|Squat|Hack Squat|Deadlift|Romanian Deadlift \(RDL\)|Leg Press|Chest Press Machine|Incline Chest Press Machine|Machine Shoulder Press|Low Row Machine|Lat Pulldown|Hip Thrust)$/i.test(name);
}

export function estimatedMax(set: LiftSet, name?: string) {
  if (name && !supportsMax(name)) return undefined;
  const reps = 'reps' in set && !('seconds' in set) ? recordedNumber(set.reps) : undefined;
  const kg = recordedNumber(set.kg);
  if (reps === undefined || !Number.isInteger(reps) || reps < 1 || reps > 10 || kg === undefined || kg <= 0) return undefined;
  const max = reps === 1 ? kg : kg * (1 + reps / 30);
  return Number.isFinite(max) ? max : undefined;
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

export function isWorkoutComplete(day: Day | undefined, program: PlanDay) {
  return Boolean(day?.workout?.completed) || recordedWorkouts(day).some(workout => {
    if (workout.completed !== undefined) return workout.completed === true;
    if (workoutMatchesPlan(workout, program)) {
      return program.exercises.length > 0 && completedExercises(program, recordedLifts(workout)) === program.exercises.length;
    }
    return !workout.programId && !workout.programDay;
  });
}

export function workoutCalendar(days: Record<string, Day>, plan: readonly PlanDay[], through: string) {
  return Array.from({ length: 30 }, (_, index) => {
    const date = shiftDate(through, index - 29);
    const day = days[date];
    const program = plan[planDayIndex(date)];
    const status = isWorkoutComplete(day, program) ? 'complete' : recordedWorkouts(day).length ? 'partial' : !program.exercises.length ? 'rest'
      : date === through ? 'today' : 'missing';
    return { date, status };
  });
}

export function sessionMax(sets: LiftSet[]) {
  return sets.reduce<number | undefined>((max, set) => {
    const estimate = estimatedMax(set);
    return estimate !== undefined && estimate > (max ?? 0) ? estimate : max;
  }, undefined);
}

export function compareStrength<T extends { date: string; max?: number }>(sessions: T[]) {
  const valid = sessions.filter((session): session is T & { max: number } => session.max !== undefined);
  const latest = valid.at(-1);
  const first = valid.length > 1 ? valid[0] : undefined;
  const change = first && latest ? (latest.max / first.max - 1) * 100 : undefined;
  return { first, latest, change, valid };
}

export const strengthDirection = (change: number) => change > 0 ? 'gain' : change < 0 ? 'loss' : 'steady';
export const strengthLabel = (change: number) =>
  ({ gain: 'Güç artışı', loss: 'Güç kaybı', steady: 'Değişim yok' })[strengthDirection(change)];
export const signedPercent = (change: number) => `${change > 0 ? '+' : ''}${metric(change)}%`;

export function strengthChange(days: Record<string, Day>, through: string) {
  const sessions = new Map<string, { date: string; max: number }[]>();
  for (const { date, lift } of liftSessions(days, through, shiftDate(through, -13))) {
    const max = supportsMax(lift.name) ? sessionMax(recordedSets(lift)) : undefined;
    if (max === undefined) continue;
    const key = movementKey(lift);
    const history = sessions.get(key) ?? [];
    history.push({ date, max });
    sessions.set(key, history);
  }
  const changes = [...sessions.values()].flatMap(history => compareStrength(history).change ?? []);
  return {
    change: changes.length ? changes.reduce((sum, value) => sum + value, 0) / changes.length : undefined,
    movements: changes.length,
  };
}

export function weeklyTraining(days: Record<string, Day>, through: string) {
  const monday = shiftDate(through, -planDayIndex(through));
  let minutes = 0;
  let durations = 0;
  let reps = 0;
  let recordedRepSets = 0;
  let record: { name: string; kg: number } | undefined;
  for (const [date, day] of Object.entries(days)) {
    if (date < monday || date > through) continue;
    for (const workout of recordedWorkouts(day)) {
      const duration = recordedNumber(workout.minutes);
      if (duration !== undefined && duration > 0) {
        minutes += duration;
        durations++;
      }
      for (const lift of recordedLifts(workout)) {
        for (const set of recordedSets(lift)) {
          if (!('reps' in set)) continue;
          const count = recordedNumber(set.reps);
          if (count === undefined || count <= 0) continue;
          reps += count;
          recordedRepSets++;
          const kg = recordedNumber(set.kg);
          if (kg !== undefined && kg > (record?.kg ?? 0)) record = { name: lift.name, kg };
        }
      }
    }
  }
  return { minutes: durations ? minutes : undefined, reps: recordedRepSets ? reps : undefined, record };
}
