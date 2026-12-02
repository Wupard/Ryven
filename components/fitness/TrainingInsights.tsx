import React, { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FitnessStore, LiftSet } from './data';
import { bestSet, estimatedMax, liftSessions, metric, movementKey, recordedNumber, recordedSets, setCountLabel, setLabel, shiftDate } from './trainingMetrics';
import { Icon, Title } from './ui';
import { accountPlan, planDayIndex } from './workoutPlan';

export function SetBreakdown({ sets }: { sets: LiftSet[] }) {
  if (!sets.length) return <p className="muted">Set kaydı yok.</p>;
  return <ul className="set-breakdown">{sets.map((set, index) => {
    const kg = recordedNumber(set.kg);
    return <li key={index}>
      <span>{recordedNumber(set.number) ?? index + 1}. set</span>
      <b>{kg === undefined ? '—' : `${metric(kg)} kg`}</b>
      <span>{setCountLabel(set)}</span>
    </li>;
  })}</ul>;
}

export function MovementStats({ store, date }: { store: FitnessStore; date: string }) {
  const [series, setSeries] = useState<"weight" | "max">("weight");
  const [selectedGroup, setSelectedGroup] = useState<string>();
  const [selected, setSelected] = useState('');
  const sessions = liftSessions(store.data.days, date);
  const movements = new Map(sessions.map(({ lift }) => [movementKey(lift), lift]));
  const groups = [...new Set([...movements.values()].map(lift => lift.group))]
    .sort((a, b) => a.localeCompare(b, 'tr'));
  const group = selectedGroup !== undefined && groups.includes(selectedGroup) ? selectedGroup : groups[0];
  const filtered = [...movements].filter(([, lift]) => lift.group === group)
    .sort(([, a], [, b]) => a.name.localeCompare(b.name, 'tr'));
  const key = filtered.some(([id]) => id === selected) ? selected : filtered[0]?.[0];
  const movementSessions = sessions.filter(({ lift }) => movementKey(lift) === key);
  const record = bestSet(movementSessions.flatMap(({ lift }) => recordedSets(lift)));
  const points = movementSessions.slice(-8).map(({ date, lift, workout }, index) => {
    const sets = recordedSets(lift);
    const weighted = sets.flatMap(set => recordedNumber(set.kg) ?? []);
    const estimates = sets.flatMap(set => estimatedMax(set) ?? []);
    return {
      id: index, date, workout: workout.name, best: bestSet(sets), sets,
      weight: weighted.length ? Math.max(...weighted) : undefined,
      max: estimates.length ? Number(Math.max(...estimates).toFixed(1)) : undefined,
    };
  });
  const latest = points[points.length - 1];
  const chartPoints = points.filter(point => point[series] !== undefined);
  const seriesLabel = series === 'weight' ? 'En yüksek ağırlık' : 'Tahmini 1RM';
  const kg = (value?: number) => value === undefined ? '—' : `${metric(value)} kg`;
  const shortDate = (value: string) => value.split('-').slice(1).reverse().join('.');
  return <article className="card stack movement-stats">
    <Title icon="dumbbell">Hareket istatistikleri</Title>
    {key && latest ? <>
      <label className="movement-picker">Kas grubu<select value={group} onChange={event => {
        setSelectedGroup(event.target.value);
        setSelected('');
      }}>
        {groups.map(name => <option key={name} value={name}>{name || 'Diğer'}</option>)}
      </select></label>
      <label className="movement-picker">Hareket<select value={key} onChange={event => setSelected(event.target.value)}>
        {filtered.map(([id, lift]) => <option key={id} value={id}>{lift.name}</option>)}
      </select></label>
      <dl className="movement-metrics" aria-label="Son seans özeti">
        <div><dt>Son seans ağırlığı</dt><dd>{kg(latest.weight)}</dd></div>
        <div><dt>Tahmini 1RM</dt><dd>{kg(latest.max)}</dd></div>
      </dl>
      {record && <div className="movement-record">
        <span>Tüm zamanların en iyi seti</span><strong>{setLabel(record)}</strong>
      </div>}
      <section className="movement-trend stack">
        <h3>Kuvvet değişimi</h3>
        <div className="movement-series" role="group" aria-label="Grafik ölçütü">
          <button type="button" aria-pressed={series === 'weight'} onClick={() => setSeries('weight')}>Ağırlık</button>
          <button type="button" aria-pressed={series === 'max'} onClick={() => setSeries('max')}>Tahmini 1RM</button>
        </div>
        {chartPoints.length > 1 ? <ResponsiveContainer width="100%" height={184} minWidth={0}>
          <LineChart data={chartPoints} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
            <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
            <YAxis width={46} unit=" kg" tickCount={4} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: 'var(--card)', borderColor: 'var(--border)', borderRadius: 12 }}
              labelStyle={{ color: 'var(--text)' }} formatter={value => [kg(Number(value)), seriesLabel]} />
            <Line type="linear" dataKey={series} stroke="var(--mint)" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer> : <p className="muted">{chartPoints.length ? 'Grafik için bir seans daha kaydet.' : 'Bu ölçüt için kayıt yok.'}</p>}
        {series === 'max' && <p className="muted">1RM, 1–12 tekrarlı ağırlıklı setlerden tahmin edilir.</p>}
      </section>
      <section className="movement-sessions">
        <div className="row between"><h3>Son seanslar</h3><span className="muted">{points.length} seans</span></div>
        <ul className="movement-session-list" key={key}>{points.slice().reverse().map(point => <li key={point.id}>
          <details>
            <summary>
              <span><time dateTime={point.date}>{shortDate(point.date)}.{point.date.slice(0, 4)}</time><small>{point.workout}</small></span>
              <strong>{point.best ? setLabel(point.best) : '—'}</strong>
              <Icon name="chevron" size={16} />
            </summary>
            <SetBreakdown sets={point.sets} />
          </details>
        </li>)}</ul>
      </section>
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
