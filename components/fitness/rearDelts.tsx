import React from 'react';
import type { PlanDay, PlannedExercise } from './workoutPlan';

export const rearDelts = [
  {
    name: 'Cable Rear Delt Kickback',
    equipment: 'Kablo',
    query: 'Cable Rear Delt Kickback proper form',
    form: 'Gövdeni sabit tut. Dirseğini hafif bükülü ve aynı açıda tutarak kolunu omuzdan geriye götür. Dirseği açıp hareketi triceps çalışmasına dönüştürme. Gövdeni döndürmeden kontrollü dön.',
  },
  {
    name: 'Head-Supported Dumbbell Rear Delt Fly',
    equipment: 'Dambıl ve ayarlanabilir sehpa',
    query: 'Head Supported Dumbbell Rear Delt Fly',
    form: 'Sehpayı yaklaşık 30° açıya getir, gerekirse açıyı veya yüksekliği ayarla. Kalçadan öne eğil ve alnını sehpanın üst kenarına hafifçe daya. Başına yük bindirmeden boynunu ve omurganı doğal konumda tut. Dirseklerin hafif bükülüyken dambılları arka omuzlarınla yanlara aç. Savrulma ve omuzlarını kulaklarına çekme.',
  },
].map((item) => ({ ...item, sets: 2, target: '12–20', restSeconds: 60, group: 'Arka omuz' }));

export function RearGuide({ name }: { name: string }) {
  const entry = rearDelts.find((e) => e.name === name);
  return entry ? (
    <details className="rear-guide">
      <summary>Arka omuz · 1–2 tekrar yedekte · Uygulama</summary>
      <p>
        {entry.equipment} · {entry.form}
      </p>
      <a
        target="_blank"
        rel="noopener noreferrer"
        href={'https://www.youtube.com/results?search_query=' + encodeURIComponent(entry.query)}
      >
        YouTube’da izle ↗
      </a>
    </details>
  ) : null;
}

// Derive a plan without rewriting a user's saved program or historical lifts.
export function withRearDelts(plan: readonly PlanDay[]): PlanDay[] {
  const frequency = plan.filter((day) => day.exercises.length && !day.restDay).length;
  // Allocate one pair per day, then spread the remaining pairs over the week.
  let extraPairs = Math.max(0, 6 - frequency);
  return plan.map((day) => {
    if (day.customMovements || day.restDay || !day.exercises.length) return day;
    const exercises = [...day.exercises];
    const rear = (e: PlannedExercise) =>
      e.group === 'Arka omuz' || e.options.some((name) => rearDelts.some((item) => item.name === name));
    const existing = exercises.filter(rear);
    if (existing.length >= 2) return day;
    const legacy = existing.find(
      (e) => e.options.length === 1 && e.options[0] === 'DB Reverse Fly' && e.sets === 3,
    );
    const additions: PlannedExercise[] = [];
    const double = extraPairs > 0;
    if (double) extraPairs--;
    for (const item of rearDelts) {
      if (existing.length + additions.length >= 2 && !legacy) break;
      if (exercises.some((e) => e.options.includes(item.name))) continue;
      const { group, target, restSeconds, name } = item;
      const sets = double ? item.sets : 1;
      additions.push({ group, target, restSeconds, sets, options: [name] });
    }
    if (legacy) {
      additions[1].options = [...additions[1].options, ...legacy.options];
      exercises.splice(exercises.indexOf(legacy), 1, ...additions);
    } else {
      const last = exercises.reduce((i, e, j) => (rear(e) || e.group === 'Omuz' ? j : i), -1);
      exercises.splice(last < 0 ? exercises.length : last + 1, 0, ...additions);
    }
    return { ...day, exercises };
  });
}
