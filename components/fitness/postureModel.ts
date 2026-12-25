import {
  dayKey,
  posturePlan,
  type Day,
  type FitnessStore,
  type RoutinePeriod,
  type RoutineStep,
} from './data';
import { shiftDate } from './trainingMetrics';
import { planDayIndex } from './workoutPlan';

type Account = FitnessStore['account'];
export const periods = { morning: 'Sabah', evening: 'Akşam' };
export const slots = Object.keys(periods) as RoutinePeriod[];
export const weekdays = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export type Step = RoutineStep & {
  name: string;
  region: string;
  sets: number;
  reps: number;
  hold: number;
  rest: number;
  sides: boolean;
  instructions: string;
  note: string;
  template?: boolean;
};
export type Schedule = Record<string, Record<string, { steps: Step[] }>>;
export type Reminders = Partial<Record<RoutinePeriod, string>>;
export function step(
  name: string,
  region: string,
  sets: number,
  reps: number,
  instructions: string,
  seconds = 0,
  hold = 0,
  sides = false,
  exercise = Math.floor(Math.random() * 1e12) + 100,
): Step {
  return {
    exercise,
    name,
    region,
    sets,
    reps,
    instructions,
    seconds,
    hold,
    sides,
    rest: 15,
    note: '',
  };
}
// Stable IDs outside the old 0–5 range and below the planner's generated IDs.
function recommended(id: number, name: string, region: string, reps: number, cue: string, sides = false, sets = 2): Step {
  return { ...step(name, region, sets, reps, cue, reps ? 0 : 30, 0, sides, id), rest: 60, template: true };
}
export const templates = {
  morning: [
    recommended(20, 'Chin Tuck', 'Boyun', 12, 'Başını eğmeden çeneni geriye çek ve bırak.'),
    recommended(21, 'Supine Chin Tuck', 'Boyun', 10, 'Sırtüstü yat, başını kaldırmadan çeneni hafifçe geri çek.'),
    recommended(22, 'Wall Slide', 'Omuz', 12, 'Kollarını duvar boyunca yukarı kaydır ve indir.'),
    recommended(23, 'Cat Cow', 'Omurga', 10, 'Dört ayakta sırtını sırayla yuvarla ve aç.', false, 1),
    recommended(24, 'Dead Bug', 'Merkez', 10, 'Sırtüstü yat, bir bacağını ve karşı kolunu uzatıp geri getir.', true),
    recommended(25, 'Glute Bridge', 'Kalça', 15, 'Ayaklarını yere basarak kalçanı kaldır ve yavaşça indir.'),
    recommended(26, 'Short Foot', 'Ayak kavsi', 0, 'Parmaklarını kıvırmadan ayak kavisini hafifçe kaldır ve koru.'),
  ],
  evening: [
    recommended(27, 'Single Leg Balance', 'Denge', 0, 'Sağlam bir desteğin yanında tek ayakta dengede kal.', true),
    recommended(28, 'Doorway Chest Stretch', 'Göğüs', 0, 'Ön kollarını kapı kenarlarına koy ve hafifçe öne ilerle.'),
    recommended(29, 'Thoracic Extension', 'Üst sırt', 12, 'Sandalye arkalığında üst sırtını yavaşça aç ve geri dön.'),
    recommended(30, 'Hip Flexor Stretch', 'Kalça', 0, 'Bir dizin yerde, gövden dikken kalçanı öne taşı.', true),
    recommended(31, 'Posterior Pelvic Tilt', 'Pelvis', 15, 'Sırtüstü yatıp bel boşluğunu hafifçe azalt ve serbest bırak.'),
    recommended(32, 'Clamshell', 'Kalça', 15, 'Yan yat, ayaklar bitişikken üst dizini açıp kapat.', true),
    recommended(33, 'Calf Stretch', 'Baldır', 0, 'Duvara yaslanıp arkadaki topuğu yerde tut.', true),
    recommended(34, 'Toe Yoga', 'Ayak', 12, 'Başparmağı ve diğer parmakları sırayla kaldırıp indir.'),
  ],
};

export function migratePosture(account: Account, date: string): Account {
  if ((account.postureProgram?.version ?? 0) >= 2) return account;
  return { ...account, postureProgram: { version: 2, since: date } };
}

function isDefault(items: RoutineStep[] | undefined, p: RoutinePeriod) {
  const expected = defaultRoutines[p];
  return items === undefined || (Array.isArray(items) && items.length === expected.length &&
    items.every((item, i) => item?.exercise === expected[i].exercise && item.seconds === 60 &&
      Object.keys(item).every(key => key === 'exercise' || key === 'seconds')));
}
export function copyStep(item: Step): Step {
  return { ...item, exercise: step('', '', 1, 1, '').exercise };
}
export function estimate(s: Step) {
  return s.sets * (s.sides ? 2 : 1) * (s.seconds || s.reps * (2 + s.hold)) + (s.sets - 1) * s.rest;
}
export function completedPosture(day: Day, period: RoutinePeriod) {
  const ids = day.postureRoutines?.[period] ?? (period === 'morning' ? day.posture : []);
  return Array.isArray(ids) ? ids : [];
}
export function routineKey(index: number, p: RoutinePeriod) {
  return index + '-' + p;
}
export function postureRoutine(
  account: Account,
  p: RoutinePeriod,
  date = dayKey(),
  index = planDayIndex(date),
): Step[] {
  const session = account.fitness?.days?.[date]?.postureSessions?.[p];
  const snapshot = session?.templateVersion === 2 ? templates[p] : session?.steps;
  if (snapshot?.length && index === planDayIndex(date)) return snapshot;
  const versions = account.postureSchedule?.[routineKey(index, p)] ?? {};
  const effective = Object.keys(versions)
    .filter((key) => key <= date)
    .sort()
    .pop();
  if (effective && Array.isArray(versions[effective]?.steps))
    return versions[effective].steps.filter(
      (s) => s && typeof s.name === 'string' && Number.isInteger(s.exercise) && s.sets > 0,
    );
  const legacy = account.routines?.[p];
  // Dated plans always win. Keep a started legacy period on its original targets.
  const since = account.postureProgram?.since ?? dayKey();
  const started = completedPosture(account.fitness?.days?.[date] ?? {}, p).some(id => id >= 0 && id < 6);
  if (date >= since && !started && isDefault(legacy, p)) return templates[p];
  const items = Array.isArray(legacy) ? legacy : defaultRoutines[p];
  return items.flatMap((item) => {
    const id = item?.exercise;
    if (!Number.isInteger(id) || !posturePlan[id]) return [];
    return [
      {
        ...step(
          posturePlan[id][0],
          ['Boyun', 'Omuz', 'Üst sırt', 'Göğüs', 'Kalça', 'Kalça'][id],
          1,
          0,
          notes[id],
          Number.isFinite(item.seconds) && item.seconds > 0 ? item.seconds : 60,
          0,
          false,
          id,
        ),
        exercise: id,
        rest: 0,
      },
    ];
  });
}
export function completedSets(day: Day, period: RoutinePeriod, x: Step) {
  if (completedPosture(day, period).includes(x.exercise)) return x.sets;
  return Math.min(x.sets, Math.max(0, day.postureSets?.[period]?.[x.exercise] ?? 0));
}

export function postureProgress(account: Account, day: Day, date = dayKey()) {
  return slots.map((period) => {
    const steps = postureRoutine(account, period, date);
    const counts = steps.map(x => completedSets(day, period, x));
    const secondsLeft = steps.reduce((seconds, step, i) => {
      const left = Math.max(0, step.sets - counts[i]);
      return seconds + (left ? estimate({ ...step, sets: left }) : 0);
    }, 0);
    const done = steps.filter((x, i) => counts[i] === x.sets).length;
    const sets = counts.reduce((n, count) => n + count, 0);
    const target = steps.reduce((n, x) => n + x.sets, 0);
    return { period, steps, done, sets, target, secondsLeft, total: steps.length, complete: steps.length > 0 && done === steps.length };
  });
}
export function nextRoutine(rows: ReturnType<typeof postureProgress>, current: RoutinePeriod, hasDraft: (p: RoutinePeriod) => boolean) {
  const pending = rows.filter(row => row.total && !row.complete);
  return pending.find(row => row.sets > 0 || hasDraft(row.period))
    ?? pending.find(row => row.period === current) ?? pending[0];
}
export function percentage(done: number, total: number) {
  return total ? Math.round((done * 100) / total) : undefined;
}
export function postureStats(account: Account, today: string) {
  const days = account.fitness?.days ?? {};
  const first =
    [account.postureSince, ...Object.keys(days).filter((d) => days[d]?.postureRoutines || days[d]?.posture)]
      .filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= '2000-01-01' && d <= today)
      .sort()[0] ?? today;
  const week = shiftDate(today, -planDayIndex(today)),
    month = today.slice(0, 8) + '01';
  const history: { date: string; done: number; total: number }[] = [];
  let streak = 0,
    longest = 0,
    exercises = 0,
    total = 0,
    completed = 0;
  const byPeriod = { morning: [0, 0], evening: [0, 0] };
  for (let date = first; date <= today; date = shiftDate(date, 1)) {
    const day = days[date] ?? {};
    // Before dated schedules, an absent record is unknown.
    const eligible = postureProgress(account, day, date).filter(
      (x) =>
        x.total &&
        (date === today ||
          (account.postureSince && date >= account.postureSince) ||
          day.postureRoutines?.[x.period] ||
          (x.period === 'morning' && day.posture)),
    );
    if (!eligible.length) {
      if (date !== today && (!account.postureSince || date < account.postureSince)) streak = 0;
      continue;
    }
    const done = eligible.filter((x) => x.complete).length;
    for (const x of eligible) {
      exercises += x.done;
      byPeriod[x.period][1]++;
      if (x.complete) byPeriod[x.period][0]++;
    }
    history.push({ date, done, total: eligible.length });
    total += eligible.length;
    completed += done;
    if (done === eligible.length) longest = Math.max(longest, ++streak);
    else if (date !== today) streak = 0;
  }
  function adherence(from: string) {
    const range = history.filter((d) => d.date >= from);
    return percentage(
      range.reduce((n, d) => n + d.done, 0),
      range.reduce((n, d) => n + d.total, 0),
    );
  }
  return {
    history,
    week,
    weekly: adherence(week),
    monthly: adherence(month),
    byPeriod,
    streak,
    longest,
    completed,
    exercises,
    total,
  };
}

const defaultRoutines: Record<RoutinePeriod, RoutineStep[]> = {
  morning: posturePlan.map((_, exercise) => ({ exercise, seconds: 60 })),
  evening: [2, 3, 4].map((exercise) => ({ exercise, seconds: 60 })),
};
const notes = [
  'Başını öne eğmeden çeneni hafifçe geriye çek.',
  'Kollarını duvar boyunca rahat ettiğin aralıkta kaldırıp indir.',
  'Üst sırtını yavaşça aç. Hareketi belinden zorlamadan yap.',
  'Ön kolunu kapı pervazına koy ve göğsünde hafif gerilme hissedene kadar öne ilerle.',
  'Pelvisini hafifçe geriye al ve gövden dik kalırken öne ilerle.',
  'Ayakların yerdeyken kalçanı kaldır ve kontrollü biçimde geri indir.',
];

export function setExercise(
  store: FitnessStore,
  date: string,
  period: RoutinePeriod,
  exercise: number,
  checked: boolean,
) {
  return store.updateAccount((prev) => {
    if (!postureRoutine(prev, period, date).some((x) => x.exercise === exercise))
      throw Error('Routine changed');
    const fitness = prev.fitness ?? {},
      day = fitness.days?.[date] ?? {};
    const list = completedPosture(day, period).filter((id) => id !== exercise);
    if (checked) list.push(exercise);
    return {
      postureSince: prev.postureSince ?? date,
      fitness: {
        ...fitness,
        days: {
          ...fitness.days,
          [date]: { ...day, postureSets: { ...day.postureSets,
            [period]: { ...day.postureSets?.[period], [exercise]: 0 } }, postureRoutines: { ...day.postureRoutines, [period]: list } },
        },
      },
    };
  });
}
