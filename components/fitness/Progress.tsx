import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Activity, BicepsFlexed, ChevronDown, ChevronRight, Dumbbell, History, Plus, Ruler, Search, Target } from 'lucide-react';
import type { FitnessStore, Measurement } from './data';
import { type ActiveSession, saveWorkoutEntry, workoutEntry } from './activeWorkout';
import { matchesMuscleGroup, muscleVolume } from './intelligence';
import { ranges, savedRange } from './progressPreferences';
import { dateLabel } from './progressSeries';
import { planDayIndex } from './workoutPlan';
import { metric, setLabel } from './trainingMetrics';
import { DialogClose, DismissibleDialog, Feedback, FormDialog } from './ui';
import { WorkoutHistory } from './WorkoutHistory';
import { BodyMap, heat, loadLevel } from './BodyMap';
import { measurements, measures, metrics, movementSeries, progressMovements, type Metric, type Movement, type Session } from './progressModel';
import { Contours, ProgressTrend, type Period } from './ProgressTrend';
import './expressiveProgress.css';

const tabs = [
  ['lift', 'Hareket', Activity], ['map', 'Kaslar', BicepsFlexed],
  ['body', 'Ölçüler', Ruler], ['history', 'Geçmiş', History],
] as const;
type Tab = typeof tabs[number][0];
type Props = { store: FitnessStore; date: string; session?: ActiveSession; showHistory?: boolean; movementRequest?: { key: string } };
const normalize = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı','i');

export function Progress({ store, date, session, showHistory, movementRequest }: Props) {
  const [tab, setTab] = useState<Tab>(showHistory ? 'history' : 'lift');
  const [choice, choose] = useState(movementRequest?.key);
  const [range, changeRange] = useState(() => savedRange(store.userId));
  const [group, selectGroup] = useState('');
  const [measure, setMeasure] = useState<keyof Measurement>('weight');
  const top = useRef<HTMLElement>(null);
  const days = useMemo(() => {
    const saved = store.data.days ?? {};
    return session ? { ...saved, [session.date]: saveWorkoutEntry(saved[session.date] ?? {}, workoutEntry(session)) } : saved;
  }, [store.data.days, session]);
  const movements = useMemo(() => progressMovements(days, date), [days, date]);
  const selected = movements.find(m => m.key === choice) ?? movements[0];
  const period = { date, range, changeRange };
  function openMovement(key: string) {
    choose(key);
    setTab('lift');
    top.current?.scrollIntoView({ block: 'start' });
  }
  useEffect(() => {
    if (movementRequest) {
      choose(movementRequest.key);
      setTab('lift');
      top.current?.scrollIntoView({ block: 'start' });
    }
  }, [movementRequest]);
  useEffect(() => { if (showHistory) setTab('history'); }, [showHistory]);

  return <section className="page expressive-progress" ref={top}>
    <div className="ep-tabs" role="group" aria-label="Gelişim bölümleri">
      {tabs.map(([key, label, Symbol]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
        <Symbol size={19} aria-hidden="true"/>{label}
      </button>)}
    </div>
    {tab === 'lift' && (selected ?
      <MovementView key={selected.key} {...period} selected={selected} movements={movements} choose={choose}/> :
      <div className="ep-hero ep-welcome">
        <Contours/><Dumbbell size={36}/><h2>İlk setinle başla</h2>
        <p>Program’da bir set kaydettiğinde ağırlık, tekrar veya süre grafiğini burada göreceksin.</p>
        <button type="button" onClick={() => setTab('body')}>Vücut ölçülerine git <ChevronRight size={17}/></button>
      </div>)}
    {tab === 'map' && <Muscles rows={muscleVolume(days, date, store.account.workoutPlan, planDayIndex(date) + 1)}
      movements={movements} group={group} selectGroup={selectGroup} openMovement={openMovement}/>}
    {tab === 'body' && <Measurements {...period} store={store} measure={measure} select={setMeasure}/>}
    {tab === 'history' && <WorkoutHistory store={store} date={date} showReport/>}
  </section>;
}

function MovementView({ selected, movements, choose, ...period }: Period & {
  selected: Movement; movements: Movement[]; choose: (key: string) => void;
}) {
  const [bySet, setBySet] = useState(true);
  const [preferred, setPreferred] = useState<Metric>();
  const [group, setGroup] = useState('');
  const [query, search] = useState('');
  const picker = useRef<HTMLDialogElement>(null);
  const title = useId();
  const series = useMemo(() => movementSeries(selected.sessions, bySet), [selected, bySet]);
  const options = (Object.keys(metrics) as Metric[]).filter(key => series.has(key));
  const active = options.includes(preferred) ? preferred : options[0];
  const [, name, unit] = metrics[active];
  const groups = [...new Set(movements.map(m => m.group))].sort((a,b) => a.localeCompare(b,'tr'));
  const results = movements.filter(m => (!group || group === m.group) && normalize(m.name + ' ' + m.group).includes(normalize(query.trim())));
  return <>
    <section className="ep-hero" aria-label="Hareketin güç gelişimi">
      <Contours/>
      <button className="ep-choose" type="button" aria-haspopup="dialog" aria-label={'Hareket değiştir · ' + selected.name}
        onClick={event => {
          setGroup(''); search('');
          event.currentTarget.focus({ preventScroll: true });
          picker.current?.showModal();
        }}>
        <span className="ep-icon"><Dumbbell size={23}/></span>
        <span><small>{selected.group} · {selected.sessions.length} seans</small><b>{selected.name}</b></span>
        <ChevronDown size={21}/>
      </button>
      <div className="ep-controls">
        <div className="ep-switch" role="group" aria-label="Kayıt türü">
          <button type="button" aria-pressed={bySet} onClick={() => setBySet(true)}>Set geçmişi</button>
          <button type="button" aria-pressed={!bySet} onClick={() => setBySet(false)}>Seans geçmişi</button>
        </div>
        <label className="ep-range">
          {period.range ? period.range + ' gün' : 'Tümü'}<ChevronDown size={16}/>
          <select aria-label="Grafik dönemi" value={period.range} onChange={e => period.changeRange(Number(e.target.value))}>
            {ranges.map(n => <option key={n} value={n}>{n ? n + ' gün' : 'Tümü'}</option>)}
          </select>
        </label>
      </div>
      <div className="ep-options" role="group" aria-label="Grafik ölçümü">
        {options.map(key => <button type="button" key={key} aria-pressed={active === key}
          onClick={() => setPreferred(key)}>{metrics[key][0]}</button>)}
      </div>
      <ProgressTrend key={selected.key + bySet + active} {...period} all={series.get(active)} hidePeriod bySet={bySet}
        title={bySet ? metrics[active][0] : name} unit={unit}>
        {point => <SessionSummary session={point.session} active={active}/>}
      </ProgressTrend>
    </section>
    <DismissibleDialog ref={picker} className="dialog ep-picker" aria-labelledby={title}>
      <div className="row between"><h2 id={title}>Hareket değiştir</h2><DialogClose onClick={() => picker.current?.close()}/></div>
      <label className="ep-search"><Search size={20}/><input type="search" aria-label="Hareket ara" placeholder="Hareket ara" value={query}
        onChange={e => search(e.target.value)}/></label>
      <select value={group} aria-label="Kas grubu" onChange={e => setGroup(e.target.value)}>
        <option value="">Tüm kas grupları</option>
        {groups.map(g => <option key={g}>{g}</option>)}
      </select>
      <div className="ep-list">{results.map(m => <button type="button" key={m.key} aria-pressed={selected.key === m.key}
        onClick={() => { setBySet(true); choose(m.key); picker.current?.close(); }}>
        <span>{m.name}<small>{m.group} · {m.sessions.length} seans</small></span><ChevronRight size={18}/>
      </button>)}
        {!results.length && <p role="status">Bu aramaya uygun hareket bulunamadı.</p>}
      </div>
    </DismissibleDialog>
  </>;
}

function SessionSummary({ session, active }: { session: Session; active: Metric }) {
  const sizes = session.sets.map(set => Number('seconds' in set ? set.seconds : set.reps));
  const high = sizes.reduce((max, size) => Math.max(max, size), 0);
  return <section className="ep-session">
    <div className="row between"><h3>{session.workout || 'Seans'}</h3><span>{sizes.length} set</span></div>
    {session.sets.map((set,i) => <div className="ep-set" key={i}>
      <span>{set.number ?? i + 1}. set</span>
      <i><i style={{width: sizes[i] * 100 / high + '%'}}/></i>
      <b>{setLabel(set)}</b>
    </div>)}
    {active === 'max' && <p>1RM, 1–10 tekrarlı setlerden hesaplanan tahmini tek tekrar ağırlığıdır.</p>}
    {active === 'volume' && <p>Hacim, her setteki ağırlık ile tekrar sayısının çarpımlarının toplamıdır.</p>}
  </section>;
}

function Measurements({ store, measure, select, ...period }: Period & {
  store: FitnessStore; measure: keyof Measurement; select: (key: keyof Measurement) => void;
}) {
  const [open, setOpen] = useState(false);
  const { date } = period;
  const { title, unit, limit } = measures[measure];
  const minimum = measure === 'weight' ? 1 : .1;
  const days = store.data.days ?? {};
  const all = useMemo(() => measurements(days, date, measure), [days, date, measure]);
  const target = store.account.profile?.goalWeight;
  return <section className="ep-hero">
    <Contours/>
    <div className="ep-body-title"><h2>Vücut ölçüleri</h2>
      <button type="button" disabled={store.status !== 'ready' || store.saving} onClick={() => setOpen(true)}>
        <Plus size={16}/>Kaydet</button>
    </div>
    <div className="ep-options" role="group" aria-label="Vücut ölçümü">
      {(Object.keys(measures) as (keyof Measurement)[]).map(key => <button type="button" key={key} aria-pressed={measure === key}
        onClick={() => select(key)}>{measures[key].name}</button>)}
    </div>
    <ProgressTrend {...period} all={all} title={title} unit={unit}/>
    {measure === 'weight' && target > 0 && all.length > 0 && <div className="ep-goal"><Target size={20}/>
      Hedef {metric(target)} kg · Fark {metric(Math.abs(target - all.at(-1).value))} kg</div>}
    {open && <FormDialog open title={title + ' kaydet'} saving={store.saving} onClose={() => setOpen(false)} onSave={async form => {
      const value = Number(String(form.get(measure)).replace(',', '.'));
      if (!Number.isFinite(value) || value < minimum || value > limit) return false;
      return store.updateDay(date, previous => ({ ...previous, measurement: { ...previous.measurement, [measure]: value } }));
    }}>
      <label>{title} ({unit})<input type="number" inputMode="decimal" name={measure} required min={minimum} max={limit} step=".1"
        defaultValue={days[date]?.measurement?.[measure]}/></label>
      <small>{dateLabel(date)} tarihindeki bu ölçümü günceller.</small>
      <Feedback message={store.error}/>
    </FormDialog>}
  </section>;
}

function Muscles({ rows, movements, group, selectGroup, openMovement }: {
  rows: ReturnType<typeof muscleVolume>; movements: Movement[]; group: string;
  selectGroup: (name: string) => void; openMovement: (key: string) => void;
}) {
  const map = useRef<HTMLElement>(null);
  const select = (name: string) => selectGroup(name === group ? '' : name);
  const matching = movements.filter(m => matchesMuscleGroup(m.group, group));
  const total = rows.reduce((sum, row) => sum + row.done, 0);
  const volume = rows.filter(row => matchesMuscleGroup(row.group, group)).reduce((sum, row) => sum + row.done, 0);
  return <div className="ep-muscles">
    <section className="ep-map" ref={map}>
      <div className="row between"><h2>Kas haritası</h2><span>Bu hafta · {total} set</span></div>
      <div className="ep-figures">{(['front','back'] as const).map(side =>
        <BodyMap key={side} side={side} rows={rows} selected={group} onSelect={select}/>
      )}</div>
      <div className="ep-scale" aria-label="Tahmini kas yükü, set sayısı">
        {heat.map(([name,color],i) => <span key={name} title={name}><i style={{ background: color }}/>{['0','1–3','4–6','7–9','10–12','13+'][i]}</span>)}
      </div>
      {!group ? <p>Hareketlerini görmek için bir kas seç.</p> : <div className="ep-filter">
        <div className="row between"><b>{group} · {volume} set</b><button type="button" onClick={() => selectGroup('')}>Temizle</button></div>
        <div className="ep-list">{matching.map(m => <button type="button" key={m.key} onClick={() => openMovement(m.key)}>
          <span>{m.name}<small>Son seans · {dateLabel(m.sessions.at(-1).date)}</small></span><ChevronRight size={19}/>
        </button>)}</div>
        {!matching.length && <p>Henüz bu grupta hareket kaydı yok.</p>}
      </div>}
    </section>
    <section className="ep-muscle-list">
      <h2>Haftalık setler</h2><p>Kaydedilen / planlanan</p>
      {rows.map(row => <button type="button" key={row.group} aria-pressed={row.group === group}
        onClick={() => {
          select(row.group);
          if (row.group !== group) map.current?.scrollIntoView({ block: 'start' });
        }}>
        <span>{row.group}</span><span><b>{row.done}</b>{row.planned ? ' / ' + row.planned : ' · Plansız'}</span>
        <i><i style={{ width: row.done ? Math.min(100, 100 * row.done / (row.planned || row.done)) + '%' : 0,
          background: heat[loadLevel(row.done)][1] }}/></i>
      </button>)}
      <p>Harita, çalışma setlerini ana kas grubuna göre gösterir. İkincil kasların yükü hesaba katılmaz.</p>
    </section>
  </div>;
}
