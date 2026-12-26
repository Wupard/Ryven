import { dayKey, type Day, type LiftSet, type Measurement } from './data';
import { validWorkingSets } from './intelligence';
import { estimatedMax, liftSessions, movementKey, recordedNumber, setHistoryPoints, shiftDate } from './trainingMetrics';

export const measures = {
  weight: { name: 'Kilo', title: 'Vücut ağırlığı', unit: 'kg', limit: 500 },
  waist: { name: 'Bel', title: 'Bel çevresi', unit: 'cm', limit: 500 },
  fat: { name: 'Yağ', title: 'Yağ oranı', unit: '%', limit: 100 },
  muscle: { name: 'Kas', title: 'Kas oranı', unit: '%', limit: 100 },
};
export const metrics = {
  max: ['1RM', 'Tahmini 1RM', 'kg'],
  weight: ['Ağırlık', 'En ağır set', 'kg'],
  volume: ['Hacim', 'Toplam hacim', 'kg'],
  reps: ['Tekrar', 'Toplam tekrar', 'tekrar'],
  seconds: ['Süre', 'Toplam süre', 'sn'],
} as const;
export type Metric = keyof typeof metrics;
export type Session = {
  date: string;
  workout: string;
  live: boolean;
  sets: LiftSet[];
} & Partial<Record<Metric, number>>;
export type Movement = { key: string; name: string; group: string; sessions: Session[] };
export type Reading = { date: string; value: number; detail?: string; session?: Session };

const validDate = (date: string) => dayKey(new Date(date + 'T12:00:00')) === date;

export function progressMovements(days: Record<string, Day>, through: string) {
  const movements = new Map<string, Movement>();
  const sessions = new WeakMap<object, Map<string, Session>>();
  for (const { date, workout, lift } of liftSessions(days, through)) {
    if (!validDate(date)) continue;
    const sets = validWorkingSets(lift);
    if (!sets.length) continue;
    const key = movementKey(lift);
    const movement: Movement = movements.get(key) ?? { key, name: lift.name, group: lift.group || 'Diğer', sessions: [] };
    const byMovement = sessions.get(workout) ?? new Map<string, Session>();
    sessions.set(workout, byMovement);
    let session = byMovement.get(key);
    if (!session) {
      session = {date, workout:workout.name, live:!!workout.inProgress, sets:[]};
      byMovement.set(key,session);
      movement.sessions.push(session);
    }
    session.sets.push(...sets);
    for (const set of sets) {
      const kg = recordedNumber(set.kg) ?? 0;
      if (kg > 0) session.weight = Math.max(session.weight ?? 0, kg);
      if ('seconds' in set) {
        session.seconds = (session.seconds ?? 0) + Number(set.seconds);
      } else {
        const reps = Number(set.reps);
        session.reps = (session.reps ?? 0) + reps;
        if (kg > 0) session.volume = (session.volume ?? 0) + kg * reps;
        const max = estimatedMax(set, lift.name);
        if (max) session.max = Math.max(session.max ?? 0, max);
      }
    }
    // The last recorded movement is also the first option in the picker.
    movements.delete(key);
    movements.set(key, movement);
  }
  return [...movements.values()].reverse();
}

export function movementSeries(sessions: Session[], bySet: boolean) {
  const points = new Map<Metric, Reading[]>();
  for (const session of sessions) {
    const rows: (Partial<Record<Metric, number>> & { detail?: string })[] = bySet
      ? setHistoryPoints([session]) : [session];
    for (const row of rows) {
      for (const key of Object.keys(metrics) as Metric[]) {
        const value = row[key];
        if (!Number.isFinite(value) || !(value > 0)) continue;
        const list = points.get(key) ?? [];
        list.push({ date: session.date, value, session, detail: row.detail });
        points.set(key, list);
      }
    }
  }
  return points;
}

export function measurements(days: Record<string, Day>, through: string, key: keyof Measurement): Reading[] {
  return Object.keys(days).sort().flatMap(date => {
    const value = recordedNumber(days[date]?.measurement?.[key]);
    return date <= through && validDate(date) && value > 0 ? [{ date, value }] : [];
  });
}

export function periodTrend(all: Reading[], through: string, range: number) {
  const start = range ? shiftDate(through, 1 - range) : '';
  const points = all.filter(p => p.date >= start && p.date <= through);
  const first = points[0], last = points.at(-1);
  const delta = points.length > 1 ? last.value - first.value : undefined;
  const percent = delta !== undefined && first.value > 0 ? delta / first.value * 100 : undefined;
  const peak = points.reduce((best, p, i) => p.value >= points[best].value ? i : best, 0);
  const average = points.reduce((avg, p, i) => avg + (p.value - avg) / (i + 1), 0);
  return { points, first, last, delta, percent, peak, average };
}
