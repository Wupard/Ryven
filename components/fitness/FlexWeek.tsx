import { weekPlan } from './weekMovements';
import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { FitnessData, FitnessStore } from './data';
import { accountPlan, planDayIndex } from './workoutPlan';
import { shiftDate } from './trainingMetrics';
import { FormDialog, Feedback } from './ui';

const natural = [0,1,2,3,4,5,6];
const names = ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
export function weekOrder(data: FitnessData, date: string) {
  const monday = shiftDate(date,-planDayIndex(date));
  const order = data.weekOrders?.[monday];
  return order?.length === 7 && natural.every(i => order.includes(i)) ? order : natural;
}
export function FlexWeek({store,date,index,activeDate}: {store:FitnessStore;date:string;index:number;activeDate?:string}) {
  const [open,setOpen]=useState(false);
  const [target,setTarget]=useState<number>();
  const [reset,setReset]=useState(false);
  const [error,setError]=useState('');
  const trigger = <button type="button" className="week-trigger" aria-label="Bu haftanın planını düzenle"
    onClick={()=>{setTarget(undefined);setReset(false);setError('');setOpen(true)}}><CalendarDays size={19}/></button>;
  if (!open) return trigger;
  const order=weekOrder(store.data,date);
  const plan=weekPlan(accountPlan(store.account.workoutPlan), store.data, date);
  const monday=shiftDate(date,-planDayIndex(date));
  const locked=(data:FitnessData,i:number)=>{
    const key=shiftDate(monday,i), day=data.days?.[key];
    return key<date || key===activeDate || !!day?.workouts?.length || !!day?.workout?.active || !!day?.workout?.completed;
  };
  const proposed=order.slice();
  if(reset) proposed.splice(0,7,...natural);
  else if(target!==undefined) [proposed[index],proposed[target]]=[proposed[target],proposed[index]];
  const changed=natural.filter(i=>order[i]!==proposed[i]);
  return <>{trigger}
    <FormDialog open title="Bu haftanın planı" submitLabel={reset?'Normal plana dön':target!==undefined && plan[order[target]].exercises.length?'Günleri değiştir':'Bu haftaya taşı'}
      onClose={()=>setOpen(false)} saving={store.saving} submitDisabled={store.status!=='ready'||!changed.length||changed.some(i=>locked(store.data,i))}
      onSave={()=>store.write(data=>{
        if(weekOrder(data,date).some((v,i)=>v!==order[i])||changed.some(i=>locked(data,i)))throw new Error('Plan değişti');
        return {...data,weekOrders:{...data.weekOrders,[monday]:proposed}};
      }).then(ok=>{if(!ok)setError('Plan kaydedilemedi. Günleri tekrar kontrol et.');return ok})}>
      <p>{names[index]} · {plan[order[index]].name}</p>
      <div className="week-options">{natural.map(i=><button type="button" key={i} disabled={i===index||locked(store.data,i)||locked(store.data,index)}
        aria-pressed={!reset && target===i} onClick={()=>{setTarget(i);setReset(false)}}>{names[i]} <b>{Number(shiftDate(monday,i).slice(-2))}</b></button>)}</div>
      {changed.map(i=><p key={i}>{names[i]} → {plan[proposed[i]].exercises.length?plan[proposed[i]].name:'Dinlenme'}</p>)}
      {order.some((v,i)=>v!==i)&&<button type="button" className="secondary" onClick={()=>setReset(true)}>Bu haftanın normal planına dön</button>}
      <small>Geçmiş ve başlamış günler korunur. Değişiklik yalnızca bu hafta geçerlidir.</small><Feedback message={error||store.error}/>
    </FormDialog></>;
}
