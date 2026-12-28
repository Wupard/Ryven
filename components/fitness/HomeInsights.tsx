import { weekOrder } from './FlexWeek';
import { SkyPattern } from './SkyPattern';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { History, ChevronDown, Info, CalendarDays, Check, CloudSun, Dumbbell, Moon, MoonStar, Sun, Sparkle, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { FitnessStore } from './data';
import { dateLabel } from './progressSeries';
import { greeting, strengthHistory, strengthComparison, welcomePeriod } from './insights';
import { bestSet, isWorkoutComplete, recordedWorkouts, setLabel, shiftDate, signedPercent } from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { validWorkingSets } from './intelligence';
import { MuscleIcon } from './MuscleIcon';
import { DialogClose, DismissibleDialog, Icon } from './ui';
import './refresh.css';

type Props = {store: FitnessStore; date:string};
export function Welcome({date,name,store,customize}:{name:string;customize:()=>void} & Props) {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    let timer: number;
    function syncHour() {
      window.clearTimeout(timer);
      const now = new Date();
      setHour(now.getHours());
      const next = new Date(now);
      next.setHours(now.getHours()+1, 0, 0, 0);
      timer = window.setTimeout(syncHour, next.getTime()-now.getTime());
    }
    syncHour();
    document.addEventListener('visibilitychange', syncHour);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncHour);
    };
  }, []);
  const period = welcomePeriod(hour);
  const Symbol = {morning: Sun, noon: CloudSun, afternoon: Sun, evening: MoonStar, night: Moon}[period];
  const plan = accountPlan(store.account.workoutPlan);
  const [selected, select] = useState(date);
  const dialog = useRef<HTMLDialogElement>(null);
  const day = store.data.days?.[selected];
  const sessions = recordedWorkouts(day);
  const program = plan[weekOrder(store.data,selected)[planDayIndex(selected)]];
  const formatted = new Date(date+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long'});
  return <header className="home-greeting">
    <div className="rv-welcome" data-period={period}>
      <SkyPattern evening={period === 'evening' || period === 'night'} />
      <span className="rv-orbit" aria-hidden="true">
        <Symbol size={26} strokeWidth={1.8}/>
        {(period==='night' || period==='evening') && <Sparkle size={11} fill="currentColor"/>}
      </span>
      <div><time dateTime={date}><CalendarDays size={14}/>{formatted}</time>
        <h2>{greeting(hour)}{name && name!=='Ryven' ? ', '+name : ''}!</h2></div>
      <button type="button" className="home-customize" aria-haspopup="dialog" aria-label="Ana sayfayı düzenle"
        disabled={store.status!=='ready'} onClick={customize}><Icon name="edit" size={18}/></button>
    </div>
    <ol className="home-week" aria-label="Bu haftanın antrenmanları">
      {['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].map((label,i)=>{
        const key=shiftDate(date,i-planDayIndex(date));
        const item=store.data.days?.[key];
        const done=key<=date && (isWorkoutComplete(item,plan[weekOrder(store.data,key)[i]]) || recordedWorkouts(item).some(w=>
          !w.inProgress && w.completed!==false && w.lifts?.some(l=>validWorkingSets(l).length)));
        const live=recordedWorkouts(item).some(w=>w.inProgress);
        const planned=!!plan[weekOrder(store.data,key)[i]].exercises.length;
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
  const id = React.useId();
  if (values.length < 2) return null;
  const low = Math.min(...values), range = Math.max(...values) - low;
  const points = values.map((value,i) => ({
    x: 10 + i * 132 / (values.length - 1),
    y: range ? 50 - 40 * (value - low) / range : 30,
  }));
  const line = points.map(({x,y})=>[x,y].join(',')).join(' ');
  const first = points[0], last = points[points.length-1];
  return <svg className="rv-spark" viewBox="0 0 152 62" aria-hidden="true">
    <defs>
      <linearGradient id={id} x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="currentColor" stopOpacity=".32"/>
        <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
      </linearGradient>
    </defs>
    <path d="M10 10H142 M10 30H142 M10 50H142" stroke="currentColor" strokeOpacity=".23" strokeDasharray="3 4"/>
    <polygon points={line+' 142,62 10,62'} fill={`url(#${id})`}/>
    <polyline fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" points={line}/>
    {points.length<=10 && points.slice(1,-1).map(({x,y},i)=><circle key={i} cx={x} cy={y} r="2.6" fill="currentColor"/>)}
    <circle cx={first.x} cy={first.y} r="4.5" fill="var(--card)" stroke="currentColor" strokeWidth="2.5"/>
    <circle cx={last.x} cy={last.y} r="9" fill="currentColor" opacity=".25"/>
    <circle cx={last.x} cy={last.y} r="5.5" fill="currentColor" stroke="var(--card)" strokeWidth="1.5"/>
  </svg>;
}

const strengthNumber = new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1});

export function StrengthPanel({date,store,open,children}:{children:React.ReactNode;open:(key:string)=>void} & Props) {
  const history=useMemo(()=>strengthHistory(store.data.days??{},date),[date,store.data.days]);
  const storageKey='ryven:strength:'+store.userId;
  const [choice,setChoice]=useState(()=>{
    try { return localStorage.getItem(storageKey) ?? ''; } catch { return ''; }
  });
  function choose(id:string) {
    setChoice(id);
    try { localStorage.setItem(storageKey,id); } catch { /* Keep the in-memory selection. */ }
  }
  const [weekly,setWeekly]=useState(false);
  const entries=[...history];
  const [key,item]=entries.find(([id])=>id===choice) ?? entries[0] ?? [];
  if (!item) return <article className="card rv-strength"><h2 className="rv-strength-title"><TrendingUp size={19} aria-hidden="true"/>Güç gelişimi</h2>
    <p>Tekrar içeren ilk antrenmanını tamamladığında hareketlerini burada görebilirsin.</p>{children}</article>;
  const groups=[...new Set(entries.map(([,m])=>m.group))];
  const {first,last,result}=strengthComparison(item,weekly);
  const Trend=!result || result.change===0 ? Minus : result.change>0 ? TrendingUp : TrendingDown;
  return <article className="card rv-strength">
    <h2 className="rv-strength-title"><TrendingUp size={19} aria-hidden="true"/>Güç gelişimi</h2>
    <div className="rv-selectors">
      <label>Kas grubu<select value={item.group} onChange={e=>choose(entries.find(([,m])=>m.group===e.target.value)![0])}>
        {groups.map(group=><option key={group}>{group}</option>)}
      </select></label>
      <label>Hareket<select value={key} onChange={e=>choose(e.target.value)}>
        {entries.filter(([,m])=>m.group===item.group).map(([id,m])=><option key={id} value={id}>{m.name}</option>)}
      </select></label>
    </div>
    <div className="rv-period">
      {['İlk kayıt','Önceki hafta'].map((label,i)=><button key={label} type="button"
        aria-pressed={weekly===Boolean(i)} onClick={()=>setWeekly(Boolean(i))}>{label}</button>)}
    </div>
    <button type="button" className="rv-lift" onClick={()=>open(key)}>
      <span className="rv-lift-head"><MuscleIcon muscle={item.group}/><b>{item.name}</b>
        {result && <span data-trend={Math.sign(result.change)}><Trend size={15}/>{signedPercent(result.change)}</span>}
      </span>
      <span className="rv-compare">
        <span><small>{weekly?'Önceki hafta':'İlk kayıt'}</small>
          {first ? <><small>{dateLabel(first.date)}</small><b>{setLabel(result?.start.set ?? bestSet(first.sets)!)}</b></> : <b>Kayıt yok</b>}</span>
        <span><small>Son kayıt</small><small>{dateLabel(last.date)}</small><b>{setLabel(result?.end.set ?? bestSet(last.sets)!)}</b></span>
      </span>
      <span className="rv-method">
        {result ? <>
          <span className="rv-measure">{result.label}
            <b>{strengthNumber.format(result.start.value)} → {strengthNumber.format(result.end.value)} {result.label==='Aynı ağırlıkta tekrar'?'tekrar':'kg'}</b>
          </span>
          <Spark key={key+weekly} values={result.values}/>
        </> : 'Hareket detayları'}
      </span>
    </button>
    {!result && <p>{!first?'Son kayıttan önceki takvim haftasında bu hareket yapılmamış.':first===last?
      'Değişimi görmek için bu hareketi bir antrenmanda daha kaydet.':'Bu iki kayıtta karşılaştırılabilir set yok.'}</p>}
    <details key={key} className="rv-history">
      <summary><History size={19} aria-hidden="true"/><strong>Set geçmişi</strong>
        <span>{item.samples.length} antrenman</span><ChevronDown size={18} aria-hidden="true"/></summary>
      <div className="rv-sessions">{[...item.samples].reverse().map((sample,i)=><section key={i}>
        <header><time dateTime={sample.date}>{dateLabel(sample.date)}</time>
          <span>{sample.sets.length} set</span></header>
        <ol>{sample.sets.map((set,j)=>{
          const compared=set===result?.start.set || set===result?.end.set;
          return <li key={j} data-compared={compared}><span>{j+1}</span>{setLabel(set)}
            {compared && <Check size={15} aria-label="Karşılaştırılan set"/>}</li>;
        })}</ol>
      </section>)}</div>
    </details>
    <details className="rv-formula">
      <summary><Info size={18} aria-hidden="true"/><strong>Hesaplama notu</strong>
        <ChevronDown size={18} aria-hidden="true"/></summary>
      <div>
        {weekly ? 'Son kayıt, bir önceki takvim haftasının son kaydıyla karşılaştırılır. ' :
          'Son kayıt, ilk kayıtla karşılaştırılır. '}
        {result?.label==='Tahmini 1RM'
          ? 'Her antrenmanda en yüksek tahmini 1RM alınır. Tek tekrarda kaldırdığın ağırlık, 2–10 tekrarda ağırlık × (1 + tekrar / 30) kullanılır.'
          : result?.label==='Aynı tekrarda ağırlık'
          ? 'Aynı tekrar sayısında kaldırdığın en yüksek ağırlıklar karşılaştırılır.'
          : result?.label==='Aynı ağırlıkta tekrar'
          ? 'Aynı ağırlıkla yaptığın en yüksek tekrar sayıları karşılaştırılır.'
          : 'Yüzde için iki antrenmanda da tahmini 1RM hesaplanabilmeli ya da setlerin ağırlığı veya tekrar sayısı eşleşmeli.'}
        {result && <span>Değişim (%) = (son ÷ başlangıç − 1) × 100</span>}
      </div>
    </details>
    {children}
  </article>;
}
