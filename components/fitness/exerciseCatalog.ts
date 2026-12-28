import { guides, type Guide } from "./exerciseGuides";
export type CatalogItem = { name: string; group: string; timed?: boolean };

export const catalogGroups = ['Göğüs', 'Sırt', 'Omuz', 'Arka omuz', 'Biceps', 'Triceps', 'Bilek', 'Karın', 'Ön bacak', 'Arka bacak', 'Kalça', 'Kalf'];

const exercises: Record<string, string[]> = {
  Göğüs: ['Dumbbell Bench Press', 'Dumbbell Fly', 'Barbell Bench Press', 'Pec Deck', 'Incline Barbell Bench Press', 'Decline Barbell Bench Press', 'Dumbbell Floor Press', 'Dumbbell Squeeze Press', 'Incline Dumbbell Fly', 'Low to High Cable Fly', 'Standing Cable Fly', 'Single Arm Cable Chest Press', 'Machine Incline Press', 'Smith Machine Bench Press', 'Push-up', 'Decline Push-up',
    'Single Arm Dumbbell Chest Press', 'Smith Machine Incline Bench Press', 'Decline Dumbbell Bench Press', 'Smith Machine Decline Bench Press', 'Assisted Dip', 'Decline Dumbbell Fly', 'Decline Bench Cable Fly'],
  Sırt: ['Dumbbell Row', 'Seated Cable Row', 'Barbell Row', 'Straight Arm Pulldown', 'Dumbbell Pullover', 'Dumbbell Chest Supported Row', 'Pendlay Row', 'T-Bar Row', 'Landmine Row', 'Single Arm Cable Row', 'Wide Grip Seated Row', 'Neutral Grip Lat Pulldown', 'Underhand Lat Pulldown', 'Single Arm Lat Pulldown', 'Chin-up', 'Assisted Pull-up', 'Inverted Row', 'Meadows Row',
    'Chest Supported T-Bar Row', 'Seal Row', 'Single Arm Machine Row', 'Neutral Grip Pull-up', 'Band Assisted Pull-up', 'Close Grip Lat Pulldown', 'Wide Grip Lat Pulldown'],
  Omuz: ['Arnold Press', 'Dumbbell Front Raise', 'Barbell Overhead Press', 'Dumbbell Seated Shoulder Press', 'Dumbbell Standing Shoulder Press', 'Dumbbell Leaning Lateral Raise', 'Incline Bench Lateral Raise', 'Machine Lateral Raise', 'Cable Front Raise', 'Landmine Shoulder Press', 'Smith Machine Shoulder Press',
    'Resistance Band Lateral Raise', 'Behind the Back Cable Lateral Raise', 'Seated Barbell Shoulder Press', 'Single Arm Dumbbell Shoulder Press'],
  'Arka omuz': ['Cable Rear Delt Fly', 'Face Pull', 'Reverse Pec Deck', 'Incline Dumbbell Reverse Fly', 'Single Arm Cable Reverse Fly', 'Bent Over Cable Reverse Fly', 'Chest Supported Rear Delt Row', 'Cable High Row to Chest', 'Band Pull Apart',
    'Resistance Band Reverse Fly', 'Single Arm Reverse Pec Deck', 'Barbell Rear Delt Row', 'Prone Flat Bench Reverse Fly'],
  Biceps: ['Dumbbell Curl', 'Dumbbell Hammer Curl', 'Preacher Curl', 'Incline Dumbbell Curl', 'Dumbbell Alternating Curl', 'Dumbbell Concentration Curl', 'Dumbbell Spider Curl', 'Dumbbell Cross Body Hammer Curl', 'EZ Bar Preacher Curl', 'Bayesian Cable Curl', 'Rope Hammer Curl', 'Barbell Curl', 'Machine Preacher Curl',
    'EZ Bar Curl', 'Single Arm Cable Biceps Curl', 'Machine Biceps Curl', 'Resistance Band Curl', 'Dumbbell Preacher Hammer Curl', 'Incline Dumbbell Hammer Curl'],
  Triceps: ['Dumbbell Overhead Extension', 'Rope Pushdown', 'Skull Crusher', 'Dumbbell Kickback', 'Dumbbell Lying Triceps Extension', 'Dumbbell Single Arm Overhead Extension', 'Single Arm Cable Pushdown', 'Reverse Grip Pushdown', 'Cable Cross Body Extension', 'EZ Bar Skull Crusher', 'Close Grip Bench Press', 'Machine Triceps Extension',
    'Single Arm Overhead Cable Triceps Extension', 'Machine Overhead Triceps Extension', 'EZ Bar Overhead Triceps Extension', 'Resistance Band Pushdown'],
  Bilek: ['Dumbbell Wrist Curl', 'Reverse Wrist Curl', 'Dumbbell Reverse Wrist Curl', 'Dumbbell Wrist Rotation', 'Barbell Wrist Curl', 'Behind the Back Wrist Curl', 'Cable Wrist Curl', 'EZ Bar Reverse Curl', 'Wrist Roller',
    'Cable Reverse Wrist Curl', 'EZ Bar Reverse Wrist Curl'],
  Karın: ['Dead Bug', 'Reverse Crunch', 'Bicycle Crunch', 'Hanging Knee Raise', 'Captain’s Chair Leg Raise', 'Lying Leg Raise', 'Pallof Press', 'Cable Woodchop', 'Stability Ball Crunch', 'Weighted Decline Crunch', 'Kneeling Ab Wheel Rollout',
    'Seated Cable Crunch', 'Decline Bench Reverse Crunch', 'Kneeling Stability Ball Rollout', 'Barbell Rollout', 'Weighted Crunch'],
  'Ön bacak': ['Goblet Squat', 'Bulgarian Split Squat', 'Dumbbell Lunge', 'Front Squat', 'Smith Machine Squat', 'Heel Elevated Goblet Squat', 'Dumbbell Split Squat', 'Dumbbell Step-up', 'Walking Lunge', 'Single Leg Press', 'Single Leg Extension', 'Belt Squat',
    'Pendulum Squat', 'Dumbbell Front Squat', 'Dumbbell Reverse Lunge', 'Reverse Nordic Curl', 'Cable Leg Extension'],
  'Arka bacak': ['Dumbbell Stiff Leg Deadlift', 'Nordic Curl', 'Single Leg Romanian Deadlift', 'Barbell Stiff Leg Deadlift', 'Single Leg Seated Curl', 'Standing Leg Curl', 'Glute Ham Raise', 'Sliding Leg Curl', 'Stability Ball Leg Curl',
    'Smith Machine Romanian Deadlift', 'Good Morning', 'Single Leg Lying Leg Curl', 'Standing Cable Leg Curl'],
  Kalça: ['Glute Bridge', 'Cable Kickback', 'Hip Abduction', 'Barbell Hip Thrust', 'Single Leg Hip Thrust', 'Dumbbell Hip Thrust', 'Single Leg Glute Bridge', 'Cable Pull Through', 'Standing Cable Hip Abduction', 'Lateral Band Walk', 'Frog Pump',
    'Smith Machine Hip Thrust', 'Machine Hip Thrust'],
  Kalf: ['Standing Calf Raise', 'Seated Calf Raise', 'Dumbbell Standing Calf Raise', 'Single Leg Calf Raise', 'Smith Machine Calf Raise', 'Donkey Calf Raise', 'Bent Knee Calf Raise', 'Seated Dumbbell Calf Raise',
    'Single Leg Leg Press Calf Raise', 'Cable Calf Raise'],
};

const timedCoreExercises = ['Straight Arm Plank', 'Stability Ball Plank'];

export function searchKey(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i').replace(/[-‐‑–—]+/g, ' ').replace(/\s+/g, ' ').replace(/\b(?:dumb+el{1,2}s?|dambıl|dambil|db)\b/g, 'dumbbell');
}

export function sameItem(a: CatalogItem, b: CatalogItem) {
  return searchKey(a.name) === searchKey(b.name) && searchKey(a.group) === searchKey(b.group);
}

type CatalogDay = { exercises: readonly { group: string; options: readonly string[]; timedOption?: string }[] };

export function buildCatalog(plan: readonly CatalogDay[], custom: readonly CatalogItem[] = []) {
  const items = new Map<string, CatalogItem>();
  function add(item: CatalogItem) {
    if (!item?.name?.trim() || !item.group?.trim()) return;
    items.set(JSON.stringify([searchKey(item.group), searchKey(item.name)]), item);
  }
  for (const [group, names] of Object.entries(exercises)) for (const name of names) add({ name, group });
  for (const name of timedCoreExercises) add({ name, group: 'Karın', timed: true });
  for (const item of custom) add(item);
  for (const day of plan) for (const exercise of day.exercises) for (const name of exercise.options) {
    add({ name, group: exercise.group, timed: name === exercise.timedOption });
  }
  return [...items.values()].sort((a, b) => englishName(a.name).localeCompare(englishName(b.name), "en"));
}

// Keep saved names intact so old plans and lifting history still match.
const byName = new Map<string,Guide>();
const translatedNames = new Map<string,string>();
for (const [key,guide] of Object.entries(guides)) {
  byName.set(searchKey(key),guide);
  if (guide.en) byName.set(searchKey(guide.en),guide);
  byName.set(searchKey(guide.tr),guide);
  translatedNames.set(searchKey(guide.tr),guide.en ?? key);
}
export function guideFor(name:string) { return byName.get(searchKey(name)); }
export function englishName(name:string) {
  return translatedNames.get(searchKey(name)) ?? guideFor(name)?.en ?? name.replace(/\b(?:tek kol|one[- ]arm)\b/gi,'Single Arm')
    .replace(/\btek bacak\b/gi,'Single Leg').replace(/\bDB\b/g,'Dumbbell');
}
function words(value:string) {
  return searchKey(value).replace(/[^a-z0-9]+/g,' ').trim().split(/ +/);
}
export function catalogMatches(item:CatalogItem, query:string) {
  if (!query.trim()) return true;
  const en=englishName(item.name);
  const tr=guideFor(item.name)?.tr ?? '';
  const aliases = [
    /single arm/i.test(en) ? 'tek kol tek elle one arm' : '',
    /row/i.test(en) ? 'sırt çekiş kürek' : '',
    /biceps|curl/i.test(en) && item.group==='Biceps' ? 'ön kol pazu biseps' : '',
    /triceps|pushdown/i.test(en) ? 'arka kol triseps' : '',
    /lat pulldown/i.test(en) ? 'kanat çekiş' : '',
    /calf/i.test(en) ? 'kalf baldır' : '',
    /push-up/i.test(en) ? 'şınav' : '',
    /press/i.test(en) ? 'pres itiş' : '',
  ];
  const tokens=words([item.name,en,tr,item.group,...aliases].join(' '));
  return words(query).every(term=>tokens.some(token=>token.startsWith(term)));
}
export function searchCatalog(items:CatalogItem[], query:string) {
  if (!query.trim()) return items;
  const key = searchKey(query);
  const rank = (item:CatalogItem) => {
    const en = searchKey(englishName(item.name));
    const tr = searchKey(guideFor(item.name)?.tr ?? '');
    if (en===key || tr===key) return 0;
    if (en.startsWith(key) || tr.startsWith(key)) return 1;
    if (key.includes('tek kol') && en.startsWith('single arm')) return 2;
    return 3;
  };
  return items.filter(item=>catalogMatches(item,query)).sort((a,b)=>rank(a)-rank(b));
}
