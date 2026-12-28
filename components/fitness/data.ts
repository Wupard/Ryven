import type { InboxPreferences } from './inbox';
import type { TargetSettings } from './intelligence';
import type { PlanDay } from './workoutPlan';
import { useEffect, useRef, useState } from 'react';
import { observeStartup } from './lifecycle';
import { doc, type DocumentSnapshot, getDocFromServer, onSnapshot, runTransaction } from 'firebase/firestore';
import { AppSettings, HistoryEvent, PRCalcResult, StickyNote } from '../../types';
import { auth, db } from '../../services/firebase';
import { clearWorkoutDrafts, workoutDraftScope } from './workoutDraft';

export type Meal = { id: string; name: string; kcal: number; protein: number; carbs: number; fat: number };
export type Goals = Omit<Meal, 'id' | 'name'>;
export type Measurement = Partial<Record<'weight' | 'fat' | 'muscle' | 'waist', number>>;
export type DailyTask = { id: string; label: string };
export type DailyTaskSettings = { enabledDefaults: string[]; custom: DailyTask[] };
export type LiftSet = { number: number; kg?: number; rir?: number } & ({ reps: number } | { seconds: number });
export type Lift = { name: string; group: string; sets: LiftSet[]; customId?: string };
export type WorkoutEntry = { sessionPlan?: import("./workoutPlan").PlannedExercise[]; excludedExercises?: string[]; id: string; name: string; minutes?: number; durationSeconds?: number; lifts?: Lift[]; programDay?: string; programId?: string; completed?: boolean; inProgress?: true };
export type Day = {
  meals?: Meal[];
  workouts?: WorkoutEntry[];
  workout?: { name?: string; active: boolean; completed: boolean; exercises: number[] };
  posture?: number[];
  postureSessions?: Partial<Record<RoutinePeriod, { completedAt: number; createdAt: number; templateVersion?: number; steps?: import("./postureModel").Step[] }>>;
  postureSets?: Partial<Record<RoutinePeriod, Record<string, number>>>;
  postureRoutines?: Partial<Record<RoutinePeriod, number[]>>;
  water?: boolean;
  completedTasks?: string[];
  measurement?: Measurement;
};
export type FavoriteMeal = { id: string; name: string; entries: Meal[] };
export type FitnessData = { movementWeek?: { start:string; edits:import("./weekMovements").WeekEdit[] }; weekOrders?: Record<string, number[]>; favoriteMeals?: FavoriteMeal[]; days?: Record<string, Day>; goals?: Goals; targets?: TargetSettings };

export type RoutinePeriod = 'morning' | 'evening';
export type RoutineStep = { exercise: number; seconds: number };

export type SavedMessage = { id: string; role: 'user' | 'model'; text: string };
type AccountData = InboxPreferences & {
  announcementReads?: string[];
  posturePhotoKey?: string;
  dashboard?: import('./dashboardModel').Layout;
  postureSchedule?: import('./postureModel').Schedule;
  postureProgram?: { version: number; since: string };
  postureSince?: string;
  postureReminders?: import('./postureModel').Reminders;
  navigationPins?: unknown;
  fitness?: FitnessData;
  notes?: StickyNote[];
  exerciseNotes?: Record<string, string>;
  historyLog?: HistoryEvent[];
  lastPr?: PRCalcResult | null;
  settings?: AppSettings;
  dailyTasks?: DailyTaskSettings;
  exerciseCatalog?: import("./exerciseCatalog").CatalogItem[];
  workoutPlan?: PlanDay[];
  restSeconds?: number;
  routines?: Record<RoutinePeriod, RoutineStep[]>;
  photoUrl?: string;
  profile?: { bio: string; goal: string; height?: number; goalWeight?: number };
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
  const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const meal of Array.isArray(meals) ? meals : []) {
    for (const key of ['kcal', 'protein', 'carbs', 'fat'] as const) {
      const amount = Number(meal?.[key]);
      if (Number.isFinite(amount) && amount >= 0) sum[key] += amount;
    }
  }
  return sum;
}

export function toggleItem(items: number[], item: number) {
  return items.includes(item) ? items.filter(value => item !== value) : [...items, item];
}

export function emptyRecords(resetId: string): Pick<AccountData, 'fitness' | 'notes' | 'exerciseNotes' | 'historyLog' | 'lastPr' | 'messages' | 'resetId'> {
  return { fitness: {}, notes: [], exerciseNotes: {}, historyLog: [], lastPr: null, messages: [], resetId };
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

export function useFitness(userId: string) {
  const [account, setAccount] = useState<AccountData>({});
  const pendingWrite = useRef<Promise<boolean> | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveRevision, setSaveRevision] = useState(0);
  const [loadRevision, setLoadRevision] = useState(0);

  useEffect(() => observeStartup<DocumentSnapshot>((next, fail) =>
    onSnapshot(doc(db, 'users', userId), { includeMetadataChanges: true }, next, fail), snapshot => {
    if (auth.currentUser?.uid !== userId) return;
    const raw = snapshot.data() ?? {};
    const days = raw.fitness?.days ?? {};
    if (typeof days !== 'object' || Array.isArray(days) || Object.values(days).some((day: Day) =>
      !day || typeof day !== 'object' || [day.workouts, day.meals, day.posture].some(list =>
        list != null && (!Array.isArray(list) || list.some(item => item == null))))) {
      setStatus('error');
      return;
    }
    // Keep only posture data for cold offline starts. Never write this cache back as an account.
    const cacheKey = 'ryven:posture-cache:' + userId;
    if (snapshot.metadata.fromCache && !snapshot.exists()) {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) Object.assign(raw, JSON.parse(cached));
      } catch { /* Storage may be disabled. */ }
    } else if (!snapshot.metadata.fromCache) {
      const { resetId, postureProgram, postureSince, postureSchedule, postureReminders, routines } = raw;
      const records = Object.entries(days).flatMap(([key, value]) => {
        const { posture, postureSets, postureRoutines, postureSessions } = value as Day;
        return posture || postureSets || postureRoutines ? [[key, { posture, postureSets, postureRoutines, postureSessions }]] : [];
      });
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ resetId, postureProgram, postureSince, postureSchedule,
          postureReminders, routines, fitness: { days: Object.fromEntries(records) } }));
      } catch { /* Storage may be disabled. */ }
    }
    setAccount(raw);
    setStatus(snapshot.metadata.fromCache ? 'offline' : 'ready');
  }, () => setStatus('error')), [userId, loadRevision]);

  function reloadAccount() {
    setStatus('loading');
    setLoadRevision(revision => revision + 1);
  }

  async function refreshAccount() {
    if (pendingWrite.current) await pendingWrite.current;
    await getDocFromServer(doc(db, 'users', userId));
    if (status === 'error') setLoadRevision(revision => revision + 1);
  }

  async function updateAccount(change: (previous: AccountData) => Partial<AccountData>, { enqueue = false } = {}) {
    const previousWrite = pendingWrite.current;
    if ((!enqueue && previousWrite) || status !== 'ready' || auth.currentUser?.uid !== userId) return false;

    const save = async () => {
      setError('');
      try {
        const ref = doc(db, 'users', userId);
        await runTransaction(db, async transaction => {
          const snapshot = await transaction.get(ref);
          const previous: AccountData = snapshot.data() ?? {};
          if (auth.currentUser?.uid !== userId || previous.resetId !== account.resetId) {
            throw new Error('Account changed before saving');
          }
          const patch = change(previous);
          transaction.set(ref, patch, { mergeFields: Object.keys(patch) });
        });
        setSaveRevision(revision => revision + 1);
        return true;
      } catch {
        setError('Kayıt yapılamadı. Bağlantını kontrol edip tekrar dene.');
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

  const write = (change: (previous: FitnessData) => FitnessData, options?: { enqueue?: boolean }) => updateAccount(previous => ({
    fitness: change(previous.fitness ?? {}),
  }), options);
  const updateDay = (day: string, change: (previous: Day) => Day, options?: { enqueue?: boolean }) => write(previous => ({
    ...previous,
    days: { ...previous.days, [day]: change(previous.days?.[day] ?? {}) },
  }), options);

  async function resetRecords() {
    const resetId = crypto.randomUUID();
    const saved = await updateAccount(() => ({ ...emptyRecords(resetId), postureSince: dayKey(), posturePhotoKey: '' }));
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

  return { userId, account, data: account.fitness ?? {}, status, saving, error, saveRevision, reloadAccount, refreshAccount, write, updateDay, updateAccount, resetRecords };
}

export type FitnessStore = ReturnType<typeof useFitness>;
