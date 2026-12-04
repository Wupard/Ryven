import type { Day, Lift, LiftSet, WorkoutEntry } from './data';
import type { PlanDay, PlannedExercise } from './workoutPlan';

export function activeSessionKey(scope: string) {
  return `${scope}:active-session`;
}

export type ActiveSet = { id: string; kg: string; count: string; done: boolean };
export type ActiveExercise = PlannedExercise & { name: string; rows: ActiveSet[] };

export type ActiveSession = {
  id: string;
  date: string;
  start: number;
  finish?: number;
  restUntil?: number;
  index: number;
  planIndex: number;
  program: { day: string; id: string; name: string };
  exercises: ActiveExercise[];
};

export function emptySet(): ActiveSet {
  return { id: crypto.randomUUID(), kg: '', count: '', done: false };
}

export function startSession(program: PlanDay, date: string, planIndex: number): ActiveSession {
  return {
    id: crypto.randomUUID(), date, start: Date.now(), index: 0, planIndex,
    program: { day: program.day, id: program.id ?? program.day, name: program.name },
    exercises: program.exercises.map(exercise => ({
      ...exercise, name: exercise.options[0], rows: Array.from({ length: exercise.sets }, emptySet),
    })),
  };
}

export function readActiveSet(row: ActiveSet, number: number, timed: boolean): LiftSet | undefined {
  const count = Number(row.count);
  const kg = row.kg === '' ? undefined : Number(row.kg);
  if (!Number.isSafeInteger(count) || count < 1 || (kg !== undefined && (!Number.isFinite(kg) || kg < 0))) {
    return undefined;
  }
  return { number, ...(kg === undefined ? {} : { kg }), ...(timed ? { seconds: count } : { reps: count }) };
}

export function workoutEntry(session: ActiveSession): WorkoutEntry | undefined {
  if (!session.finish) return undefined;
  const lifts: Lift[] = session.exercises.flatMap(exercise => {
    const sets = exercise.rows.flatMap((row, index) => {
      const set = row.done && readActiveSet(row, index + 1, exercise.name === exercise.timedOption);
      return set ? [set] : [];
    });
    return sets.length ? [{ name: exercise.name, group: exercise.group, sets }] : [];
  });
  if (!lifts.length) return undefined;
  const durationSeconds = Math.max(0, Math.floor((session.finish - session.start) / 1000));
  return {
    id: session.id, name: session.program.name, programId: session.program.id, programDay: session.program.day,
    lifts, completed: true,
    durationSeconds, minutes: Math.min(1440, Math.max(1, Math.round(durationSeconds / 60))),
  };
}

export function appendWorkout(day: Day, entry: WorkoutEntry): Day {
  const workouts = day.workouts ?? [];
  if (!Array.isArray(workouts)) throw new Error('Invalid workout records');
  if (workouts.some(workout => workout?.id === entry.id)) return day;
  return { ...day, workouts: [...workouts, entry] };
}
