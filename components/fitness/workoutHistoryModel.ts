import { planDayIndex, workoutMatchesPlan, type PlanDay } from './workoutPlan';
import equal from 'fast-deep-equal';
import type { Day, FitnessStore, Lift, WorkoutEntry } from './data';
import { recordedLifts, recordedSets, recordedWorkouts } from './trainingMetrics';

type Account = FitnessStore['account'];
type Log = NonNullable<Account['historyLog']>[number];
type LegacyWorkout = NonNullable<Day['workout']>;
export type HistoryRecord = { id: string; date: string; title: string } & (
  | { source: 'workouts'; original: WorkoutEntry }
  | { source: 'workout'; original: LegacyWorkout }
  | { source: 'historyLog'; original: Log }
);

export function historyRecords(days: Account['fitness']['days'] = {}, log: Log[] = []) {
  const records: HistoryRecord[] = [];
  for (const [date, day] of Object.entries(days)) {
    for (const workout of recordedWorkouts(day)) {
      if (workout.inProgress) continue;
      records.push({ source: 'workouts', date, id: workout.id, title: workout.name || 'Antrenman', original: workout });
    }
    if (day.workout?.completed) {
      records.push({ source: 'workout', date, id: date, title: day.workout.name || 'Antrenman', original: day.workout });
    }
  }
  for (const item of log) {
    if (typeof item?.date === 'string') {
      records.push({ source: 'historyLog', date: item.date, id: item.id, title: item.title, original: item });
    }
  }
  return records.filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(Date.parse(item.date)))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function sessionStats(record: HistoryRecord) {
  const workout = record.source === 'workouts' ? record.original : undefined;
  const lifts = recordedLifts(workout);
  const sets = lifts.reduce((sum, lift) => sum + recordedSets(lift).length, 0);
  return { lifts, sets, minutes: workout?.minutes || 0 };
}

type EditorLift = { lift: Lift; planKey?: string; plannedSets?: number; timed?: boolean };

export function editorLifts(record: HistoryRecord, plan: readonly PlanDay[]): EditorLift[] {
  if (record.source !== 'workouts') return [];
  const workout = record.original;
  const remaining = recordedLifts(workout);
  const day = plan[planDayIndex(record.date)];
  const program = day && workoutMatchesPlan(workout, day) ? day
    : plan.find(item => workoutMatchesPlan(workout, item)) ?? day;
  const result: EditorLift[] = [];
  for (const exercise of program?.exercises ?? []) {
    const { group, options, sets, timedOption } = exercise;
    const name = options[0];
    const planKey = JSON.stringify([group, name]);
    const index = remaining.findIndex(lift => lift.group === group && options.includes(lift.name));
    if (index >= 0) {
      result.push({ lift: remaining.splice(index, 1)[0], planKey });
    } else if (!workout.excludedExercises?.includes(planKey)) {
      result.push({ lift: { group, name, sets: [] }, planKey, plannedSets: sets, timed: name === timedOption });
    }
  }
  return [...result, ...remaining.map(lift => ({ lift }))];
}

export type HistoryEdit = { excludedExercises?: string[]; date: string; title: string; minutes?: number; lifts?: Lift[]; details?: string };

// The transaction may retry with a newer account snapshot. Never resurrect or overwrite a changed session.
function checkOriginal(current: unknown, expected: unknown) {
  if (!current || !equal(current, expected)) throw new Error('Stale workout');
}

// Omit edit to remove only the selected record.
export function changeHistory(account: Account, record: HistoryRecord, edit?: HistoryEdit): Partial<Account> {
  const { date, id } = record;
  if (record.source === 'historyLog') {
    const historyLog = [...account.historyLog ?? []];
    const index = historyLog.findIndex(item => item?.id === id && item.date === date);
    checkOriginal(historyLog[index], record.original);
    if (edit) historyLog[index] = { ...historyLog[index], date: edit.date, title: edit.title, details: edit.details ?? '' };
    else historyLog.splice(index, 1);
    return { historyLog };
  }

  const days = { ...account.fitness?.days };
  const day = { ...days[date] };
  days[date] = day;
  if (record.source === 'workout') {
    checkOriginal(day.workout, record.original);
    delete day.workout;
    if (edit) {
      if (days[edit.date]?.workout) throw new Error('Day already has a legacy workout');
      days[edit.date] = { ...days[edit.date], workout: { ...record.original, name: edit.title } };
    }
  } else {
    const workouts = [...day.workouts ?? []];
    const index = workouts.findIndex(item => item?.id === id && !item.inProgress);
    checkOriginal(workouts[index], record.original);
    const [workout] = workouts.splice(index, 1);
    day.workouts = workouts;
    if (edit) {
      const updated = { ...workout, name: edit.title };
      if (edit.lifts) updated.lifts = edit.lifts;
      if (edit.excludedExercises) updated.excludedExercises = edit.excludedExercises;
      if (edit.minutes !== workout.minutes) {
        if (edit.minutes) {
          updated.minutes = edit.minutes;
          updated.durationSeconds = edit.minutes * 60;
        } else {
          delete updated.minutes;
          delete updated.durationSeconds;
        }
      }
      if (edit.date === date) workouts.splice(index, 0, updated);
      else {
        const target = days[edit.date];
        if (target?.workouts?.some(item => item?.id === id)) throw new Error('Duplicate workout');
        days[edit.date] = { ...target, workouts: [...target?.workouts ?? [], updated] };
      }
    }
  }
  return { fitness: { ...account.fitness, days } };
}
