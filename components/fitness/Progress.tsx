import React, { useEffect, useId, useRef, useState } from 'react';
import { dateLabel, Day, FitnessStore, Measurement } from './data';
import { WorkoutHistory } from './Training';
import { estimatedMax, liftSessions, metric as formatMetric, movementKey, recordedLifts, recordedNumber, recordedSets, recordedWorkouts, setLabel, strengthChange } from './trainingMetrics';
import './expressiveProgress.css';
import { MovementStats } from './TrainingInsights';
import { Feedback, Field, FormDialog, Icon, Tabs, Title } from './ui';

const metrics = [
  { key: 'weight', icon: 'weight', label: 'Kilo', unit: 'kg' },
  { key: 'fat', icon: 'fat', label: 'Yağ Oranı', unit: '%' },
  { key: 'muscle', icon: 'muscle', label: 'Kas Kütlesi', unit: 'kg' },
  { key: 'waist', icon: 'weight', label: 'Ölçüler', unit: 'cm' },
] as const;

type Metric = typeof metrics[number];
export type MetricKey = Metric['key'];
type MeasurementSelection = MetricKey | 'all';

function fieldName(metric: Metric) {
  return metric.key === 'waist' ? 'Bel çevresi' : metric.label;
}

export function measurements(days: Record<string, Day> = {}) {
  return Object.entries(days).flatMap(([date, day]) => day.measurement ? [{ date, ...day.measurement }] : [])
    .sort((a, b) => a.date.localeCompare(b.date));
}

type Entry = ReturnType<typeof measurements>[number];

function Series({ entries, metric, spark }: { entries: Entry[]; metric: Metric; spark?: boolean }) {
  const id = useId();
  const points = entries.flatMap(entry => {
    const value = entry[metric.key];
    return value === undefined ? [] : [{ date: entry.date, value }];
  });
  const values = points.map(point => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const step = Math.max(.5, Math.ceil(span / 1.25) / 2);
  const axisTop = Math.ceil((max + step / 2) / step) * step;
  const last = points[points.length - 1];
  const start = Date.parse(points[0]?.date ?? '');
  const end = Date.parse(last?.date ?? '');
  const color = 'var(--nav-primary, #a4e3cb)';
  const x1 = spark ? 0 : 42;
  const x2 = spark ? 225 : 695;
  const base = spark ? 58 : 119;
  const top = spark ? 9 : 13;
  const xy = points.map(({ value }, i) => [
    start === end ? x2 : x1 + (x2 - x1) * (Date.parse(points[i].date) - start) / (end - start),
    spark ? base - 7 - (base - top - 14) * ((value - min + (span - (max - min)) / 2) / span)
      : 11 + 27 * (axisTop - value) / step,
  ]);
  const line = xy.map(([x, y], i) => {
    if (!i) return 'M' + x + ' ' + y;
    const [px, py] = xy[i - 1];
    const middle = (x + px) / 2;
    return `C${middle} ${py} ${middle} ${y} ${x} ${y}`;
  }).join(' ');
  const graph = <svg className={spark ? 'spark' : 'chart'} viewBox={spark ? '0 0 225 60' : '42 0 653 130'}
    preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".25" /><stop offset="1" stopColor={color} stopOpacity=".02" /></linearGradient></defs>
    {!spark && Array.from({ length: 5 }, (_, i) =>
      <path key={i} d={`M42 ${11 + i * 27}H695`} stroke="currentColor" strokeOpacity=".18" vectorEffect="non-scaling-stroke" />,
    )}
    {xy.length > 1 && <g className="chart-motion" key={line}>
      <path d={`${line} V${base}H${x1}Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </g>}
  </svg>;

  if (spark) return graph;
  if (!last) return <div className="chart-empty">
    <Icon name="chart" size={25} /><p>Bu ölçüm için henüz kayıt yok.</p>
  </div>;

  const dateFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return <div className="progress-series" role="img" aria-label={`${metric.label}, son ölçüm ${last.value.toLocaleString('tr-TR')} ${metric.unit}`}>
    <div className="progress-reading chart-motion" key={`${metric.key}-${last.value}`}>{last.value.toLocaleString('tr-TR')} <span>{metric.unit}</span></div>
    <div className="plot-layout" aria-hidden="true">
      <div className="plot-scale">{Array.from({ length: 5 }, (_, i) =>
        <span key={i} style={{ top: `${(11 + i * 27) / 1.3}%` }}>{(axisTop - i * step).toLocaleString('tr-TR')}</span>,
      )}</div>
      <div className="plot-area">
        {graph}
        {xy.map(([x, y], i) => <i className={i === xy.length - 1 ? 'last-point' : undefined} key={points[i].date}
          style={{ left: `${(x - 42) / 6.53}%`, top: `${y / 1.3}%`, background: color }} />)}
      </div>
      <div className={start === end ? 'plot-dates single' : 'plot-dates'}>
        {(start === end ? [end] : [start, end]).map(value => <span key={value}>{dateFormat.format(value)}</span>)}
      </div>
    </div>
  </div>;
}

export function Metrics({ entries, onOpen, onEdit }: {
  entries: Entry[]; onOpen?: () => void; onEdit?: (key: MetricKey) => void;
}) {
  return <div className="metrics">{metrics.slice(0, 3).map(metric => {
    const values = entries.map(entry => entry[metric.key]).filter(value => value !== undefined);
    const latest = values[values.length - 1];
    const previous = values[values.length - 2];
    const delta = latest !== undefined && previous !== undefined ? latest - previous : undefined;
    const reading = <>
      <Title icon={metric.icon}>{metric.label}</Title>
      <div className="value">{latest?.toFixed(1) ?? '—'} <span className="unit">{metric.unit}</span></div>
      <div className="delta mint">{delta === undefined ? '—' : `${delta > 0 ? '↑ +' : delta < 0 ? '↓ ' : ''}${delta.toFixed(1)} ${metric.unit}`}</div>
      <Series entries={entries} metric={metric} spark />
    </>;
    return onOpen
      ? <button type="button" key={metric.key} className="card metric" onClick={onOpen}>{reading}</button>
      : <article key={metric.key} className="card metric metric-editable">
        {reading}
        {onEdit && <button type="button" className="round card-control metric-edit" aria-haspopup="dialog"
          aria-label={`${metric.label} düzenle`} title={`${metric.label} düzenle`} onClick={() => onEdit(metric.key)}>
          <Icon name="edit" size={16} />
        </button>}
      </article>;
  })}</div>;
}

export function ProgressChart({ entries, onEdit, editDisabled }: {
  entries: Entry[]; onEdit?: (key: MetricKey) => void; editDisabled?: boolean;
}) {
  const [tab, setTab] = useState(0);
  const metric = metrics[tab];
  return <article className="card chartcard">
    <div className="row between"><Title icon="chart">Gelişim</Title><Tabs labels={metrics.map(metric => metric.label)} selected={tab} onSelect={setTab} /></div>
    <Series entries={entries} metric={metric} />
    {onEdit && <div className="chart-actions">
      <button className="secondary" type="button" aria-haspopup="dialog" disabled={editDisabled} onClick={() => onEdit(metric.key)}>
        <Icon name="plus" size={16} /> {fieldName(metric)} ekle
      </button>
    </div>}
  </article>;
}

export function MeasurementDialog({ store, date, selection, onClose }: {
  store: FitnessStore; date: string; selection: MeasurementSelection; onClose: () => void;
}) {
  const [initial] = useState(() => store.data.days?.[date]?.measurement ?? {});
  const [error, setError] = useState('');
  const fields = metrics.filter(metric => selection === 'all' || metric.key === selection);
  const title = selection === 'all' ? 'Ölçüm Ekle' : `${fieldName(fields[0])} kaydet`;
  return <FormDialog open title={title} saving={store.saving} submitDisabled={store.status !== 'ready'}
    onClose={onClose} onSave={async form => {
      const patch: Measurement = {};
      let hasValue = false;
      for (const { key } of fields) {
        const raw = form.get(key);
        if (typeof raw !== 'string' || !raw.trim()) continue;
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0 || (key === 'fat' && value > 100)) {
          setError('Geçerli bir ölçüm değeri gir.');
          return false;
        }
        hasValue = true;
        if (value !== initial[key]) patch[key] = value;
      }
      if (!hasValue) {
        setError('En az bir ölçüm değeri gir.');
        return false;
      }
      setError('');
      if (!Object.keys(patch).length) return true;
      return store.updateDay(date, day => ({ ...day, measurement: { ...day.measurement, ...patch } }));
    }}>
    {fields.map(metric => <Field key={metric.key} name={metric.key} label={`${fieldName(metric)} (${metric.unit})`}
      value={initial[metric.key]} step={0.1} max={metric.key === 'fat' ? 100 : undefined} optional={selection === 'all'} />)}
    <Feedback message={error || store.error} />
  </FormDialog>;
}

export function Progress({ store, date, initialTab = 0, onAppearance }: { store: FitnessStore; date: string; initialTab?: 0 | 2; onAppearance: () => void }) {
  const [editing, setEditing] = useState<MeasurementSelection>();
  const [group, setGroup] = useState<string | null>(null);
  const [showAllMovements, setShowAllMovements] = useState(false);
  const movementListId = useId();
  const [weight, setWeight] = useState('');
  const [status, setStatus] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);
  const historyRef = useRef<HTMLElement>(null);
  useEffect(() => { if (initialTab === 2) historyRef.current?.scrollIntoView({ block: 'start' }); }, [initialTab]);
  const entries = measurements(store.data.days).filter(entry => entry.date <= date);
  const weights = entries.flatMap(entry => { const value = recordedNumber(entry.weight); return value !== undefined && value > 0 ? [{ date: entry.date, value }] : []; });
  const latest = weights[weights.length - 1];
  const min = Math.min(...weights.map(entry => entry.value)) - 1;
  const max = Math.max(...weights.map(entry => entry.value)) + 1;
  const points = weights.map((entry, index) => ({ x: weights.length === 1 ? 150 : 10 + index * 280 / (weights.length - 1), y: 110 - (entry.value - min) / (max - min) * 100 }));
  const sessions = liftSessions(store.data.days, date);
  const movements = new Map<string, { name: string; group: string; sessions: { date: string; weight?: number; max?: number; reps: number; sets: ReturnType<typeof recordedSets> }[] }>();
  for (const session of sessions) {
    const key = movementKey(session.lift);
    const sets = recordedSets(session.lift);
    if (!sets.length) continue;
    const weighted = sets.flatMap(set => recordedNumber(set.kg) ?? []);
    const estimates = sets.flatMap(set => estimatedMax(set) ?? []);
    const reps = sets.reduce((sum, set) => sum + ('reps' in set ? Math.max(0, recordedNumber(set.reps) ?? 0) : 0), 0);
    const movement = movements.get(key) ?? { name: session.lift.name, group: session.lift.group || 'Diğer', sessions: [] };
    movement.sessions.push({ date: session.date, weight: weighted.length ? Math.max(...weighted) : undefined, max: estimates.length ? Math.max(...estimates) : undefined, reps, sets });
    movements.set(key, movement);
  }
  const categories = [...new Set([...movements.values()].map(m => m.group))].sort((a, b) => a.localeCompare(b, 'tr'));
  const activeGroup = group !== null && categories.includes(group) ? group : null;
  const filteredMovements = [...movements].filter(([, movement]) => activeGroup === null || movement.group === activeGroup);
  const visibleMovements = showAllMovements || activeGroup !== null ? filteredMovements : filteredMovements.slice(0, 3);
  const strength = strengthChange(store.data.days ?? {}, date);
  const changeLabel = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1).replace('.', ',')}%`;
  const kg = (n?: number) => n === undefined ? '—' : `${formatMetric(n)} kg`;
  const history = Object.entries(store.data.days ?? {}).filter(([key]) => key <= date).sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([key, day]) => recordedWorkouts(day).map((workout, index) => ({ key, workout, index })));
  const ready = store.status === 'ready';
  async function saveWeight(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(weight);
    if (!ready || savingWeight || store.saving) return;
    if (!weight.trim() || !Number.isFinite(value) || value < 25 || value > 400) { setStatus('25–400 kg arasında bir değer gir.'); return; }
    setSavingWeight(true); setStatus('');
    try {
      const saved = await store.updateDay(date, day => ({ ...day, measurement: { ...day.measurement, weight: value } }));
      if (saved) { setWeight(''); setStatus('✓ Ölçüm kaydedildi'); } else setStatus('Ölçüm kaydedilemedi. Tekrar dene.');
    } catch { setStatus('Ölçüm kaydedilemedi. Tekrar dene.'); }
    finally { setSavingWeight(false); }
  }
  const shortDate = (key: string) => key.split('-').reverse().join('.');
  return <section className="page expressive-progress">
    <header className="ep-heading"><div><small>PERFORMANS</small><h1>Gelişim</h1></div><button type="button" className="ep-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings" size={22} /></button></header>
    <section className="ep-hero">
      <div className="ep-row"><small>Güç gelişimi · Tahmini 1RM</small><span className="ep-symbol"><Icon name="chart" size={24} /></span></div>
      <div className="ep-big">{strength.change === undefined ? '—' : changeLabel(strength.change)}</div>
      <p>{strength.movements ? `${strength.movements} karşılaştırılabilir hareket · Son 28 gün / önceki 28 gün` : 'Karşılaştırma için yeterli 1RM kaydı yok.'}</p>
    </section>
    <div className="ep-section"><h2>Hareket istatistikleri</h2><small>Performans</small></div>
    <div className="ep-filters" role="group" aria-label="Kas grubu"><button type="button" aria-pressed={activeGroup === null} onClick={() => { setGroup(null); setShowAllMovements(false); }}>Tümü</button>{categories.map(category => <button key={category} type="button" aria-pressed={activeGroup === category} onClick={() => { setGroup(category); setShowAllMovements(false); }}>{category}</button>)}</div>
    <div className="ep-list" id={movementListId}>{visibleMovements.map(([key, m]) => {
      const last = m.sessions[m.sessions.length - 1];
      const valid = m.sessions.filter(s => s.max !== undefined);
      const first = valid[0]?.max;
      const final = valid[valid.length - 1]?.max;
      const change = valid.length > 1 && first && final !== undefined ? (final / first - 1) * 100 : undefined;
      const highest = Math.max(1, ...valid.map(s => s.max ?? 0));
      return <details className="ep-tile ep-move" key={key}><summary><span className="ep-symbol"><Icon name="dumbbell" size={22} /></span><span className="ep-info"><b>{m.name}</b><small>{m.group} · {m.sessions.length} kayıt</small></span><span className="ep-move-value">{kg(last.weight)}<small>{change === undefined ? 'Karşılaştırma yok' : changeLabel(change) + ' güç'}</small></span><Icon name="chevron" size={18} /></summary>
        <div className="ep-body"><div className="ep-metrics"><div><small>Tahmini 1RM</small><strong>{kg(last.max)}</strong></div><div><small>Son toplam tekrar</small><strong>{last.reps}</strong></div></div>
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
    <div className="ep-section"><h2>Vücut takibi</h2><small>Ölçümler</small></div>
    <section className="ep-tile ep-weight">
      <div className="ep-row"><h2>Vücut ağırlığı</h2><span className="ep-symbol"><Icon name="weight" size={24} /></span></div>
      <div className="ep-big">{latest ? kg(latest.value) : '— kg'}</div>
      <svg className="ep-chart" viewBox="0 0 300 120" role="img" aria-label={latest ? 'Vücut ağırlığı grafiği' : 'Henüz ağırlık ölçümü yok'}>
        <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        {points.length === 1 && <circle cx={points[0].x} cy={points[0].y} r="4" fill="currentColor" />}
      </svg><div className="ep-caption"><span>{weights.length ? shortDate(weights[0].date) : 'Henüz ölçüm yok'}</span><span>{latest ? shortDate(latest.date) : ''}</span></div>
      <form className="ep-weight-entry" onSubmit={saveWeight}><label className="ep-weight-field"><span>Yeni ölçüm</span><div><input type="number" min={25} max={400} step={0.1} required inputMode="decimal" value={weight} onChange={event => { setWeight(event.target.value); setStatus(''); }} placeholder="00,0" aria-label="Yeni vücut ağırlığı" /><small>kg</small></div></label><button type="submit" disabled={!ready || store.saving || savingWeight}><Icon name="plus" size={20} />Ölçüm ekle</button></form>
      <p className="ep-status" role="status">{status}</p>
    </section>
    <div className="ep-section"><h2>Diğer ölçümler</h2><button type="button" className="ep-add-all" disabled={!ready||store.saving} onClick={()=>setEditing('all')}><Icon name="plus" size={17}/> Ekle</button></div>
    <div className="ep-body-grid">{metrics.slice(1).map(metric=>{const values=entries.flatMap(entry=>entry[metric.key]===undefined?[]:[entry[metric.key]!]);const latest=values[values.length-1];const previous=values[values.length-2];const delta=latest!==undefined&&previous!==undefined?latest-previous:undefined;return <article className="ep-body-stat" key={metric.key}><div className="ep-row"><span className="ep-body-glyph"><Icon name={metric.icon} size={22}/></span><button type="button" className="ep-edit-measure" aria-label={fieldName(metric)+' düzenle'} disabled={!ready||store.saving} onClick={()=>setEditing(metric.key)}><Icon name="edit" size={17}/></button></div><small>{fieldName(metric)}</small><strong>{latest===undefined?'—':formatMetric(latest)} <span>{metric.unit}</span></strong><div className="ep-body-delta">{delta===undefined?'Karşılaştırma yok':(delta>0?'+':'')+formatMetric(delta)+' '+metric.unit}</div></article>})}</div>
    <div className="ep-section"><h2>Ölçüm grafikleri</h2></div>
    <div className="ep-chart-panel"><ProgressChart entries={entries} onEdit={setEditing} editDisabled={!ready || store.saving}/></div>
    <details className="ep-tile ep-measure-history"><summary><span className="ep-body-glyph"><Icon name="clock" size={22}/></span><span><b>Ölçüm geçmişi</b><small>{entries.length} kayıt</small></span><Icon name="chevron" size={20}/></summary><div className="ep-measure-rows">{[...entries].reverse().map(entry=><article key={entry.date}><b>{shortDate(entry.date)}</b><div>{metrics.flatMap(m=>entry[m.key]===undefined?[]:[<span key={m.key}>{fieldName(m)} <strong>{formatMetric(entry[m.key]!)} {m.unit}</strong></span>])}</div></article>)}{!entries.length&&<p>Henüz ölçüm kaydı yok.</p>}</div></details>
    <section ref={historyRef} className="ep-history"><div className="ep-section"><h2>Antrenman geçmişi</h2></div>
      {history.map(({ key, workout, index }) => { const lifts = recordedLifts(workout); return <details key={`${key}-${workout.id}-${index}`} className="ep-tile ep-move ep-history-card"><summary><span className="ep-symbol"><Icon name="clock" size={22} /></span><span className="ep-info"><b>{workout.name || 'Antrenman'}</b><small>{shortDate(key)} · {lifts.length} hareket</small></span><Icon name="chevron" size={18} /></summary><div className="ep-body">{lifts.map((lift, i) => <p className="ep-history-set" key={i}><b>{lift.name}</b><br />{recordedSets(lift).map(setLabel).join(', ') || '—'}</p>)}</div></details>; })}
      {!history.length && <div className="ep-empty"><span className="ep-symbol"><Icon name="chart" size={22} /></span><b>Henüz antrenman yok</b><p> Tamamladığın antrenmanlar burada görünecek.</p></div>}
      <details className="ep-extra"><summary>Geçmiş yönetimi ve ayrıntılı istatistikler</summary><WorkoutHistory store={store} date={date} /><MovementStats store={store} date={date} /></details>
    </section>
    {editing && <MeasurementDialog store={store} date={date} selection={editing} onClose={() => setEditing(undefined)} />}
  </section>;
}
