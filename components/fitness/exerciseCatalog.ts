export type CatalogItem = { name: string; group: string; timed?: boolean };

export const catalogGroups = ['Göğüs', 'Sırt', 'Omuz', 'Arka omuz', 'Biceps', 'Triceps', 'Bilek', 'Karın', 'Ön bacak', 'Arka bacak', 'Kalça', 'Kalf'];

const exercises: Record<string, string[]> = {
  Göğüs: ['Dumbbell Bench Press', 'Dumbbell Fly', 'Barbell Bench Press', 'Pec Deck'],
  Sırt: ['Dumbbell Row', 'Seated Cable Row', 'Barbell Row', 'Straight Arm Pulldown'],
  Omuz: ['Arnold Press', 'Dumbbell Front Raise', 'Barbell Overhead Press'],
  'Arka omuz': ['Cable Rear Delt Fly', 'Face Pull', 'Reverse Pec Deck'],
  Biceps: ['Dumbbell Curl', 'Dumbbell Hammer Curl', 'Preacher Curl', 'Incline Dumbbell Curl'],
  Triceps: ['Dumbbell Overhead Extension', 'Rope Pushdown', 'Skull Crusher'],
  Bilek: ['Dumbbell Wrist Curl', 'Reverse Wrist Curl'],
  Karın: ['Dead Bug', 'Reverse Crunch', 'Bicycle Crunch'],
  'Ön bacak': ['Goblet Squat', 'Bulgarian Split Squat', 'Dumbbell Lunge'],
  'Arka bacak': ['Dumbbell Stiff Leg Deadlift', 'Nordic Curl'],
  Kalça: ['Glute Bridge', 'Cable Kickback', 'Hip Abduction'],
  Kalf: ['Standing Calf Raise', 'Seated Calf Raise'],
};

export function searchKey(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i').replace(/\s+/g, ' ').replace(/\b(?:dumb+el{1,2}s?|dambıl|dambil|db)\b/g, 'dumbbell');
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
  for (const item of custom) add(item);
  for (const day of plan) for (const exercise of day.exercises) for (const name of exercise.options) {
    add({ name, group: exercise.group, timed: name === exercise.timedOption });
  }
  return [...items.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}
