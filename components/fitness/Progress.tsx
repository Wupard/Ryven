import React, { useId, useState } from 'react';
import { dateLabel, Day, FitnessStore, Measurement } from './data';
import { WorkoutHistory } from './Training';
import { MovementStats } from './TrainingInsights';
import { MotionList } from './MotionList';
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
  const color = metric.key === 'muscle' ? '#d3b7ef' : '#a4e3cb';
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

export function Progress({ store, date, initialTab = 0 }: { store: FitnessStore; date: string; initialTab?: 0 | 2 }) {
  const [editing, setEditing] = useState<MeasurementSelection>();
  const [tab, setTab] = useState<number>(initialTab);
  const entries = measurements(store.data.days);
  return <section className="page">
    <div className="sectionhead"><h1>Gelişim</h1><button className="secondary" type="button"
      aria-haspopup="dialog" onClick={() => setEditing('all')}>+ Ölçüm Ekle</button></div>
    <div className="work-tabs"><Tabs labels={['Ölçümler', 'Hareketler', 'Geçmiş']} selected={tab} onSelect={setTab} /></div>
    {tab === 1 && <MovementStats store={store} date={date} />}
    {tab === 2 && <WorkoutHistory store={store} date={date} />}
    {tab === 0 && <div className="stack">
      <Metrics entries={entries} onEdit={setEditing} />
      <ProgressChart entries={entries} />
      <article className="card"><Title icon="chart">Ölçüm geçmişi</Title>
        <MotionList rows={[...entries].reverse().map(entry => {
          const values = metrics.flatMap(metric => {
            const value = entry[metric.key];
            if (value === undefined) return [];
            const reading = value.toLocaleString('tr-TR');
            return [metric.key === 'fat' ? `Yağ %${reading}` : `${fieldName(metric)} ${reading} ${metric.unit}`];
          }).join(' · ');
          return <div key={entry.date} className="logrow measurement-history" data-motion-version={values}>
            <span>{dateLabel(new Date(entry.date + 'T12:00:00'))}</span><b>{values}</b>
          </div>;
        })} empty={<p className="empty">Henüz ölçüm kaydı yok.</p>} />
      </article>
    </div>}
    {editing && <MeasurementDialog store={store} date={date} selection={editing} onClose={() => setEditing(undefined)} />}
  </section>;
}
