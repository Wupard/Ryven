import React, { useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronRight, Copy, Repeat2, Trash2, CalendarRange, type LucideIcon } from 'lucide-react';
import { DialogClose, DismissibleDialog, Feedback } from './ui';
import type { ActiveExercise } from './activeWorkout';
import type { FitnessStore } from './data';
import type { PlannedExercise } from './workoutPlan';
import { changeMovement, type MovementScope } from './weekMovements';
import { ExerciseCatalogDialog } from './ExerciseCatalogDialog';
import { MuscleIcon } from './MuscleIcon';
import { exerciseFocus } from './exerciseFocus';
import './movementActions.css';

function Sheet({exercise, title, close, children, busy}: {exercise:PlannedExercise; title:string;
  close:()=>void; children:React.ReactNode; busy?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{ref.current?.showModal();},[]);
  const name = 'name' in exercise && typeof exercise.name==='string' ? exercise.name : exercise.options[0];
  return <DismissibleDialog ref={ref} className="dialog movement-sheet" aria-label={title}
    onCancel={e=>{if(busy)e.preventDefault();}} onDismiss={close} onClose={close}>
    <header>
      <span className="catalog-muscle"><MuscleIcon muscle={exerciseFocus(exercise.group,name)}/></span>
      <div><small>{title}</small><h2>{name}</h2></div>
      {!busy && <DialogClose onClick={close}/>}
    </header>
    <div className="movement-options">{children}</div>
  </DismissibleDialog>;
}

function Action({icon:Icon,title,hint,run,danger,disabled}: {icon:LucideIcon;title:string;hint:string;
  run:()=>void;danger?:boolean;disabled?:boolean}) {
  return <button type="button" className="movement-option" data-danger={danger} onClick={run} disabled={disabled}>
    <span><Icon size={21}/></span><span><strong>{title}</strong><small>{hint}</small></span><ChevronRight size={18}/>
  </button>;
}

export function MovementActions({ exercise, close, replace, edit }: { exercise: ActiveExercise; close: () => void;
  replace: () => void; edit: (action: 'delete' | 'duplicate') => void }) {
  const [confirm,setConfirm]=useState<'replace'|'delete'>();
  const logged=exercise.rows.filter(row=>row.done).length;
  return <Sheet exercise={exercise} title="Yalnızca bu seans" close={close}>
    {confirm ? <><p>Bu hareketin bu seanstaki {logged} kayıtlı seti kaldırılacak.</p>
      <button className="primary" onClick={()=>confirm==='replace'?replace():edit('delete')}>{confirm==='replace'?'Yeni hareket seç':'Hareketi sil'}</button>
      <button className="secondary" onClick={()=>setConfirm(undefined)}>Vazgeç</button></> : <>
      <Action icon={Repeat2} title="Değiştir" hint="Hareket merkezinden seç" run={()=>logged?setConfirm('replace'):replace()}/>
      <Action icon={Copy} title="Çoğalt" hint="Yeni bir kopya ekle" run={()=>edit('duplicate')}/>
      <Action icon={Trash2} title="Sil" hint="Bu seanstan kaldır" danger run={()=>logged?setConfirm('delete'):edit('delete')}/></>}
  </Sheet>;
}

export type PlanTarget = { exercise:PlannedExercise; day:number; key:string; date:string };
export function PlanActions({target,store,close}:{target:PlanTarget;store:FitnessStore;close:()=>void}) {
  const [step,setStep]=useState<'menu'|'catalog'|'scope'>('menu');
  const [choice,setChoice]=useState<{exercise:PlannedExercise;manual:boolean}>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const sending=useRef(false);
  const {exercise,day,key,date}=target;
  async function save(scope:MovementScope) {
    if(sending.current) return;
    sending.current=true; setBusy(true); setError('');
    let reason='';
    try {
      const ok=await store.updateAccount(previous=>{
        try { return changeMovement(previous,date,day,key,exercise,choice?.exercise ?? null,scope,choice?.manual); }
        catch(e) { reason=(e as Error).message; throw e; }
      });
      if(ok) close();
      else setError(reason || 'Kaydedilemedi. Bağlantını kontrol edip tekrar dene.');
    } finally { sending.current=false; setBusy(false); }
  }
  if(step==='catalog') return <ExerciseCatalogDialog store={store} selected={day} planOnly
    onClose={close} onReplacePlan={(exercise,manual)=>{setChoice({exercise,manual});setStep('scope');}}/>;
  const remove=!choice;
  return <Sheet exercise={exercise} title={step==='menu'?'Program hareketi':remove?'Hareketi sil':'Hareketi değiştir'}
    close={()=>{if(!sending.current)close();}} busy={busy}>
    {step==='menu' ? <>
      <Action icon={Repeat2} title="Değiştir" hint="Hareket merkezinden seç" run={()=>setStep('catalog')}/>
      <Action icon={Trash2} title="Sil" hint="Programdan kaldır" danger run={()=>setStep('scope')}/>
    </> : <>
      {choice && <div className="movement-choice"><Repeat2 size={18}/><div><strong>{choice.exercise.options[0]}</strong>
        <small>{choice.exercise.sets} × {choice.exercise.target} {choice.exercise.timedOption?'sn':'tekrar'}
          {choice.exercise.startingKg!=null && ' · '+choice.exercise.startingKg+' kg'}</small></div></div>}
      <p>{remove?'Ne kadar süreyle kaldırılsın?':'Bu değişiklik ne kadar geçerli olsun?'}</p>
      <Action icon={CalendarDays} title="Sadece bu hafta" hint="Pazartesi asıl plana dön" disabled={busy} run={()=>save('week')}/>
      <Action icon={CalendarRange} title="Kalıcı" hint={remove?'Haftalık programdan sil':'Her hafta bu hareketi kullan'} danger={remove} disabled={busy} run={()=>save('permanent')}/>
      <Feedback message={error}/>
      <button type="button" disabled={busy} className="secondary" onClick={()=>{setError('');setStep(choice?'catalog':'menu');}}>
        {busy?'Kaydediliyor…':'Geri dön'}</button>
    </>}
  </Sheet>;
}
