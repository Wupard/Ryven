import React, { useId, useState } from 'react';
import type { FitnessStore, WorkoutEntry } from './data';
import { goalTrend, muscleVolume, warmupSets, workoutReport, type TargetSettings } from './intelligence';
import { liftSessions, recordedSets, metric } from './trainingMetrics';
import './intelligence.css';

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
  const detailsId = useId();
  const rows = muscleVolume(store.data.days, date, store.account.workoutPlan);
  const [selected, setSelected] = useState('');
  const [expanded, setExpanded] = useState(true);
  const matchesGroup = (label: string, group: string) => label === group || label.split(' / ').includes(group);
  const visibleRows = selected ? rows.filter(row => matchesGroup(row.group, selected)) : rows;
  const setCount = (group: string) => rows.filter(row => matchesGroup(row.group, group)).reduce((sum, row) => sum + row.done, 0);
  const selectGroup = (group: string) => setSelected(current => current === group ? '' : group);
  const zone = (group: string, d: string) => <path key={group + d} d={d} fill="var(--md-primary)"
    fillOpacity={Math.min(.9, .1 + setCount(group) * .075)} stroke="var(--md-outline, currentColor)" strokeWidth=".8"
    role="button" tabIndex={0} aria-label={group} aria-pressed={selected === group}
    onClick={() => selectGroup(group)} onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectGroup(group);
      }
    }} />;
  const body=(back:boolean)=><svg viewBox="0 0 120 210" role="group" aria-label={back?'Arka vücut':'Ön vücut'} className="intel-body"><g aria-hidden="true" fill="currentColor" opacity=".12"><circle cx="60" cy="15" r="11"/><path d="M52 26H68L72 34 86 39 96 66 109 110 101 114 83 76 78 56 78 105 81 130 76 165 73 199 62 199 60 153 58 153 56 199 45 199 42 165 39 130 42 105 42 56 37 76 19 114 11 110 24 66 34 39 48 34Z"/></g>
    {zone(back?'Arka omuz':'Omuz','M34 40 48 35 45 53 32 59Z M86 40 72 35 75 53 88 59Z')}
    {zone(back?'Sırt':'Göğüs','M48 38 59 40 59 66 44 62 44 48Z M72 38 61 40 61 66 76 62 76 48Z')}
    {zone(back?'Sırt':'Karın','M46 66 74 66 76 101 60 108 44 101Z')}
    {zone(back?'Triceps':'Biceps','M31 59 42 57 37 79 29 80Z M89 59 78 57 83 79 91 80Z')}
    {zone('Bilek','M29 82 36 81 20 112 13 109Z M91 82 84 81 100 112 107 109Z')}
    {back&&zone('Kalça','M43 103 60 108 77 103 80 124 60 129 40 124Z')}
    {zone(back?'Arka bacak':'Ön bacak','M41 128 58 129 57 164 44 166Z M79 128 62 129 63 164 76 166Z')}
    {zone('Kalf','M45 168 56 167 55 196 46 196Z M75 168 64 167 65 196 74 196Z')}
  </svg>;
  return <section className="intel-panel" aria-labelledby={titleId}>
    <h2 id={titleId}>Kas grubu analizi</h2>
    <p className="muted">
      <button type="button" className="muted" style={{ appearance: 'none', background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit', textAlign: 'inherit', cursor: 'pointer' }}
        aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(current => !current)}
        aria-label="Set ayrıntıları · Son 7 gün · doğrudan çalışma setleri / haftalık plan">
        Son 7 gün · doğrudan çalışma setleri / haftalık plan
      </button>
    </p>
    <div className="intel-bodies">{body(false)}{body(true)}</div>
    <div className="intel-chips" role="group" aria-label="Kas grubuna göre filtrele">
      {muscleGroups.map(group => <button type="button" key={group} aria-pressed={selected === group}
        onClick={() => selectGroup(group)}>{group} · {setCount(group)}</button>)}
    </div>
    <div id={detailsId} style={{ display: expanded ? 'contents' : 'none' }}>
      {visibleRows.map(({ group, done, planned }) => <div className="intel-volume" key={group}>
        <span>{group}</span><b>{done} / {planned || '—'} set</b>
        <progress max={Math.max(1, planned, done)} value={done} aria-label={group}
          aria-valuetext={planned > 0 ? `${done} / ${planned} set${done >= planned ? ' · Hedef tamamlandı' : ''}` : `${done} set · Plan yok`} />
      </div>)}
      {selected && visibleRows.length === 0 && <p className="muted" role="status">{selected} için set kaydı veya haftalık plan yok.</p>}
      <p className="muted">Kayıtlı ana kas grubu sayılır; bileşik hareketlerin ikincil kasları ve bölünmüş gruplar kesin olarak ölçülemez. Sıfır set, otomatik olarak eksiklik anlamına gelmez.</p>
    </div>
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
