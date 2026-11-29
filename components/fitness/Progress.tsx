import React, { useId, useState } from 'react';
import { Day } from './data';
import { Icon, Tabs, Title } from './ui';

const metrics = [
  { key: 'weight', icon: 'weight', label: 'Kilo', unit: 'kg' },
  { key: 'fat', icon: 'fat', label: 'Yağ Oranı', unit: '%' },
  { key: 'muscle', icon: 'muscle', label: 'Kas Kütlesi', unit: 'kg' },
  { key: 'waist', icon: 'weight', label: 'Ölçüler', unit: 'cm' },
] as const;

export function measurements(days: Record<string, Day> = {}) {
  return Object.entries(days).flatMap(([date, day]) => day.measurement ? [{ date, ...day.measurement }] : [])
    .sort((a, b) => a.date.localeCompare(b.date));
}

type Entry = ReturnType<typeof measurements>[number];

function Series({ entries, metric, spark }: { entries: Entry[]; metric: typeof metrics[number]; spark?: boolean }) {
  const id = useId();
  const points = entries.flatMap(entry => entry[metric.key] === undefined ? [] : [{ date: entry.date, value: entry[metric.key]! }]);
  const values = points.map(point => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const step = Math.max(.5, Math.ceil(span / 1.25) / 2);
  const axisTop = Math.ceil((max + step / 2) / step) * step;
  const start = Date.parse(points[0]?.date ?? '');
  const end = Date.parse(points.at(-1)?.date ?? '');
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
  const last = points.at(-1);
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

export function Metrics({ entries, onOpen }: { entries: Entry[]; onOpen?: () => void }) {
  return <div className="metrics">{metrics.slice(0, 3).map(metric => {
    const latest = entries.at(-1)?.[metric.key];
    const previous = entries.at(-2)?.[metric.key];
    const delta = latest !== undefined && previous !== undefined ? latest - previous : undefined;
    return <button type="button" key={metric.key} className="card metric" onClick={onOpen} disabled={!onOpen}>
      <Title icon={metric.icon}>{metric.label}</Title>
      <div className="value">{latest?.toFixed(1) ?? '—'} <span className="unit">{metric.unit}</span></div>
      <div className="delta mint">{delta === undefined ? '—' : `${delta > 0 ? '↑ +' : delta < 0 ? '↓ ' : ''}${delta.toFixed(1)} ${metric.unit}`}</div>
      <Series entries={entries} metric={metric} spark />
    </button>;
  })}</div>;
}

export function ProgressChart({ entries }: { entries: Entry[] }) {
  const [tab, setTab] = useState(0);
  return <article className="card chartcard">
    <div className="row between"><Title icon="chart">Gelişim</Title><Tabs labels={metrics.map(metric => metric.label)} selected={tab} onSelect={setTab} /></div>
    <Series entries={entries} metric={metrics[tab]} />
  </article>;
}
