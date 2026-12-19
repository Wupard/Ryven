import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  Scale,
  Dumbbell,
  Repeat2,
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  Trophy,
  Sparkles,
  Check,
} from 'lucide-react';
import { keyOf, type Movement, type History } from './performance';
import { WeightEntryDialog } from './WeightEntryDialog';
import type { FitnessStore } from './data';
import { accountPlan, weeklyPlan } from './workoutPlan';
import {
  type Mode,
  type Point,
  series,
  summarize,
  insight,
  display,
  dateLabel,
  unit,
  signed,
  recordMode,
} from './progressSeries';
import { ProgressPlot } from './ProgressPlot';
import { Sheet, Picker, Details, setText, category } from './ProgressSheets';
import './progressCard.css';

import { ranges, read, save, savedRange, rangeKey } from './progressPreferences';
const modes = ['body', 'kg', 'reps'] as const;
const icons = [Scale, Dumbbell, Repeat2];
function Menu<T extends string | number>({
  name,
  items,
  value,
  label,
  choose,
}: {
  name: string;
  items: readonly T[];
  value: T;
  label: (item: T) => string;
  choose: (item: T) => void;
}) {
  const [open, show] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) show(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div
      ref={root}
      className="gp-menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          show(false);
          root.current?.querySelector('button')?.focus();
        }
      }}
    >
      <button aria-label={name + ' · ' + label(value)} aria-expanded={open} onClick={() => show(!open)}>
        {label(value)}
        <ChevronDown size={15} />
      </button>
      {open && (
        <div role="group" aria-label={name}>
          {items.map((item) => (
            <button
              key={item}
              aria-pressed={item === value}
              onClick={() => {
                choose(item);
                show(false);
                root.current?.querySelector('button')?.focus();
              }}
            >
              {label(item)}
              {item === value && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Reading({ value, mode }: { value: number; mode: Mode }) {
  const ref = useRef<HTMLElement>(null);
  const prev = useRef({ value: 0, mode });
  React.useLayoutEffect(() => {
    if (ref.current) ref.current.textContent = display(value);
    const old = prev.current;
    prev.current = { value, mode };
    if (old.mode !== mode || old.value === value || matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const start = performance.now();
    let frame: number;
    function draw(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / 280));
      const n = value + (old.value - value) * (1 - t) ** 3;
      if (ref.current) ref.current.textContent = display(mode === 'reps' ? Math.round(n) : n);
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [value, mode]);
  return <strong ref={ref}>{display(value)}</strong>;
}

function Achievement({
  point,
  mode,
  name,
  open,
}: {
  point: Point;
  mode: Mode;
  name: string;
  open: () => void;
}) {
  const records = point.result!.records.filter((r) => r.prior);
  const rec = records.find((r) => recordMode(r) === mode)!;
  const key = recordMode(rec);
  const kinds = [...new Set(records.map((r) => (r.kind === 'Tahmini 1RM' ? '1RM' : r.kind)))];
  return (
    <button className="gp-pr" onClick={open}>
      <Trophy size={23} />
      <span>
        <b>{records.length > 1 ? records.length + ' yeni kişisel rekor' : 'Yeni kişisel rekor'}</b>
        <strong>
          {setText(rec.set)} · +{display(rec.set[key]! - rec.prior![key]!)} {unit(key)}
        </strong>
        <small>
          {dateLabel(point.date, true)} · {kinds.join(' / ')} · {name}
        </small>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

type Props = { history: History; date: string; store: FitnessStore; onOpen: () => void };
export function PeriodSummary(props: Props) {
  return <Card key={props.store.userId} {...props} />;
}

function Card({ store, history, date, onOpen }: Props) {
  const cache = 'ryven:movement:' + store.userId;
  const [range, setRange] = useState(() => savedRange(store.userId));
  const [choice, choose] = useState(() => read(cache));
  const [recent, remember] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(read(cache + ':recent') ?? '[]');
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  const [tab, setTab] = useState<(typeof modes)[number]>('body');
  const [strength, setStrength] = useState<'kg' | 'max'>('kg');
  const [weightOpen, setWeightOpen] = useState(false);
  const [picker, show] = useState(false);
  const [detail, open] = useState<Point>();
  const catalog = useMemo(() => {
    const map = new Map<string, Movement>(history.movements);
    for (const day of [...weeklyPlan, ...accountPlan(store.account.workoutPlan)])
      for (const exercise of day.exercises)
        for (const name of exercise.options) {
          const item = { name, group: exercise.group, results: [] };
          if (!map.has(keyOf(item))) map.set(keyOf(item), item);
        }
    return map;
  }, [history, store.account.workoutPlan]);
  const id = choice && catalog.has(choice) ? choice : catalog.keys().next().value!;
  const movement = catalog.get(id)!;
  const estimates = useMemo(() => movement.results.some((r) => r.sets.some((s) => s.max)), [movement]);
  const mode = tab === 'kg' && estimates ? strength : tab;
  const all = useMemo(
    () => series(store.data.days ?? {}, movement, mode, date),
    [store.data.days, movement, mode, date],
  );
  const goal = store.account.profile?.goalWeight;
  const data = useMemo(() => summarize(all, mode, date, range, goal), [all, mode, date, range, goal]);
  const message = useMemo(() => data && insight(data.points, mode), [data, mode]);
  function select(key: string) {
    choose(key);
    save(cache, key);
    const next = [key, ...recent.filter((k) => k !== key)].slice(0, 4);
    remember(next);
    save(cache + ':recent', JSON.stringify(next));
    show(false);
  }
  const detailIndex = detail && data ? data.points.indexOf(detail) : -1;
  const allHigh = useMemo(() => all.reduce((n, p) => Math.max(n, p.value), 0), [all]);
  const Trend = data?.delta > 0 ? TrendingUp : data?.delta < 0 ? TrendingDown : Minus;
  return (
    <article className="card home-period gp">
      <div className="gp-row">
        <h2>
          <ChartNoAxesCombined size={22} />
          Gelişim
        </h2>
        <Menu
          name="Dönem"
          items={ranges}
          value={range}
          label={(n) => (n ? n + ' Gün' : 'Tümü')}
          choose={(n) => {
            setRange(n);
            save(rangeKey(store.userId), String(n));
          }}
        />
      </div>
      <div role="group" aria-label="Ölçüm" className="gp-tabs">
        <i style={{ transform: 'translateX(' + 100 * modes.indexOf(tab) + '%)' }} />
        {modes.map((m, i) => {
          const Icon = icons[i];
          return (
            <button key={m} aria-pressed={tab === m} onClick={() => setTab(m)}>
              <Icon size={17} />
              {['Kilo', 'Güç', 'Tekrar'][i]}
            </button>
          );
        })}
      </div>
      {tab !== 'body' && (
        <div className="gp-row gp-controls">
          <button className="gp-pick" aria-haspopup="dialog" onClick={() => show(true)}>
            <span>
              <small>{category(movement.group)}</small>
              <b>{movement.name}</b>
            </span>
            <ChevronDown size={16} />
          </button>
          {tab === 'kg' && estimates && (
            <Menu<'kg' | 'max'>
              name="Güç ölçütü"
              items={['kg', 'max'] as const}
              value={strength}
              choose={setStrength}
              label={(m) => (m === 'kg' ? 'Çalışma ağırlığı' : 'Tahmini 1RM')}
            />
          )}
        </div>
      )}
      {data ? (
        <>
          <div className="gp-row gp-value" key={mode}>
            <button
              onClick={() => open(data.last)}
              aria-haspopup="dialog"
              aria-label={'Son kayıt · ' + display(data.last.value) + ' ' + unit(mode)}
            >
              <Reading value={data.last.value} mode={mode} /> {unit(mode)}
            </button>
            {Number.isFinite(data.percent) && (
              <b data-sign={Math.sign(data.direction || 0)}>
                <Trend size={16} />
                {signed(data.percent!)}%
              </b>
            )}
          </div>
          <small className="gp-period">
            {range ? 'Son ' + range + ' gün' : 'Tüm dönem'} · Son kayıt {dateLabel(data.last.date, true)}
          </small>
          <div className="gp-content" key={JSON.stringify([id, mode, range, date])}>
            <ProgressPlot points={data.points} mode={mode} open={open} />
            <div className="gp-stats">
              {data.stats.map(([title, value]) => (
                <div key={title}>
                  <small>{title}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            {data.achievement && (
              <Achievement
                point={data.achievement}
                name={movement.name}
                mode={mode}
                open={() => open(data.achievement)}
              />
            )}
            {message && (
              <details className="gp-analysis">
                <summary>
                  <Sparkles size={16} />
                  Ryven Analiz <ChevronDown size={15} />
                  <span>{message}</span>
                </summary>
                <small>
                  {data.points.length} kayıt · {dateLabel(data.points[0].date, true)} –{' '}
                  {dateLabel(data.last.date, true)} · Dönem zirvesi {display(data.high)} {unit(mode)}
                </small>
              </details>
            )}
          </div>
        </>
      ) : (
        <p role="status">
          Bu dönemde{' '}
          {mode === 'body' ? 'kilo ölçümü' : 'bu hareket için ' + (mode === 'max' ? '1RM tahmini' : 'kayıt')}{' '}
          yok.
        </p>
      )}
      {tab === 'body' && (
        <button
          type="button"
          className="primary gp-add-weight"
          aria-haspopup="dialog"
          disabled={store.status !== 'ready' || store.saving}
          onClick={() => setWeightOpen(true)}
        >
          <Plus size={18} aria-hidden="true" /> Kilo ekle
        </button>
      )}
      {weightOpen && (
        <WeightEntryDialog store={store} date={date} onClose={() => setWeightOpen(false)} />
      )}
      <button className="home-link" onClick={onOpen}>
        Gelişimi incele <ChevronRight size={17} />
      </button>
      {picker && (
        <Sheet title="Hareket seç" close={() => show(false)}>
          <Picker catalog={catalog} current={id} recent={recent} select={select} />
        </Sheet>
      )}
      {detail && detailIndex >= 0 && (
        <Sheet title={dateLabel(detail.date)} close={() => open(undefined)}>
          <Details
            key={detailIndex}
            point={detail}
            mode={mode}
            movement={movement}
            store={store}
            high={data.high}
            allHigh={allHigh}
          />
          {data.points.length > 1 && (
            <div className="gp-browse">
              <button disabled={detailIndex === 0} onClick={() => open(data.points[detailIndex - 1])}>
                Önceki
              </button>
              <small>
                {detailIndex + 1} / {data.points.length}
              </small>
              <button
                disabled={detailIndex === data.points.length - 1}
                onClick={() => open(data.points[detailIndex + 1])}
              >
                Sonraki
              </button>
            </div>
          )}
        </Sheet>
      )}
    </article>
  );
}
