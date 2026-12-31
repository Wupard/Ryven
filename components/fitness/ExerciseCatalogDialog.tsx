import { readWorkoutDraft } from './workoutDraft';
import type { PlannedExercise } from './workoutPlan';
import React, { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, CircleCheck, Hand, Minus, Plus, Search, ArrowUp, ArrowDown, X } from 'lucide-react';
import { dayKey, type FitnessStore } from './data';
import { MovementButton } from './sessionTools';
import { ExerciseGuide } from './ExerciseGuide';
import { searchCatalog, englishName, buildCatalog, catalogGroups, sameItem, type CatalogItem } from './exerciseCatalog';
import { matchesMuscleGroup } from './intelligence';
import { exerciseFocus } from './exerciseFocus';
import { MuscleIcon } from './MuscleIcon';
import { DialogClose, DismissibleDialog, Feedback } from './ui';
import { accountPlan, weeklyPlan } from './workoutPlan';
import { SessionTools } from './sessionTools';
import './catalog.css';

type Pick = CatalogItem & { sets: string; count: string; kg: string; manual?: boolean; completed: boolean };
type Props = { todayDraft?: string; onToday?: (items: PlannedExercise[]) => void; onReplacePlan?: (exercise:import("./workoutPlan").PlannedExercise,manual:boolean)=>void; store: FitnessStore; selected: number; onClose: () => void; initialQuery?: string;
  initialGroup?: string; replaceId?: string; page?: boolean; onSessionSaved?: () => void; planOnly?: boolean; onAdded?: (day:number, entry:CatalogItem)=>void };

export function ExerciseCatalogDialog({ todayDraft, onToday, onReplacePlan, store, selected, onClose, initialQuery = '', initialGroup = '', replaceId, page, planOnly, onAdded, onSessionSaved }: Props) {
  const tools = useContext(SessionTools);
  const [sessionId] = useState(() => planOnly || onToday ? undefined : tools.session?.id);
  const [query, setQuery] = useState(initialQuery);
  const [group, setGroup] = useState(initialGroup);
  const [logToday, setLogToday] = useState(false);
  const [day, setDay] = useState(selected);
  const [draftDate] = useState(() => dayKey());
  const [picks, setPicks] = useState<Pick[]>(() => {
    const draft = todayDraft && readWorkoutDraft<{date:string; items:Pick[]}>(todayDraft);
    return draft && draft.date === draftDate && Array.isArray(draft.items) ? draft.items.map(p => ({...p, kg: '', sets: +p.sets >= 1 && +p.sets <= 20 && Number.isInteger(+p.sets) ? p.sets : '3'})) : [];
  });
  useLayoutEffect(() => {
    if (!todayDraft) return;
    try {
      if (picks.length) localStorage.setItem(todayDraft, JSON.stringify({date:draftDate, items:picks}));
      else localStorage.removeItem(todayDraft);
    } catch { /* Keep the current selection in memory. */ }
  }, [todayDraft, draftDate, picks]);
  const [step, setStep] = useState(-1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const detail = picks[step];
  const plan = useMemo(() => accountPlan(store.account.workoutPlan), [store.account.workoutPlan]);
  const catalog = useMemo(() => buildCatalog([...weeklyPlan, ...plan], store.account.exerciseCatalog), [plan, store.account.exerciseCatalog]);
  const groups = [...new Set([...catalogGroups, ...catalog.flatMap(item => item.group.split(' / '))])];
  const [preview,setPreview]=useState<CatalogItem>();
  const category = useMemo(()=>catalog.filter(item=>!group || matchesMuscleGroup(item.group,group)),[catalog,group]);
  const results = useMemo(()=>searchCatalog(category,query),[category,query]);
  useLayoutEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);
  useLayoutEffect(() => { dialog.current?.scrollTo(0,0); }, [step]);
  function move(index: number, offset: number) {
    const next = [...picks];
    const [item] = next.splice(index, 1);
    next.splice(index + offset, 0, item);
    setPicks(next);
  }
  function select(item: CatalogItem, manual = false) {
    const index = picks.findIndex(entry => sameItem(entry, item));
    if (manual && index >= 0) { setError("Bu hareket zaten seçildi."); return; }
    if (index >= 0) setPicks(picks.filter((_, i) => i !== index));
    else {
      setPicks([...(onReplacePlan ? [] : picks), { ...item, sets: '3', count: item.timed ? '30' : '10', kg: '', completed: true, manual }]);
      if (manual) setStep(onReplacePlan || onToday ? 0 : picks.length);
    }
    setError('');
  }
  function update(change: Partial<Pick>) {
    setPicks(picks.map((item, i) => i === step ? { ...item, ...change } : item));
    setError('');
  }
  function valid(p: Pick) {
    return p.name.trim() && p.group.trim() && Number.isInteger(Number(p.sets)) && +p.sets > 0 && +p.sets <= 20
      && Number.isSafeInteger(Number(p.count)) && +p.count > 0 && Number.isFinite(Number(p.kg)) && +p.kg >= 0;
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending.current || !picks.length) return;
    if (!detail) { setStep(0); return; }
    if (!valid(detail)) { setError('Hareketi, kas grubunu ve set değerlerini kontrol et.'); return; }
    if (!onToday && step < picks.length - 1) { setStep(step + 1); return; }
    const invalid = picks.findIndex(p => !valid(p));
    if (invalid >= 0) { setStep(onToday ? 0 : invalid); return; }
    const repeated=picks.findIndex((p,i)=>p.manual && (catalog.some(item=>sameItem(item,p)) ||
      picks.some((other,j)=>i!==j && sameItem(p,other))));
    if (repeated!==-1) { setStep(onToday ? 0 : repeated); setError('Bu hareket zaten var. Listeden seç veya farklı bir ad yaz.'); return; }
    const choices = picks.map(p => ({ exercise: { group: p.group.trim(), options: [p.name.trim()], sets: +p.sets,
      target: p.count, ...(p.timed ? { timedOption: p.name.trim() } : {}), ...(!onToday && p.kg ? { startingKg: +p.kg } : {}) }, completed: p.completed }));
    if (onToday) {
      if (tools.session || draftDate !== dayKey()) {
        setError('Gün veya aktif seans değişti. Programı yeniden aç.'); return;
      }
      onToday(choices.map(choice => choice.exercise));
      try { if (todayDraft) localStorage.removeItem(todayDraft); } catch {}
      onClose();
      return;
    }
    if (onReplacePlan) { onReplacePlan(choices[0].exercise, !!detail.manual); return; }
    const manual = picks.filter(p => p.manual).map(p => ({ name: p.name.trim(), group: p.group.trim() }));
    if (sessionId && (tools.session?.id !== sessionId || tools.session?.finish)) { setError('Bu seans artık açık değil.'); return; }
    sending.current = true; setSaving(true); setError('');
    let conflict = '';
    try {
      const logId = crypto.randomUUID();
      const today = dayKey();
      if (!sessionId || manual.length) {
        const saved = await store.updateAccount(previous => {
          const custom = [...(previous.exerciseCatalog ?? [])];
          for (const entry of manual) if (!custom.some(p => sameItem(p, entry))) custom.push(entry);
          const patch = manual.length ? { exerciseCatalog: custom } : {};
          if (sessionId) return patch;
          if (logToday) {
            const fitness = previous.fitness ?? {};
            const record = fitness.days?.[today] ?? {};
            const lifts = choices.map(({exercise}) => ({ name:exercise.options[0], group:exercise.group,
              sets:Array.from({length:exercise.sets},(_,i)=>({number:i+1,
                ...(exercise.startingKg === undefined ? {} : {kg:exercise.startingKg}),
                ...(exercise.timedOption ? {seconds:+exercise.target} : {reps:+exercise.target})})) }));
            return { ...patch, fitness:{...fitness, days:{...fitness.days, [today]:{...record,
              workouts:[...(record.workouts ?? []),{id:logId,name:'Hızlı hareket kaydı',completed:true,lifts}]}}} };
          }
          const latest = accountPlan(previous.workoutPlan);
          const exercises = [...latest[day].exercises];
          for (const { exercise } of choices) {
            const entry = { name: exercise.options[0], group: exercise.group };
            if (exercises.some(e => e.options.some(name => sameItem({ name, group: e.group }, entry)))) {
              conflict = entry.name + ' bu günde zaten var.'; throw new Error(conflict);
            }
            exercises.push(exercise);
          }
          return { ...patch, workoutPlan: latest.map((d, i) => i === day ? { ...(d.customMovements ? {customMovements:true} : {}), day: d.day, id: d.id ?? d.day,
            name: d.name === 'Dinlenme' ? 'Antrenman' : d.name, exercises } : d) };
        });
        if (!saved) { setError(conflict || 'Kaydedilemedi. Tekrar dene.'); return; }
      }
      if (sessionId && !tools.apply(sessionId, choices, replaceId)) { setError('Seans değişti. Hareket listesini yeniden aç.'); return; }
      if (!sessionId && !logToday) onAdded?.(day,picks[0]);
      if (sessionId || logToday) onSessionSaved?.();
      if (!page || !sessionId) onClose();
      if (!sessionId && logToday) tools.showRecorded?.(choices[0].exercise.options[0],choices[0].exercise.group);
    } finally { sending.current = false; setSaving(false); }
  }
  const back = () => { if(!onToday && detail?.manual && !valid(detail)) setPicks(picks.filter((_,i)=>i!==step)); setStep(-1); setError(''); };
  const content = <form className="catalog-body" onSubmit={submit}>
    {(detail || !page) && <header className="catalog-head">
      {detail && <button type="button" className="catalog-icon" onClick={back} aria-label="Aramaya dön"><ArrowLeft/></button>}
      <div><small>{onToday ? draftDate.split('-').reverse().join('.') : detail ? (step + 1) + ' / ' + picks.length + ' hareket' : sessionId ? 'Aktif seans' : 'Egzersiz seçimi'}</small>
        {(detail || !page) && <h2>{onToday ? 'Bugüne özel program' : detail ? detail.manual ? 'Manuel hareket' : englishName(detail.name) : onReplacePlan ? 'Hareket merkezi' : 'Antrenman veri tabanı'}</h2>}</div>
      {!page && <DialogClose onClick={onClose}/>}
    </header>}
    {onToday && detail ? <>
      <div className="catalog-summary today-summary"><strong aria-live="polite">{picks.length} hareket · {picks.reduce((n,p)=>n+Number(p.sets),0)} set</strong>
        <button type="button" className="secondary" onClick={back}><Plus size={16}/> Ekle</button></div>
      {picks.map((item,i) => {
        const change = (patch: Partial<Pick>) => {
          setPicks(picks.map((p,j)=>j===i ? {...p,...patch} : p));
          setError('');
        };
        return <section className="catalog-prescription today-card" key={i}>
          <div className="today-item">
            <span className="today-order">{String(i+1).padStart(2,'0')}</span>
            <strong>{item.manual ? 'Manuel hareket' : englishName(item.name)}
              {!item.manual && <small>{exerciseFocus(item.group,item.name)}</small>}
            </strong>
            <button type="button" disabled={!i} aria-label="Yukarı taşı" onClick={()=>move(i,-1)}><ArrowUp size={18}/></button>
            <button type="button" disabled={i===picks.length-1} aria-label="Aşağı taşı" onClick={()=>move(i,1)}><ArrowDown size={18}/></button>
            <button type="button" aria-label="Hareketi çıkar" onClick={()=>{
              setPicks(picks.filter((_,j)=>j!==i)); if (picks.length===1) setStep(-1);
              setError('');
            }}><X size={18}/></button>
          </div>
          {item.manual && <>
            <label>Hareket adı<input required maxLength={100} value={item.name} onChange={e=>change({name:e.target.value})}/></label>
            <label>Kas grubu<select required value={item.group} onChange={e=>change({group:e.target.value})}>
              <option value="">Grup seç</option>{groups.map(g=><option key={g}>{g}</option>)}</select></label>
          </>}
          <div className="today-controls">
            <div role="group" aria-label={item.name + ' set sayısı'}>
              <span>Set sayısı</span>
              <div className="today-stepper">
                <button type="button" aria-label="Set azalt" disabled={+item.sets <= 1}
                  onClick={()=>change({sets:String(+item.sets-1)})}><Minus size={19}/></button>
                <output>{item.sets}</output>
                <button type="button" aria-label="Set artır" disabled={+item.sets >= 20}
                  onClick={()=>change({sets:String(+item.sets+1)})}><Plus size={19}/></button>
              </div>
            </div>
            <label>Hedef ({item.timed?'sn':'tekrar'})
              <input type="number" inputMode="numeric" required min={1} value={item.count}
                onChange={e=>change({count:e.target.value})}/>
            </label>
          </div>
        </section>;
      })}
    </> : detail ? <div className="catalog-fields" key={step}>
      {detail.manual ? <section className="catalog-manual">
        <div><Plus size={20}/>Kendi hareketini oluştur</div>
        <label>Hareket adı<input required placeholder="Örn. Single Arm Cable Row" maxLength={100} value={detail.name} onChange={e=>update({name:e.target.value})}/></label>
        <label>Kas grubu<select required value={detail.group} onChange={e=>update({group:e.target.value})}><option value="">Grup seç</option>
          {groups.map(g=><option key={g}>{g}</option>)}</select></label></section> : <div className="catalog-target">
        <span className="catalog-muscle"><MuscleIcon muscle={exerciseFocus(detail.group, detail.name)}/></span>
        <div><small>Hedef kas</small><strong>{exerciseFocus(detail.group, detail.name)}</strong></div>
      </div>}
      {!sessionId && !onReplacePlan && <div className="catalog-destination">
        <div role="group" aria-label="Kaydetme yeri">
          <button type="button" aria-pressed={!logToday} onClick={()=>setLogToday(false)}>
            <CalendarDays size={18}/>Program
          </button>
          <button type="button" aria-pressed={logToday} onClick={()=>setLogToday(true)}>
            <CircleCheck size={18}/>Bugün yaptım
          </button>
        </div>
        {logToday && <small>Setler bugünün geçmişine ve gelişim verilerine eklenir.</small>}
      </div>}
      {!sessionId && !onReplacePlan && !logToday && <label>Program günü<select value={day} onChange={e=>setDay(+e.target.value)}>
        {plan.map((d,i)=><option key={d.day} value={i}>{d.day} · {d.name}</option>)}</select></label>}
      <div className="catalog-prescription">
        <div className="catalog-summary"><strong>Set planı</strong>
          <span>{detail.sets || '–'} × {detail.count || '–'} {detail.timed ? 'sn' : 'tekrar'}{detail.kg && ' · ' + detail.kg + ' kg'}</span>
        </div>
        <div className="catalog-numbers">
        <label>Set<input type="number" required min={1} max={20} value={detail.sets} onChange={e=>update({sets:e.target.value})}/></label>
        <label>{detail.timed ? 'Saniye' : 'Tekrar'}<input type="number" required min={1} value={detail.count} onChange={e=>update({count:e.target.value})}/></label>
        <label>Kg<input type="number" min={0} step="any" inputMode="decimal" value={detail.kg} placeholder="—" onChange={e=>update({kg:e.target.value})}/></label>
        </div>
      </div>
      {sessionId && <label className="catalog-check"><input type="checkbox" checked={detail.completed}
        onChange={e=>update({completed:e.target.checked})}/> Bu setleri tamamladım</label>}
    </div> : <>
      <div className="catalog-overview">
        <div className="catalog-stats" aria-live="polite">
          <strong>{category.length}</strong>
          <div><b>{group || 'Tüm hareketler'}</b><small>{group ? catalog.length+' hareket içinde' : 'Katalog toplamı'}</small></div>
        </div>
        <button type="button" className="catalog-create" onClick={()=>select({name:results.length ? "" : query.trim(),group},true)}>
          <Plus size={17}/>Manuel ekle
        </button>
      </div>
      <label className="catalog-search"><Search size={20}/><input type="search" enterKeyHint="search" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}} aria-label="Hareket ara" placeholder="Türkçe veya İngilizce ara" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <div className="catalog-groups" aria-label="Kas grupları">{['',...groups].map(g=><button type="button" key={g} aria-pressed={group===g} onClick={()=>setGroup(g)}>{g||'Tümü'}</button>)}</div>
      <div className="catalog-hint"><Hand size={15}/>Ayrıntılar için harekete basılı tut{query.trim() && <b>{results.length} sonuç</b>}</div>
      <div className="catalog-grid">{results.map(item=>{
        const index = picks.findIndex(p => sameItem(p, item));
        const focus = exerciseFocus(item.group, item.name);
        return <MovementButton type="button" id={JSON.stringify([item.group,item.name])} key={JSON.stringify([item.group,item.name])}
          onHold={()=>setPreview(item)} aria-haspopup="dialog" onKeyDown={e=>{if(e.key==='F2'){e.preventDefault();setPreview(item);}}} aria-pressed={index >= 0} onClick={() => select(item)}>
          <span className="catalog-muscle"><MuscleIcon muscle={focus}/>
            {index >= 0 && <span className="catalog-selection" aria-hidden="true">{index + 1}</span>}
          </span>
          <span className="catalog-movement-name">{englishName(item.name)}<small>{focus}</small></span>
        </MovementButton>;
      })}{!results.length && <div className="catalog-empty"><strong>Hareket bulunamadı</strong>
        <p>Başka bir isim dene veya üstten manuel ekle.</p></div>}</div>
      {preview && <ExerciseGuide item={preview} close={()=>setPreview(undefined)}/>}
    </>}
    <Feedback message={error || store.error}/>
    {picks.length > 0 && <footer className="catalog-foot">
      {step > 0 && <button className="catalog-icon" type="button" aria-label="Önceki hareket" onClick={() => setStep(step-1)}><ArrowLeft size={18}/></button>}
      {!detail && <span className="catalog-count" role="status"><strong>{picks.length}</strong> seçildi</span>}
      <button type="submit" className="primary catalog-submit" disabled={saving || (!!detail && store.status !== 'ready' && (!sessionId || picks.some(p=>p.manual)))}>
        {saving?'Kaydediliyor…':!detail?'Devam et':onToday?'Antrenmana başla':step<picks.length-1?'Sonraki hareket':onReplacePlan?'Değişikliği gözden geçir':sessionId?'Seansa kaydet':logToday?'Yaptığım setleri kaydet':'Programa ekle'}
        {detail && (onToday || step===picks.length-1)?<Check size={17}/>:<ArrowRight size={17}/>}</button>
    </footer>}
  </form>;
  return page ? <section className="page catalog-page">{content}</section> :
    <DismissibleDialog ref={dialog} className="dialog catalog-dialog" aria-label="Antrenman veri tabanı" onClose={onClose}>{content}</DismissibleDialog>;
}
