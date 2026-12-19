import React, { useId, useMemo, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { type Point, type Mode, dateLabel, display, unit, recordMode } from './progressSeries';

// Keep separate workouts ordered within each local calendar day.
export function geometry(points: Pick<Point, 'date' | 'value' | 'result'>[], mode: Mode, byIndex = false) {
  const days = points.map((p, i) => byIndex ? i : Date.parse(p.date + 'T00:00:00Z') / 86400000);
  for (let i = 0; i < days.length;) {
    let end = i + 1;
    while (days[end] === days[i]) end++;
    for (let j = i + 1; j < end; j++) days[j] += (j - i) / (end - i);
    i = end;
  }
  const high = points.reduce((n, p) => Math.max(n, p.value), 0);
  const low = points.reduce((n, p) => Math.min(n, p.value), high);
  let marker = -Infinity;
  const coords = points.map((p, i) => {
    const x = points.length === 1 ? 126 : 10 + 232 * ((days[i] - days[0]) / (days.at(-1)! - days[0]));
    const y = high === low ? 77 : 130 - 102 * ((p.value - low) / (high - low));
    const trophy = x - marker >= 22 && p.result?.records.some((r) => r.prior && recordMode(r) === mode);
    if (trophy) marker = x;
    return { x, y, trophy };
  });
  // Horizontal Bézier tangents stay inside each pair's bounding box.
  let path = 'M' + coords[0].x + ',' + coords[0].y;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1],
      b = coords[i],
      mid = (a.x + b.x) / 2;
    path +=
      b.x - a.x < 4
        ? 'L' + b.x + ',' + b.y
        : 'C' + mid + ',' + a.y + ' ' + mid + ',' + b.y + ' ' + b.x + ',' + b.y;
  }
  const ticks =
    high === low
      ? [[77, high]]
      : [
          [28, high],
          [79, low + (high - low) / 2],
          [130, low],
        ];
  return { coords, path, ticks, markers: coords.filter((c) => c.trophy) };
}

export function nearest(coords: { x: number }[], x: number) {
  let l = 0,
    r = coords.length - 1;
  while (l < r) {
    const m = (l + r) >> 1;
    if (x < (coords[m].x + coords[m + 1].x) / 2) r = m;
    else l = m + 1;
  }
  return l;
}

export function ProgressPlot({
  points,
  mode,
  open,
}: {
  points: Point[];
  mode: Mode;
  open: (p: Point) => void;
}) {
  const id = useId();
  const { coords, path, ticks, markers } = useMemo(() => geometry(points, mode), [points, mode]);
  const [cursor, set] = useState<number>();
  const index = Math.min(cursor ?? points.length - 1, points.length - 1);
  const { x, y } = coords[index],
    point = points[index];
  const gesture = useRef<{ x: number; y: number; drag: boolean; index: number }>(null);
  const inspect = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const next = nearest(coords, (300 * (e.clientX - box.left)) / box.width);
    if (gesture.current && next !== gesture.current.index) navigator.vibrate?.(6);
    set(next);
    return next;
  };
  const description = dateLabel(point.date) + ' · ' + display(point.value) + ' ' + unit(mode);
  return (
    <div className="gp-plot">
      <svg
        viewBox="0 0 300 165"
        preserveAspectRatio="none"
        role="slider"
        aria-label="Geçmiş kayıtlar"
        tabIndex={0}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={index + 1}
        aria-valuetext={description}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open(point);
          }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            set(Math.max(0, Math.min(points.length - 1, index + (e.key === 'ArrowLeft' ? -1 : 1))));
          }
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          gesture.current = { x: e.clientX, y: e.clientY, drag: false, index };
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!e.isPrimary || !g) return;
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) g.drag = true;
          if (g.drag && Math.abs(e.clientX - g.x) > Math.abs(e.clientY - g.y)) g.index = inspect(e);
        }}
        onPointerCancel={() => (gesture.current = null)}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g || !e.isPrimary) return;
          if (!g.drag && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= 6) open(points[inspect(e)]);
          gesture.current = null;
        }}
      >
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".26" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map(([at, n]) => (
          <g key={at}>
            <path d={'M10 ' + at + 'H244'} stroke="var(--border)" strokeDasharray="3 4" />
            <text x="299" y={at + 4} textAnchor="end">
              {n >= 100000
                ? new Intl.NumberFormat('tr', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
                : display(n)}
            </text>
          </g>
        ))}
        <path
          d={path + 'L' + coords.at(-1)!.x + ',142 L' + coords[0].x + ',142Z'}
          fill={'url(#' + id + ')'}
        />
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        {markers.map((c) => (
          <Trophy key={c.x} x={c.x - 7} y={c.y - 24} size={14} color="var(--gp-gold)" />
        ))}
        {cursor !== undefined && (
          <path d={'M' + x + ' 18V142'} stroke="currentColor" strokeDasharray="3 3" opacity=".65" />
        )}
        <circle cx={x} cy={y} r="11" fill="currentColor" opacity=".16" />
        <circle cx={x} cy={y} r="5" fill="currentColor" stroke="var(--card)" strokeWidth="2" />
        {points[0].date === points.at(-1)!.date ? (
          <text x="126" y="160" textAnchor="middle">
            {dateLabel(point.date, true)}
          </text>
        ) : (
          <>
            <text x="2" y="160">
              {dateLabel(points[0].date, true)}
            </text>
            <text x="244" y="160" textAnchor="end">
              {dateLabel(points.at(-1)!.date, true)}
            </text>
          </>
        )}
      </svg>
      {cursor !== undefined && (
        <button
          className="gp-tip"
          style={{
            left: 'clamp(min(45%, 94px), ' + x / 3 + '%, max(55%, 100% - 94px))',
            top: y > 75 ? 4 : 89,
          }}
          onClick={() => open(point)}
        >
          {description}
        </button>
      )}
    </div>
  );
}
