import equivalentLifts from 'fast-deep-equal';
import type { Day, Lift, LiftSet, WorkoutEntry } from './data';
import type { PlanDay, PlannedExercise } from './workoutPlan';

export function activeSessionKey(scope: string) {
  return `${scope}:active-session`;
}

export type ActiveSet = { id: string; kg: string; count: string; done: boolean; kgOverride?: boolean; rir?: number };
export type ActiveExercise = PlannedExercise & { id?: string; name: string; rows: ActiveSet[]; customId?: string; drafts?: Record<string, ActiveSet[]> };

export type ActiveSession = {
  id: string;
  date: string;
  start: number;
  editedLayout?: boolean;
  finish?: number;
  lastSetAt?: number;
  lastSetElapsed?: number;
  automatic?: boolean;
  elapsed?: { milliseconds: number; resumedAt?: number };
  restDisabled?: boolean;
  restSeconds?: number;
  restUntil?: number;
  restStartedAt?: number;
  restSetId?: string;
  activeId?: string;
  index: number;
  planIndex: number;
  program: { day: string; id: string; name: string };
  exercises: ActiveExercise[];
};

export function emptySet(): ActiveSet {
  return { id: crypto.randomUUID(), kg: '', count: '', done: false };
}

export function editSessionSet(rows: ActiveSet[], id: string, action: 'delete' | 'duplicate'): ActiveSet[] {
  const index = rows.findIndex(row => row.id === id);
  if (index < 0) return rows;
  if (action === 'delete') return rows.filter(row => row.id !== id);
  if (rows.length >= 30) return rows;
  const { kg, count } = rows[index];
  const copy = { ...emptySet(), kg, count, kgOverride: Boolean(kg) };
  return [...rows.slice(0, index + 1), copy, ...rows.slice(index + 1)];
}

export function setActiveWeight(rows: ActiveSet[], index: number, kg: string, timed: boolean, copyToRemaining = true): ActiveSet[] {
  return rows.map((row, rowIndex) => {
    if (rowIndex === index) {
      const next = { ...row, kg, kgOverride: index > 0 };
      return { ...next, done: row.done && Boolean(readActiveSet(next, index + 1, timed)) };
    }
    if (copyToRemaining && index === 0 && !row.done && !(row.kgOverride ?? Boolean(row.kg))) {
      return { ...row, kg, kgOverride: false };
    }
    return row;
  });
}

export type WorkoutTimerPreferences = { elapsedEnabled?: boolean; restEnabled?: boolean; restSeconds?: number };

export function startSession(program: PlanDay, date: string, planIndex: number, timers?: WorkoutTimerPreferences): ActiveSession {
  const daily = program.id?.startsWith("today:");
  const activeId = crypto.randomUUID();
  return {
    activeId, id: crypto.randomUUID(), date, start: Date.now(), index: 0, planIndex,
    ...(timers?.elapsedEnabled === false ? { elapsed: { milliseconds: 0 } } : {}),
    ...(timers?.restEnabled === false ? { restDisabled: true } : {}),
    ...(timers?.restSeconds !== undefined ? { restSeconds: timers.restSeconds } : {}),
    program: { day: program.day, id: program.id ?? program.day, name: program.name },
    exercises: program.exercises.map((exercise,i) => ({
      ...exercise, id: i ? crypto.randomUUID() : activeId, name: exercise.options[0], rows: Array.from({ length: exercise.sets }, () => ({
        ...emptySet(), kg: daily ? '' : exercise.startingKg?.toString() ?? '', kgOverride: false,
        count: !daily && /^\d+$/.test(exercise.target ?? '') ? exercise.target! : '',
      })),
    })),
  };
}

export function resumeCompleted(entry: WorkoutEntry, date: string, today: string, plan: PlanDay,
  index: number, previous?: ActiveSession, now = Date.now()): ActiveSession | undefined {
  if (date !== today || !entry.completed || entry.inProgress || !entry.lifts?.length) return;
  const cached = previous?.id === entry.id && previous.date === date && previous.finish &&
    equivalentLifts(workoutEntry(previous).lifts, entry.lifts);
  const session = cached ? previous : startSession(entry.sessionPlan ? {...plan,exercises:entry.sessionPlan} : plan, date, index);
  if (!cached) {
    const used = new Set<string>();
    for (const lift of entry.lifts) {
      let exercise = session.exercises.find(e => !used.has(e.id!) && e.group === lift.group && e.options.includes(lift.name));
      if (!exercise) {
        exercise = { id: crypto.randomUUID(), name: lift.name, group: lift.group, options: [lift.name], sets: 0, rows: [] };
        session.exercises.push(exercise);
      }
      used.add(exercise.id!);
      exercise.name = lift.name;
      exercise.customId = lift.customId;
      for (const set of lift.sets ?? []) {
        if (!Number.isInteger(set.number) || set.number < 1 || set.number > 1000) continue;
        while (exercise.rows.length < set.number) exercise.rows.push(emptySet());
        if ('seconds' in set) exercise.timedOption = lift.name;
        exercise.rows[set.number - 1] = { ...emptySet(), kg: set.kg?.toString() ?? '',
          count: String('seconds' in set ? set.seconds : set.reps), done: true, rir: set.rir };
      }
      exercise.sets = exercise.rows.length;
    }
  }
  const next = session.exercises.findIndex(e => !completeExercise(e));
  const position = next < 0 ? 0 : next;
  return { ...session, editedLayout: !!entry.sessionPlan || session.editedLayout, id: entry.id, date, planIndex: index, start: now, finish: undefined, automatic: undefined,
    index: position, activeId: session.exercises[position]?.id, restUntil: undefined, restSetId: undefined,
    restStartedAt: undefined, lastSetAt: undefined, lastSetElapsed: undefined,
    program: { day: entry.programDay ?? plan.day, id: entry.programId ?? plan.id ?? plan.day, name: entry.name },
    elapsed: { milliseconds: 1000 * (entry.durationSeconds ?? (entry.minutes ?? 0) * 60),
      ...(cached && !elapsedParts(session).resumedAt ? {} : { resumedAt: now }) } };
}

export function elapsedParts(session: ActiveSession) {
  return session.elapsed ?? { milliseconds: 0, resumedAt: session.start };
}

export function elapsedMilliseconds(session: ActiveSession, now: number) {
  const { milliseconds, resumedAt } = elapsedParts(session);
  return milliseconds + (resumedAt === undefined ? 0 : Math.max(0, now - resumedAt));
}

export function setElapsedEnabled(session: ActiveSession, enabled: boolean, now: number): ActiveSession {
  if (enabled === (elapsedParts(session).resumedAt !== undefined)) return session;
  return {
    ...session,
    elapsed: { milliseconds: elapsedMilliseconds(session, now), resumedAt: enabled ? now : undefined },
  };
}

export function readActiveSet(row: ActiveSet, number: number, timed: boolean): LiftSet | undefined {
  const count = Number(row.count);
  const kg = row.kg === '' ? undefined : Number(row.kg);
  if (!Number.isSafeInteger(count) || count < 1 || (kg !== undefined && (!Number.isFinite(kg) || kg < 0))) {
    return undefined;
  }
  return { number, ...(kg === undefined ? {} : { kg }), ...(!timed && Number.isInteger(row.rir) && row.rir! >= 0 && row.rir! <= 5 ? { rir: row.rir } : {}), ...(timed ? { seconds: count } : { reps: count }) };
}

export function workoutEntry(session: ActiveSession): WorkoutEntry {
  const lifts: Lift[] = session.exercises.flatMap(exercise => {
    const sets = exercise.rows.flatMap((row, index) => {
      const set = row.done && readActiveSet(row, index + 1, exercise.name === exercise.timedOption);
      return set ? [set] : [];
    });
    return sets.length ? [{ name: exercise.name, group: exercise.group, sets, ...(exercise.customId ? { customId: exercise.customId } : {}) }] : [];
  });
  const entry = { id: session.id, name: session.program.name, programId: session.program.id, programDay: session.program.day, lifts };
  if (!session.finish) return { ...entry, completed: false, inProgress: true };
  const milliseconds = elapsedMilliseconds(session, session.finish);
  const durationSeconds = Math.floor(milliseconds / 1000);
  return {
    ...entry, completed: true,
    ...(session.editedLayout ? {sessionPlan:session.exercises.map(e=>({
      group:e.group,options:[e.name,...e.options.filter(name=>name!==e.name)],sets:e.rows.length,
      ...(e.target ? {target:e.target}:{}), ...(e.timedOption ? {timedOption:e.timedOption}:{}),
      ...(e.startingKg !== undefined ? {startingKg:e.startingKg}:{}),
      ...(e.weightStepKg !== undefined ? {weightStepKg:e.weightStepKg}:{}),
      ...(e.restSeconds !== undefined ? {restSeconds:e.restSeconds}:{})
    }))} : {}),
    durationSeconds,
    ...(milliseconds > 0 || elapsedParts(session).resumedAt !== undefined
      ? { minutes: Math.min(1440, Math.max(1, Math.round(durationSeconds / 60))) }
      : {}),
  };
}

export function saveWorkoutEntry(day: Day, entry: WorkoutEntry): Day {
  const workouts = day.workouts ?? [];
  if (!Array.isArray(workouts)) throw new Error('Invalid workout records');
  const index = workouts.findIndex(workout => workout?.id === entry.id);
  const existing = workouts[index];
  if (existing && !existing.inProgress) return day;
  if (!entry.lifts?.length) {
    return index < 0 ? day : { ...day, workouts: workouts.filter((_, i) => i !== index) };
  }
  return { ...day, workouts: index < 0 ? [...workouts, entry] : workouts.map((workout, i) => i === index ? entry : workout) };
}

export function completeExercise(exercise: ActiveExercise) {
  return exercise.rows.length > 0 && exercise.rows.every((r,i) =>
    r.done && readActiveSet(r,i+1,exercise.name === exercise.timedOption));
}

export function selectExercise(session: ActiveSession, id?: string) {
  const index = session.exercises.findIndex(e => e.id === id);
  return index < 0 ? session : {...session, index, activeId: id};
}

export const workoutLimit = 5 * 60 * 60 * 1000;

export function recordSetEdit(previous: ActiveSession | undefined, next: ActiveSession | undefined, now: number) {
  if (!previous || !next || next.finish || previous.exercises === next.exercises) return next;
  const changed = next.exercises.some((exercise, i) => exercise.rows.some((row, j) => {
    const old = previous.exercises[i]?.rows[j];
    return (row.count !== old?.count || row.kg !== old?.kg || row.done !== old?.done || row.rir !== old?.rir)
      && readActiveSet(row, j + 1, exercise.name === exercise.timedOption);
  }));
  return changed ? { ...next, lastSetAt: now, lastSetElapsed: elapsedMilliseconds(next, now) } : next;
}

export function autoFinish(session: ActiveSession): ActiveSession {
  const finish = Math.min(session.start + workoutLimit, session.lastSetAt ?? session.start);
  return {
    ...session, finish, automatic: true, restUntil: undefined, restSetId: undefined, restStartedAt: undefined,
    elapsed: { milliseconds: session.lastSetElapsed ?? elapsedMilliseconds(session, finish) },
    exercises: session.exercises.map(exercise => ({
      ...exercise, rows: exercise.rows.map(row => ({ ...row, done: true })),
    })),
  };
}

export function expireSession(session: ActiveSession | undefined, now: number) {
  return session && !session.finish && now >= session.start + workoutLimit ? autoFinish(session) : session;
}
