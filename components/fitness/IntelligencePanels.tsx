import { ArrowDown, ArrowUp, ChevronDown, Flame } from 'lucide-react';
import React, { useEffect, useId, useState } from 'react';
import type { FitnessStore, WorkoutEntry } from './data';
import { goalTrend, matchesMuscleGroup, muscleVolume, warmupSets, weightTargetReps, workoutReport, type TargetSettings, type WeightAdvice } from './intelligence';
import { liftSessions, recordedSets, metric } from './trainingMetrics';
import { BodyMap, sideForMuscleGroup, type BodySide } from './BodyMap';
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

export function WarmupPanel({ weight, step }: { weight: number; step: number }) {
  const [done, setDone] = useState<string[]>([]);
  const sets = warmupSets(weight, step);
  if (!sets.length) return null;
  const completed = sets.filter(({ kg, reps }) => done.includes(`${kg}:${reps}`)).length;
  return <details className="intel-panel intel-warmup">
    <summary>
      <span className="intel-warmup-icon"><Flame size={20} aria-hidden="true" /></span>
      <span className="intel-warmup-title">
        <strong>Otomatik ısınma</strong>
        <small>{completed}/{sets.length} set tamamlandı</small>
      </span>
      <ChevronDown className="intel-warmup-chevron" size={18} aria-hidden="true" />
    </summary>
    <div className="intel-warmup-body">
      <p>{metric(weight)} kg çalışma ağırlığına göre. Isınma setleri istatistiklere dahil edilmez.</p>
      {sets.map(({ kg, reps }, index) => {
        const key = `${kg}:${reps}`;
        return <label className="intel-warm" key={key}>
          <input type="checkbox" checked={done.includes(key)} onChange={event => {
            const checked = event.target.checked;
            setDone(previous => checked ? [...previous, key] : previous.filter(item => item !== key));
          }} />
          <span>{index + 1}. set</span>
          <b>{metric(kg)} kg <span>× {reps} tekrar</span></b>
        </label>;
      })}
    </div>
  </details>;
}

export const muscleGroups = ['Göğüs', 'Sırt', 'Omuz', 'Arka omuz', 'Biceps', 'Triceps', 'Bilek', 'Karın', 'Ön bacak', 'Arka bacak', 'Kalça', 'Kalf'];

export function MusclePanel({ store, date, period = 7, selection }: {
  store: FitnessStore; date: string; period?: number;
  selection?: { group: string; onChange: (group: string) => void; onShowRecords: () => void };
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
    <div className="intel-chips" role="group" aria-label="Kas grubuna göre filtrele">
      <button type="button" aria-pressed={!selected} onClick={() => setSelected('')}>Tümü</button>
      {muscleGroups.map(group => {
        const done = rows.filter(row => matchesMuscleGroup(row.group, group)).reduce((sum, row) => sum + row.done, 0);
        return <button type="button" key={group} aria-pressed={selected === group} onClick={() => selectGroup(group)}>
          {group}<span>{done}</span>
        </button>;
      })}
    </div>
    {selected && selection && <button type="button" className="secondary muscle-show-records"
      onClick={selection.onShowRecords}>{selected} hareket kayıtlarını gör <Icon name="chevron" size={16} /></button>}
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
