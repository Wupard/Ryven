import React, { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, CloudSun, Dumbbell, Moon, MoonStar, Sun, Sunrise, Sunset, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { FitnessStore } from './data';
import { dateLabel } from './progressSeries';
import { greeting, strengthOverview, routineTime } from './insights';
import { isWorkoutComplete, recordedWorkouts, setLabel, shiftDate, signedPercent } from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { validWorkingSets } from './intelligence';
import { MuscleIcon } from './MuscleIcon';
import { DialogClose, DismissibleDialog, Icon } from './ui';
import './refresh.css';

type Props = {store: FitnessStore; date:string};
export function Welcome({date,name,store,customize}:{name:string;customize:()=>void} & Props) {
  const hour = new Date().getHours();
  const night = hour >= 1 && hour < 8;
  const Symbol = night ? MoonStar : hour < 1 || hour >= 21 ? Moon : hour < 12 ? Sunrise : hour < 14 ? Sun : hour < 18 ? CloudSun : Sunset;
  const plan = accountPlan(store.account.workoutPlan);
  const [selected, select] = useState(date);
  const dialog = useRef<HTMLDialogElement>(null);
  const day = store.data.days?.[selected];
  const sessions = recordedWorkouts(day);
  const program = plan[planDayIndex(selected)];
  const formatted = new Date(date+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'});
  return <header className="home-greeting" data-sky={routineTime(hour)}>
    <div className="rv-welcome">
      <span className="rv-orbit"><Symbol size={28}/></span>
      <div><time dateTime={date}><CalendarDays size={14}/>{formatted}</time>
        <h2>{greeting(hour)}{!night && name && name!=='Ryven' ? ', '+name : ''}!</h2></div>
      <button type="button" className="home-customize" aria-haspopup="dialog" aria-label="Ana sayfayı düzenle"
        disabled={store.status!=='ready'} onClick={customize}><Icon name="edit" size={18}/></button>
    </div>
    <ol className="home-week" aria-label="Bu haftanın antrenmanları">
      {['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((label,i)=>{
        const key=shiftDate(date,i-planDayIndex(date));
        const item=store.data.days?.[key];
        const done=key<=date && (isWorkoutComplete(item,plan[i]) || recordedWorkouts(item).some(w=>
          !w.inProgress && w.completed!==false && w.lifts?.some(l=>validWorkingSets(l).length)));
        const live=recordedWorkouts(item).some(w=>w.inProgress);
        const planned=!!plan[i].exercises.length;
        const state=done?'Tamamlandı':live?'Sürüyor':planned?'Planlandı':'Dinlenme';
        return <li key={key}><button type="button" data-done={done} aria-current={key===date?'date':undefined}
          aria-label={dateLabel(key)+', '+state} onClick={()=>{select(key);dialog.current?.showModal();}}>
          {label}<b>{Number(key.slice(-2))}</b>
          {done?<span className="rv-earned"><Dumbbell size={13}/><Check size={12} strokeWidth={3}/></span>
            :live?<span className="rv-live"/>:<span data-planned={planned}/>}
        </button></li>;
      })}
    </ol>
    <DismissibleDialog className="dialog rv-day" ref={dialog} aria-label="Gün özeti">
      <div className="row between"><h2>{dateLabel(selected)}</h2><DialogClose onClick={()=>dialog.current?.close()}/></div>
      {sessions.map(w=>{
        const lifts=(w.lifts??[]).filter(l=>validWorkingSets(l).length);
        return <article key={w.id}><b>{w.name} · {w.inProgress?'Sürüyor':'Kaydedildi'}</b>
          <p>{lifts.length} hareket · {lifts.reduce((n,l)=>n+validWorkingSets(l).length,0)} set{w.minutes?' · '+w.minutes+' dk':''}</p>
          {lifts.map((lift,i)=><p key={i}>{lift.name} · {validWorkingSets(lift).length} set</p>)}</article>;
      })}
      {!sessions.length && <p>{day?.workout?.completed?'Antrenman tamamlandı':program.exercises.length?'Plan · '+program.name+' · '+program.exercises.length+' hareket':'Dinlenme günü'}</p>}
    </DismissibleDialog>
  </header>;
}

function Spark({values}:{values:number[]}) {
  const low=Math.min(...values), range=Math.max(...values)-low;
  const points=values.map((v,i)=>[2+i*76/(values.length-1),range?22-20*(v-low)/range:12]);
  return <svg width="80" height="24" viewBox="0 0 80 24" aria-hidden="true">
    <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" points={points.map(p=>p.join(',')).join(' ')}/>
    <circle cx="78" cy={points.at(-1)![1]} r="2" fill="currentColor"/>
  </svg>;
}

export function StrengthPanel({date,store,open}:{open:(key:string)=>void} & Props) {
  const {rows,pending,mean}=useMemo(()=>strengthOverview(store.data.days??{}, date),[date,store.data.days]);
  const [expanded,toggle]=useState(false);
  const gains=rows.filter(r=>r.change>0).length;
  const losses=rows.filter(r=>r.change<0).length;
  return <article className="card rv-strength">
    <div className="row between"><h2>Güç gelişimi</h2><small>Son 30 gün</small></div>
    {mean!==undefined && <div className="rv-mean"><strong>{signedPercent(mean)}</strong>
      <span>{gains} artış · {rows.length-gains-losses} sabit · {losses} düşüş</span></div>}
    {rows.slice(0,expanded?undefined:3).map(row=>{
      const Trend=row.change>0?TrendingUp:row.change<0?TrendingDown:Minus;
      return <button key={row.key} type="button" className="rv-lift" onClick={()=>open(row.key)}>
        <span className="rv-lift-head"><MuscleIcon muscle={row.group}/><b>{row.name}</b>
          <span data-trend={Math.sign(row.change)}><Trend size={15}/>{signedPercent(row.change)}</span></span>
        <span className="rv-compare">{[row.start,row.end].map((point,i)=><span key={i}>
          <small>{dateLabel(point.date,true)}</small><b>{setLabel(point.set)}</b>
        </span>)}</span>
        <span className="rv-method">{row.label}<Spark values={row.values}/></span>
      </button>;
    })}
    {rows.length>3 && <button className="secondary" type="button" aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
      {expanded?'Daha az göster':'Tüm hareketleri göster ('+rows.length+')'} <ChevronDown size={16}/></button>}
    {pending.length>0 && <details><summary>{pending.length} hareket için bir karşılaştırma bekleniyor</summary>
      <p>{pending.join(', ')} için aynı ağırlıkta veya tekrar sayısında iki seans gerekiyor.</p></details>}
    {!rows.length && !pending.length && <p>İlk iki antrenmanından sonra hareketlerindeki değişimi burada görebilirsin.</p>}
    <details><summary>Nasıl hesaplanıyor?</summary>Son 30 gündeki ilk ve son tamamlanmış seans karşılaştırılır. Uygun hareketlerde 1–10 tekrardan tahmini maksimum ağırlık, diğerlerinde aynı tekrarda ağırlık veya aynı ağırlıkta tekrar kullanılır. Genel değişim bu yüzdelerin ortalamasıdır.</details>
  </article>;
}
