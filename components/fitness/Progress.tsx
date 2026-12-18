import React, { useEffect, useId, useRef, useState } from 'react';
import { MusclePanel, ReportPanel } from './IntelligencePanels';
import { type FitnessStore } from './data';
import { type ActiveSession, saveWorkoutEntry, workoutEntry } from './activeWorkout';
import { matchesMuscleGroup } from './intelligence';
import {savedRange} from './progressPreferences';
import {periodReport} from './dashboardModel';
import { accountPlan, planDayIndex } from './workoutPlan';
import { compareStrength, liftSessions, metric, movementKey, recordedLifts, recordedNumber, recordedSets,
  recordedWorkouts, supportsMax, sessionMax, setLabel, setHistoryPoints, signedPercent, strengthDirection, strengthLabel } from './trainingMetrics';
import './expressiveProgress.css';
import MovementTrendChart, { type ChartSeries } from './MovementTrendChart';
import { DialogClose, DismissibleDialog, Icon } from './ui';

export function Progress({ store, date, session, showHistory = false, movementRequest }: { store: FitnessStore; date: string; session?: ActiveSession; showHistory?: boolean; movementRequest?: { key: string } }) {
  const [group, setGroup] = useState('');
  const [selectedMovement, setSelectedMovement] = useState<string>(movementRequest?.key);
  const strengthRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!movementRequest) return;
    setSelectedMovement(movementRequest.key);
    setGroup('');
    strengthRef.current?.scrollIntoView({ block: 'start' });
  }, [movementRequest]);
  const [preferredSeries, setChartSeries] = useState<'weight' | 'max'>('max');
  const [pickerGroup, setPickerGroup] = useState('');
  const pickerTitle = useId();
  const picker = useRef<HTMLDialogElement>(null);
  const historyRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const history = historyRef.current;
    if (showHistory && history) {
      history.open = true;
      history.scrollIntoView({ block: 'start' });
    }
  }, [showHistory]);
  const savedDays = store.data.days;
  const range = savedRange(store.userId);
  const report = React.useMemo(
    () => periodReport(savedDays ?? {}, date, range, accountPlan(store.account.workoutPlan)),
    [savedDays, date, range, store.account.workoutPlan],
  );
  const days = session ? {
    ...savedDays,
    [session.date]: saveWorkoutEntry(savedDays?.[session.date] ?? {}, workoutEntry(session)),
  } : savedDays;
  const sessions = liftSessions(days, date);
  const movements = new Map<string, { name: string; group: string; sessions: { date: string; workout: string; weight?: number; max?: number; sets: ReturnType<typeof recordedSets> }[] }>();
  let mostRecentKey: string | undefined;
  for (const session of sessions) {
    const key = movementKey(session.lift);
    const sets = recordedSets(session.lift);
    if (!sets.length) continue;
    const weighted = sets.flatMap(set => recordedNumber(set.kg) ?? []);
    const max = supportsMax(session.lift.name) ? sessionMax(sets) : undefined;
    mostRecentKey = key;
    const movement = movements.get(key) ?? { name: session.lift.name, group: session.lift.group || 'Diğer', sessions: [] };
    movement.sessions.push({ date: session.date, workout: session.workout.name, weight: weighted.length ? Math.max(...weighted) : undefined, max, sets });
    movements.set(key, movement);
  }
  const weekDays = planDayIndex(date) + 1;
  const filtered = [...movements].filter(([, movement]) => !group || matchesMuscleGroup(movement.group, group));
  const entries = filtered.map(([key, movement]) => {
    const estimated = supportsMax(movement.name);
    const measurements = estimated ? movement.sessions : movement.sessions.map(s=>({...s,max:s.weight || undefined}));
    return {key,...movement,estimated,...compareStrength(measurements)};
  });
  const categories = [...new Set(entries.map(entry => entry.group))].sort((a, b) => a.localeCompare(b, 'tr'));
  const selected = entries.find(entry => entry.key === (selectedMovement ?? mostRecentKey))
    ?? entries.find(entry => entry.key === mostRecentKey) ?? entries[0];
  const chartSeries = selected?.estimated ? preferredSeries : 'weight';
  const kg = (value?: number) => value === undefined ? '—' : `${metric(value)} kg`;
  const history = Object.entries(savedDays ?? {}).filter(([key]) => key <= date).sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([key, day]) => recordedWorkouts(day).filter(workout => !workout.inProgress).map((workout, index) => ({ key, workout, index })));
  const shortDate = (key: string) => key.split('-').reverse().join('.');
  return <section className="page expressive-progress">
    <MusclePanel store={store} date={date} period={weekDays} selection={{ group, onChange: setGroup }} />
    <section className="progress-strength" ref={strengthRef} aria-label="Hareketin güç gelişimi">
      <div className="ep-row progress-strength-heading">
        <span className="ep-symbol"><Icon name="chart" size={22} /></span>
        <div><small>Güç gelişimi{selected ? ' · ' + selected.group : ''}</small><h2>{selected?.name ?? 'Henüz hareket kaydı yok'}</h2></div>
        <button type="button" className="secondary" aria-haspopup="dialog" disabled={!entries.length}
          onClick={event => {
            setPickerGroup(selected?.group ?? '');
            event.currentTarget.focus({ preventScroll: true });
            picker.current?.showModal();
          }}>Hareket değiştir</button>
      </div>
      <div className="progress-strength-readings" aria-live="polite">
        <div>
          <small>{selected?.estimated ? 'Tahmini 1RM' : 'En ağır çalışma seti'}</small><strong>{kg(selected?.latest?.max)}</strong>
          {selected?.latest && <time dateTime={selected.latest.date}>{shortDate(selected.latest.date)}</time>}
        </div>
        <div data-direction={selected?.change === undefined ? undefined : strengthDirection(selected.change)}>
          <small>{!selected?.estimated ? 'Ağırlık değişimi' : selected?.change === undefined ? 'Güç değişimi' : strengthLabel(selected.change)}</small>
          <strong>{selected?.change === undefined ? '—' : signedPercent(selected.change)}</strong>
          {selected?.first && selected.latest && <span>{shortDate(selected.first.date)} → {shortDate(selected.latest.date)}</span>}
        </div>
      </div>
      {selected?.first && selected.latest && <p>{kg(selected.first.max)} → {kg(selected.latest.max)} {selected.estimated ? 'tahmini 1RM' : 'çalışma ağırlığı'}</p>}
      {selected?.estimated && !selected.latest && <p>1RM için ağırlık ve 1–10 tekrar içeren bir set kaydet.</p>}
      {selected && <div className="ryven-chart-panel">
        {selected.estimated && <div className="ryven-chart-options" role="group" aria-label="Grafik ölçümü">
          <button type="button" aria-pressed={chartSeries === 'max'} onClick={() => setChartSeries('max')}>Tahmini 1RM</button>
          <button type="button" aria-pressed={chartSeries === 'weight'} onClick={() => setChartSeries('weight')}>Ağırlık</button>
        </div>}
        <MovementTrendChart key={`${selected.key}:${chartSeries}`} points={selected.sessions} series={chartSeries} label={chartSeries === 'max' ? 'Tahmini 1RM' : 'Ağırlık'} through={date} showSinglePoint={!selected.estimated} />
      </div>}
      {selected && <SetHistory key={selected.key} sessions={selected.sessions} through={date} />}
    </section>
    <DismissibleDialog ref={picker} className="dialog progress-movement-picker" aria-labelledby={pickerTitle}>
      <div className="row between"><h2 id={pickerTitle}>Hareket değiştir</h2><DialogClose onClick={() => picker.current?.close()} /></div>
      <label>Kas grubu<select value={categories.includes(pickerGroup) ? pickerGroup : ''} onChange={event => setPickerGroup(event.target.value)}>
        <option value="">Tüm kas grupları</option>
        {categories.map(category => <option key={category}>{category}</option>)}
      </select></label>
      <div className="progress-movement-options">
        {entries.filter(entry => !categories.includes(pickerGroup) || entry.group === pickerGroup)
          .sort((a, b) => a.name.localeCompare(b.name, 'tr')).map(entry =>
            <button key={entry.key} type="button" className="secondary" aria-pressed={selected?.key === entry.key} onClick={() => {
              setSelectedMovement(entry.key);
              picker.current?.close();
            }}><span>{entry.name}</span><small>{entry.group}</small></button>)}
      </div>
    </DismissibleDialog>
    <details ref={historyRef} className="ep-history">
      <summary className="ep-history-heading">
        <h2>Antrenman geçmişi</h2>
        <Icon name="chevron" size={20} />
      </summary>
      <p className="ep-history-set">
        {range ? 'Son ' + range + ' gün' : 'Tüm dönem'} · {report.count} antrenman · {report.frequency} aktif gün
        {report.weight !== undefined && ' · Kilo farkı ' + kg(report.weight)}
        {report.waist !== undefined && ' · Son bel çevresi ' + metric(report.waist) + ' cm'}
      </p>
      {history.map(({ key, workout, index }) => {
        const lifts = recordedLifts(workout);
        return <details key={`${key}-${workout.id}-${index}`} className="ep-tile ep-move">
          <summary>
            <span className="ep-symbol"><Icon name="clock" size={22} /></span>
            <span className="ep-info"><b>{workout.name || 'Antrenman'}</b><small>{shortDate(key)} · {lifts.length} hareket</small></span>
            <Icon name="chevron" size={18} />
          </summary>
          <div className="ep-body">
            <ReportPanel workout={workout} store={store} date={key} />
            {lifts.map((lift, i) => <p className="ep-history-set" key={i}>
              <b>{lift.name}</b><br />{recordedSets(lift).map(setLabel).join(', ') || '—'}
            </p>)}
          </div>
        </details>;
      })}
      {!history.length && <div className="ep-empty">
        <span className="ep-symbol"><Icon name="chart" size={22} /></span>
        <b>Henüz antrenman yok</b><p>Tamamladığın antrenmanlar burada görünecek.</p>
      </div>}
    </details>
  </section>;
}


function SetHistory({ sessions, through }: {
  sessions: Parameters<typeof setHistoryPoints>[0]; through: string;
}) {
  const [metric, setMetric] = useState<ChartSeries>('weight');
  const [open, setOpen] = useState(false);
  const points = setHistoryPoints(sessions);
  const options = ([
    ['weight', 'Ağırlık'], ['reps', 'Tekrar'], ['seconds', 'Süre'],
  ] as const).filter(([key]) => points.some(point => point[key] !== undefined));
  const [series, label] = options.find(([key]) => key === metric) ?? options[0] ?? ['reps', 'Tekrar'];

  return <details className="progress-set-history" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span>Set geçmişi</span><Icon name="chevron" size={18} /></summary>
    {open && <div className="ryven-chart-panel">
      {options.length > 1 && <div className="ryven-chart-options" role="group" aria-label="Set geçmişi ölçümü">
        {options.map(([key, name]) => <button key={key} type="button" aria-pressed={series === key}
          onClick={() => setMetric(key)}>{name}</button>)}
      </div>}
      <MovementTrendChart key={series} points={points} series={series} label={label} through={through} />
    </div>}
  </details>;
}
