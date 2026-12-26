import { weekOrder } from './FlexWeek';
import React, { useEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import type { FitnessStore } from './data';
import type { Destination } from './MobileNavigation';
import { accountPlan, planDayIndex } from './workoutPlan';
import { liftSessions, movementKey, recordedSets } from './trainingMetrics';
import { ExerciseCatalogDialog } from './ExerciseCatalogDialog';
import { QuickWorkoutLog } from './WorkoutProgram';
import { MealEntryDialog } from './Nutrition';
import { DialogClose, DismissibleDialog, Icon } from './ui';
import { WeightEntryDialog } from './WeightEntryDialog';
import './quickInteractions.css';

type Log = 'catalog' | 'workout' | 'meal' | 'weight';
const normalize = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

export function QuickActions({ store, date, draftScope, destinations, onNavigate, onMovement, onStart, hasActiveSession }: {
  store: FitnessStore; date: string; draftScope: string; destinations: readonly Destination[];
  onNavigate: (view: ViewState) => void; onMovement: (key: string) => void; onStart: () => void; hasActiveSession: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [log, setLog] = useState<Log>();
  const ready = store.status === 'ready';
  const canStart = hasActiveSession || (accountPlan(store.account.workoutPlan)[weekOrder(store.data,date)[planDayIndex(date)]]?.exercises.length ?? 0) > 0;
  const actions = [
    { name: hasActiveSession ? 'Antrenmana devam et' : 'Antrenmana başla', icon: 'play', disabled: !canStart, run: onStart },
    { name: 'Hızlı hareket ekle', icon: 'plus', disabled: !ready, run: () => { setQuery(''); setLog('catalog'); } },
    { name: 'Hızlı set kaydı', icon: 'dumbbell', disabled: !ready, run: () => setLog('workout') },
    { name: 'Öğün / besin ekle', icon: 'food', disabled: !ready, run: () => setLog('meal') },
    { name: 'Kilo kaydet', icon: 'weight', disabled: !ready, run: () => setLog('weight') },
  ] as const;
  const q = normalize(query.trim());
  const matching = actions.filter(a => normalize(a.name).includes(q));
  const pages = q ? destinations.filter(([, , name, description]) => normalize(name+' '+(description ?? '')).includes(q)) : [];
  const movementMap = new Map<string, { name: string; group: string }>();
  if (q) for (const { lift } of liftSessions(store.data.days, date)) {
    if (recordedSets(lift).length && normalize(lift.name+' '+lift.group).includes(q)) movementMap.set(movementKey(lift), lift);
  }
  const movements = [...movementMap].slice(0, 30);
  const open = () => { setQuery(''); if (!dialog.current?.open) dialog.current?.showModal(); searchInput.current?.focus(); };
  const run = (fn: () => void) => { dialog.current?.close(); fn(); };
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); open(); }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return <>
    <button type="button" className="round ryven-quick-trigger" aria-label="Hızlı işlem merkezi" title="Hızlı işlemler (Ctrl+K)" aria-haspopup="dialog"
      onClick={event => { event.currentTarget.focus({ preventScroll: true }); open(); }}><Icon name="search" size={21}/></button>
    <DismissibleDialog ref={dialog} className="dialog ryven-quick-dialog" aria-label="Hızlı işlem merkezi">
      <div className="row between"><h2>Hızlı işlemler</h2><DialogClose onClick={() => dialog.current?.close()} /></div>
      <label className="ryven-quick-search"><Icon name="search" size={20}/><input ref={searchInput} type="search" aria-label="İşlem, sayfa veya hareket ara" placeholder="İşlem, sayfa veya hareket ara" value={query} onChange={e => setQuery(e.target.value)}/></label>
      {matching.length > 0 && <div className="ryven-quick-results"><small>İşlemler</small>{matching.map(a => <button key={a.name} type="button" disabled={a.disabled} onClick={() => run(a.run)}><Icon name={a.icon} size={21}/><span>{a.name}</span><Icon name="chevron" size={16}/></button>)}</div>}
      {pages.length > 0 && <div className="ryven-quick-results"><small>Sayfalar</small>{pages.map(([id, icon, name]) => <button key={id} type="button" onClick={() => run(() => onNavigate(id))}><Icon name={icon} size={21}/><span>{name}</span><Icon name="chevron" size={16}/></button>)}</div>}
      {movements.length > 0 && <div className="ryven-quick-results"><small>Kayıtlı hareketler · gelişim</small>{movements.map(([key, item]) => <button key={key} type="button" disabled={!ready} onClick={() => run(() => onMovement(key))}><Icon name="dumbbell" size={21}/><span>{item.name}<small>{item.group}</small></span><Icon name="chevron" size={16}/></button>)}</div>}
      {q && <button type="button" className="secondary" onClick={() => run(() => setLog('catalog'))}><Icon name="search" /> Egzersizlerde “{query.trim()}” ara</button>}
    </DismissibleDialog>
    {log === 'catalog' && <ExerciseCatalogDialog store={store} selected={weekOrder(store.data,date)[planDayIndex(date)]} initialQuery={query} onClose={() => setLog(undefined)} />}
    {log === 'workout' && <QuickWorkoutLog store={store} date={date} draftScope={draftScope} onClose={() => setLog(undefined)}/>}
    {log === 'meal' && <MealEntryDialog store={store} date={date} quick onClose={() => setLog(undefined)}/>}
    {log === 'weight' && <WeightEntryDialog store={store} date={date} onClose={() => setLog(undefined)} />}
  </>;
}
