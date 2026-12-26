import React, { useLayoutEffect, useRef, useState } from 'react';
import { Copy, Repeat2, Trash2 } from 'lucide-react';
import { DialogClose, DismissibleDialog } from './ui';
import type { ActiveExercise } from './activeWorkout';

export function MovementActions({ exercise, close, replace, edit }: { exercise: ActiveExercise; close: () => void;
  replace: () => void; edit: (action: 'delete' | 'duplicate') => void }) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [confirm,setConfirm]=useState<'replace'|'delete'>();
  const logged=exercise.rows.filter(row=>row.done).length;
  useLayoutEffect(()=>{dialog.current?.showModal();},[]);
  return <DismissibleDialog ref={dialog} className="dialog stack" aria-label="Seans hareketi" onClose={close}>
    <div className="row between"><h2>{exercise.name}</h2><DialogClose onClick={close}/></div>
    {confirm ? <><p>Bu hareketin bu seanstaki {logged} kayıtlı seti kaldırılacak.</p>
      <button className="primary" onClick={()=>confirm==='replace'?replace():edit('delete')}>{confirm==='replace'?'Yeni hareket seç':'Hareketi sil'}</button>
      <button className="secondary" onClick={()=>setConfirm(undefined)}>Vazgeç</button></> : <>
      <small>Yalnızca bu seans</small>
      <button className="secondary" onClick={()=>logged?setConfirm('replace'):replace()}><Repeat2/> Değiştir</button>
      <button className="secondary" onClick={()=>edit('duplicate')}><Copy/> Çoğalt</button>
      <button className="secondary" onClick={()=>logged?setConfirm('delete'):edit('delete')}><Trash2/> Sil</button></>}
  </DismissibleDialog>;
}
