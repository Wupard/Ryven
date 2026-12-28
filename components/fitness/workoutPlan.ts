import { withRearDelts } from './rearDelts';
import { dayKey, type Lift, type WorkoutEntry } from './data';

export type PlannedExercise = {
  group: string;
  options: readonly string[];
  sets: number;
  target?: string;
  timedOption?: string;
  startingKg?: number;
  weightStepKg?: number;
  restSeconds?: number;
};

export function validWeightStep(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
    && Number(value.toFixed(2)) === value;
}

export type PlanDay = { customMovements?: boolean; id?: string; day: string; name: string; exercises: PlannedExercise[]; restDay?: true };

export const weeklyPlan: readonly PlanDay[] = withRearDelts([
  { day: 'Pazartesi', name: 'Dinlenme', exercises: [] },
  { day: 'Salı', name: 'Üst Vücut (Upper)', exercises: [
    { group: 'Göğüs', options: ['Chest Press Machine', 'DB Chest Press'], sets: 3, target: '5–8' },
    { group: 'Göğüs', options: ['Incline Chest Press Machine'], sets: 3, target: '6–8' },
    { group: 'Sırt', options: ['Low Row Machine', 'Chest Supported Row'], sets: 3, target: '6–8' },
    { group: 'Sırt', options: ['Pull-up'], sets: 3, target: '6–8' },
    { group: 'Omuz', options: ['DB Lateral Raise'], sets: 4, target: '12–15' },
    { group: 'Biceps', options: ['Close Grip EZ Bar Curl'], sets: 2, target: '8–10' },
    { group: 'Triceps', options: ['Triceps Pushdown (Düz Bar)'], sets: 2, target: '8–10' },
    { group: 'Bilek', options: ['DB Üst Bilek Curl'], sets: 2, target: '12–15' },
  ] },
  { day: 'Çarşamba', name: 'Alt Vücut (Lower)', exercises: [
    { group: 'Ön bacak', options: ['Squat'], sets: 3, target: '5–8' },
    { group: 'Ön bacak', options: ['Leg Press'], sets: 2, target: '8–10' },
    { group: 'Arka bacak', options: ['Romanian Deadlift (RDL)'], sets: 3, target: '6–8' },
    { group: 'Arka bacak', options: ['Seated Leg Curl', 'Lying Leg Curl'], sets: 3, target: '10–12' },
    { group: 'Kalf', options: ['Leg Press Calf Raise'], sets: 4, target: '10–15' },
    { group: 'Karın', options: ['Cable Crunch', 'Hanging Leg Raise'], sets: 3, target: '10–15' },
  ] },
  { day: 'Perşembe', name: 'Dinlenme', exercises: [] },
  { day: 'Cuma', name: 'Push (İtiş)', exercises: [
    { group: 'Göğüs', options: ['Incline DB Chest Press'], sets: 3, target: '6–8' },
    { group: 'Göğüs', options: ['Dips'], sets: 3, target: '8–10' },
    { group: 'Göğüs', options: ['High to Low Cable Fly'], sets: 2, target: '10–12' },
    { group: 'Omuz', options: ['Machine Shoulder Press', 'Dumbbell Shoulder Press'], sets: 3, target: '6–8' },
    { group: 'Omuz', options: ['Cable Lateral Raise'], sets: 4, target: '12–15' },
    { group: 'Triceps', options: ['Overhead Cable Triceps Extension (İp)'], sets: 2, target: '10–12' },
    { group: 'Triceps', options: ['Triceps Pushdown (V Bar)'], sets: 2, target: '8–12' },
  ] },
  { day: 'Cumartesi', name: 'Pull (Çekiş)', exercises: [
    { group: 'Sırt', options: ['Lat Pulldown'], sets: 3, target: '8–10' },
    { group: 'Sırt', options: ['Low Row Machine'], sets: 3, target: '8–10' },
    { group: 'Sırt', options: ['Tek Kol DB Row', 'Wide Grip Machine Row'], sets: 2, target: '8–10' },
    { group: 'Arka omuz', options: ['DB Reverse Fly'], sets: 3, target: '12–15' },
    { group: 'Biceps', options: ['Cable Biceps Curl'], sets: 3, target: '8–12' },
    { group: 'Biceps', options: ['Elbow Supported Hammer Curl'], sets: 2, target: '8–10' },
    { group: 'Bilek', options: ['Düz Bar Üst Bilek Curl'], sets: 3, target: '12–15' },
  ] },
  { day: 'Pazar', name: 'Legs (Bacak)', exercises: [
    { group: 'Ön bacak', options: ['Hack Squat', 'Leg Press'], sets: 3, target: '8–10' },
    { group: 'Ön bacak', options: ['Leg Extension'], sets: 3, target: '10–15' },
    { group: 'Arka bacak / Kalça', options: ['Hip Thrust', 'DB Romanian Deadlift'], sets: 3, target: '8–10' },
    { group: 'Arka bacak', options: ['Leg Curl'], sets: 3, target: '10–15' },
    { group: 'Kalf', options: ['Calf Raise'], sets: 4, target: '12–15' },
    { group: 'Karın', options: ['Plank', 'Ab Wheel', 'Machine Crunch'], sets: 3, timedOption: 'Plank' },
  ] },
]);

export const planGroups = [...new Set(weeklyPlan.flatMap(day => day.exercises.map(exercise => exercise.group)))];

export function planDayIndex(date: string) {
  return (new Date(date + 'T12:00:00').getDay() + 6) % 7;
}

export function dateFilter(today: string, period: string, exact: string) {
  const start = new Date(today + 'T12:00:00');
  if (period === 'week') {
    start.setDate(start.getDate() - planDayIndex(today) - 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const from = dayKey(start);
    const to = dayKey(end);
    return (date: string) => date >= from && date <= to;
  }
  if (period === 'month') {
    const day = start.getDate();
    start.setDate(1);
    start.setMonth(start.getMonth() - 1);
    const last = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    start.setDate(Math.min(day, last));
    const from = dayKey(start);
    return (date: string) => date >= from && date <= today;
  }
  if (period === 'date') return (date: string) => date === exact;
  return () => true;
}

export function accountPlan(plan?: readonly PlanDay[]) {
  if (!Array.isArray(plan)) return weeklyPlan;
  const saved = weeklyPlan.map((_, index) => {
    const day = plan[index];
    return Array.isArray(day?.exercises) ? day.exercises.flatMap(readExercise) : undefined;
  });
  // Older saves can contain only Sunday and blank entries for the rest of the week.
  const sunday = weeklyPlan.length - 1;
  const sundayOnly = plan[sunday]?.name === weeklyPlan[sunday].name
    && Boolean(saved[sunday]?.length)
    && saved.slice(0, sunday).every(exercises => !exercises?.length);

  return withRearDelts(weeklyPlan.map((fallback, index) => {
    const day = plan[index];
    const exercises = saved[index];
    const identity = typeof day?.id === 'string' ? { id: day.id } : {};
    if (!exercises) return fallback;
    const restore = fallback.exercises.length > 0 && exercises.length === 0
      && (day.exercises.length > 0 || (sundayOnly && day.restDay !== true));
    if (restore) return { ...fallback, ...identity };
    const name = typeof day.name === 'string' && day.name.trim()
      ? day.name : exercises.length ? 'Antrenman' : 'Dinlenme';
    return { ...identity, ...(day.customMovements ? {customMovements:true} : {}), day: fallback.day, name, exercises, ...(day.restDay === true ? { restDay: true as const } : {}) };
  }));
}

// Also expose the alternative in plans and active sessions saved before it was added.
export function exerciseOptions(options: readonly string[]) {
  return options.includes('Machine Shoulder Press') && !options.some(name => /^(db|dumbbells?) shoulder press$/i.test(name))
    ? [...options, 'Dumbbell Shoulder Press'] : options;
}

function readExercise(exercise: Partial<PlannedExercise> | null): PlannedExercise[] {
  if (!exercise) return [];
  const { group, target, timedOption } = exercise;
  const rawOptions = exercise.options;
  const names = Array.isArray(rawOptions) ? rawOptions : [rawOptions];
  const options = [...new Set(names.filter(name => typeof name === 'string' && name.trim()))];
  if (typeof group !== 'string' || !group.trim() || options.length === 0) return [];
  const sets = typeof exercise.sets === 'string' ? Number(exercise.sets) : exercise.sets;
  // Single-exercise saves also write the normalized days back to Firestore.
  // Omit absent settings, preserving explicit zero values.
  const item: PlannedExercise = {
    group,
    options: exerciseOptions(options),
    sets: typeof sets === 'number' && Number.isInteger(sets) && sets >= 1 && sets <= 20 ? sets : 3,
  };
  const { restSeconds, weightStepKg } = exercise;
  if (typeof restSeconds === 'number' && Number.isInteger(restSeconds) && restSeconds >= 0 && restSeconds <= 3600) {
    item.restSeconds = restSeconds;
  }
  if (typeof exercise.startingKg === "number" && Number.isFinite(exercise.startingKg) && exercise.startingKg >= 0) item.startingKg = exercise.startingKg;
  if (validWeightStep(weightStepKg)) item.weightStepKg = weightStepKg;
  if (typeof target === 'number' || typeof target === 'string') item.target = String(target);
  if (typeof timedOption === 'string' && options.includes(timedOption)) item.timedOption = timedOption;
  return [item];
}

export function workoutMatchesPlan(workout: WorkoutEntry, program: PlanDay) {
  const id = program.id ?? program.day;
  if (workout.programId) return workout.programId === id;
  if (workout.programDay) return workout.programDay === program.day;
  return workout.name === program.name && Array.isArray(workout.lifts) && workout.lifts.length > 0;
}

export function isExerciseComplete(exercise: PlannedExercise, lifts: Lift[]) {
  return lifts.some(lift =>
    lift && !lift.customId && lift.group === exercise.group && exercise.options.includes(lift.name) &&
    new Set((Array.isArray(lift.sets) ? lift.sets : [])
      .filter(set => set && (('reps' in set && Number(set.reps) > 0) || ('seconds' in set && Number(set.seconds) > 0)))
      .map(set => Number(set.number)).filter(number => Number.isInteger(number) && number > 0 && number <= exercise.sets))
      .size === exercise.sets,
  );
}

export function completedExercises(program: PlanDay, lifts: Lift[]) {
  return program.exercises.filter(exercise => isExerciseComplete(exercise, lifts)).length;
}
