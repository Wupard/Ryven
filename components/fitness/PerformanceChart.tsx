import React, { useMemo, useRef, useState } from 'react';
import { metric, shiftDate, signedPercent } from './trainingMetrics';
import { type History, type Effort, type Result, type PersonalRecord } from './performance';
import { series } from './progressSeries';
import type { FitnessStore } from './data';
import { DialogClose, DismissibleDialog, Icon } from './ui';
import './performance.css';

const labels = { body: 'Kilo', kg: 'Güç', reps: 'Tekrar', max: 'Tahmini 1RM' };
type Mode = keyof typeof labels;
const format = (date: string, short = false) =>
  new Date(date + 'T12:00:00').toLocaleDateString(
    'tr-TR',
    short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' },
  );
const signed = (value: number) => (value > 0 ? '+' : '') + metric(value);
const label = (s: Effort) =>
  [s.kg !== undefined && metric(s.kg) + ' kg', s.reps + ' tekrar', s.number && s.number + '. set']
    .filter(Boolean)
    .join(' · ');
type Point = { date: string; value: number; best?: Effort; result?: Result; record?: boolean };

function Segments<T extends string | number>({
  items,
  value,
  select,
  name,
  text,
}: {
  items: T[];
  value: T;
  select: (v: T) => void;
  name: string;
  text: (v: T) => string;
}) {
  return (
    <div
      className="period-options"
      role="group"
      aria-label={name}
      style={{ gridTemplateColumns: 'repeat(' + items.length + ', minmax(0,1fr))' }}
    >
      {items.map((item) => (
        <button type="button" key={item} aria-pressed={value === item} onClick={() => select(item)}>
          {text(item)}
        </button>
      ))}
    </div>
  );
}

function Inspector({ points, mode, highlight }: { points: Point[]; mode: Mode; highlight?: PersonalRecord }) {
  const [cursor, move] = useState<number>();
  const geometry = useMemo(() => {
    const values = points.map((p) => p.value);
    const low = Math.min(...values),
      high = Math.max(...values);
    return {
      high,
      coords: values.map((v, i) => ({
        x: values.length === 1 ? 160 : 12 + (296 * i) / (values.length - 1),
        y: low === high ? 70 : 122 - (102 * (v - low)) / (high - low),
      })),
    };
  }, [points]);
  if (!points.length) return <p role="status">Bu dönemde seçilen ölçüm için kayıt yok.</p>;
  const target = highlight ? points.findIndex((p) => p.result?.records.includes(highlight)) : -1;
  const index = Math.min(cursor ?? (target >= 0 ? target : points.length - 1), points.length - 1);
  const { coords, high } = geometry;
  const selected = points[index],
    prior = points[index - 1];
  const first = points[0].value,
    last = points.at(-1)!.value;
  const unit = mode === 'reps' ? ' tekrar' : ' kg';
  const title =
    mode === 'kg' ? 'En ağır çalışma seti' : mode === 'reps' ? 'Bir sette en çok tekrar' : labels[mode];
  function inspect(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (((e.clientX - rect.left) * 320) / rect.width - 12) / 296;
    move(Math.round(Math.max(0, Math.min(1, ratio)) * (points.length - 1)));
  }
  return (
    <div className="performance-inspector">
      <strong>
        {title} · En yüksek {metric(high)}
        {unit}
      </strong>
      <svg
        viewBox="0 0 320 140"
        role="slider"
        aria-label={title}
        tabIndex={0}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={index + 1}
        aria-valuetext={format(selected.date) + ' ' + metric(selected.value) + unit}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            move(Math.max(0, Math.min(points.length - 1, index + (e.key === 'ArrowLeft' ? -1 : 1))));
          }
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          inspect(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) inspect(e);
        }}
      >
        {[20, 71, 122].map((y) => (
          <path key={y} d={'M12 ' + y + 'h296'} stroke="var(--border)" />
        ))}
        <polyline
          points={coords.map((p) => p.x + ',' + p.y).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {coords.map(({ x, y }, i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={points[i].record ? 5 : 3}
            fill={points[i].record ? 'var(--md-tertiary)' : 'currentColor'}
          />
        ))}
        <circle
          cx={coords[index].x}
          cy={coords[index].y}
          r="8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
      <div className="plot-dates">
        <span>{format(points[0].date, true)}</span>
        {mode !== 'body' && <span>● Kişisel rekor</span>}
        <span>{format(points.at(-1)!.date, true)}</span>
      </div>
      <div className="plot-tip" aria-live="polite">
        <strong>
          {format(selected.date)} · {metric(selected.value)}
          {unit}
        </strong>
        {selected.best && <span>{label(selected.best)}</span>}
        {selected.result?.records.map((r, i) => (
          <small key={i}>
            ★ {r.kind} rekoru · {label(r.set)}
          </small>
        ))}
        <small>
          Önceki kayda göre {prior ? signed(selected.value - prior.value) + unit : 'Yeterli veri yok'}
        </small>
      </div>
      <div>
        İlk {metric(first)}
        {unit} → Son {metric(last)}
        {unit}
      </div>
      <b>
        Değişim ·{' '}
        {points.length > 1 && first > 0
          ? signed(last - first) + unit + ' (' + signedPercent(((last - first) * 100) / first) + ')'
          : 'Yeterli veri yok'}
      </b>
      {mode === 'max' && (
        <small>
          Epley tahmini · 2–10 tekrarda kg × (1 + tekrar / 30). Tek tekrarda kayıtlı ağırlık kullanılır.
        </small>
      )}
      {selected.result && <PerformanceTable result={selected.result} prior={prior?.best} />}
    </div>
  );
}

function PerformanceTable({ result, prior }: { result: Result; prior?: Effort }) {
  const { sets } = result;
  const volume = sets.reduce((sum, s) => sum + (s.kg ?? 0) * s.reps, 0);
  return (
    <div className="performance-sets">
      <strong>
        {format(result.date)} · {sets.reduce((sum, s) => sum + s.reps, 0)} tekrar
      </strong>
      <table>
        <thead>
          <tr>
            <th>Set</th>
            <th>kg</th>
            <th>Tekrar</th>
          </tr>
        </thead>
        <tbody>
          {sets.map((s, i) => (
            <tr key={i}>
              <td>{s.number ?? '—'}</td>
              <td>{s.kg === undefined ? '—' : metric(s.kg)}</td>
              <td>{s.reps}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {volume > 0 && <small>Kayıtlı ağırlık × tekrar · {metric(volume)} kg</small>}
      <small>
        Önceki en iyi set · {prior ? format(prior.date, true) + ' · ' + label(prior) : 'Yeterli veri yok'}
      </small>
    </div>
  );
}

function WeeklyAnalytics({
  history,
  date,
  record,
  range,
  setRange,
}: {
  history: History;
  date: string;
  record: PersonalRecord;
  range: number;
  setRange: (r: number) => void;
}) {
  const [mode, setMode] = useState<Mode>(
    record.kind === 'Tekrar' ? 'reps' : record.kind === 'Tahmini 1RM' ? 'max' : 'kg',
  );
  const movement = history.movements.get(record.key)!;
  const from = range ? shiftDate(date, 1 - range) : '';
  const points = useMemo(
    () =>
      series({}, movement, mode, date)
        .filter((p) => p.date >= from)
        .map((p) => ({ ...p, record: !!p.result?.records.length })),
    [mode, from, date, movement],
  );
  const modes: Mode[] = ['kg', 'reps'];
  const estimates = movement.results.some((r) => r.sets.some((s) => s.max));
  return (
    <section className="performance">
      <Segments<Mode>
        name="Ölçüm"
        items={modes}
        value={mode === 'max' ? 'kg' : mode}
        select={setMode}
        text={(m) => labels[m]}
      />
      <Segments
        name="Gelişim dönemi"
        items={[7, 30, 90, 0]}
        value={range}
        select={setRange}
        text={(n) => (n ? n + ' Gün' : 'Tümü')}
      />
      {estimates && (mode === 'kg' || mode === 'max') && (
        <Segments<Mode>
          name="Güç ölçütü"
          items={['kg', 'max'] as Mode[]}
          value={mode}
          select={setMode}
          text={(m) => (m === 'kg' ? 'Çalışma kg' : 'Tahmini 1RM')}
        />
      )}
      <Inspector
        key={JSON.stringify([record.key, mode, range])}
        points={points}
        mode={mode}
        highlight={record}
      />
      {mode !== 'body' && /\bDB\b|Dumbbell/i.test(movement.name) && (
        <small>Tek dambılın ağırlığını gir. Hacim hesabında kaydedilen değer ikiyle çarpılmaz.</small>
      )}
    </section>
  );
}

export function WeeklyCard({
  history,
  date,
  store,
}: {
  history: History;
  date: string;
  store: FitnessStore;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [range, setRange] = useState(90);
  const [open, show] = useState(false);
  const record = history.weekly;
  if (!record)
    return (
      <article className="card home-record">
        <Icon name="dumbbell" />
        <span>
          Haftanın rekoru
          <br />
          <small>Bu hafta henüz kişisel rekor yok.</small>
        </span>
      </article>
    );
  const { kind, set, prior } = record;
  const movement = history.movements.get(record.key)!;
  return (
    <>
      <button
        type="button"
        className="card home-record"
        aria-haspopup="dialog"
        onClick={() => {
          show(true);
          dialog.current?.showModal();
        }}
      >
        <Icon name="dumbbell" size={24} />
        <span className="home-record-info">
          <small>Haftanın rekoru · {kind}</small>
          <strong className="home-reading">
            {kind === 'Tekrar'
              ? set.reps + ' tekrar'
              : metric(kind === 'Ağırlık' ? set.kg! : set.max!) + ' kg'}
          </strong>
          <small>{movement.name}</small>
        </span>
        <Icon name="chevron" size={18} />
      </button>
      <DismissibleDialog
        ref={dialog}
        className="dialog record-detail"
        aria-label="Haftanın rekoru"
        onClose={() => show(false)}
      >
        <div className="row between">
          <h2>{movement.name}</h2>
          <DialogClose onClick={() => dialog.current?.close()} />
        </div>
        <p>
          {movement.group} · {format(set.date)}
        </p>
        <div className="plot-tip">
          <strong>
            ★ {kind} rekoru · {label(set)}
          </strong>
          {set.max && <span>Tahmini 1RM · {metric(set.max)} kg</span>}
          {!prior ? (
            'İlk kişisel rekorun'
          ) : (
            <>
              <span>
                Önceki rekor · {format(prior.date)} · {label(prior)}
              </span>
              <span>
                {prior.kg !== undefined && set.kg !== undefined && signed(set.kg - prior.kg) + ' kg · '}
                {signed(set.reps - prior.reps)} tekrar
              </span>
              {prior.max && set.max && <span>Tahmini 1RM farkı · {signed(set.max - prior.max)} kg</span>}
            </>
          )}
        </div>
        {open && <WeeklyAnalytics {...{ history, date, record, range, setRange }} />}
      </DismissibleDialog>
    </>
  );
}
