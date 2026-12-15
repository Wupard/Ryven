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
export const templates = {
  morning: [
    step('Chin Tuck', 'Boyun', 2, 10, 'Çeneni eğmeden geriye çek.', 0, 5),
    step('Wall Slide', 'Omuz', 2, 12, 'Kollarını duvar boyunca kaydır.'),
    step('Cat Cow', 'Omurga', 1, 12, 'Dört ayakta sırtını sırayla yuvarla ve aç.'),
    step('Dead Bug', 'Merkez', 2, 10, 'Sırtüstü yat, zıt kol ve bacağı uzat.', 0, 0, true),
    step('Glute Bridge', 'Kalça', 2, 15, 'Ayaklarını yere basarak kalçanı kaldır.'),
    step('Short Foot Exercise', 'Ayak kavsi', 2, 10, 'Parmaklarını kıvırmadan ayak kavisini kaldır.', 0, 5),
    step('Single Leg Balance', 'Denge', 2, 0, 'Destek yanında tek ayakta dengede kal.', 30, 0, true),
  ],
  evening: [
    step('Doorway Chest Stretch', 'Göğüs', 2, 0, 'Ön kollarını kapı kenarına koy ve hafifçe öne eğil.', 30),
    step('Thoracic Extension', 'Üst sırt', 2, 10, 'Sandalye arkalığında üst sırtını yavaşça aç.'),
    step('Supine Chin Tuck', 'Boyun', 2, 10, 'Sırtüstü yatarken çeneni hafifçe geri çek.', 0, 5),
    step(
      'Half Kneeling Hip Flexor Stretch',
      'Kalça',
      2,
      0,
      'Bir dizin yerde, gövden dikken kalçanı öne taşı.',
      30,
      0,
      true,
    ),
    step('Posterior Pelvic Tilt', 'Pelvis', 2, 15, 'Sırtüstü yatıp bel boşluğunu hafifçe azalt.'),
    step('Clamshell', 'Kalça', 2, 15, 'Yan yat, ayaklar bitişikken üst dizini aç.', 0, 0, true),
    step('Calf Stretch', 'Baldır', 2, 0, 'Duvara yaslanıp arkadaki topuğu yerde tut.', 30, 0, true),
    step('Toe Yoga', 'Ayak', 2, 10, 'Başparmağı ve diğer parmakları sırayla kaldır.'),
  ],
};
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
export function postureProgress(account: Account, day: Day, date = dayKey()) {
  return slots.map((period) => {
    const steps = postureRoutine(account, period, date);
    const done = steps.filter((s) => completedPosture(day, period).includes(s.exercise)).length;
    return { period, steps, done, total: steps.length, complete: steps.length > 0 && done === steps.length };
  });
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
          [date]: { ...day, postureRoutines: { ...day.postureRoutines, [period]: list } },
        },
      },
    };
  });
}
