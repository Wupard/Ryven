import { emptySet, selectExercise, type ActiveExercise, type ActiveSession } from './activeWorkout';
import type { PlannedExercise } from './workoutPlan';

export type SessionSelection = { exercise: PlannedExercise; completed: boolean };

export function insertMovements(session: ActiveSession, choices: SessionSelection[], replaceId?: string) {
  const index = replaceId ? session.exercises.findIndex(item => item.id === replaceId) : session.exercises.length;
  if (session.finish || index < 0 || !choices.length) return session;
  const items: ActiveExercise[] = choices.map(({ exercise, completed }) => {
    const id = crypto.randomUUID();
    return { ...exercise, id, customId: id, name: exercise.options[0],
      rows: Array.from({ length: exercise.sets }, () => ({ ...emptySet(), kg: String(exercise.startingKg ?? ''),
        count: exercise.target ?? '', kgOverride: false, done: completed })) };
  });
  const exercises = [...session.exercises];
  exercises.splice(index, replaceId ? 1 : 0, ...items);
  return selectExercise(clearRemovedRest(session, exercises), items[0].id);
}

function clearRemovedRest(session: ActiveSession, exercises: ActiveExercise[]): ActiveSession {
  if (session.restSetId && !exercises.some(e => e.rows.some(row => row.id === session.restSetId))) {
    return { ...session, editedLayout:true, exercises, restUntil: undefined, restSetId: undefined, restStartedAt: undefined };
  }
  return { ...session, editedLayout:true, exercises };
}

export function editMovement(session: ActiveSession, id: string, action: 'duplicate' | 'delete') {
  const index = session.exercises.findIndex(item => item.id === id);
  if (session.finish || index < 0) return session;
  const exercises = [...session.exercises];
  if (action === 'duplicate') {
    const original = exercises[index];
    const copyId = crypto.randomUUID();
    exercises.splice(index + 1, 0, { ...original, id: copyId, customId: copyId, drafts: undefined,
      rows: original.rows.map(row => ({ ...row, id: crypto.randomUUID(), done: false })) });
    return selectExercise({ ...session, editedLayout:true, exercises }, copyId);
  }
  exercises.splice(index, 1);
  const next = clearRemovedRest(session, exercises);
  if (!exercises.length) return { ...next, activeId: undefined, index: 0 };
  return selectExercise(next, session.activeId !== id && exercises.some(e => e.id === session.activeId)
    ? session.activeId : exercises[Math.min(index, exercises.length - 1)].id);
}
