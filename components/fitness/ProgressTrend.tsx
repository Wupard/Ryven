import React, { useId, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { geometry, nearest } from './ProgressPlot';
import { dateLabel, signed } from './progressSeries';
import { ranges } from './progressPreferences';
import { periodTrend, type Reading } from './progressModel';
import { metric } from './trainingMetrics';

export type Period = { date: string; range: number; changeRange: (range: number) => void };

const compact = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });

export function Contours() {
  return <svg className="ep-contours" viewBox="0 0 220 152" aria-hidden="true">
    {Array.from({ length: 20 }, (_, i) => <path key={i} fill="none" stroke="currentColor"
      d="M-18 4C31 -12 45 57 93 33S130 -19 196 7S235 89 265 67"
      transform={`translate(${i * 2} ${i * 5}) rotate(${-i * .9} 118 50)`}/>)}
  </svg>;
}

type TrendProps = Period & {
  all: Reading[];
  title: string;
  unit: string;
  bySet?: boolean;
  hidePeriod?: boolean;
  children?: (point: Reading) => React.ReactNode;
};

export function ProgressTrend({ all, date, range, changeRange, title, unit, bySet, hidePeriod, children }: TrendProps) {
  const trend = useMemo(() => periodTrend(all, date, range), [all, date, range]);
  return <>
    {!hidePeriod && <div className="ep-period" role="group" aria-label="Grafik dönemi">
      {ranges.map(n => <button type="button" key={n} aria-pressed={range === n}
        onClick={() => changeRange(n)}>{n ? n + ' gün' : 'Tümü'}</button>)}
    </div>}
    {trend.last ? <Plot key={range + title} trend={trend} title={title} unit={unit} bySet={bySet}>{children}</Plot>
      : <div className="ep-blank" role="status">
        <b>{all.length ? 'Bu dönemde kayıt yok' : title + ' kaydı yok'}</b>
        {all.length > 0 && <button type="button" onClick={() => changeRange(0)}>Tüm dönemi göster</button>}
      </div>}
  </>;
}

function Plot({ trend, title, unit, bySet, children }: Pick<TrendProps, 'title' | 'unit' | 'bySet' | 'children'> & {
  trend: ReturnType<typeof periodTrend>;
}) {
  const { points, first, last, delta, percent, peak, average } = trend;
  const id = useId();
  const [selection, setSelection] = useState<number>();
  const end = points.length - 1;
  const index = Math.min(selection ?? end, end);
  const current = points[index];
  const { path, coords, ticks } = useMemo(() => geometry(points, 'kg', bySet), [points, bySet]);
  const { x, y } = coords[index];
  const Trend = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
  const description = dateLabel(current.date) + ' · ' + metric(current.value) + ' ' + unit;
  const meanY = ticks.length === 1 ? 77 : 130 - 102 * ((average - ticks[2][1]) / (ticks[0][1] - ticks[2][1]));
  const change = signed(delta ?? 0) + (unit === '%' ? ' puan' : ' ' + unit);
  function inspect(event: React.PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width) setSelection(nearest(coords, (event.clientX - bounds.left) * 300 / bounds.width));
  }
  return <>
    <div className="ep-reading">
      <div aria-live="polite"><span>{title}</span><strong>{metric(current.value)} <em>{unit}</em></strong></div>
      {delta !== undefined && <div>
        <span>Dönem farkı</span>
        <b><Trend size={17}/>{unit === '%' || percent === undefined ? change : signed(percent) + '%'}</b>
        {unit !== '%' && percent !== undefined && <span>{change}</span>}
      </div>}
    </div>
    <svg className="ep-plot" viewBox="0 0 300 165" role={end ? 'slider' : 'img'}
      aria-label={title + ' grafiği'} tabIndex={end ? 0 : undefined}
      aria-valuemin={1} aria-valuemax={end + 1} aria-valuenow={index + 1}
      aria-valuetext={description + (current.detail ? ' · ' + current.detail : '')}
      onKeyDown={event => {
        const next = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: end }[event.key];
        if (next !== undefined) {
          event.preventDefault();
          setSelection(Math.max(0, Math.min(end, next)));
        }
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        inspect(event);
      }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) inspect(event); }}>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".42"/>
          <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
        </linearGradient>
      </defs>
      {ticks.map(([at, value]) => <g key={at}>
        <path d={'M10 ' + at + 'H245'} stroke="currentColor" opacity=".19" strokeDasharray="2 4"/>
        <text x="299" y={at + 4} textAnchor="end">{value >= 10000 ? compact.format(value) : metric(value)}</text>
      </g>)}
      {end > 0 && <>
        <path d={path + ' L242 145 L10 145Z'} fill={`url(#${id})`}/>
        <line x1="10" x2="242" y1={meanY} y2={meanY} stroke="var(--ep-mean)" strokeDasharray="5 5" opacity=".85"/>
        <path className="ep-line" d={path} pathLength="1" fill="none" stroke="currentColor"
          strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        {end < 30 && coords.map((p,i) => <circle key={i} cx={p.x} cy={p.y} r="2.8" fill="var(--ep-night)" stroke="currentColor" strokeWidth="1.6"/>)}
        <path d={'M' + x + ' 15V142'} stroke="currentColor" opacity=".72" strokeDasharray="3 3"/>
      </>}
      <circle cx={x} cy={y} r="10" opacity=".25" fill="currentColor"/>
      <circle cx={x} cy={y} r="5" fill="currentColor" stroke="var(--ep-night)" strokeWidth="2"/>
      {first.date === last.date ? <text x="126" y="161" textAnchor="middle">{dateLabel(first.date,true)}</text> : <>
        <text x="2" y="161">{dateLabel(first.date,true)}</text>
        <text x="246" y="161" textAnchor="end">{dateLabel(last.date,true)}</text>
      </>}
    </svg>
    <div className="ep-cursor">
      <button type="button" aria-label="Önceki kayıt" disabled={!index} onClick={() => setSelection(index - 1)}><ChevronLeft size={19}/></button>
      <div><time dateTime={current.date}>{dateLabel(current.date)}</time>
        <span>{index + 1} / {end + 1}{current.session?.live && ' · Devam ediyor'}</span></div>
      <button type="button" aria-label="Sonraki kayıt" disabled={index === end} onClick={() => setSelection(index + 1)}><ChevronRight size={19}/></button>
    </div>
    {current.detail && <p className="ep-detail">{current.detail}</p>}
    {end > 0 ? <div className="ep-stats">
      <div>İlk kayıt<b>{metric(first.value)}</b></div>
      <div><span className="ep-mean">Ortalama</span><b>{metric(average)}</b></div>
      <button type="button" aria-label="En yüksek değeri göster" onClick={() => setSelection(peak)}>En yüksek<b>{metric(points[peak].value)}</b></button>
    </div> : <p className="ep-detail">İkinci kayıtla birlikte değişimi görebilirsin.</p>}
    {children?.(current)}
  </>;
}
