import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type ActiveSession, autoFinish, expireSession, recordSetEdit, workoutLimit, activeSessionKey, resumeCompleted, saveWorkoutEntry, workoutEntry } from './activeWorkout';
import equal from 'fast-deep-equal';
import type { PlanDay } from './workoutPlan';
import { dayKey, type FitnessStore, type WorkoutEntry } from './data';
import { useWorkoutDraft } from './workoutDraft';

const android = Capacitor.getPlatform() === 'android';
const deadline = registerPlugin<{
  track(options: { scope: string; id: string; due: number; rest?: number; snapshot: string }): Promise<void>;
  pending(options: { scope: string }): Promise<{ snapshot?: string }>;
  clear(options: { scope: string; id: string }): Promise<void>;
}>('WorkoutDeadline');

export function useActiveWorkoutSession(scope: string, store: FitnessStore) {
  const [stored, writeSession] = useWorkoutDraft<ActiveSession>(activeSessionKey(scope));
  const [lastFinished, writeFinished] = useWorkoutDraft<ActiveSession>(scope + ':last-finished');
  function restore(value?: ActiveSession) {
    if (!value || !value.exercises.length || (value.activeId && value.exercises.every(e => e.id))) return value;
    const exercises = value.exercises.map(e => ({...e, id: e.id ?? e.rows[0].id}));
    return {...value, exercises, activeId: exercises[value.index].id};
  }
  const restored = restore(stored);
  const session = restored?.automatic || (restored && !restored.finish && Date.now() >= restored.start + workoutLimit)
    ? undefined : restored;
  const [outbox, writeOutbox] = useWorkoutDraft<{ date: string; entry: WorkoutEntry }[]>(scope + ':expired');
  const queued = outbox?.[0];
  const syncing = useRef<string | undefined>(undefined);
  const updateSession = useCallback((change: Parameters<typeof writeSession>[0]) =>
    writeSession(value => {
      const previous = restore(value);
      const now = Date.now();
      const current = expireSession(previous, now);
      if (current?.automatic) return current;
      return recordSetEdit(previous, change(previous), now);
    }), [writeSession]);
  const [receipt, setReceipt] = useState<{ entry: WorkoutEntry; date: string }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!android) return;
    let active = true;
    void deadline.pending({ scope }).then(({ snapshot }) => {
      if (!active || !snapshot) return;
      const recovered = JSON.parse(snapshot) as ActiveSession;
      writeSession(current => current ?? recovered);
    }).catch(() => {});
    return () => { active = false; };
  }, [scope, writeSession]);

  // Move completed snapshots out of the active slot so offline users can start another workout.
  useEffect(() => {
    if (!stored?.automatic) return;
    const entry = workoutEntry(stored);
    writeOutbox(items => items?.some(item => item.entry.id === entry.id)
      ? items : [...(items ?? []), { date: stored.date, entry }]);
    writeSession(value => value?.id === entry.id ? undefined : value);
  }, [stored, writeOutbox, writeSession]);

  useEffect(() => {
    if (!queued || store.status !== 'ready' || syncing.current === queued.entry.id) return;
    const { date, entry } = queued;
    syncing.current = entry.id;
    void store.updateDay(date, day => saveWorkoutEntry(day, entry), { enqueue: true }).then(saved => {
      if (!saved) {
        setFailed(true);
        return;
      }
      if (android) void deadline.clear({ scope, id: entry.id }).catch(() => {});
      writeOutbox(items => items?.filter(item => item.entry.id !== entry.id));
      syncing.current = undefined;
      setFailed(false);
    });
  }, [queued, retry, scope, store.status, store.updateDay, writeOutbox]);

  const due = stored && !stored.finish ? stored.start + workoutLimit : undefined;
  useEffect(() => {
    if (!due) return;
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      const left = due - Date.now();
      if (left > 0) timer = window.setTimeout(check, left);
      else writeSession(value => expireSession(restore(value), Date.now()));
    };
    check();
    document.addEventListener('visibilitychange', check);
    const listener = android && App.addListener('resume', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      if (listener) void listener.then(handle => handle.remove());
    };
  }, [due, writeSession]);

  useEffect(() => {
    if (!android || !stored) return;
    if (stored.finish && !stored.automatic) {
      void deadline.clear({ scope, id: stored.id }).catch(() => {});
    } else if (due && due > Date.now()) {
      void deadline.track({ scope, id: stored.id, due, rest: stored.restUntil, snapshot: JSON.stringify(autoFinish(stored)) }).catch(() => {});
    }
  }, [stored, scope, due]);

  useEffect(() => {
    const reconnect = () => { syncing.current = undefined; attempt.current = undefined; setRetry(n => n + 1); };
    window.addEventListener('online', reconnect);
    return () => window.removeEventListener('online', reconnect);
  }, []);
  const attempt = useRef<{ id: string; payload: string } | undefined>(undefined);
  const date = session?.date;
  const entry = session && workoutEntry(session);
  const existing = date && entry && store.data.days?.[date]?.workouts?.some(workout => workout?.id === entry.id);
  const payload = entry && (entry.lifts?.length || entry.completed || existing || attempt.current?.id === entry.id) ? JSON.stringify(entry) : undefined;

  useEffect(() => {
    if (store.status !== 'ready') {
      syncing.current = undefined;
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
        if (android) void deadline.clear({ scope, id: snapshot.id }).catch(() => {});
        if (snapshot.lifts?.length) {
          if (session?.finish) writeFinished(() => session);
          setReceipt({ entry: snapshot, date });
        }
        writeSession(previous => previous?.id === snapshot.id ? undefined : previous);
      }
    });
  }, [date, payload, retry, store.status, store.updateDay, scope, writeSession]);

  return {
    session, updateSession, receipt, failed,
    async resume(entry: WorkoutEntry, date: string, plan: PlanDay, index: number) {
      if (stored || store.saving || date !== dayKey()) return false;
      const next = resumeCompleted(entry, date, dayKey(), plan, index, lastFinished);
      if (!next) return false;
      const saved = await store.updateDay(date, day => {
        const current = day.workouts?.find(item => item.id === entry.id);
        if (date !== dayKey() || !equal(current, entry)) throw new Error('Seans değişti');
        return { ...day, workouts: day.workouts!.map(item => item === current
          ? { ...item, completed: false, inProgress: true as const } : item) };
      });
      if (saved) {
        attempt.current = undefined;
        setReceipt(undefined);
        writeSession(current => current ?? next);
      }
      return saved;
    },
    retrySave() {
      syncing.current = undefined;
      attempt.current = undefined;
      setRetry(value => value + 1);
    },
  };
}

export type ActiveWorkoutSession = ReturnType<typeof useActiveWorkoutSession>;
