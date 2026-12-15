import type { Day, FitnessStore } from './data';
import { accountPlan, planDayIndex, workoutMatchesPlan } from './workoutPlan';
import { isWorkoutComplete, recordedWorkouts, shiftDate, recordedNumber } from './trainingMetrics';
import { percentage, postureProgress, periods } from './postureModel';

export const labels = {
  goals: 'Bugünün hedefleri',
  workout: 'Antrenman',
  posture: 'Postür',
  nutrition: 'Beslenme',
  progress: 'Gelişim',
  record: 'Rekor',
  strength: 'Güç',
};
export type CardId = keyof typeof labels;
export type Layout = { order: CardId[]; hidden: CardId[]; pinned: CardId[] };
export function layout(value?: Partial<Layout>): Layout {
  const ids = Object.keys(labels) as CardId[];
  const valid = (items?: CardId[]) => [
    ...new Set(Array.isArray(items) ? items.filter((x) => ids.includes(x)) : []),
  ];
  const pinned = valid(value?.pinned);
  const hidden = valid(value?.hidden).filter((x) => x !== 'goals' && x !== 'workout' && !pinned.includes(x));
  const order = valid([...valid(value?.order), ...ids]).sort(
    (a, b) => Number(pinned.includes(b)) - Number(pinned.includes(a)),
  );
  return { order, pinned, hidden };
}
export function nutritionStatus(value: number, target?: number) {
  if (!target || !Number.isFinite(target) || target <= 0 || !Number.isFinite(value) || value < 0) return;
  return { value: Math.min(value, target), over: value > target };
}
export function daily(account: FitnessStore['account'], date: string, active: boolean) {
  const days = account.fitness?.days ?? {};
  const plan = accountPlan(account.workoutPlan);
  const program = plan[planDayIndex(date)];
  const today = days[date];
  const previous = Object.keys(days)
    .sort()
    .reverse()
    .find(
      (d) =>
        d < date &&
        recordedWorkouts(days[d]).some(
          (x) => !x.inProgress && x.completed !== false && workoutMatchesPlan(x, program),
        ),
    );
  const tasks = postureProgress(account, today ?? {}, date)
    .filter((x) => x.total > 0)
    .map((x) => ({ name: periods[x.period] + ' rutini', done: x.complete, started: !!x.done }));
  if (program.exercises.length)
    tasks.unshift({
      name: program.name,
      done: isWorkoutComplete(today, program),
      started: active || !!today?.workouts?.some((x) => x.inProgress),
    });
  const done = tasks.filter((t) => t.done).length;
  return {
    tasks,
    done,
    percent: percentage(done, tasks.length),
    previous,
    hasPlan: plan.some((day) => day.exercises.length),
  };
}
export function periodReport(days: Record<string, Day>, date: string, range: number) {
  const from = shiftDate(date, 1 - range);
  const keys = Object.keys(days)
    .filter((d) => d >= from && d <= date)
    .sort();
  const weights = keys.flatMap((d) => recordedNumber(days[d].measurement?.weight) ?? []).filter((x) => x > 0);
  const workouts = keys.map((d) => {
    const day = days[d];
    const count = recordedWorkouts(day).filter(
      (x) =>
        !x.inProgress &&
        (x.completed === true || (x.completed === undefined && !x.programDay && !x.programId)),
    ).length;
    return count || Number(!!day.workout?.completed);
  });
  const waist = keys
    .flatMap((d) => recordedNumber(days[d].measurement?.waist) ?? [])
    .filter((x) => x > 0)
    .at(-1);
  return {
    count: workouts.reduce((a, b) => a + b, 0),
    frequency: workouts.filter(Boolean).length,
    waist,
    weight: weights.length > 1 ? weights.at(-1)! - weights[0] : undefined,
  };
}
