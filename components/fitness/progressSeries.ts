import { dayKey, type Day } from './data';
import type { Movement, Result, Effort, PersonalRecord } from './performance';
import { metric, recordedNumber, shiftDate } from './trainingMetrics';

export type Mode = 'body' | 'kg' | 'max' | 'reps';
export type Point = {
  date: string;
  value: number;
  result?: Result;
  best?: Effort;
  previous?: Point;
  session?: number;
};
export const unit = (mode: Mode) => (mode === 'reps' ? 'tekrar' : 'kg');
export const signed = (n: number) => (n > 0 ? '+' : '') + display(n);
export const display = (n?: number) => (Number.isFinite(n) ? metric(n!) : '—');
export const recordMode = (r: PersonalRecord) =>
  r.kind === 'Tekrar' ? 'reps' : r.kind === 'Ağırlık' ? 'kg' : 'max';
export const total = (r: Result) => r.sets.reduce((sum, s) => sum + s.reps, 0);
export const volume = (r: Result) => r.sets.reduce((sum, s) => sum + (s.kg ?? 0) * s.reps, 0);
export const dateLabel = (date: string, short = false) =>
  new Date(date + 'T12:00:00').toLocaleDateString(
    'tr-TR',
    short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' },
  );

export function series(days: Record<string, Day>, movement: Movement, mode: Mode, date: string) {
  const points: Point[] = [];
  if (mode === 'body') {
    for (const d of Object.keys(days).sort()) {
      const value = recordedNumber(days[d]?.measurement?.weight);
      if (d <= date && value && value > 0 && dayKey(new Date(d + 'T12:00:00')) === d)
        points.push({ date: d, value, previous: points.at(-1) });
    }
  } else {
    let day = '',
      session = 0;
    for (const result of movement.results) {
      if (result.date > date) continue;
      session = day === result.date ? session + 1 : 1;
      day = result.date;
      const best = result.sets
        .filter((s) => (s[mode] ?? 0) > 0)
        .sort((a, b) => b[mode]! - a[mode]! || b.reps - a.reps || (b.kg ?? 0) - (a.kg ?? 0))[0];
      if (best)
        points.push({ date: day, session, result, best, value: best[mode]!, previous: points.at(-1) });
    }
  }
  return points;
}

export function summarize(all: Point[], mode: Mode, date: string, range: number, goal?: number) {
  const from = range ? shiftDate(date, 1 - range) : '';
  const points = all.filter((p) => p.date >= from && p.date <= date);
  const first = points[0],
    last = points.at(-1);
  if (!last) return;
  const delta = points.length > 1 ? last.value - first.value : undefined;
  const percent = delta !== undefined && first.value > 0 ? (delta / first.value) * 100 : undefined;
  const comparable = mode !== 'reps' || first.best?.kg === last.best?.kg;
  const direction =
    mode === 'body'
      ? goal && goal > 0
        ? Math.abs(first.value - goal) - Math.abs(last.value - goal)
        : 0
      : comparable
        ? delta
        : 0;
  const high = points.reduce((max, p) => Math.max(max, p.value), 0);
  const average = points.reduce((avg, p, i) => avg + (p.value - avg) / (i + 1), 0);
  const reps = points.reduce((sum, p) => sum + (p.result ? total(p.result) : 0), 0);
  const other = last.result?.sets.reduce((max, s) => Math.max(max, (mode === 'kg' ? s.max : s.kg) ?? 0), 0);
  const stats = [
    ['Başlangıç', display(first.value) + ' ' + unit(mode)],
    mode === 'body'
      ? ['Ortalama', display(average) + ' kg']
      : mode === 'reps'
        ? ['En yüksek', display(high)]
        : [mode === 'kg' ? 'Tahmini 1RM' : 'En ağır set', other ? display(other) + ' kg' : '—'],
    mode === 'reps'
      ? ['Toplam tekrar', display(reps)]
      : ['Değişim', delta === undefined ? '—' : signed(delta) + ' kg'],
  ];
  const achievement = points.reduce<Point | undefined>(
    (latest, p) => (p.result?.records.some((r) => r.prior && recordMode(r) === mode) ? p : latest),
    undefined,
  );
  return { points, last, high, delta, percent, direction, stats, achievement };
}

export function insight(points: Point[], mode: Mode) {
  if (points.length < 2) return;
  const first = points[0],
    last = points.at(-1)!;
  if (mode === 'body') {
    const diff = last.value - first.value;
    if (!diff) return 'İlk ve son kilo ölçümün aynı.';
    if (Math.abs(diff) < 0.005) return;
    return (
      'Bu dönemde vücut ağırlığın ' + display(Math.abs(diff)) + ' kg ' + (diff > 0 ? 'arttı.' : 'azaldı.')
    );
  }
  const recent = points.slice(-3);
  const load = last.best?.kg;
  if (recent.length === 3 && load && recent.every((p) => p.result!.sets.every((s) => s.kg === load))) {
    const start = total(recent[0].result!),
      end = total(last.result!);
    if (start !== end)
      return (
        'Son üç kayıtta ' + display(load) + ' kg kullandın. Toplam tekrar sayın ' + start + ' → ' + end + '.'
      );
  }
  if (mode === 'reps' && first.best?.kg !== load)
    return 'En çok tekrar yaptığın setlerin ağırlığı değişti. Tekrar sayılarını aynı yükte karşılaştır.';
  const records = points.reduce((n, p) => n + p.result!.records.filter((r) => r.prior).length, 0);
  if (records > 1) return 'Bu harekette dönem boyunca ' + records + ' kez rekor kırdın.';
  const diff = last.value - first.value;
  if (Math.abs(diff) < 0.005) return;
  return (
    (mode === 'reps'
      ? 'Bir setteki en yüksek tekrar sayın'
      : mode === 'max'
        ? 'Tahmini 1RM değerin'
        : 'En ağır çalışma setin') +
    ' bu dönemde %' +
    display((Math.abs(diff) / first.value) * 100) +
    ' ' +
    (diff > 0 ? 'arttı.' : 'azaldı.')
  );
}
