import { ArrowDown, ArrowUp, ChevronDown, Flame } from 'lucide-react';
import React, { useEffect, useId, useState } from 'react';
import type { FitnessStore, WorkoutEntry } from './data';
import { matchesMuscleGroup, muscleVolume, warmupSets, weightTargetReps, workoutReport, type WeightAdvice } from './intelligence';
import { HistoryDialog } from './HistoryDialog';
import { validWorkingSets } from './intelligence';
import { metric, recordedLifts } from './trainingMetrics';
import { heat, BodyMap, sideForMuscleGroup, type BodySide } from './BodyMap';
import { Icon } from './ui';
import './intelligence.css';

export function WeightSuggestion({ advice, remaining, disabled, onApply }: {
  advice?: WeightAdvice; remaining: boolean; disabled: boolean; onApply: (kg: string) => void;
}) {
  const [decision, setDecision] = useState<'accepted' | 'rejected'>();
  if (disabled || !advice) return null;
  const label = remaining ? 'Kalan setler' : 'İlk set';
  const DirectionIcon = advice.direction === 'decrease' ? ArrowDown : ArrowUp;
  const kg = advice.kg;
  return <aside className="program-weight-suggestion" aria-label={`${label} için ağırlık önerisi`}>
    <span className="weight-suggestion-icon"><DirectionIcon size={20} aria-hidden="true" /></span>
    <div className="weight-suggestion-copy">
      <small>{label} · Ağırlık önerisi</small>
      <strong>{advice.direction === 'decrease' ? 'Ağırlığı düşür' : 'Ağırlığı artır'}</strong>
      <p>Son set {metric(advice.previousKg)} kg × {advice.previousReps} tekrar</p>
      <p>{kg === undefined ? `Hedef ${weightTargetReps} tekrar` : `Öneri ${metric(kg)} kg × ${weightTargetReps} tekrar`}</p>
    </div>
    <div className="weight-suggestion-actions">
      {decision === 'accepted' ? <span role="status"><Icon name="check" size={16} /> Ağırlık aktarıldı</span>
        : decision === 'rejected' ? <button type="button" className="secondary" onClick={() => setDecision(undefined)}>Öneriyi göster</button>
        : <>{kg !== undefined && <button type="button" className="primary" onClick={() => {
          onApply(String(kg));
          setDecision('accepted');
        }}>Onayla</button>}
          <button type="button" className="secondary" onClick={() => setDecision('rejected')}>Reddet</button></>}
    </div>
  </aside>;
}

export function WarmupPanel({ name, previousKg, enteredKg, step }: {
  name: string; previousKg?: number; enteredKg: number; step?: number;
}) {
  const weight = previousKg && previousKg > 0 ? previousKg : enteredKg;
  const [done, setDone] = useState<string[]>([]);
  const sets = warmupSets(weight, name, step);
  if (!sets.length) return null;
  const completed = sets.filter(({ kg, reps }) => done.includes(`${kg}:${reps}`)).length;
  return <details className="intel-panel intel-warmup">
    <summary>
      <span className="intel-warmup-icon"><Flame size={20} aria-hidden="true" /></span>
      <span className="intel-warmup-title">
        <strong>Otomatik ısınma</strong>
        <small>{previousKg && previousKg > 0 ? 'Son set' : 'İlk set'} · {metric(weight)} kg</small>
      </span>
      <span className="warm-count" aria-label={completed + ' / ' + sets.length + ' set tamamlandı'}>{completed} / {sets.length}</span>
      <ChevronDown className="intel-warmup-chevron" size={18} aria-hidden="true" />
    </summary>
    <div className="intel-warmup-body">
      <div className="warm-progress" aria-hidden="true">
        {sets.map(({kg,reps}) => <span key={kg} data-done={done.includes(`${kg}:${reps}`)} />)}
      </div>
      {sets.map(({ kg, reps }, index) => {
        const key = `${kg}:${reps}`;
        return <label className="intel-warm" key={key}>
          <span>{index + 1}. set</span>
          <b>{metric(kg)} kg <span>× {reps} tekrar</span></b>
          <input type="checkbox" checked={done.includes(key)} onChange={event => {
            const checked = event.target.checked;
            setDone(previous => checked ? [...previous, key] : previous.filter(item => item !== key));
          }} />
        </label>;
      })}
      <p>Isınma setleri istatistiklere dahil edilmez.</p>
    </div>
  </details>;
}

export const muscleGroups = ['Göğüs', 'Sırt', 'Omuz', 'Arka omuz', 'Biceps', 'Triceps', 'Bilek', 'Karın', 'Ön bacak', 'Arka bacak', 'Kalça', 'Kalf'];

export function MusclePanel({ store, date, period = 7, selection }: {
  store: FitnessStore; date: string; period?: number;
  selection?: { group: string; onChange: (group: string) => void };
}) {
  const titleId = useId();
  const rows = muscleVolume(store.data.days, date, store.account.workoutPlan, period);
  const [localGroup, setLocalGroup] = useState('');
  const [side, setSide] = useState<BodySide>('front');
  const selected = selection?.group ?? localGroup;
  const setSelected = selection?.onChange ?? setLocalGroup;
  useEffect(() => { setSide(current => sideForMuscleGroup(current, selected)); }, [selected]);
  const visibleRows = selected ? rows.filter(row => matchesMuscleGroup(row.group, selected)) : rows;
  const selectGroup = (group: string) => setSelected(selected === group ? '' : group);

  return <section className="intel-panel intel-muscle-panel" aria-labelledby={titleId}>
    <div className="intel-muscle-heading">
      <span className="intel-muscle-icon"><Icon name="chart" size={22} /></span>
      <div>
        <h2 id={titleId}>Kas grubu analizi</h2>
        <p>{selection ? 'Bu hafta' : 'Son 7 gün'} · Kaydedilen / planlanan set</p>
      </div>
    </div>
    <BodyMap side={side} onSideChange={setSide} rows={rows} selected={selected} onSelect={selectGroup} />
    <div className="load-key">
      <strong>{selection ? 'Bu hafta' : 'Son '+period+' gün'} · Tahmini kas yükü</strong>
      <div>{heat.map(([name,color],i)=><span key={name}><i style={{background:color}}/>{name} ({['0','1–3','4–6','7–9','10–12','13+'][i]} set)</span>)}</div>
      <small>Kas çalışma yoğunluğu, kaydedilen antrenman setleri ve hareketlerin hedeflediği kas gruplarına göre tahmini olarak hesaplanır.</small>
    </div>
    <div className="intel-chips" role="group" aria-label="Kas grubuna göre filtrele">
      <button type="button" aria-pressed={!selected} onClick={() => setSelected('')}>Tümü</button>
      {muscleGroups.map(group => {
        const done = rows.filter(row => matchesMuscleGroup(row.group, group)).reduce((sum, row) => sum + row.done, 0);
        return <button type="button" key={group} aria-pressed={selected === group} onClick={() => selectGroup(group)}>
          {group}<span>{done}</span>
        </button>;
      })}
    </div>
    <details className="muscle-details">
      <summary>
        <span>Set ayrıntıları</span>
        <Icon name="chevron" size={20} />
      </summary>
      <div className="muscle-detail-content">
        {visibleRows.length > 0 ? <ul className="intel-volume-list" aria-label="Kas gruplarına göre haftalık setler">
          {visibleRows.map(({ group, done, planned }) => {
            const complete = planned > 0 && done >= planned;
            return <li className="intel-volume" key={group} data-complete={complete}>
              <button type="button" aria-pressed={selected === group} onClick={() => selectGroup(group)}>{group}</button>
              <span className="intel-volume-count">
                {complete && <Icon name="check" size={16} />}
                <b>{done}</b>{planned > 0 ? ` / ${planned} set` : ' set · Plan yok'}
              </span>
              {planned > 0 && <progress max={planned} value={Math.min(done, planned)} aria-label={group}
                aria-valuetext={`${done} / ${planned} set${complete ? ' · Hedef tamamlandı' : ''}`} />}
            </li>;
          })}
        </ul> : <p className="intel-volume-empty" role="status">{selected ? `${selected} için set kaydı veya haftalık plan yok.` : 'Bu hafta için set kaydı veya plan yok.'}</p>}
        <p className="intel-muscle-note">Kayıtlı ana kas grubu sayılır; bileşik hareketlerin ikincil kasları ve bölünmüş gruplar kesin olarak ölçülemez. Sıfır set, otomatik olarak eksiklik anlamına gelmez.</p>
      </div>
    </details>
  </section>;
}
export function ReportPanel({workout,store,date,onClose}:{workout:WorkoutEntry;store:FitnessStore;date:string;onClose?:()=>void}) {
  const r=workoutReport(workout,store.data.days,date);
  const [details,setDetails]=useState(false);
  const groups=new Map<string,number>();
  for(const lift of recordedLifts(workout)){
    const sets=validWorkingSets(lift).length;
    if(sets) groups.set(lift.group,(groups.get(lift.group)??0)+sets);
  }
  if(onClose) return <section className="intel-panel session-receipt" aria-label="Antrenman bitiş raporu">
    <small>Seans tamamlandı</small><h2>{workout.name}</h2>
    <div className="intel-metrics"><div><small>Hareket</small><b>{r.exercises}</b></div>
      <div><small>Set</small><b>{r.sets}</b></div><div><small>Süre</small><b>{r.minutes===undefined?'—':r.minutes+' dk'}</b></div></div>
    <ul className="receipt-groups">{[...groups].map(([group,sets])=><li key={group}><span>{group}</span><b>{sets} set</b></li>)}</ul>
    <button className="primary" onClick={()=>setDetails(true)}>Seans ayrıntıları</button>
    <button className="secondary" onClick={onClose}>Geçmişe dön</button>
    {details && <HistoryDialog record={{source:'workouts',id:workout.id,title:workout.name,date,original:workout}}
      store={store} date={date} onClose={()=>{setDetails(false);onClose();}}/>}
  </section>;
  return <section className="intel-panel" aria-label="Antrenman bitiş raporu"><h2>{onClose?'Antrenman kaydedildi!':'Seans raporu'}</h2><p>{workout.name}</p><div className="intel-metrics"><div><small>Hareket</small><b>{r.exercises}</b></div><div><small>Çalışma seti</small><b>{r.sets}</b></div><div><small>Tekrar</small><b>{r.reps}</b></div><div><small>Hacim</small><b>{metric(r.volume)} kg</b></div><div><small>Süre</small><b>{r.minutes===undefined?'—':r.minutes+' dk'}</b></div><div><small>1RM rekoru</small><b>{r.records.length}</b></div></div>{r.records.length>0&&<p>Yeni tahmini 1RM rekorları: {r.records.join(', ')}</p>}<p className="muted">Hacim yalnızca ağırlığı kayıtlı tekrarlı setlerden hesaplanır; ilk kayıt rekor olarak sayılmaz.</p>{onClose&&<button type="button" className="secondary" onClick={onClose}>Geçmişe dön</button>}</section>;
}
