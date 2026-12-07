import React, { useEffect, useId, useRef, useState } from 'react';
import { GoalPanel, MusclePanel, ReportPanel } from './IntelligencePanels';
import { type FitnessStore } from './data';
import { compareStrength, liftSessions, metric, movementKey, recordedLifts, recordedNumber, recordedSets,
  recordedWorkouts, sessionMax, setLabel, signedPercent, strengthDirection, strengthLabel } from './trainingMetrics';
import './expressiveProgress.css';
import MovementTrendChart from './MovementTrendChart';
import { DialogClose, DismissibleDialog, Icon } from './ui';

export function Progress({ store, date, showHistory = false, movementRequest }: { store: FitnessStore; date: string; showHistory?: boolean; movementRequest?: { key: string } }) {
  const [group, setGroup] = useState<string | null>(null);
  const [selectedMovement, setSelectedMovement] = useState<string>(movementRequest?.key);
  useEffect(() => { if (movementRequest) setSelectedMovement(movementRequest.key); }, [movementRequest]);
  const [chartSeries, setChartSeries] = useState<'weight' | 'max'>('max');
  const [pickerGroup, setPickerGroup] = useState('');
  const [showAllMovements, setShowAllMovements] = useState(false);
  const movementListId = useId();
  const pickerTitle = useId();
  const picker = useRef<HTMLDialogElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  useEffect(() => { if (showHistory) historyRef.current?.scrollIntoView({ block: 'start' }); }, [showHistory]);
  const sessions = liftSessions(store.data.days, date);
  const movements = new Map<string, { name: string; group: string; sessions: { date: string; weight?: number; max?: number; reps: number; sets: ReturnType<typeof recordedSets> }[] }>();
  let mostRecentKey: string | undefined;
  for (const session of sessions) {
    const key = movementKey(session.lift);
    const sets = recordedSets(session.lift);
    if (!sets.length) continue;
    const weighted = sets.flatMap(set => recordedNumber(set.kg) ?? []);
    const max = sessionMax(sets);
    if (max !== undefined) mostRecentKey = key;
    const reps = sets.reduce((sum, set) => sum + ('reps' in set ? Math.max(0, recordedNumber(set.reps) ?? 0) : 0), 0);
    const movement = movements.get(key) ?? { name: session.lift.name, group: session.lift.group || 'Diğer', sessions: [] };
    movement.sessions.push({ date: session.date, weight: weighted.length ? Math.max(...weighted) : undefined, max, reps, sets });
    movements.set(key, movement);
  }
  const categories = [...new Set([...movements.values()].map(m => m.group))].sort((a, b) => a.localeCompare(b, 'tr'));
  const activeGroup = group !== null && categories.includes(group) ? group : null;
  const filteredMovements = [...movements].filter(([, movement]) => activeGroup === null || movement.group === activeGroup);
  const visibleMovements = showAllMovements || activeGroup !== null ? filteredMovements : filteredMovements.slice(0, 3);
  const entries = [...movements].map(([key, movement]) => ({ key, ...movement, ...compareStrength(movement.sessions) }));
  const selected = entries.find(entry => entry.key === (selectedMovement ?? mostRecentKey))
    ?? entries.find(entry => entry.key === mostRecentKey) ?? entries[0];
  const kg = (value?: number) => value === undefined ? '—' : `${metric(value)} kg`;
  const history = Object.entries(store.data.days ?? {}).filter(([key]) => key <= date).sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([key, day]) => recordedWorkouts(day).map((workout, index) => ({ key, workout, index })));
  const shortDate = (key: string) => key.split('-').reverse().join('.');
  return <section className="page expressive-progress">
    <GoalPanel store={store} date={date}/>
    <MusclePanel store={store} date={date}/>
    <section className="ep-hero progress-strength" aria-label="Hareketin güç gelişimi">
      <div className="ep-row progress-strength-heading">
        <div><small>{selected?.group ?? 'Güç takibi'}</small><h2>{selected?.name ?? 'Henüz hareket kaydı yok'}</h2></div>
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
      <p>{selected?.first && selected.latest ? `${kg(selected.first.max)} → ${kg(selected.latest.max)} tahmini 1RM`
        : selected?.latest ? 'Değişimi görmek için bir geçerli seans daha kaydet.'
        : '1RM için ağırlık ve 1–10 tekrar içeren bir set kaydet.'}</p>
      {selected && <div className="ryven-chart-panel">
        <div className="ryven-chart-options" role="group" aria-label="Grafik ölçümü">
          <button type="button" aria-pressed={chartSeries === 'max'} onClick={() => setChartSeries('max')}>Tahmini 1RM</button>
          <button type="button" aria-pressed={chartSeries === 'weight'} onClick={() => setChartSeries('weight')}>Ağırlık</button>
        </div>
        <MovementTrendChart key={`${selected.key}:${chartSeries}`} points={selected.sessions} series={chartSeries} label={chartSeries === 'max' ? 'Tahmini 1RM' : 'Ağırlık'} through={date} />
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
    <div className="ep-section"><h2>Hareket istatistikleri</h2><small>Performans</small></div>
    <div className="ep-filters" role="group" aria-label="Kas grubu"><button type="button" aria-pressed={activeGroup === null} onClick={() => { setGroup(null); setShowAllMovements(false); }}>Tümü</button>{categories.map(category => <button key={category} type="button" aria-pressed={activeGroup === category} onClick={() => { setGroup(category); setShowAllMovements(false); }}>{category}</button>)}</div>
    <div className="ep-list" id={movementListId}>{visibleMovements.map(([key, m]) => {
      const last = m.sessions[m.sessions.length - 1];
      const { valid, latest, change } = compareStrength(m.sessions);
      const highest = Math.max(1, ...valid.map(s => s.max ?? 0));
      return <details className="ep-tile ep-move" key={key}><summary><span className="ep-symbol"><Icon name="dumbbell" size={22} /></span><span className="ep-info"><b>{m.name}</b><small>{m.group} · {m.sessions.length} kayıt</small></span><span className="ep-move-value">{kg(last.weight)}<small>{change === undefined ? 'Karşılaştırma yok' : signedPercent(change) + ' güç'}</small></span><Icon name="chevron" size={18} /></summary>
        <div className="ep-body"><div className="ep-metrics"><div><small>Tahmini 1RM</small><strong>{kg(latest?.max)}</strong></div><div><small>Son toplam tekrar</small><strong>{last.reps}</strong></div></div>
          {valid.slice(-12).map((s, i) => <div className="ep-trend" key={i}><span>{shortDate(s.date).slice(0, 5)}</span><div className="ep-track"><span style={{ width: `${(s.max ?? 0) / highest * 100}%` }} /></div><span>{kg(s.max)}</span></div>)}
          <small>1RM, 1–10 tekrarlı ağırlıklı setlerden tahmin edilir.</small>
          <details className="ep-set-details"><summary>Son seans setleri</summary>{last.sets.map((set, i) => <p key={i}>{i + 1}. set · {setLabel(set)}</p>)}</details>
        </div></details>;
    })}{!movements.size && <div className="ep-empty">Henüz hareket kaydı yok.</div>}</div>
    {activeGroup === null && filteredMovements.length > 3 && <button type="button" className="ryven-list-toggle"
      aria-expanded={showAllMovements} aria-controls={movementListId}
      onClick={() => setShowAllMovements(value => !value)}>
      {showAllMovements ? 'Daha az göster' : `Tümünü göster (${filteredMovements.length})`}
      <Icon name="chevron" size={18} />
    </button>}
    <section ref={historyRef} className="ep-history"><div className="ep-section"><h2>Antrenman geçmişi</h2></div>
      {history.map(({ key, workout, index }) => { const lifts = recordedLifts(workout); return <details key={`${key}-${workout.id}-${index}`} className="ep-tile ep-move ep-history-card"><summary><span className="ep-symbol"><Icon name="clock" size={22} /></span><span className="ep-info"><b>{workout.name || 'Antrenman'}</b><small>{shortDate(key)} · {lifts.length} hareket</small></span><Icon name="chevron" size={18} /></summary><div className="ep-body"><ReportPanel workout={workout} store={store} date={key}/>{lifts.map((lift, i) => <p className="ep-history-set" key={i}><b>{lift.name}</b><br />{recordedSets(lift).map(setLabel).join(', ') || '—'}</p>)}</div></details>; })}
      {!history.length && <div className="ep-empty"><span className="ep-symbol"><Icon name="chart" size={22} /></span><b>Henüz antrenman yok</b><p> Tamamladığın antrenmanlar burada görünecek.</p></div>}
    </section>
  </section>;
}
