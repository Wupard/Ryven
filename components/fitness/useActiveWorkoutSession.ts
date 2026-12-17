import { useCallback, useEffect, useRef, useState } from 'react';
import { type ActiveSession, activeSessionKey, saveWorkoutEntry, workoutEntry } from './activeWorkout';
import type { FitnessStore, WorkoutEntry } from './data';
import { useWorkoutDraft } from './workoutDraft';

export function useActiveWorkoutSession(scope: string, store: FitnessStore) {
  const [stored, writeSession] = useWorkoutDraft<ActiveSession>(activeSessionKey(scope));
  function restore(value?: ActiveSession) {
    if (!value || (value.activeId && value.exercises.every(e => e.id))) return value;
    const exercises = value.exercises.map(e => ({...e, id: e.id ?? e.rows[0].id}));
    return {...value, exercises, activeId: exercises[value.index].id};
  }
  const session = restore(stored);
  const updateSession = useCallback((change: Parameters<typeof writeSession>[0]) =>
    writeSession(previous => change(restore(previous))), [writeSession]);
  const [receipt, setReceipt] = useState<{ entry: WorkoutEntry; date: string }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const attempt = useRef<{ id: string; payload: string } | undefined>(undefined);
  const date = session?.date;
  const entry = session && workoutEntry(session);
  const existing = date && entry && store.data.days?.[date]?.workouts?.some(workout => workout?.id === entry.id);
  const payload = entry && (entry.lifts?.length || entry.completed || existing || attempt.current?.id === entry.id) ? JSON.stringify(entry) : undefined;

  useEffect(() => {
    if (store.status !== 'ready') {
      attempt.current = undefined;
      return;
    }
    if (!payload || !date || attempt.current?.payload === payload) return;
    const snapshot = JSON.parse(payload) as WorkoutEntry;
    const writing = { id: snapshot.id, payload };
    attempt.current = writing;
    setFailed(false);
    void store.updateDay(date, day => saveWorkoutEntry(day, snapshot), { enqueue: true }).then(saved => {
      if (attempt.current !== writing) return;
      if (!saved) {
        setFailed(true);
        return;
      }
      if (snapshot.completed) {
        setReceipt({ entry: snapshot, date });
        updateSession(previous => previous?.id === snapshot.id ? undefined : previous);
      }
    });
  }, [date, payload, retry, store.status, store.updateDay, updateSession]);

  return {
    session, updateSession, receipt, failed,
    retrySave() {
      attempt.current = undefined;
      setRetry(value => value + 1);
    },
  };
}

export type ActiveWorkoutSession = ReturnType<typeof useActiveWorkoutSession>;
