import { PlanActions, type PlanTarget } from './MovementActions';
import { movementSlots } from './weekMovements';
import { FlexWeek, weekOrder } from './FlexWeek';
import { exerciseFocus } from './exerciseFocus';
import { MovementButton, SessionTools } from './sessionTools';
import { RearGuide } from './rearDelts';
import { Pencil, Plus, CalendarPlus } from 'lucide-react';
import { MuscleIcon } from './MuscleIcon';
import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { dateLabel, Day, FitnessStore, Lift, LiftSet, WorkoutEntry } from './data';
import { DismissibleDialog, DialogClose, Feedback, Icon } from './ui';
import { accountPlan, completedExercises, dateFilter, isExerciseComplete, planDayIndex, planGroups, PlanDay, PlannedExercise, workoutMatchesPlan } from './workoutPlan';

import { ExerciseCatalogDialog } from './ExerciseCatalogDialog';
import { searchKey } from './exerciseCatalog';
import { ProgramEditor } from './ProgramEditor';
import { weightAdvice } from './intelligence';
import { WarmupPanel, WeightSuggestion } from './IntelligencePanels';
import { findRecordedSet, recordedLifts, recordedNumber, recordedSets, recordedWorkouts, setCountLabel, setLabel, shiftDate, previousWeekSets, lastMatchingSet, previousExerciseSet } from './trainingMetrics';
import { PreviousSetButton } from './WorkoutSessionView';
import { useWorkoutDraft } from './workoutDraft';
import { restLabel, restSecondsSetting } from './restNotification';
import { type ActiveExercise, type ActiveSession, readActiveSet } from './activeWorkout';

type SetDraft = { kg: string; count: string };
type DraftField = { value: string; override?: true };
type DraftRows = Record<number, Partial<Record<keyof SetDraft, DraftField>>>;
type ExerciseDraft = { name: string; sets: Record<string, DraftRows> };

function setDraft(set?: LiftSet): SetDraft {
  const count = set && ('seconds' in set ? set.seconds : set.reps);
  return {
    kg: recordedNumber(set?.kg)?.toString() ?? '',
    count: recordedNumber(count)?.toString() ?? '',
  };
}

function ExerciseRow({ exercise, lifts, completed, workout, days, date, readOnly, onSave, draftKey, onEdit, onHold, restSeconds, alwaysOpen, reveal }: {
  exercise: PlannedExercise; lifts: Lift[]; workout?: WorkoutEntry; days: FitnessStore['data']['days']; date: string; readOnly: boolean; draftKey: string;
  completed: boolean; onSave: (lift: Lift) => Promise<boolean>; onEdit?: () => void; onHold?: () => void; restSeconds?: number; alwaysOpen?: boolean; reveal?: boolean;
}) {
  const panelId = useId();
  const [draft, updateDraft] = useWorkoutDraft<ExerciseDraft>(draftKey);
  const [open, setOpen] = useState(() => Boolean(Object.keys(draft?.sets ?? {}).length));
  const [visited, markVisited] = useState(open || !!alwaysOpen);
  const container = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    if (reveal) {
      markVisited(true);
      setOpen(true);
      container.current?.scrollIntoView({block:'center'});
    }
  }, [reveal]);
  const expanded = alwaysOpen || open;
  const name = draft && exercise.options.includes(draft.name) ? draft.name
    : lifts.find(lift => exercise.options.includes(lift.name))?.name ?? exercise.options[0];
  const [error, setError] = useState('');
  const [savingSet, setSavingSet] = useState<number>();
  const sending = useRef(false);
  const savedSets = recordedSets(lifts.find(lift => lift.name === name));
  const savedRows = Array.from({ length: exercise.sets }, (_, index) => findRecordedSet(savedSets, index + 1));
  const timed = name === exercise.timedOption;
  const lastSets = previousWeekSets(days, date, { name, group: exercise.group }, timed);
  const current = savedRows.findIndex(set => !set);
  const completedSet = lastMatchingSet(savedSets, timed);
  const historySet = previousExerciseSet(days, date, { name, group: exercise.group }, timed, workout?.id);
  const previousSet = completedSet ?? historySet;
  const suggestion = timed || exercise.group === 'Arka omuz' ? undefined : weightAdvice(previousSet, exercise.weightStepKg ?? 2.5);
  const draftRows = draft?.sets[name];
  const rows = savedRows.map((set, index) => {
    const saved = setDraft(set);
    return { kg: draftRows?.[index]?.kg?.value ?? (set ? saved.kg : exercise.startingKg?.toString() ?? ''),
      count: draftRows?.[index]?.count?.value ?? (set ? saved.count : /^\d+$/.test(exercise.target ?? '') ? exercise.target! : '') };
  });
  const countLabel = timed ? 'Süre (sn)' : 'Tekrar';
  const focus = exerciseFocus(exercise.group, name);
  const sameFocus = exercise.options.every(option => exerciseFocus(exercise.group, option) === focus);
  const title = name !== exercise.options[0] || draftRows || savedSets.length || !sameFocus ? name : exercise.options.join(' veya ');

  function updateSet(index: number, field: keyof SetDraft, value: string) {
    setError('');
    updateDraft(previous => {
      const sets = { ...previous?.sets };
      const nextRows = { ...sets[name] };
      for (let i = 0; i < savedRows.length; i++) {
        const override = nextRows[i]?.[field]?.override;
        if (i === index || (field === 'kg' && index === 0 && !suggestion && !savedRows[i] && !override)) {
          nextRows[i] = { ...nextRows[i], [field]: { value, ...(override || index > 0 ? { override: true } : {}) } };
        }
      }
      sets[name] = nextRows;
      return { name, sets };
    });
  }

  async function saveSet(index: number) {
    if (sending.current) return;
    const row = rows[index];
    const count = Number(row.count);
    const kg = row.kg === '' ? undefined : Number(row.kg);
    if (!Number.isSafeInteger(count) || count < 1) {
      setError(`${index + 1}. set için ${timed ? 'süreyi' : 'tekrar sayısını'} gir.`);
      return;
    }
    if (kg !== undefined && (!Number.isFinite(kg) || kg < 0)) {
      setError(`${index + 1}. set için geçerli bir ağırlık gir.`);
      return;
    }
    setError('');
    const set: LiftSet = {
      number: index + 1,
      ...(kg === undefined ? {} : { kg }),
      ...(timed ? { seconds: count } : { reps: count }),
    };
    sending.current = true;
    setSavingSet(index);
    try {
      if (!await onSave({ name, group: exercise.group, sets: [set] })) {
        setError('Set kaydedilemedi. Tekrar dene.');
        return;
      }
      updateDraft(previous => {
        const pending = previous?.sets[name]?.[index];
        if (!previous || !pending) return previous;
        const nextRow = { ...pending };
        for (const field of ['kg', 'count'] as const) {
          if (pending[field]?.value === row[field]) delete nextRow[field];
        }
        const nextRows = { ...previous.sets[name] };
        if (Object.keys(nextRow).length) nextRows[index] = nextRow;
        else delete nextRows[index];
        const sets = { ...previous.sets };
        if (Object.keys(nextRows).length) sets[name] = nextRows;
        else delete sets[name];
        return { ...previous, sets };
      });
    } finally {
      sending.current = false;
      setSavingSet(undefined);
    }
  }

  function loadPreviousSet() {
    if (current < 0) return 'Yüklenecek boş set yok.';
    if (!previousSet) return 'Bu hareket için önceki set yok.';
    const { kg, count } = setDraft(previousSet);
    setError('');
    updateDraft(previous => ({
      name,
      sets: {
        ...previous?.sets,
        [name]: { ...previous?.sets[name], [current]: { kg: { value: kg, override: true }, count: { value: count, override: true } } },
      },
    }));
  }

  function applySuggestedWeight(value: string) {
    setError('');
    updateDraft(previous => {
      const nextRows = { ...previous?.sets[name] };
      savedRows.forEach((saved, index) => {
        if (saved || (!completedSet && index !== current)) return;
        nextRows[index] = { ...nextRows[index], kg: { ...nextRows[index]?.kg, value } };
      });
      return { name, sets: { ...previous?.sets, [name]: nextRows } };
    });
  }

  return <li ref={container} className="workout-exercise" data-complete={completed}>
    {!alwaysOpen && <MovementButton id={draftKey} onHold={onHold ?? (()=>{})} className="workout-exercise-open" type="button" aria-expanded={expanded} aria-controls={panelId}
      aria-label={`${name} set kaydı · ${focus}${completed ? ' · Tamamlandı' : ''}`} onClick={() => {markVisited(true); setOpen(value => !value);}}>
      <span className="workout-exercise-symbol"><MuscleIcon muscle={focus} /></span>
      <span className="workout-exercise-description">
        <strong className="workout-exercise-name">{title}</strong>
        <small>{focus} · {completed ? exercise.sets : savedRows.filter(Boolean).length}/{exercise.sets} set
          {exercise.target ? ` · ${exercise.target} tekrar` : timed ? ' · Süreli' : ''}
          {restSeconds !== undefined && (restSeconds ? ` · ${restLabel(restSeconds)}` : ' · Dinlenme kapalı')}
        </small>
      </span>
      <Icon name="chevron" size={17} />
    </MovementButton>}
    {onEdit && <button className="workout-exercise-edit" type="button" aria-label={`${name} hareketini düzenle`}
      aria-haspopup="dialog" onClick={onEdit}><Pencil size={17} aria-hidden="true" /></button>}
    <div id={panelId} inert={!expanded} className="set-reveal" data-open={!!expanded}><div>{visited && <div className="program-set-panel">
      <RearGuide name={name}/>
      {exercise.options.length > 1 && <label className="program-option">Hareket
        <select value={name} onChange={event => {
          const name = event.target.value;
          updateDraft(previous => ({ name, sets: previous?.sets ?? {} }));
          setError('');
        }}>
          {exercise.options.map(option => <option key={option} value={option}>{option} · {exerciseFocus(exercise.group, option)}</option>)}
        </select>
      </label>}
      {!timed && exercise.group !== 'Arka omuz' && <WeightSuggestion key={JSON.stringify([name, previousSet, suggestion?.kg])}
        advice={suggestion} remaining={Boolean(completedSet)} onApply={applySuggestedWeight}
        disabled={readOnly || savingSet !== undefined || savedRows.every(Boolean)} />}
      {!timed && <WarmupPanel key={"warm-" + name} name={name} previousKg={recordedNumber(historySet?.kg)}
        enteredKg={Number(rows[0]?.kg)} step={exercise.weightStepKg} />}
      {rows.map((row, index) => {
        const saved = savedRows[index];
        const previousSet = findRecordedSet(lastSets, index + 1);
        const original = setDraft(saved);
        const submitting = savingSet === index;
        const unchanged = !submitting && !!saved && row.kg === original.kg && row.count === original.count;
        const action = submitting ? 'set kaydediliyor' : unchanged ? 'set kaydedildi' : saved ? 'seti güncelle' : 'seti kaydet';
        return <form className="program-set-row" key={index} onSubmit={event => {
          event.preventDefault();
          if (!readOnly && !unchanged && savingSet === undefined) void saveSet(index);
        }}>
          <span>{index + 1}. set</span>
          <label className="program-set-input">
            <input type="number" min={0} step="any" inputMode="decimal" readOnly={readOnly} value={row.kg} placeholder="—"
              aria-label={`${name}, ${index + 1}. set, ağırlık (kg)`}
              onChange={event => updateSet(index, 'kg', event.target.value)} />
            <span aria-hidden="true">kg</span>
          </label>
          <label className="program-set-input">
            <input type="number" min={1} step={1} inputMode="numeric" readOnly={readOnly} value={row.count} placeholder={timed ? '—' : exercise.target?.match(/\d+/)?.[0]}
              aria-label={`${name}, ${index + 1}. set, ${countLabel}`}
              onChange={event => updateSet(index, 'count', event.target.value)} />
            <span aria-hidden="true">{timed ? 'sn' : 'tekrar'}</span>
          </label>
          <button className="program-set-confirm" type="submit" data-saved={unchanged} disabled={readOnly || unchanged || savingSet !== undefined}
            aria-label={`${name}, ${index + 1}. ${action}`} title={`${index + 1}. ${action}`}>
            <Icon name="check" size={19} />
          </button>
          {previousSet && <small className="program-set-reference">Bir hafta önce · {setLabel(previousSet)}</small>}
        </form>;
      })}
      <PreviousSetButton key={name} reference={previousSet ? (completedSet ? 'Bu seans' : 'Son antrenman') + ' · ' + setLabel(previousSet) : undefined} onLoad={loadPreviousSet} disabled={readOnly || savingSet !== undefined} />
      <Feedback className="program-set-error" message={error} />
    </div>}</div></div>
  </li>;
}

function findProgramWorkout(workouts: WorkoutEntry[] = [], program: PlanDay) {
  const id = program.id ?? program.day;
  // Timed sessions are separate records. Inline edits belong to the day's set log.
  const logs = workouts.filter(entry => entry && !entry.inProgress && entry.durationSeconds === undefined);
  return logs.find(entry => entry.programId === id)
    ?? logs.find(entry => !entry.programId && entry.programDay === id)
    ?? [...logs].reverse().find(entry => !entry.programId && !entry.programDay && entry.name === program.name && recordedLifts(entry).length);
}

function ProgramExercise({ store, program, exercise, date, draftScope, onEdit, onHold, restSeconds, alwaysOpen, reveal }: {
  store: FitnessStore; program: PlanDay; exercise: PlannedExercise; date: string; draftScope: string;
  onEdit?: () => void; onHold?: () => void; restSeconds?: number; alwaysOpen?: boolean; reveal?: boolean;
}) {
  const day = store.data.days?.[date];
  const workouts = recordedWorkouts(day);
  const workout = findProgramWorkout(workouts, program);
  const lifts = recordedLifts(workout).filter(lift => !lift.customId && lift.group === exercise.group);
  const completed = isExerciseComplete(exercise, lifts) || workouts.some(entry =>
    entry.durationSeconds !== undefined && workoutMatchesPlan(entry, program) && isExerciseComplete(exercise, recordedLifts(entry)));
  const readOnly = store.status !== 'ready' || (day?.workouts != null && !Array.isArray(day.workouts))
    || (workout?.lifts != null && !Array.isArray(workout.lifts));
  const draftKey = `${draftScope}:program:${JSON.stringify(program.id ?? program.day)}:sets:${date}:${JSON.stringify([exercise.group, exercise.options[0]])}`;

  async function saveLift(lift: Lift) {
    if (readOnly) return false;
    const id = crypto.randomUUID();
    return store.updateDay(date, (previous: Day) => {
      const workouts = previous.workouts ?? [];
      if (!Array.isArray(workouts)) throw new Error('Invalid workout records');
      const existing = findProgramWorkout(workouts, program);
      const savedLifts = existing?.lifts ?? [];
      if (!Array.isArray(savedLifts)) throw new Error('Invalid lift records');
      const previousLift = savedLifts.find(item => item && !item.customId && item.name === lift.name && item.group === lift.group);
      const [set] = lift.sets;
      const sets = [...recordedSets(previousLift).filter(item => recordedNumber(item.number) !== set.number), set]
        .sort((a, b) => a.number - b.number);
      const nextLift = { ...lift, sets };
      const nextLifts = previousLift ? savedLifts.map(item => item === previousLift ? nextLift : item) : [...savedLifts, nextLift];
      const nextWorkout = {
        ...existing, id: existing?.id ?? id, name: program.name, programDay: program.day, programId: program.id ?? program.day,
        lifts: nextLifts, completed: completedExercises(program, nextLifts) === program.exercises.length,
      };
      return { ...previous, workouts: existing ? workouts.map(entry => entry === existing ? nextWorkout : entry) : [...workouts, nextWorkout] };
    }, { enqueue: true });
  }

  return <ExerciseRow key={draftKey} draftKey={draftKey} exercise={exercise} lifts={lifts} workout={workout} date={date} days={store.data.days}
    completed={completed} readOnly={readOnly} onSave={saveLift} onEdit={onEdit} onHold={onHold} restSeconds={restSeconds} alwaysOpen={alwaysOpen} reveal={reveal} />;
}

function ActiveProgramExercise({ exercise, restSeconds, onOpen, onEdit }: {
  exercise: ActiveExercise; restSeconds?: number; onOpen: () => void; onEdit?: () => void;
}) {
  const timed = exercise.name === exercise.timedOption;
  const focus = exerciseFocus(exercise.group, exercise.name);
  const completed = exercise.rows.filter((row, index) => row.done && readActiveSet(row, index + 1, timed)).length;
  const complete = completed > 0 && completed === exercise.rows.length;
  return <li className="workout-exercise" data-complete={complete}>
    <MovementButton id={exercise.id!} className="workout-exercise-open" type="button" onClick={onOpen}>
      <span className="workout-exercise-symbol"><MuscleIcon muscle={focus} /></span>
      <span className="workout-exercise-description">
        <strong className="workout-exercise-name">{exercise.name}</strong>
        {complete && <span className="sr-only">Tamamlandı</span>}
        <small>{focus} · {completed}/{exercise.rows.length} set
          {timed ? ' · Süreli' : exercise.target ? ` · ${exercise.target} tekrar` : ''}
          {restSeconds ? ` · ${restLabel(restSeconds)}` : ' · Dinlenme kapalı'}
        </small>
      </span>
      <Icon name="chevron" size={17} />
    </MovementButton>
    {onEdit && <button className="workout-exercise-edit" type="button" aria-label={`${exercise.name} hareketini düzenle`}
      aria-haspopup="dialog" onClick={onEdit}><Pencil size={17} aria-hidden="true" /></button>}
  </li>;
}

export function QuickWorkoutLog({ store, date, draftScope, onClose }: {
  store: FitnessStore; date: string; draftScope: string; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [group, setGroup] = useState('');
  const [selection, setSelection] = useState('');
  const [query, setQuery] = useState('');
  const [catalogOpen, setCatalogOpen] = useState(false);
  const plan = accountPlan(store.account.workoutPlan);
  const today = planDayIndex(date);
  const groups = [...new Set(plan.flatMap(day => day.exercises.map(exercise => exercise.group)))].sort((a, b) => a.localeCompare(b, 'tr'));
  const choices = new Map<string, { program: PlanDay; exercise: PlannedExercise }>();
  for (const program of [plan[weekOrder(store.data,date)[today]], ...plan]) {
    for (const exercise of program.exercises.filter(item => item.group === group)) {
      for (const name of exercise.options) {
        if (!choices.has(name)) choices.set(name, { program, exercise: { ...exercise, options: [name] } });
      }
    }
  }
  const selected = choices.get(selection);

  useLayoutEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);

  return <DismissibleDialog className="dialog quick-workout-log" ref={dialog} aria-labelledby={titleId} onClose={onClose}>
    <div className="row between"><h2 id={titleId}>Hızlı set kaydı</h2><DialogClose onClick={() => dialog.current?.close()} /></div>
    {!groups.length && <p>Önce programına bir hareket ekle.</p>}
    <label>Kategori<select aria-label="Kategori" value={group} onChange={event => { setGroup(event.target.value); setSelection(''); }}>
      <option value="">Kategori seç</option>
      {groups.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <label>Hareket ara<input type="search" value={query} onChange={event => { setQuery(event.target.value); setSelection(''); }} /></label>
    <button type="button" className="secondary" onClick={() => setCatalogOpen(true)}>Veritabanından hareket ekle</button>
    {catalogOpen && <ExerciseCatalogDialog store={store} selected={weekOrder(store.data,date)[today]} initialQuery={query} initialGroup={group} onSessionSaved={onClose} onClose={() => setCatalogOpen(false)} />}
    <label>Hareket<select aria-label="Hareket" value={selection} disabled={!group} onChange={event => setSelection(event.target.value)}>
      <option value="">Hareket seç</option>
      {[...choices.keys()].filter(name => searchKey(name).startsWith(searchKey(query))).sort((a, b) => a.localeCompare(b, 'tr')).map(name => <option key={name}>{name}</option>)}
    </select></label>
    {selected && <ul className="workout-exercises">
      <ProgramExercise key={selection} store={store} date={date} draftScope={draftScope}
        program={selected.program} exercise={selected.exercise} alwaysOpen />
    </ul>}
  </DismissibleDialog>;
}

const weekdayNames = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export function WorkoutProgram({ selected, onSelect, date, store, draftScope, onStart, onToday,
  session, tools, plan, restSeconds, canStart }: {
  selected: number; onSelect: (index: number) => void; date: string; store: FitnessStore;
  onToday: (items: PlannedExercise[]) => void; draftScope: string; onStart: (id?: string) => void; session?: ActiveSession; tools: React.ReactNode;
  plan: readonly PlanDay[]; restSeconds?: number; canStart: boolean;
}) {
  const [opened,setOpened] = useState<{day:number;name:string;group:string}>();
  const sessionTools = React.useContext(SessionTools);
  const [editing, setEditing] = useState<number | 'new' | 'all' | 'today'>();
  const [target,setTarget] = useState<PlanTarget>();
  const sourceDay = weekOrder(store.data,date)[selected];
  const slots = movementSlots(accountPlan(store.account.workoutPlan)[sourceDay], sourceDay, store.data, date);
  const program = plan[selected] ?? plan[planDayIndex(date)];
  const activeProgram = session?.planIndex === selected ? session : undefined;
  const today = planDayIndex(date);
  const canEdit = store.status === 'ready' && !store.saving;
  const setCount = program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);

  return <div className="expressive-workout program-screen">
    <div className="workout-week" aria-label="Program günü">
      {plan.map(({ day, exercises }, index) => <button key={day} type="button" aria-label={day} aria-pressed={index === selected}
        onClick={() => onSelect(index)}>
        <span>{weekdayNames[index]}</span><b>{Number(shiftDate(date, index - today).slice(-2))}</b>
        <span aria-hidden="true">{exercises.length ? '●' : '○'}</span>
      </button>)}
    </div>
    <section className="workout-hero" key={program.day}>
      <small>{selected === today ? 'Bugünkü program' : `${weekdayNames[selected]} · Program`}</small>
      <FlexWeek store={store} date={date} index={selected} activeDate={session?.date}/><h2>{activeProgram?.program.name ?? program.name}</h2>
      <div className="program-counts"><span>{activeProgram?.exercises.length ?? program.exercises.length} hareket</span><span>{activeProgram ? activeProgram.exercises.reduce((n,e)=>n+e.rows.length,0) : setCount} set</span></div>
      <button type="button" className="workout-cta" disabled={!session && (!setCount || !canStart)}
        onClick={() => onStart()}><Icon name="play" size={19} />{session ? 'Antrenmana devam et' : 'Antrenmana başla'}</button>
    </section>
    <div className="workout-sectionhead"><h2>Hareketler</h2>
      <button className="secondary" type="button" aria-label="Egzersiz veritabanından hareket ekle"
        aria-haspopup="dialog" onClick={() => setEditing('new')}><Plus size={18} aria-hidden="true" /> Hareket ekle</button>
    </div>
    {activeProgram ? <ul className="workout-exercises" key={activeProgram.id}>
      {activeProgram.exercises.map(exercise => {
        return <ActiveProgramExercise key={exercise.id} exercise={exercise}
          restSeconds={restSeconds ?? (activeProgram.restDisabled ? undefined : restSecondsSetting(activeProgram.restSeconds ?? exercise.restSeconds))}
          onOpen={() => onStart(exercise.id)} onEdit={!activeProgram.finish ? () => sessionTools.menu(exercise.id!) : undefined} />;
      })}
    </ul> : program.exercises.length ? <ul className="workout-exercises" key={selected}>
      {program.exercises.map((exercise, index) => <ProgramExercise
        key={JSON.stringify([exercise.group, exercise.options, index])}
        exercise={exercise} program={program} date={date} store={store} draftScope={draftScope}
        reveal={opened?.day === selected && opened.group === exercise.group && exercise.options.includes(opened.name)}
        restSeconds={restSeconds ?? restSecondsSetting(exercise.restSeconds)} onHold={canEdit && slots[index] ? ()=>setTarget({day:sourceDay,key:slots[index].key,date,exercise}) : undefined}
        onEdit={canEdit && slots[index] ? () => slots[index].temporary
          ? setTarget({day:sourceDay,key:slots[index].key,date,exercise}) : setEditing(slots[index].index) : undefined} />)}
    </ul> : <p>Bu gün için planlanmış hareket yok.</p>}
    <details className="workout-tools">
      <summary><span className="workout-tool-icon"><Icon name="settings" size={24}/></span><span><b>Antrenman araçları</b><small>Program, geçmiş ve istatistik</small></span><Icon name="chevron" size={20}/></summary>
      <div className="workout-secondary-actions">
        {tools}
        <div className="workout-tool-grid program-tools">
        <button type="button" className="secondary" onClick={() => setEditing('new')}><Icon name="dumbbell" /> Egzersiz veritabanı</button>
        <button type="button" className="secondary" disabled={!canEdit} onClick={() => setEditing('all')}><Pencil size={20}/>Programı düzenle</button>
        </div>
        <button type="button" className="secondary today-program" disabled={!!session || !canEdit}
          onClick={() => setEditing('today')}>
          <CalendarPlus size={24}/><span>Bugüne özel program<small>{session ? 'Önce açık seansı tamamla' : 'Haftalık programın değişmez'}</small></span>
        </button>
      </div>
    </details>
    {target && <PlanActions target={target} store={store} close={()=>setTarget(undefined)}/>}
    {editing === 'new' && <ExerciseCatalogDialog store={store} planOnly={!!session && !activeProgram}
      onAdded={(day,item)=>{const display=weekOrder(store.data,date).indexOf(day);onSelect(display);setOpened({day:display,...item});}}
      selected={weekOrder(store.data,date)[selected]} onClose={() => setEditing(undefined)} />}
    {editing === 'today' && <ExerciseCatalogDialog key={date} store={store} selected={today}
      todayDraft={draftScope + ':today'} onToday={onToday} onClose={() => setEditing(undefined)}/>}
    {editing !== undefined && editing !== 'new' && editing !== 'today' && <ProgramEditor store={store} selected={weekOrder(store.data,date)[selected]} initialExercise={editing === 'all' ? undefined : editing}
      onClose={() => setEditing(undefined)} />}
  </div>;
}

export function LiftHistory({ days, date, plan }: { days: FitnessStore['data']['days']; date: string; plan: readonly PlanDay[] }) {
  const [group, setGroup] = useState('');
  const [movement, setMovement] = useState('');
  const [period, setPeriod] = useState('all');
  const [exact, setExact] = useState(date);
  const sessions = Object.entries(days ?? {}).flatMap(([date, day]) => recordedWorkouts(day).flatMap(workout =>
    recordedLifts(workout).map((lift, index) => ({ lift, date, workout, key: `${workout.id}-${index}` })),
  ));
  const planned = plan.flatMap(day => day.exercises);
  const groups = [...new Set([...planGroups, ...planned.map(exercise => exercise.group), ...sessions.map(({ lift }) => lift.group)])];
  const exercises = [...new Set([
    ...planned.filter(exercise => exercise.group === group).flatMap(exercise => exercise.options),
    ...sessions.filter(({ lift }) => lift.group === group).map(({ lift }) => lift.name),
  ])].sort((a, b) => a.localeCompare(b, 'tr'));
  const inPeriod = dateFilter(date, period, exact);
  const results = sessions.filter(session => session.lift.group === group &&
    (!movement || session.lift.name === movement) && inPeriod(session.date)).sort((a, b) => b.date.localeCompare(a.date));
  return <div className="stack lift-history">
    <div className="filter-grid">
      <label>Kas grubu<select value={group} onChange={event => { setGroup(event.target.value); setMovement(''); }}>
        <option value="">Kas grubu seç</option>
        {groups.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Hareket<select value={movement} disabled={!group} onChange={event => setMovement(event.target.value)}>
        <option value="">Tüm hareketler</option>
        {exercises.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Tarih aralığı<select value={period} onChange={event => setPeriod(event.target.value)}>
        <option value="all">Tüm zamanlar</option>
        <option value="week">Geçen hafta</option>
        <option value="month">Son 1 ay</option>
        <option value="date">Belirli tarih</option>
      </select></label>
      {period === 'date' && <label>Tarih<input type="date" value={exact} max={date} onChange={event => setExact(event.target.value)} /></label>}
    </div>
    {!results.length && <p className="empty">{group ? 'Bu filtrelere uyan kaldırış kaydı yok.' : 'Kaldırışları görmek için kas grubu seç.'}</p>}
    {results.map(({ lift, workout, date, key }) => {
      const sets = recordedSets(lift);
      return <section className="lift-record" key={key}>
        <div className="row between"><div><h3>{lift.name}</h3>
          <p className="muted"><time dateTime={date}>{dateLabel(new Date(date + 'T12:00:00'))} {date.slice(0, 4)}</time> · {workout.name}</p>
        </div><strong>{sets.length} set</strong></div>
        <ul>{sets.map((set, index) => {
          const number = recordedNumber(set.number);
          const kg = recordedNumber(set.kg);
          return <li key={number ?? index}>
            <span>{number === undefined ? 'Set' : `${number}. set`}</span>
            <b>{kg === undefined ? '—' : `${kg.toLocaleString('tr-TR')} kg`}</b>
            <span>{setCountLabel(set)}</span>
          </li>;
        })}</ul>
      </section>;
    })}
  </div>;
}
