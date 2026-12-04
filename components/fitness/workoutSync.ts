import type { Day, FitnessData, Lift, WorkoutEntry } from './data';

type ProgramIdentity = { id?: string; day: string; name: string };

export type WorkoutChange =
  | { date: string; workout: WorkoutEntry }
  | { date: string; workoutId: string; program: ProgramIdentity; lift: Lift; minutes?: number };

export type QueuedWorkout = { key: string; createdAt: number; change: WorkoutChange };

export function findProgramWorkout(workouts: WorkoutEntry[] = [], program: ProgramIdentity) {
  const id = program.id ?? program.day;
  const identified = workouts.find(entry => entry?.programId === id)
    ?? workouts.find(entry => entry && !entry.programId && entry.programDay === id);
  if (identified) return identified;
  for (let index = workouts.length - 1; index >= 0; index--) {
    const entry = workouts[index];
    if (entry && !entry.programId && !entry.programDay && entry.name === program.name &&
      Array.isArray(entry.lifts) && entry.lifts.some(lift => lift && typeof lift === 'object')) return entry;
  }
}

function applyChange(day: Day, change: WorkoutChange): Day {
  const workouts = day.workouts ?? [];
  if (!Array.isArray(workouts)) throw new Error('Invalid workout records');

  if ('workout' in change) {
    return workouts.some(workout => workout?.id === change.workout.id)
      ? day : { ...day, workouts: [...workouts, change.workout] };
  }

  const { program, lift } = change;
  const existing = findProgramWorkout(workouts, program);
  const savedLifts = existing?.lifts ?? [];
  if (!Array.isArray(savedLifts)) throw new Error('Invalid lift records');
  const previousLift = savedLifts.find(item => item && (lift.customId
    ? item.customId === lift.customId
    : !item.customId && item.name === lift.name && item.group === lift.group));
  const savedSets = Array.isArray(previousLift?.sets)
    ? previousLift.sets.filter(set => set && typeof set === 'object') : [];
  const sets = lift.customId ? lift.sets : [
    ...savedSets.filter(set => !lift.sets.some(next => next.number === Number(set.number))),
    ...lift.sets,
  ].sort((a, b) => a.number - b.number);
  const minutes = change.minutes ?? (typeof existing?.minutes === 'number' ? existing.minutes : undefined);
  const nextLift = { ...lift, sets };
  const workout = {
    id: existing?.id ?? change.workoutId,
    name: program.name,
    programDay: program.day,
    programId: program.id ?? program.day,
    lifts: previousLift ? savedLifts.map(item => item === previousLift ? nextLift : item) : [...savedLifts, nextLift],
    ...(minutes !== undefined && minutes > 0 ? { minutes } : {}),
  };
  return { ...day, workouts: existing ? workouts.map(entry => entry === existing ? workout : entry) : [...workouts, workout] };
}

export function applyWorkoutQueue(fitness: FitnessData, queue: QueuedWorkout[]) {
  const days = { ...fitness.days };
  for (const { change } of queue) {
    const day = days[change.date] ?? {};
    if (Array.isArray(day.workouts) && 'program' in change) {
      const existing = findProgramWorkout(day.workouts, change.program);
      // Preserve unreadable legacy data and the pending entry for later recovery.
      if (existing?.lifts != null && !Array.isArray(existing.lifts)) continue;
    }
    if (day.workouts != null && !Array.isArray(day.workouts)) continue;
    days[change.date] = applyChange(day, change);
  }
  return { ...fitness, days };
}

export function workoutChangeMatches(change: WorkoutChange, date: string, workout: WorkoutEntry) {
  if (date !== change.date) return false;
  if ('workout' in change) return workout.id === change.workout.id;
  return workout.id === change.workoutId || findProgramWorkout([workout], change.program) === workout;
}

export function readWorkoutQueue(scope: string, device?: Storage): QueuedWorkout[] {
  const queue: QueuedWorkout[] = [];
  try {
    const storage = device ?? localStorage;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(`${scope}:saved:`)) continue;
      try {
        const entry = JSON.parse(storage.getItem(key) ?? 'null') as Omit<QueuedWorkout, 'key'> | null;
        if (entry?.change && Number.isFinite(entry.createdAt)) queue.push({ key, ...entry });
      } catch {
        // Ignore an unreadable entry without removing it from the device.
      }
    }
  } catch {
    // Saved records are unavailable if the browser denies storage access.
  }
  return queue.sort((a, b) => a.createdAt - b.createdAt || a.key.localeCompare(b.key));
}

export function saveWorkoutChange(scope: string, change: WorkoutChange, storage = localStorage) {
  const key = `${scope}:saved:${crypto.randomUUID()}`;
  const latest = readWorkoutQueue(scope, storage).at(-1)?.createdAt ?? 0;
  storage.setItem(key, JSON.stringify({ createdAt: Math.max(Date.now(), latest + 1), change }));
}

export function writableWorkoutChanges(fitness: FitnessData, queue: QueuedWorkout[]) {
  return queue.filter(({ change }) => {
    const workouts = fitness.days?.[change.date]?.workouts;
    if (workouts != null && !Array.isArray(workouts)) return false;
    if (!('program' in change)) return true;
    const workout = findProgramWorkout(workouts, change.program);
    return workout?.lifts == null || Array.isArray(workout.lifts);
  });
}
