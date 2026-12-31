import { MovementButton, SessionTools } from './sessionTools';
import { ExerciseCatalogDialog } from './ExerciseCatalogDialog';
import { Flag, ChevronRight, Ellipsis } from 'lucide-react';
import { exerciseFocus } from './exerciseFocus';
import { exerciseOptions } from './workoutPlan';
import {completeExercise, selectExercise} from './activeWorkout';
import { RearGuide } from './rearDelts';
import { ArrowLeft, ArrowRight, Copy, Trash2, History, List, NotebookPen, Pencil, Plus, TriangleAlert } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { type ActiveSession, editSessionSet, emptySet, readActiveSet, setActiveWeight } from './activeWorkout';
import type { FitnessStore } from './data';
import { weightAdvice, weightTargetReps } from './intelligence';
import { WarmupPanel, WeightSuggestion } from './IntelligencePanels';
import { previousExerciseSet, recordedNumber, setLabel } from './trainingMetrics';
import { armRestSound, restSecondsSetting, updateRestNotification } from './restNotification';
import { RestCountdown, RestPermissionNotice } from './RestAlert';
import { DialogClose, DismissibleDialog, Feedback, FormDialog, Icon } from './ui';

export function PreviousSetButton({ disabled, reference, onLoad }: {
  disabled?: boolean; reference?: string; onLoad: () => string | undefined;
}) {
  const [message, setMessage] = useState('');
  const reset = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reset.current), []);

  return <div className="previous-set-action">
    <button type="button" disabled={disabled} data-warning={Boolean(message)} onClick={() => {
      const warning = onLoad();
      window.clearTimeout(reset.current);
      setMessage(warning ?? '');
      if (warning) reset.current = window.setTimeout(() => setMessage(''), 2500);
    }}>
      {message ? <TriangleAlert size={20} aria-hidden="true" /> : <History size={20} aria-hidden="true" />}
      <span>{message || (reference ? reference + ' · Yükle' : 'Bir önceki seti yükle')}</span>
    </button>
    <span className="sr-only" role="status">{message}</span>
  </div>;
}

function ExerciseNote({ store, name, group }: { store: FitnessStore; name: string; group: string }) {
  const key = JSON.stringify([group, name]);
  const note = store.account.exerciseNotes?.[key] ?? '';
  const [open, setOpen] = useState(false);
  const ready = store.status === 'ready' && !store.saving;
  return <section className="workout-note" aria-label="Hareket notu">
    <button type="button" className="workout-note-trigger" disabled={!ready} onClick={() => setOpen(true)}
      aria-haspopup="dialog">
      <span className="workout-note-icon"><NotebookPen size={19} aria-hidden="true" /></span>
      <span className="workout-note-copy">
        <strong>{note ? 'Hareket notu' : 'Not ekle'}</strong>
        {note ? <span className="exercise-personal-note">{note}</span>
          : <small>Makine ayarını veya tutuşunu kaydet.</small>}
      </span>
      {note && <span className="sr-only">Düzenle</span>}
      {note ? <Pencil size={17} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
    </button>
    {store.status !== 'ready' && <small>Düzenlemek için hesap bağlantısı gerekli.</small>}
    {open && <FormDialog open title={`${name} · Hareket notu`} saving={store.saving} submitDisabled={!ready} onClose={() => setOpen(false)} onSave={form => {
      const value = String(form.get('exerciseNote') ?? '').trim();
      return store.updateAccount(previous => {
        const exerciseNotes = { ...previous.exerciseNotes };
        if (value) exerciseNotes[key] = value;
        else delete exerciseNotes[key];
        return { exerciseNotes };
      });
    }}><label>Not<textarea name="exerciseNote" rows={5} maxLength={1500} defaultValue={note} placeholder="Örn. Koltuk 30°, sırtlık 3. kademe" /></label><small className="muted">Bu not sonraki antrenmanlarda da görünür. Silmek için alanı boş bırakıp kaydet.</small><Feedback message={store.error} /></FormDialog>}
  </section>;
}

export function ActiveWorkout({ session, days, store, update, onFinish, onProgram, onDiscard, busy, status, defaultRest }: {
  session: ActiveSession;
  days: FitnessStore['data']['days'];
  store: FitnessStore;
  update: (change: (session: ActiveSession) => ActiveSession) => void;
  onFinish: (name?: string) => void;
  onProgram: () => void;
  onDiscard: () => void;
  busy: boolean;
  status: string;
  defaultRest?: number;
}) {
  const [error, setError] = useState('');
  const [selectedSet, setSelectedSet] = useState<string>();
  const setMenu = useRef<HTMLDialogElement>(null);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  function cancelHold() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }
  const tools = React.useContext(SessionTools);
  const [adding,setAdding] = useState(false);
  const oneOff = session.program.id.startsWith('today:');
  const incomplete = session.exercises.some(e => !completeExercise(e));
  const [finishing,setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const queueDialog = useRef<HTMLDialogElement>(null);
  const exerciseHeading = useRef<HTMLHeadingElement>(null);
  const exercise = session.exercises.find(e=>e.id === session.activeId) ?? session.exercises[session.index];
  const options = exerciseOptions(exercise.options);
  const timed = exercise.name === exercise.timedOption;
  const rows = session.exercises.flatMap(item => item.rows);
  const done = rows.filter(row => row.done).length;
  const exerciseDone = exercise.rows.filter(row => row.done).length;
  const current = exercise.rows.findIndex(row => !row.done);
  const locked = Boolean(session.finish);
  const restSeconds = defaultRest ?? restSecondsSetting(session.restSeconds ?? exercise.restSeconds);
  const completedSet = exercise.rows.reduce<ReturnType<typeof readActiveSet>>(
    (last, row, index) => (row.done && readActiveSet(row, index + 1, timed)) || last, undefined);
  const historySet = previousExerciseSet(days, session.date, exercise, timed, session.id);
  const previousSet = completedSet ?? historySet;
  const advice = timed ? undefined : weightAdvice(previousSet, exercise.weightStepKg ?? 2.5);


  const selectedIndex = exercise.rows.findIndex(row => row.id === selectedSet);
  useEffect(() => {
    setMenu.current?.close();
    return cancelHold;
  }, [exercise.id, exercise.name, locked]);

  function openSetMenu(id: string) {
    cancelHold();
    if (locked || setMenu.current?.open) return;
    setSelectedSet(id);
    setMenu.current?.showModal();
  }

  function applySetAction(action: 'delete' | 'duplicate') {
    if (!selectedSet || selectedIndex < 0 || locked) return;
    const stopRest = action === 'delete' && session.restSetId === selectedSet;
    if (stopRest) void updateRestNotification();
    setError('');
    editExercise(previous => ({
      ...previous, rows: editSessionSet(previous.rows, selectedSet, action),
    }), stopRest ? { restUntil: undefined, restSetId: undefined, restStartedAt: undefined } : undefined);
    setMenu.current?.close();
  }

  function applySuggestedWeight(kg: string) {
    setError('');
    editExercise(previous => ({ ...previous, rows: previous.rows.map((row, index) =>
      row.done || (!completedSet && index !== current) ? row : { ...row, kg }) }));
  }

  function loadPreviousSet() {
    if (current < 0) return 'Yüklenecek boş set yok.';
    if (!previousSet) return 'Bu hareket için önceki set yok.';
    const targetId = exercise.rows[current].id;
    const kg = recordedNumber(previousSet.kg)?.toString() ?? '';
    const count = String('seconds' in previousSet ? previousSet.seconds : previousSet.reps);
    setError('');
    editExercise(previous => ({
      ...previous,
      rows: previous.rows.map(row => row.id === targetId && !row.done
        ? { ...row, kg, kgOverride: true, count } : row),
    }));
  }

  function selectMovement(id: string | undefined) {
    setError('');
    update(previous => selectExercise(previous, id));
    requestAnimationFrame(() => {
      exerciseHeading.current?.focus({ preventScroll: true });
      exerciseHeading.current?.scrollIntoView({ block: 'start' });
    });
  }

  function editExercise(change: (previous: typeof exercise) => typeof exercise, rest?: Pick<ActiveSession, 'restUntil' | 'restSetId' | 'restStartedAt'>) {
    if (locked) return;
    update(previous => {
      if (previous.activeId !== exercise.id || previous.finish) return previous;
      const exercises = previous.exercises.map(item => item.id === exercise.id ? change(item) : item);
      const next = {...previous, ...rest, exercises};
      if (!completeExercise(exercise) && completeExercise(exercises[previous.index])) {
        const following = exercises[previous.index + 1];
        if (following) return selectExercise(next, following.id);
      }
      return next;
    });
  }

  return <div className="expressive-workout active-workout-screen">
    <button type="button" className="workout-soft workout-return" onClick={onProgram} aria-label="Normal programa dön"><ArrowLeft size={17} aria-hidden="true" /> Programa dön</button>
    <section className="workout-hero">
      <div className="workout-session-label"><span><Icon name="dumbbell" size={17} /> Aktif oturum</span><small>{session.index + 1} / {session.exercises.length} hareket</small></div>
      <div className="row between"><h2 ref={exerciseHeading} tabIndex={-1}><MovementButton id={exercise.id!}
        className="movement-title" onClick={()=>tools.menu(exercise.id!)}>{exercise.name}</MovementButton></h2>
        <button className="catalog-icon" disabled={locked} aria-label="Seans hareketini düzenle" onClick={()=>tools.menu(exercise.id!)}><Ellipsis/></button></div>
      <p className="workout-exercise-target">{exerciseFocus(exercise.group, exercise.name)} · {exercise.rows.length} set
        {timed ? (oneOff && exercise.target ? ' · Hedef ' + exercise.target + ' sn' : ' · Süreli') : ` · Hedef ${exercise.target ?? weightTargetReps} tekrar`}
      </p>
      <div className="workout-session-progress">
        <div><small>{done} / {rows.length} set tamamlandı</small>
          <div className="workout-progress" role="progressbar" aria-label="Antrenman ilerlemesi" aria-valuenow={done} aria-valuemax={rows.length || 1}>
            <span style={{ width: `${100 * done / (rows.length || 1)}%` }} />
          </div>
        </div>
        <button type="button" className="workout-queue-trigger" aria-haspopup="dialog"
          onClick={() => queueDialog.current?.showModal()}>
          <List size={18} aria-hidden="true" /> Hareketler
        </button>
      </div>
    </section>

    {options.length > 1 && <label className="program-option session-option">Hareket seçeneği
      <select value={exercise.name} disabled={locked || exerciseDone > 0}
        onChange={event => {
          const name = event.target.value;
          editExercise(previous => ({
            ...previous, name, options,
            rows: Array.isArray(previous.drafts?.[name])
              ? previous.drafts[name] : Array.from({ length: previous.rows.length }, emptySet),
            drafts: { ...previous.drafts, [previous.name]: previous.rows },
          }));
        }}>
        {options.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>}
    <RearGuide name={exercise.name}/>
    <ExerciseNote key={JSON.stringify([exercise.group, exercise.name])} store={store} name={exercise.name} group={exercise.group} />
    <RestPermissionNotice />
    {!timed && exercise.group !== 'Arka omuz' && <WeightSuggestion key={JSON.stringify([exercise.name, exercise.id, previousSet, advice?.kg])}
      advice={advice} remaining={Boolean(completedSet)} onApply={applySuggestedWeight}
      disabled={locked || busy || exercise.rows.every(row => row.done)} />}
    {!timed && <WarmupPanel key={exercise.name+exercise.id} name={exercise.name} previousKg={recordedNumber(historySet?.kg)}
      enteredKg={Number(exercise.rows[0]?.kg)} step={exercise.weightStepKg}/>}
    <RestCountdown startedAt={session.restStartedAt} deadline={session.restUntil}
      onExtend={() => update(previous => previous.restUntil && previous.restUntil > Date.now()
        ? { ...previous, restUntil: previous.restUntil + 15000 } : previous)}
      onSkip={() => update(previous => ({ ...previous, restUntil: undefined, restSetId: undefined }))} />
    <div className="workout-sectionhead">
      <div><h2>Setler</h2><small className="workout-set-counter" aria-live="polite">{exerciseDone} / {exercise.rows.length} set tamamlandı</small></div>
      <button type="button" className="workout-round workout-add-set" disabled={locked || exercise.rows.length >= 30}
        onClick={() => editExercise(previous => ({
          ...previous, rows: [...previous.rows, { ...emptySet(), kg: advice ? '' : previous.rows[0]?.kg ?? '', kgOverride: false }],
        }))}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>Set ekle
      </button>
    </div>
    <div className="workout-set-head" aria-hidden="true"><span>SET</span><span>AĞIRLIK</span><span>{timed ? 'SÜRE' : 'TEKRAR'}</span><span>BİTTİ</span></div>
    <div className="workout-set-list">
      {exercise.rows.map((row, index) => {
        const number = String(index + 1).padStart(2, '0');
        function change(patch: Partial<typeof row>, rest?: Pick<ActiveSession, 'restUntil' | 'restSetId' | 'restStartedAt'>) {
          setError('');
          editExercise(previous => ({ ...previous, rows: previous.rows.map(item => item.id === row.id ? { ...item, ...patch } : item) }), rest);
        }
        return <div className="workout-set-row" key={row.id} data-state={row.done ? 'complete' : index === current ? 'current' : undefined}
          onPointerDown={event => {
            cancelHold();
            if (locked || !event.isPrimary || event.button !== 0) return;
            const timer = window.setTimeout(() => openSetMenu(row.id), 500);
            hold.current = { timer, x: event.clientX, y: event.clientY };
          }}
          onPointerMove={event => {
            const start = hold.current;
            if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelHold();
          }}
          onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold}
          onContextMenu={event => {
            if (locked) return;
            event.preventDefault();
            openSetMenu(row.id);
          }}
          onClickCapture={event => {
            if (setMenu.current?.open) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}>
          <button className="workout-set-index" type="button" disabled={locked} aria-label={`${index + 1}. set işlemleri`}
            title="Set işlemleri" aria-haspopup="dialog" onClick={() => openSetMenu(row.id)}>{number}</button>
          <label className="workout-set-field">
            <input aria-label={`Set ${index + 1} kilogram`} type="number" inputMode="decimal" min={0} step="any"
              value={row.kg} readOnly={locked} placeholder="—" onChange={event => {
                const kg = event.target.value;
                setError('');
                editExercise(previous => ({ ...previous, rows: setActiveWeight(previous.rows, index, kg, timed, !advice) }));
              }} /><span>kg</span>
          </label>
          <label className="workout-set-field">
            <input aria-label={`Set ${index + 1} ${timed ? 'saniye' : 'tekrar'}`} type="number" inputMode="numeric" min={1}
              value={row.count} readOnly={locked} placeholder={timed || oneOff ? '—' : String(weightTargetReps)} onChange={event => {
                const count = event.target.value;
                change({ count, done: row.done && Boolean(readActiveSet({ ...row, count }, index + 1, timed)) });
              }} />
          </label>
          <label className="workout-set-toggle">
            <input aria-label={`Set ${index + 1} tamamlandı`} type="checkbox" checked={row.done} disabled={locked}
              onChange={event => {
                const checked = event.target.checked;
                if (checked && !readActiveSet(row, index + 1, timed)) {
                  setError(`${index + 1}. setin ${timed ? 'süresini' : 'tekrar sayısını'} ve varsa ağırlığını kontrol et.`);
                  return;
                }
                const deadline = checked && (defaultRest !== undefined || !session.restDisabled) && restSeconds > 0 ? Date.now() + restSeconds * 1000 : undefined;
                if (deadline) { void updateRestNotification(deadline); armRestSound(); }
                const rest = deadline || session.restSetId === row.id
                  ? { restUntil: deadline, restStartedAt: deadline ? deadline - restSeconds * 1000 : undefined, restSetId: deadline ? row.id : undefined } : undefined;
                change({ done: checked }, rest);
              }} />
            <span className="workout-set-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4 10-10" /></svg></span>
          </label>
        </div>;
      })}
    </div>
    <PreviousSetButton key={JSON.stringify([exercise.id, exercise.name])}
      disabled={locked || busy} reference={previousSet ? (completedSet ? 'Bu seans' : 'Son antrenman') + ' · ' + setLabel(previousSet) : undefined} onLoad={loadPreviousSet} />
    <div className="workout-set-footer">
      <nav className="workout-stepper" aria-label="Hareketler arasında gezin">
        <button type="button" aria-label="Önceki hareket" disabled={!session.index} onClick={() => selectMovement(session.exercises[session.index - 1]?.id)}>
          <ArrowLeft size={20} aria-hidden="true" /><span>Önceki</span>
        </button>
        <span aria-hidden="true">{session.index + 1}<small> / {session.exercises.length}</small></span>
        <button type="button" aria-label="Sonraki hareket" disabled={session.index + 1 === session.exercises.length} onClick={() => selectMovement(session.exercises[session.index + 1]?.id)}>
          <span>Sonraki</span><ArrowRight size={20} aria-hidden="true" />
        </button>
      </nav>

    </div>
    <Feedback message={error || status} />
    <div className="feature-actions workout-secondary-actions">
      {!locked && <button type="button" className="secondary" onClick={() => setDiscarding(true)}>Oturumu iptal et</button>}
    </div>
    <div className="workout-finish-action">
      <button className="session-finish" type="button" disabled={busy || locked} onClick={() => {
        if (!done) { setError('Önce en az bir set tamamla.'); return; }
        if (oneOff || incomplete) setFinishing(true);
        else onFinish();
      }}><Flag size={24}/><span><strong>Antrenmanı bitir</strong><small>{done} / {rows.length} set tamamlandı</small></span><ChevronRight size={20}/></button>
    </div>
    {finishing && <FormDialog open title="Seansı tamamla" saving={busy} submitLabel={incomplete ? "Yine de bitir" : "Kaydet"}
      onClose={()=>setFinishing(false)} onSave={async data=>{onFinish(String(data.get("workoutName") ?? ""));return true;}}
      actions={!incomplete ? undefined : close=><button type="button" className="secondary" onClick={()=>{
        const first=session.exercises.find(e=>!completeExercise(e)); close(); if(first) selectMovement(first.id);
      }}>Kalan hareketlere dön</button>}>
      {oneOff && <>
        <time dateTime={session.date}>{session.date.split('-').reverse().join('.')}</time>
        <label>Antrenman adı<input name="workoutName" maxLength={60} placeholder="Örn. İtiş veya Çekiş"
          defaultValue={session.program.name === 'Bugüne özel antrenman' ? '' : session.program.name}/></label>
      </>}
      {incomplete && <p>{session.exercises.filter(e=>!completeExercise(e)).length} hareket tamamlanmadı. Kalan hareketleri yapmak ister misin?</p>}
    </FormDialog>}
    {adding && <ExerciseCatalogDialog store={store} selected={session.planIndex} onClose={()=>setAdding(false)}/>}
    <DismissibleDialog ref={queueDialog} className="dialog" aria-label="Oturum hareketleri">
      <div className="row between">
        <h2>Hareketler</h2>
        <DialogClose onClick={() => queueDialog.current?.close()} />
      </div>
      <button className="secondary" disabled={locked} onClick={()=>{queueDialog.current?.close();setAdding(true);}}><Plus/> Seansa hareket ekle</button>
      <SessionQueue session={session} beforeMenu={()=>queueDialog.current?.close()} choose={id => {
        queueDialog.current?.close();
        selectMovement(id);
      }} />
    </DismissibleDialog>
    <DismissibleDialog ref={setMenu} className="dialog workout-set-menu" aria-label="Set işlemleri"
      onClose={() => setSelectedSet(undefined)}>
      <div className="row between">
        <h2>{selectedIndex + 1}. set</h2>
        <DialogClose onClick={() => setMenu.current?.close()} />
      </div>
      <p>Değişiklikler yalnızca bu antrenman için geçerli.</p>
      <button type="button" className="secondary" disabled={locked || exercise.rows.length >= 30}
        onClick={() => applySetAction('duplicate')}><Copy size={18}/>Seti çoğalt</button>
      <button type="button" className="secondary" disabled={locked}
        onClick={() => applySetAction('delete')}><Trash2 size={18}/>Seti sil</button>
    </DismissibleDialog>
    <FormDialog saving={false} open={discarding} title="Oturum iptal edilsin mi?" submitLabel="Oturumu iptal et" onClose={() => setDiscarding(false)}
      onSave={async () => { onDiscard(); return true; }}><p>Tamamlanan setler geçmişte kalır. Açık setler kaldırılır.</p></FormDialog>
  </div>;
}

function SessionQueue({session,choose,beforeMenu}: {session: ActiveSession; beforeMenu:()=>void; choose: (id:string)=>void}) {
  const list = useRef<HTMLDivElement>(null);
  const offsets = useRef(new Map<string,number>());
  const ordered = session.exercises;
  const order = ordered.map(e=>e.id).join(',');
  React.useLayoutEffect(()=>{
    if (!list.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const positions = Array.from(list.current.querySelectorAll('button'), button=>({button,top:button.offsetTop}));
    for (const {button,top} of positions) {
      const delta = (offsets.current.get(button.value) ?? top) - top;
      offsets.current.set(button.value,top);
      if (delta) button.animate([{translate:'0 '+delta+'px'},{translate:'none'}],
        {duration:270,easing:'cubic-bezier(.2,0,0,1)'});
    }
  },[order]);
  return <div ref={list} className="session-queue" aria-label="Oturum sırası">
    {ordered.map(e=><MovementButton beforeMenu={beforeMenu} id={e.id!} key={e.id} type="button" value={e.id} aria-current={e.id===session.activeId}
      onClick={()=>choose(e.id!)}>{e.name}<span>{completeExercise(e)?'✓ ':''}{e.rows.filter(r=>r.done).length}/{e.rows.length}</span></MovementButton>)}
  </div>;
}
