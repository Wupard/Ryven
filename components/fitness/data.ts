import type { PlanDay } from './workoutPlan';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { AppSettings, HistoryEvent, PRCalcResult, StickyNote } from '../../types';
import { auth, db } from '../../services/firebase';
import { clearWorkoutDrafts, workoutDraftScope } from './workoutDraft';
import { applyWorkoutQueue, writableWorkoutChanges, readWorkoutQueue, saveWorkoutChange, workoutChangeMatches } from './workoutSync';
import type { WorkoutChange } from './workoutSync';

export type Meal = { id: string; name: string; kcal: number; protein: number; carbs: number; fat: number };
export type Goals = Omit<Meal, 'id' | 'name'>;
export type Measurement = Partial<Record<'weight' | 'fat' | 'muscle' | 'waist', number>>;
export type DailyTask = { id: string; label: string };
export type DailyTaskSettings = { enabledDefaults: string[]; custom: DailyTask[] };
export type LiftSet = { number: number; kg?: number } & ({ reps: number } | { seconds: number });
export type Lift = { name: string; group: string; sets: LiftSet[]; customId?: string };
export type WorkoutEntry = { id: string; name: string; minutes?: number; lifts?: Lift[]; programDay?: string; programId?: string };
export type Day = {
  meals?: Meal[];
  workouts?: WorkoutEntry[];
  workout?: { active: boolean; completed: boolean; exercises: number[] };
  posture?: number[];
  postureRoutines?: Partial<Record<RoutinePeriod, number[]>>;
  water?: boolean;
  completedTasks?: string[];
  measurement?: Measurement;
};
export type FitnessData = { days?: Record<string, Day>; goals?: Goals };

export type RoutinePeriod = 'morning' | 'evening';
export type RoutineStep = { exercise: number; seconds: number };

export type SavedMessage = { id: string; role: 'user' | 'model'; text: string };
type AccountData = {
  fitness?: FitnessData;
  notes?: StickyNote[];
  historyLog?: HistoryEvent[];
  lastPr?: PRCalcResult | null;
  settings?: AppSettings;
  dailyTasks?: DailyTaskSettings;
  workoutPlan?: PlanDay[];
  restSeconds?: number;
  routines?: Record<RoutinePeriod, RoutineStep[]>;
  photoUrl?: string;
  profile?: { bio: string; goal: string };
  messages?: SavedMessage[];
  resetId?: string;
};

export const posturePlan = [
  ['Chin Tuck', '3 × 12 tekrar'],
  ['Wall Angels', '3 × 10 tekrar'],
  ['Thoracic Extension', '2 × 12 tekrar'],
  ['Doorway Stretch', '2 × 30 saniye'],
  ['Hip Flexor Stretch', '2 × 30 saniye'],
  ['Glute Bridge', '3 × 15 tekrar'],
] as const;

export function dayKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function offsetDate(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date;
}

export function dateLabel(date: Date) {
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(date);
}

export function totals(meals: Meal[] = []): Goals {
  return meals.reduce((sum, meal) => ({
    kcal: sum.kcal + meal.kcal, protein: sum.protein + meal.protein,
    carbs: sum.carbs + meal.carbs, fat: sum.fat + meal.fat,
  }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

export function toggleItem(items: number[], item: number) {
  return items.includes(item) ? items.filter(value => item !== value) : [...items, item];
}

export function emptyRecords(resetId: string): Pick<AccountData, 'fitness' | 'notes' | 'historyLog' | 'lastPr' | 'messages' | 'resetId'> {
  return { fitness: {}, notes: [], historyLog: [], lastPr: null, messages: [], resetId };
}

export function clearedWorkoutHistory(account: AccountData): Pick<AccountData, 'historyLog' | 'fitness'> {
  const fitness = account.fitness;
  if (!fitness?.days) return { historyLog: [] };

  const days = Object.fromEntries(Object.entries(fitness.days).map(([date, day]) => {
    const { workout, workouts: _workouts, ...otherRecords } = day;
    return [date, workout && !workout.completed ? { ...otherRecords, workout } : otherRecords];
  }));
  return { historyLog: [], fitness: { ...fitness, days } };
}

type WorkoutContext = Pick<AccountData, 'resetId' | 'workoutPlan' | 'restSeconds'>;

function readWorkoutContext(key: string): WorkoutContext | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

export function useFitness(userId: string) {
  const contextKey = `ryven:workout-context:v1:${userId}`;
  const [account, setAccount] = useState<AccountData>(() => readWorkoutContext(contextKey) ?? {});
  const [workoutContextReady, setWorkoutContextReady] = useState(() => readWorkoutContext(contextKey) !== undefined);
  const workoutScope = workoutDraftScope(userId, account.resetId);
  const [queue, setQueue] = useState(() => readWorkoutQueue(workoutScope));
  const workoutQueue = useMemo(() => queue.filter(entry => entry.key.startsWith(`${workoutScope}:saved:`)), [queue, workoutScope]);
  const workoutFlush = useRef(false);
  const pendingWrite = useRef<Promise<boolean> | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveRevision, setSaveRevision] = useState(0);

  useEffect(() => onSnapshot(doc(db, 'users', userId), { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.hasPendingWrites) return;
    if (!snapshot.metadata.fromCache) {
      const data: AccountData = snapshot.data() ?? {};
      const { resetId, workoutPlan, restSeconds } = data;
      try {
        localStorage.setItem(contextKey, JSON.stringify({ resetId, workoutPlan, restSeconds }));
      } catch {
        // This session can still write directly to the local queue if storage recovers.
      }
      setAccount(data);
      setWorkoutContextReady(true);
    } else if (snapshot.exists()) {
      setAccount(snapshot.data());
      setWorkoutContextReady(true);
    }
    setStatus(snapshot.metadata.fromCache ? 'offline' : 'ready');
  }, () => setStatus('error')), [userId, contextKey]);

  async function updateAccount(change: (previous: AccountData) => Partial<AccountData>,
    { enqueue = false, reportError = true, workoutSync = false } = {}) {
    const previousWrite = pendingWrite.current;
    if ((!enqueue && previousWrite) || status !== 'ready' || auth.currentUser?.uid !== userId) return false;

    const save = async () => {
      if (reportError) setError('');
      try {
        const ref = doc(db, 'users', userId);
        await runTransaction(db, async transaction => {
          const snapshot = await transaction.get(ref);
          const previous: AccountData = snapshot.data() ?? {};
          if (auth.currentUser?.uid !== userId || previous.resetId !== account.resetId) {
            throw new Error('Account changed before saving');
          }
          const patch = change(previous);
          const fields = Object.keys(patch);
          if (fields.length) transaction.set(ref, patch, { mergeFields: fields });
        });
        if (!workoutSync) setSaveRevision(revision => revision + 1);
        return true;
      } catch {
        if (reportError) setError('Kayıt yapılamadı. Bağlantını kontrol edip tekrar dene.');
        return false;
      }
    };

    const write = previousWrite ? previousWrite.then(save) : save();
    pendingWrite.current = write;
    setSaving(true);
    try {
      return await write;
    } finally {
      if (pendingWrite.current === write) {
        pendingWrite.current = null;
        setSaving(false);
      }
    }
  }

  const canSaveWorkout = workoutContextReady && auth.currentUser?.uid === userId;

  function queueWorkout(change: WorkoutChange) {
    if (!canSaveWorkout) return false;
    try {
      saveWorkoutChange(workoutScope, change);
    } catch {
      setError('Antrenman cihazda kaydedilemedi. Depolama alanını kontrol edip tekrar dene.');
      return false;
    }
    setError('');
    setQueue(readWorkoutQueue(workoutScope));
    return true;
  }

  const flushWorkouts = useEffectEvent(async () => {
    if (status !== 'ready' || !navigator.onLine || workoutFlush.current || !canSaveWorkout) return;
    const scope = workoutScope;
    const entries = readWorkoutQueue(scope);
    if (!entries.length) return;

    workoutFlush.current = true;
    try {
      let synced: typeof entries = [];
      let committed: FitnessData | undefined;
      const saved = await updateAccount(previous => {
        synced = writableWorkoutChanges(previous.fitness ?? {}, entries);
        committed = synced.length ? applyWorkoutQueue(previous.fitness ?? {}, synced) : undefined;
        return committed ? { fitness: committed } : {};
      }, { enqueue: true, reportError: false, workoutSync: true });
      if (!saved || !committed) return;
      // The committed transaction supplies the view only if a newer server snapshot hasn't arrived.
      setAccount(current => current === account ? { ...current, fitness: committed } : current);
      const syncedKeys = new Set(synced.map(entry => entry.key));
      for (const key of syncedKeys) localStorage.removeItem(key);
      setQueue(current => current.filter(entry => !syncedKeys.has(entry.key)));
    } catch {
      // Keep entries whose acknowledgements could not be removed from local storage.
    } finally {
      workoutFlush.current = false;
    }
  });

  useEffect(() => {
    const reload = () => setQueue(readWorkoutQueue(workoutScope));
    reload();
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(`${workoutScope}:saved:`)) reload();
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [workoutScope]);

  useEffect(() => {
    if (!workoutQueue.length || status !== 'ready') return;
    const flush = () => { void flushWorkouts(); };
    flush();
    window.addEventListener('online', flush);
    const retry = window.setInterval(flush, 5000);
    return () => {
      window.removeEventListener('online', flush);
      window.clearInterval(retry);
    };
  }, [workoutQueue, status]);

  const data = useMemo(() => workoutQueue.length ? applyWorkoutQueue(account.fitness ?? {}, workoutQueue)
    : account.fitness ?? {}, [account.fitness, workoutQueue]);

  const isWorkoutPending = (date: string, workout: WorkoutEntry) =>
    workoutQueue.some(({ change }) => workoutChangeMatches(change, date, workout));

  function workoutSyncStatus(date: string, workout: WorkoutEntry) {
    if (isWorkoutPending(date, workout)) {
      return 'Cihazda kayıtlı · Eşitleme bekliyor';
    }
    if (status === 'ready' && account.fitness?.days?.[date]?.workouts?.some?.(entry => entry?.id === workout.id)) return 'Eşitlendi';
  }

  const write = (change: (previous: FitnessData) => FitnessData, options?: { enqueue?: boolean }) => updateAccount(previous => ({
    fitness: change(previous.fitness ?? {}),
  }), options);
  const updateDay = (day: string, change: (previous: Day) => Day, options?: { enqueue?: boolean }) => write(previous => ({
    ...previous,
    days: { ...previous.days, [day]: change(previous.days?.[day] ?? {}) },
  }), options);

  async function resetRecords() {
    const resetId = crypto.randomUUID();
    const saved = await updateAccount(() => emptyRecords(resetId));
    if (saved) {
      try {
        clearWorkoutDrafts(workoutDraftScope(userId, account.resetId));
        for (const key of ['fitness', 'notes', 'historyLog', 'lastPr', 'messages', 'userParams']) localStorage.removeItem(key);
      } catch {
        // Some browsers restrict access to local storage.
      }
    }
    return saved;
  }

  return { account, data, status, saving, error, saveRevision, write, updateDay, updateAccount, resetRecords,
    canSaveWorkout, queueWorkout, workoutSyncStatus, isWorkoutPending, hasPendingWorkouts: workoutQueue.length > 0 };
}

export type FitnessStore = ReturnType<typeof useFitness>;
