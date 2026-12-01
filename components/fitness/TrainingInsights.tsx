import React, { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FitnessStore } from './data';
import { bestSet, estimatedMax, liftSessions, metric, movementKey, recordedNumber, recordedSets, setLabel, shiftDate } from './trainingMetrics';
import { Icon, Title } from './ui';
import { accountPlan, planDayIndex } from './workoutPlan';

export function MovementStats({ store, date }: { store: FitnessStore; date: string }) {
  const [selected, setSelected] = useState('');
  const sessions = liftSessions(store.data.days, date);
  const movements = new Map(sessions.map(({ lift }) => [movementKey(lift), lift]));
  const key = movements.has(selected) ? selected : movements.keys().next().value;
  const points = sessions.filter(({ lift }) => movementKey(lift) === key).slice(-8).map(({ date, lift, workout }, index) => {
    const sets = recordedSets(lift);
    const weighted = sets.flatMap(set => recordedNumber(set.kg) ?? []);
    const estimates = sets.flatMap(set => estimatedMax(set) ?? []);
    return {
      id: index, date, workout: workout.name, best: bestSet(sets),
      weight: weighted.length ? Math.max(...weighted) : undefined,
      max: estimates.length ? Number(Math.max(...estimates).toFixed(1)) : undefined,
    };
  });
  return <article className="card stack">
    <Title icon="dumbbell">Hareket istatistikleri</Title>
    {key ? <>
      <label>Hareket<select value={key} onChange={event => setSelected(event.target.value)}>
        {[...movements].map(([id, lift]) => <option key={id} value={id}>{lift.name} · {lift.group}</option>)}
      </select></label>
      <p className="muted">Son {points.length} seans · Tahmini 1RM, 1–12 tekrarlı ağırlıklı setlerden hesaplanır.</p>
      {points.some(point => point.weight !== undefined) && <ResponsiveContainer width="100%" height={230}>
        <LineChart data={points}><CartesianGrid strokeOpacity={0.2} /><XAxis dataKey="date" tickFormatter={value => value.slice(5)} />
          <YAxis width={45} unit=" kg" /><Tooltip labelFormatter={value => String(value)} />
          <Line dataKey="weight" name="En yüksek ağırlık" stroke="#69d9ae" />
          <Line dataKey="max" name="Tahmini 1RM" stroke="#e9b777" />
        </LineChart>
      </ResponsiveContainer>}
      <ul className="insight-list">{points.slice().reverse().map(point => <li key={point.id} className="logrow">
        <span>{point.date} · {point.workout}</span><b>{point.best ? setLabel(point.best) : '—'}</b>
      </li>)}</ul>
    </> : <p className="empty">İstatistikleri görmek için bir hareket kaydet.</p>}
  </article>;
}

export function WeeklySummary({ store, date }: { store: FitnessStore; date: string }) {
  const days = store.data.days ?? {};
  const monday = shiftDate(date, -planDayIndex(date));
  const recent = Object.entries(days).filter(([key]) => key >= shiftDate(date, -6) && key <= date);
  const workoutDays = recent.filter(([key, day]) => key >= monday && (day.workout?.completed || day.workouts?.length)).length;
  const planned = accountPlan(store.account.workoutPlan).filter(day => day.exercises.length).length;
  const weights = recent.flatMap(([, day]) => day.measurement?.weight ?? []);
  const waist = recent.sort(([a], [b]) => a.localeCompare(b)).flatMap(([, day]) => day.measurement?.waist ?? []);
  const prior = new Map<string, number>();
  const current = new Map<string, { name: string; max: number }>();
  for (const session of liftSessions(days, date)) {
    const estimates = recordedSets(session.lift).flatMap(set => estimatedMax(set) ?? []);
    if (!estimates.length) continue;
    const key = movementKey(session.lift);
    const max = Math.max(...estimates);
    if (session.date >= monday) {
      if (max > (current.get(key)?.max ?? 0)) current.set(key, { name: session.lift.name, max });
    } else if (session.date >= shiftDate(monday, -7)) {
      prior.set(key, Math.max(max, prior.get(key) ?? 0));
    }
  }
  const improved = [...current].flatMap(([key, value]) => {
    const previous = prior.get(key);
    return previous !== undefined && value.max - previous >= 0.1 ? [value.name] : [];
  });
  const waistDelta = waist.length > 1 ? waist[waist.length - 1] - waist[0] : undefined;
  const averageWeight = weights.length ? metric(weights.reduce((a, b) => a + b, 0) / weights.length) : undefined;
  const waistChange = waistDelta === undefined ? undefined : `${waistDelta > 0 ? '+' : ''}${metric(waistDelta)}`;
  return <article className="card weekly-summary" aria-labelledby="weekly-summary-heading">
    <h2 id="weekly-summary-heading"><span><Icon name="calendar" size={18} /></span>Haftalık gelişim</h2>
    <dl className="weekly-metrics">
      <div className="weekly-training">
        <dt>Bu hafta antrenman günü</dt>
        <dd>{workoutDays}{planned > 0 && <small> / {planned} gün</small>}
          {planned > 0 && <progress value={Math.min(workoutDays, planned)} max={planned} aria-label="Haftalık antrenman hedefi" />}
        </dd>
      </div>
      <div>
        <dt>7 günlük kilo ortalaması</dt>
        <dd>{averageWeight ?? '—'}{averageWeight !== undefined && <small> kg</small>}</dd>
      </div>
      <div>
        <dt>Son 7 günde bel değişimi</dt>
        <dd>{waistChange ?? '—'}{waistChange !== undefined && <small> cm</small>}</dd>
      </div>
      <div className="weekly-strength">
        <dt>Geçen haftaya göre 1RM artışı</dt>
        <dd>{improved.length ? improved.join(', ') : '—'}</dd>
      </div>
    </dl>
  </article>;
}
