import type { Day, LiftSet } from './data';
import { validWorkingSets } from './intelligence';
import { estimatedMax, movementKey, recordedLifts, recordedWorkouts, shiftDate } from './trainingMetrics';

export function sessionChoices(days: Record<string,Day>, from: string, through: string) {
  return Object.keys(days).filter(d => d >= from && d <= through).sort().reverse().flatMap(date =>
    recordedWorkouts(days[date]).map((workout,index) => {
      const sets = recordedLifts(workout).map(validWorkingSets).filter(rows => rows.length);
      return { date, workout, key: JSON.stringify([date, workout.id ?? index]),
        count: sets.reduce((n, rows) => n + rows.length, 0) };
    }).filter(item => item.count).reverse());
}

const sessionTypes: Record<string, string> = {
  upper: 'Upper',
  'üst vücut': 'Upper',
  'üst vücut (upper)': 'Upper',
  lower: 'Lower',
  'alt vücut': 'Lower',
  'alt vücut (lower)': 'Lower',
  push: 'Push',
  itiş: 'Push',
  'push (itiş)': 'Push',
  pull: 'Pull',
  çekiş: 'Pull',
  'pull (çekiş)': 'Pull',
  legs: 'Legs',
  bacak: 'Legs',
  'legs (bacak)': 'Legs',
};

export function sessionType(name?: string) {
  const title = name?.trim();
  if (!title) return 'Antrenman';
  const key = title.toLocaleLowerCase('tr').replace(/ı/g, 'i');
  return Object.hasOwn(sessionTypes, key) ? sessionTypes[key] : title;
}

export function filterDays(choices: ReturnType<typeof sessionChoices>, selected: string) {
  const days: Record<string,Day> = {};
  for (const { key, date, workout } of choices) {
    if (selected && selected !== key) continue;
    (days[date] ??= { workouts: [] }).workouts!.unshift(workout);
  }
  return days;
}

export function welcomePeriod(hour: number) {
  if (hour < 6 || hour >= 22) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 14) return 'noon';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export function greeting(hour: number) {
  return {
    morning: 'Günaydın', noon: 'İyi öğlenler', afternoon: 'İyi günler',
    evening: 'İyi akşamlar', night: 'İyi geceler',
  }[welcomePeriod(hour)];
}
export const routineTime = (hour: number) => hour >= 8 && hour < 18 ? 'morning' : 'evening';

type Sample = {date: string; sets: LiftSet[]};
type Series = {name:string; group:string; samples: Sample[]};
function compare({samples,name}: Series) {
  if (samples.length < 2) return;
  const first = samples[0], last = samples.at(-1)!;
  function series(label:string, measure:(set:LiftSet)=>number|undefined) {
    const points = samples.map(({date,sets}) => sets.flatMap(set => {
      const value = measure(set);
      return value && value > 0 ? [{date,set,value}] : [];
    }).sort((a,b)=>b.value-a.value)[0]);
    const start = points[0], end = points.at(-1);
    if (!start || !end) return;
    return {label,start,end,values: points.filter(Boolean).map(p=>p.value),
      change: (end.value / start.value - 1) * 100};
  }
  const max = series('Tahmini 1RM', set => estimatedMax(set,name));
  if (max) return max;
  // Compare like for like, preferring the heaviest shared rep range.
  const reps = new Set(last.sets.flatMap(s=>'reps' in s ? [s.reps] : []));
  const weights = new Set(last.sets.flatMap(s=>'reps' in s ? [s.kg ?? 0] : []));
  const ordered = first.sets.filter(s=>'reps' in s).sort((a,b)=>(b.kg??0)-(a.kg??0));
  for (const set of ordered) if (set.kg && reps.has(set.reps)) {
    const matched = series('Aynı tekrarda ağırlık', s=>'reps' in s && s.reps===set.reps ? s.kg : undefined);
    if (matched) return matched;
  }
  for (const set of ordered) if (weights.has(set.kg ?? 0)) {
    return series('Aynı ağırlıkta tekrar', s=>'reps' in s && (s.kg??0)===(set.kg??0) ? s.reps : undefined);
  }
}

export function strengthHistory(days:Record<string,Day>, today:string, from='') {
  const movements = new Map<string,Series>();
  for (const {date,workout} of sessionChoices(days,from,today).reverse()) {
    if (workout.inProgress || workout.completed === false) continue;
    const session = new Map<string,Sample>();
    for (const lift of recordedLifts(workout)) {
      const sets = validWorkingSets(lift).filter(s => 'reps' in s);
      if (!sets.length) continue;
      const key = movementKey(lift);
      if (!movements.has(key)) movements.set(key,{name:lift.name, group:lift.group || 'Diğer',samples:[]});
      if (!session.has(key)) {
        const sample = {date, sets:[]};
        movements.get(key)!.samples.push(sample);
        session.set(key,sample);
      }
      session.get(key)!.sets.push(...sets);
    }
  }
  return movements;
}

export function strengthComparison(item: Series, weekly: boolean) {
  const last = item.samples.at(-1)!;
  if (!weekly) return { first:item.samples[0], last, result:compare(item) };
  const monday = shiftDate(last.date, -((new Date(last.date+'T12:00:00').getDay()+6)%7));
  const from = shiftDate(monday,-7);
  const first = item.samples.filter(s=>s.date>=from && s.date<monday).at(-1);
  return { first, last, result:first ? compare({...item,samples:[first,last]}) : undefined };
}

export function strengthOverview(days:Record<string,Day>, today:string) {
  const movements = strengthHistory(days,today,shiftDate(today,-29));
  const pending:string[] = [];
  const rows = [...movements].flatMap(([key,item])=>{
    const comparison = compare(item);
    if (!comparison) { pending.push(item.name); return []; }
    return [{key,name:item.name,group:item.group,...comparison}];
  }).sort((a,b)=>b.change-a.change);
  return {rows,pending,mean:rows.length ? rows.reduce((n,r)=>n+r.change,0)/rows.length : undefined};
}
