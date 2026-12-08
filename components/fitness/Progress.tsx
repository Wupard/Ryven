import React, { useEffect, useId, useRef, useState } from 'react';
import { GoalPanel, MusclePanel, muscleGroups, ReportPanel } from './IntelligencePanels';
import { type FitnessStore } from './data';
import { matchesMuscleGroup, muscleVolume } from './intelligence';
import { SetBreakdown } from './TrainingInsights';
import { planDayIndex } from './workoutPlan';
import { compareStrength, liftSessions, metric, movementKey, recordedLifts, recordedNumber, recordedSets,
  recordedWorkouts, sessionMax, setLabel, signedPercent, strengthDirection, strengthLabel } from './trainingMetrics';
import './expressiveProgress.css';
import MovementTrendChart from './MovementTrendChart';
import { DialogClose, DismissibleDialog, Icon } from './ui';

export function Progress({ store, date, showHistory = false, movementRequest }: { store: FitnessStore; date: string; showHistory?: boolean; movementRequest?: { key: string } }) {
  const [group, setGroup] = useState('');
  const [selectedMovement, setSelectedMovement] = useState<string>(movementRequest?.key);
  const strengthRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!movementRequest) return;
    setSelectedMovement(movementRequest.key);
    setGroup('');
    strengthRef.current?.scrollIntoView({ block: 'start' });
  }, [movementRequest]);
  const [chartSeries, setChartSeries] = useState<'weight' | 'max'>('max');
  const [pickerGroup, setPickerGroup] = useState('');
  const statisticsTitle = useId();
  const statisticsRef = useRef<HTMLElement>(null);
  const pickerTitle = useId();
  const picker = useRef<HTMLDialogElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  useEffect(() => { if (showHistory) historyRef.current?.scrollIntoView({ block: 'start' }); }, [showHistory]);
  const sessions = liftSessions(store.data.days, date);
  const movements = new Map<string, { name: string; group: string; sessions: { date: string; workout: string; weight?: number; max?: number; sets: ReturnType<typeof recordedSets> }[] }>();
  let mostRecentKey: string | undefined;
  for (const session of sessions) {
    const key = movementKey(session.lift);
    const sets = recordedSets(session.lift);
    if (!sets.length) continue;
    const weighted = sets.flatMap(set => recordedNumber(set.kg) ?? []);
    const max = sessionMax(sets);
    if (max !== undefined) mostRecentKey = key;
    const movement = movements.get(key) ?? { name: session.lift.name, group: session.lift.group || 'Diğer', sessions: [] };
    movement.sessions.push({ date: session.date, workout: session.workout.name, weight: weighted.length ? Math.max(...weighted) : undefined, max, sets });
    movements.set(key, movement);
  }
  const weekDays = planDayIndex(date) + 1;
  const weeklySets = muscleVolume(store.data.days, date, store.account.workoutPlan, weekDays).filter(row => row.done > 0);
  const groups = [...new Set([...muscleGroups, ...[...movements.values()].map(movement => movement.group)])];
  const filtered = [...movements].filter(([, movement]) => !group || matchesMuscleGroup(movement.group, group));
  const entries = filtered.map(([key, movement]) => ({ key, ...movement, ...compareStrength(movement.sessions) }));
  const categories = [...new Set(entries.map(entry => entry.group))].sort((a, b) => a.localeCompare(b, 'tr'));
  const selected = entries.find(entry => entry.key === (selectedMovement ?? mostRecentKey))
    ?? entries.find(entry => entry.key === mostRecentKey) ?? entries[0];
  const kg = (value?: number) => value === undefined ? '—' : `${metric(value)} kg`;
  const history = Object.entries(store.data.days ?? {}).filter(([key]) => key <= date).sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([key, day]) => recordedWorkouts(day).map((workout, index) => ({ key, workout, index })));
  const shortDate = (key: string) => key.split('-').reverse().join('.');
  return <section className="page expressive-progress">
    <section className="ep-statistics" ref={statisticsRef} aria-labelledby={statisticsTitle} tabIndex={-1}>
      <header className="ep-statistics-header">
        <span className="ep-symbol"><Icon name="dumbbell" size={21} /></span>
        <div><h2 id={statisticsTitle}>Hareket istatistikleri</h2><small>{group ? group + ' · Set geçmişi' : 'Bu hafta · Kas gruplarına göre setler'}</small></div>
        <label><span className="sr-only">Hareket istatistikleri kas grubu</span>
          <select value={group} onChange={event => setGroup(event.target.value)}>
            <option value="">Tümü</option>
            {groups.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </header>
      {!group ? weeklySets.length > 0 ? <ul className="ep-weekly-sets">
        {weeklySets.map(({ group: name, done }) => <li key={name}><span>{name}</span><strong>{done} set</strong></li>)}
      </ul> : <p className="ep-empty">Bu hafta henüz set kaydı yok.</p>
        : <div className="ep-list">{filtered.length ? filtered.map(([key, movement]) => <details className="ep-tile ep-move" key={key}>
          <summary><span className="ep-symbol"><Icon name="dumbbell" size={20} /></span><span className="ep-info">
            <b>{movement.name}</b><small>{movement.sessions.length} kayıt</small>
          </span><Icon name="chevron" size={18} /></summary>
          <div className="ep-body">
            <ul className="movement-session-list">{[...movement.sessions].reverse().map((session, index) => <li key={index}>
              <details>
                <summary><span><time dateTime={session.date}>{shortDate(session.date)}</time><small>{session.workout}</small></span>
                  <strong>{session.sets.length} set</strong><Icon name="chevron" size={16} />
                </summary>
                <SetBreakdown sets={session.sets} />
              </details>
            </li>)}</ul>
          </div>
        </details>) : <p className="ep-empty">{group} için hareket kaydı yok.</p>}</div>}
    </section>
    <MusclePanel store={store} date={date} period={weekDays} selection={{ group, onChange: setGroup, onShowRecords: () => {
      statisticsRef.current?.focus({ preventScroll: true });
      statisticsRef.current?.scrollIntoView({ block: 'start' });
    } }} />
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
          <small>Tahmini 1RM</small><strong>{kg(selected?.latest?.max)}</strong>
          {selected?.latest && <time dateTime={selected.latest.date}>{shortDate(selected.latest.date)}</time>}
        </div>
        <div data-direction={selected?.change === undefined ? undefined : strengthDirection(selected.change)}>
          <small>{selected?.change === undefined ? 'Güç değişimi' : strengthLabel(selected.change)}</small>
          <strong>{selected?.change === undefined ? '—' : signedPercent(selected.change)}</strong>
          {selected?.first && selected.latest && <span>{shortDate(selected.first.date)} → {shortDate(selected.latest.date)}</span>}
        </div>
      </div>
      {selected?.first && selected.latest && <p>{kg(selected.first.max)} → {kg(selected.latest.max)} tahmini 1RM</p>}
      {!selected?.latest && <p>1RM için ağırlık ve 1–10 tekrar içeren bir set kaydet.</p>}
      {selected && <div className="ryven-chart-panel">
        <div className="ryven-chart-options" role="group" aria-label="Grafik ölçümü">
          <button type="button" aria-pressed={chartSeries === 'max'} onClick={() => setChartSeries('max')}>Tahmini 1RM</button>
          <button type="button" aria-pressed={chartSeries === 'weight'} onClick={() => setChartSeries('weight')}>Ağırlık</button>
        </div>
        <MovementTrendChart key={`${selected.key}:${chartSeries}`} points={selected.sessions} series={chartSeries} label={chartSeries === 'max' ? 'Tahmini 1RM' : 'Ağırlık'} through={date} showSinglePoint={false} />
      </div>}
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
    <GoalPanel store={store} date={date}/>
    <section ref={historyRef} className="ep-history"><div className="ep-section"><h2>Antrenman geçmişi</h2></div>
      {history.map(({ key, workout, index }) => { const lifts = recordedLifts(workout); return <details key={`${key}-${workout.id}-${index}`} className="ep-tile ep-move ep-history-card"><summary><span className="ep-symbol"><Icon name="clock" size={22} /></span><span className="ep-info"><b>{workout.name || 'Antrenman'}</b><small>{shortDate(key)} · {lifts.length} hareket</small></span><Icon name="chevron" size={18} /></summary><div className="ep-body"><ReportPanel workout={workout} store={store} date={key}/>{lifts.map((lift, i) => <p className="ep-history-set" key={i}><b>{lift.name}</b><br />{recordedSets(lift).map(setLabel).join(', ') || '—'}</p>)}</div></details>; })}
      {!history.length && <div className="ep-empty"><span className="ep-symbol"><Icon name="chart" size={22} /></span><b>Henüz antrenman yok</b><p> Tamamladığın antrenmanlar burada görünecek.</p></div>}
    </section>
  </section>;
}
