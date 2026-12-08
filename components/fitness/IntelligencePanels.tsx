import React, { useId, useState } from 'react';
import type { FitnessStore, WorkoutEntry } from './data';
import { goalTrend, muscleVolume, warmupSets, workoutReport, type TargetSettings, type WeightAdvice } from './intelligence';
import { liftSessions, recordedSets, metric } from './trainingMetrics';
import { BodyMap, sideForMuscleGroup, type BodySide } from './BodyMap';
import { Icon } from './ui';
import './intelligence.css';

export function WeightSuggestion({ advice, disabled, onApply }: {
  advice?: WeightAdvice; disabled: boolean; onApply: (kg: string) => void;
}) {
  if (!advice) return <p className="muted">Ağırlık ve tekrar önerisi için bu harekette en az 14 güne yayılan güncel set kayıtları gerekiyor.</p>;
  return <button type="button" className="program-weight-suggestion" disabled={disabled}
    onClick={() => onApply(String(advice.kg))}>
    <strong>Öneri · {metric(advice.kg)} kg × {advice.reps} tekrar</strong>
    <small>{advice.reason}</small>
    {!disabled && <span>Ağırlığı setlere aktar</span>}
  </button>;
}

export function WarmupPanel({weight,step}:{weight:number;step:number}) {
  const [done,setDone]=useState<string[]>([]);
  const sets=warmupSets(weight,step);
  if(!sets.length)return null;
  return <details className="intel-panel"><summary>Otomatik ısınma · {sets.length} set</summary><p className="muted">Çalışma ağırlığına göre öneri. Ekipman ve hareketine göre ayarla; istatistiklere dahil edilmez.</p>
    {sets.map((s,i)=>{const key=weight+':'+i;return <label className="intel-warm" key={key}><input type="checkbox" checked={done.includes(key)} onChange={e=>setDone(v=>e.target.checked?[...v,key]:v.filter(k=>k!==key))}/><span>{i+1}. set</span><b>{metric(s.kg)} kg × {s.reps}</b></label>})}
  </details>;
}
const muscleGroups = ['Göğüs', 'Sırt', 'Omuz', 'Arka omuz', 'Biceps', 'Triceps', 'Bilek', 'Karın', 'Ön bacak', 'Arka bacak', 'Kalça', 'Kalf'];

export function MusclePanel({ store, date }: { store: FitnessStore; date: string }) {
  const titleId = useId();
  const rows = muscleVolume(store.data.days, date, store.account.workoutPlan);
  const [selected, setSelected] = useState('');
  const [side, setSide] = useState<BodySide>('front');
  const matchesGroup = (label: string, group: string) => label === group || label.split(' / ').includes(group);
  const visibleRows = selected ? rows.filter(row => matchesGroup(row.group, selected)) : rows;
  const selectListGroup = (group: string) => {
    const next = selected === group ? '' : group;
    setSelected(next);
    setSide(current => sideForMuscleGroup(current, next));
  };

  return <section className="intel-panel intel-muscle-panel" aria-labelledby={titleId}>
    <div className="intel-muscle-heading">
      <span className="intel-muscle-icon"><Icon name="chart" size={22} /></span>
      <div>
        <h2 id={titleId}>Kas grubu analizi</h2>
        <p>Son 7 gün · Kaydedilen / planlanan set</p>
      </div>
    </div>
    <BodyMap side={side} onSideChange={setSide} rows={rows} selected={selected}
      onSelect={group => setSelected(current => current === group ? '' : group)} />
    <div className="intel-chips" role="group" aria-label="Kas grubuna göre filtrele">
      <button type="button" aria-pressed={!selected} onClick={() => setSelected('')}>Tümü</button>
      {muscleGroups.map(group => {
        const done = rows.filter(row => matchesGroup(row.group, group)).reduce((sum, row) => sum + row.done, 0);
        return <button type="button" key={group} aria-pressed={selected === group} onClick={() => selectListGroup(group)}>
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
              <button type="button" aria-pressed={selected === group} onClick={() => selectListGroup(group)}>{group}</button>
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
  return <section className="intel-panel" aria-label="Antrenman bitiş raporu"><h2>{onClose?'Antrenman kaydedildi!':'Seans raporu'}</h2><p>{workout.name}</p><div className="intel-metrics"><div><small>Hareket</small><b>{r.exercises}</b></div><div><small>Çalışma seti</small><b>{r.sets}</b></div><div><small>Tekrar</small><b>{r.reps}</b></div><div><small>Hacim</small><b>{metric(r.volume)} kg</b></div><div><small>Süre</small><b>{r.minutes===undefined?'—':r.minutes+' dk'}</b></div><div><small>1RM rekoru</small><b>{r.records.length}</b></div></div>{r.records.length>0&&<p>Yeni tahmini 1RM rekorları: {r.records.join(', ')}</p>}<p className="muted">Hacim yalnızca ağırlığı kayıtlı tekrarlı setlerden hesaplanır; ilk kayıt rekor olarak sayılmaz.</p>{onClose&&<button type="button" className="secondary" onClick={onClose}>Geçmişe dön</button>}</section>;
}
export function GoalPanel({store,date}:{store:FitnessStore;date:string}) {
  const t=store.data.targets??{}, profile=store.account.profile;
  const [editing,setEditing]=useState(false);
  const [message,setMessage]=useState('');
  const entries=[['weight','Kilo','kg',profile?.goalWeight],['fat','Yağ oranı','%',t.fat],['waist','Bel','cm',t.waist]] as const;
  const movements=[...new Set(liftSessions(store.data.days,date).map(s=>s.lift.name))].sort((a,b)=>a.localeCompare(b,'tr'));
  const strength=t.movement&&t.strengthReps?liftSessions(store.data.days,date).filter(s=>s.lift.name===t.movement).flatMap(s=>recordedSets(s.lift)).filter(s=>'reps'in s&&s.reps>=t.strengthReps!&&typeof s.kg==='number').map(s=>s.kg!):[];
  return <section className="intel-panel"><div className="intel-heading"><h2>Hedef merkezi</h2><button type="button" className="secondary" onClick={()=>setEditing(v=>!v)}>{editing?'Kapat':'Düzenle'}</button></div>
    {entries.map(([key,label,unit,target])=>{const r=goalTrend(store.data.days,date,key,target);return <div className="intel-goal" key={key}><span>{label}</span><b>{r.current?metric(r.current.value):'—'} / {target?metric(target):'—'} {unit}</b><small>{r.rate!==undefined?'Haftalık eğilim: '+metric(r.rate)+' '+unit:'Eğilim için en az 14 güne yayılan 4 ölçüm gerekir.'}{r.eta?' · Tahmini: '+r.eta.split('-').reverse().join('.'):''}</small></div>})}
    {t.movement&&<div className="intel-goal"><span>{t.movement} · {t.strengthReps} tekrar</span><b>{strength.length?metric(Math.max(...strength)):'—'} / {t.strengthKg??'—'} kg</b></div>}
    {t.deadline&&<p>Hedef tarihi: {t.deadline.split('-').reverse().join('.')}</p>}
    {editing&&<form className="intel-form" onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);const num=(k:string)=>form.get(k)?Number(form.get(k)):undefined;const next:TargetSettings={};const fat=num('fat'),waist=num('waist'),kg=num('strengthKg'),reps=num('strengthReps'),weight=num('weight');const movement=String(form.get('movement')??'').trim();const deadline=String(form.get('deadline')??'');if(fat!==undefined)next.fat=fat;if(waist!==undefined)next.waist=waist;if(movement&&kg!==undefined&&reps!==undefined){next.movement=movement;next.strengthKg=kg;next.strengthReps=reps;}else if(movement||kg!==undefined||reps!==undefined){setMessage('Güç hedefinin üç alanını da doldur.');return;}if(deadline)next.deadline=deadline;const saved=await store.updateAccount(a=>{const {goalWeight:old,...p}=a.profile??{bio:'',goal:''};return {profile:{...p,...(weight===undefined?{}:{goalWeight:weight})},fitness:{...a.fitness,targets:next}}});setMessage(saved?'Hedefler kaydedildi.':'Hedefler kaydedilemedi.');if(saved)setEditing(false);}}>
      <label>Hedef kilo (kg)<input name="weight" type="number" min="25" max="400" step=".1" defaultValue={profile?.goalWeight}/></label>
      <label>Hedef yağ oranı (%)<input name="fat" type="number" min="3" max="70" step=".1" defaultValue={t.fat}/></label>
      <label>Hedef bel (cm)<input name="waist" type="number" min="30" max="250" step=".1" defaultValue={t.waist}/></label>
      <label>Güç hedefi hareketi<input name="movement" list="intel-movements" maxLength={100} defaultValue={t.movement}/><datalist id="intel-movements">{movements.map(m=><option key={m} value={m}/>)}</datalist></label>
      <label>Ağırlık (kg)<input name="strengthKg" type="number" min=".1" max="1000" step=".1" defaultValue={t.strengthKg}/></label>
      <label>Tekrar<input name="strengthReps" type="number" min="1" max="100" defaultValue={t.strengthReps}/></label>
      <label>Hedef tarihi<input name="deadline" type="date" defaultValue={t.deadline}/></label><button type="submit" className="secondary" disabled={store.saving||store.status!=='ready'}>Hedefleri kaydet</button></form>}
    {message&&<p role="status">{message}</p>}<p className="muted">Tahmin yalnızca ölçüm eğilimidir; güvenli hedef veya tıbbi öneri değildir. Hedefe ulaştığında ya da eğilim ters yöndeyse tarih hesaplanmaz.</p></section>;
}
