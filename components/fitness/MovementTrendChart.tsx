import React, { useMemo, useState } from 'react';
import { metric, shiftDate } from './trainingMetrics';
import './quickInteractions.css';

type Point = { date: string; weight?: number; max?: number; reps?: number; seconds?: number; detail?: string };
export type ChartSeries = 'weight' | 'max' | 'reps' | 'seconds';
const units: Record<ChartSeries, string> = { weight: 'kg', max: 'kg', reps: 'tekrar', seconds: 'sn' };
type Period = 7 | 30 | 90 | 'all';
const periods = [7, 30, 90, 'all'] as const;
const fmtDate = (date: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(date + 'T12:00:00'));

export default function MovementTrendChart({ points, series, label, through, showSinglePoint = true }: {
  points: Point[]; series: ChartSeries; label: string; through: string; showSinglePoint?: boolean;
}) {
  const unit = units[series];
  const [period, setPeriod] = useState<Period>('all');
  const [selection, setSelection] = useState<number>();
  const values = useMemo(() => points.filter(p => p.date <= through && (period === 'all' || p.date >= shiftDate(through, 1 - period)))
    .flatMap(p => { const value = p[series]; return typeof value === 'number' && Number.isFinite(value) ? [{ date: p.date, value, detail: p.detail }] : []; })
    .sort((a,b) => a.date.localeCompare(b.date)), [points, series, through, period]);
  const index = Math.min(selection ?? values.length - 1, values.length - 1);
  const chosen = values[index];
  const first = values[0], last = values.at(-1);
  const delta = first && last && values.length > 1 ? last.value - first.value : undefined;
  const min = values.length ? Math.min(...values.map(v => v.value)) : 0;
  const max = values.length ? Math.max(...values.map(v => v.value)) : 1;
  const pad = Math.max((max - min) * .15, 1);
  const x = (i: number) => values.length === 1 ? 160 : 12 + 296 * i / (values.length - 1);
  const y = (v: number) => 104 - (v - min + pad) / (max - min + 2 * pad) * 94;
  function pick(event: React.PointerEvent<SVGSVGElement>) {
    if (!values.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const pos = (event.clientX - rect.left) / rect.width * 320;
    setSelection(Math.max(0, Math.min(values.length - 1, Math.round((pos - 12) / 296 * (values.length - 1)))));
  }
  return <div className="ryven-interactive-chart">
    <div className="ryven-chart-options" role="group" aria-label="Grafik dönemi">{periods.map(item =>
      <button key={item} type="button" aria-pressed={period === item} onClick={() => { setPeriod(item); setSelection(undefined); }}>{item === 'all' ? 'Tümü' : item + ' gün'}</button>)}</div>
    {chosen ? <>
      <div className="ryven-chart-reading" aria-live="polite"><span><small>{label} · {fmtDate(chosen.date)}</small><strong>{metric(chosen.value)} {unit}</strong>{chosen.detail && <small>{chosen.detail}</small>}</span>
        {delta !== undefined && <span><small>Dönem değişimi</small><strong>{delta > 0 ? '+' : ''}{metric(delta)} {unit}</strong></span>}</div>
      {(values.length > 1 || showSinglePoint) && <><svg className="ryven-data-plot" viewBox="0 0 320 116" role="img" aria-label={label + ' geçmiş grafiği'}
        onPointerDown={pick} onPointerMove={e => { if (e.buttons === 1) pick(e); }}>
        {[25, 55, 85].map(line => <line key={line} x1="12" x2="308" y1={line} y2={line} stroke="var(--border)" strokeDasharray="3 5" />)}
        <polyline points={values.map((v,i) => x(i)+','+y(v.value)).join(' ')} fill="none" stroke="var(--md-primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
        <line x1={x(index)} x2={x(index)} y1="7" y2="108" stroke="var(--md-primary)" strokeDasharray="3 4"/>
        {values.length <= 40 && values.map((v,i) => <circle key={i} cx={x(i)} cy={y(v.value)} r="2.5" fill="var(--md-primary)" />)}
        <circle cx={x(index)} cy={y(chosen.value)} r="5" fill="var(--md-primary)" stroke="var(--card)" strokeWidth="2"/>
      </svg>
      <div className="ryven-chart-dates"><small>{fmtDate(first.date)}</small><small>{fmtDate(last.date)}</small></div></>}
      {values.length > 1 && <input className="ryven-chart-scrubber" type="range" min="0" max={values.length-1} value={index}
        aria-label="Grafik kaydı seç" aria-valuetext={fmtDate(chosen.date)+' · '+metric(chosen.value)+' '+unit+(chosen.detail ? ' · '+chosen.detail : '')} onChange={e => setSelection(Number(e.target.value))}/>}
      <small>{values.length > 1 ? 'Grafiğe dokun, sürükle veya kaydırıcıyla kayıtları incele.' : 'Bu dönemde tek geçerli kayıt var.'}</small>
    </> : <p className="muted" role="status">Bu dönemde geçerli kayıt yok.</p>}
  </div>;
}
