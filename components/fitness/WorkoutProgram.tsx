import React, { useId, useMemo, useState } from 'react';
import { dateLabel, Day, FitnessStore, Lift, LiftSet, WorkoutEntry } from './data';
import { Feedback, Field, FormDialog, Icon, Title } from './ui';
import { accountPlan, dateFilter, planDayIndex, planGroups, PlanDay, PlannedExercise } from './workoutPlan';

import { ProgramEditor } from './ProgramEditor';
import { findRecordedSet, liftSessions, metric, recordedLifts, recordedNumber, recordedSets, recordedWorkouts, setCountLabel, setLabel, shiftDate, weightIncrease } from './trainingMetrics';

type SetDraft = { kg: string; count: string };
type ExerciseDraft = { rows: SetDraft[]; overrides: Set<string> };
const restOptions = [0, 60, 90, 120, 150, 180, 240, 300];
const minutesFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

function setDraft(set?: LiftSet): SetDraft {
  const count = set && ('seconds' in set ? set.seconds : set.reps);
  return {
    kg: recordedNumber(set?.kg)?.toString() ?? '',
    count: recordedNumber(count)?.toString() ?? '',
  };
}

function ExerciseRow({ exercise, lifts, previous, readOnly, onSave }: {
  exercise: PlannedExercise; lifts: Lift[]; previous: Lift[]; readOnly: boolean; onSave: (lift: Lift, isNew: boolean) => Promise<boolean>;
}) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState(() => lifts.find(lift => exercise.options.includes(lift.name))?.name ?? exercise.options[0]);
  const [drafts, setDrafts] = useState(() => new Map<string, ExerciseDraft>());
  const [error, setError] = useState('');
  const [savingSet, setSavingSet] = useState(false);
  const savedSets = recordedSets(lifts.find(lift => lift.name === name));
  const savedRows = Array.from({ length: exercise.sets }, (_, index) => findRecordedSet(savedSets, index + 1));
  const timed = name === exercise.timedOption;
  const lastSets = recordedSets(previous.find(lift => lift.name === name)).filter(set => ('seconds' in set) === timed);
  const initialDraft = {
    rows: savedRows.map((set, index) => setDraft(set)),
    overrides: new Set<string>(),
  };
  const draft = drafts.get(name) ?? initialDraft;
  const suggestion = timed ? undefined : weightIncrease(lastSets, exercise.sets, exercise.target ?? '', exercise.weightStepKg ?? 2.5);
  const countLabel = timed ? 'Süre (sn)' : 'Tekrar';
  const title = name !== exercise.options[0] || drafts.has(name) || savedSets.length ? name : exercise.options.join(' veya ');

  function updateSet(index: number, field: keyof SetDraft, value: string, propagate = true) {
    setError('');
    setDrafts(previous => {
      const current = previous.get(name) ?? initialDraft;
      const overrides = new Set(current.overrides);
      if (index > 0 || !propagate) overrides.add(`${index}-${field}`);
      const rows = current.rows.map((row, i) =>
        i === index || (propagate && index === 0 && !savedRows[i] && !overrides.has(`${i}-${field}`)) ? { ...row, [field]: value } : row,
      );
      return new Map(previous).set(name, { rows, overrides });
    });
  }

  async function saveSet(index: number) {
    const row = draft.rows[index];
    const count = Number(row.count);
    const kg = row.kg === '' ? undefined : Number(row.kg);
    if (!Number.isInteger(count) || count < 1) {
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
    setSavingSet(true);
    try {
      if (!await onSave({ name, group: exercise.group, sets: [set] }, !savedRows[index])) {
        setError('Set kaydedilemedi. Tekrar dene.');
      }
    } finally {
      setSavingSet(false);
    }
  }

  return <li className="program-exercise">
    <button className="program-exercise-toggle" type="button" aria-expanded={expanded} aria-controls={panelId}
      onClick={() => setExpanded(!expanded)}>
      <span className="program-exercise-name"><strong>{title}</strong><small>{exercise.group}</small></span>
      <span className="program-target">{exercise.target ? `${exercise.sets} × ${exercise.target}` : `${exercise.sets} set`}</span>
      <span className="set-dots" aria-label={`${savedSets.length} / ${exercise.sets} set kaydedildi`}>
        {savedRows.map((set, index) => <i key={index} className={set ? 'saved' : undefined} />)}
      </span>
      <span className="program-chevron"><Icon name="chevron" size={17} /></span>
    </button>
    <div id={panelId} hidden={!expanded} inert={!expanded} className="program-set-panel">{expanded && <>
      {exercise.options.length > 1 && <label className="program-option">Hareket
        <select value={name} onChange={event => { setName(event.target.value); setError(''); }}>
          {exercise.options.map(option => <option key={option}>{option}</option>)}
        </select>
      </label>}
      {suggestion && <aside className="program-weight-suggestion">
        <strong>Önerilen ağırlık · {metric(suggestion.kg)} kg</strong>
        <small>Geçen sefer {exercise.sets} setin tamamında {suggestion.upper} tekrar hedefine ulaştın. +{metric(suggestion.step)} kg öneriliyor.</small>
      </aside>}
      {draft.rows.map((row, index) => {
        const saved = savedRows[index];
        const previousSet = findRecordedSet(lastSets, index + 1);
        const previousKg = recordedNumber(previousSet?.kg);
        const original = setDraft(saved);
        const unchanged = !!saved && row.kg === original.kg && row.count === original.count;
        const action = unchanged ? 'set kaydedildi' : saved ? 'seti güncelle' : 'seti kaydet';
        return <form className="program-set-row" key={index} onSubmit={event => {
          event.preventDefault();
          if (!readOnly && !unchanged && !savingSet) void saveSet(index);
        }}>
          <span>{index + 1}. set</span>
          <label className="program-set-input">
            <input type="number" min={0} step="any" inputMode="decimal" readOnly={readOnly} value={row.kg} placeholder="—"
              aria-label={`${name}, ${index + 1}. set, ağırlık (kg)`}
              onChange={event => updateSet(index, 'kg', event.target.value)} />
            <span aria-hidden="true">kg</span>
          </label>
          <label className="program-set-input">
            <input type="number" min={1} step={1} inputMode="numeric" readOnly={readOnly} value={row.count} placeholder={timed ? '—' : exercise.target?.split('–')[0]}
              aria-label={`${name}, ${index + 1}. set, ${countLabel}`}
              onChange={event => updateSet(index, 'count', event.target.value)} />
            <span aria-hidden="true">{timed ? 'sn' : 'tekrar'}</span>
          </label>
          <button className="program-set-confirm" type="submit" data-saved={unchanged} disabled={readOnly || unchanged || savingSet}
            aria-label={`${name}, ${index + 1}. ${action}`} title={`${index + 1}. ${action}`}>
            <Icon name="check" size={19} />
          </button>
          {(previousSet || suggestion) && <div className="program-set-reference">
            {previousSet && <small>Geçen sefer · {setLabel(previousSet)}</small>}
            {!saved && !readOnly && <>
              {previousKg !== undefined && previousKg >= 0 && <button type="button" className="secondary"
                onClick={() => updateSet(index, 'kg', String(previousKg), false)}
                aria-label={`${index + 1}. sete önceki ağırlığı al`}>Önceki kiloyu al</button>}
              {suggestion && <button type="button" className="secondary"
                onClick={() => updateSet(index, 'kg', String(suggestion.kg), false)}
                aria-label={`${index + 1}. sete önerilen ağırlığı al`}>{metric(suggestion.kg)} kg kullan</button>}
            </>}
          </div>}
        </form>;
      })}
      <Feedback className="program-set-error" message={error} />
    </>}</div>
  </li>;
}

function ProgramDay({ store, program, date, onSet }: {
  store: FitnessStore; program: PlanDay; date: string; onSet: () => void;
}) {
  const [logDate, setLogDate] = useState(date);
  return <article className="card stack program-card">
    <div className="program-heading"><h2>{program.day} <span>·</span> {program.name}</h2></div>
    <label className="program-date">Kayıt tarihi
      <span className="program-date-field">
        <span aria-hidden="true">{logDate ? logDate.split('-').reverse().join('/') : 'gg/aa/yyyy'}</span>
        <Icon name="calendar" size={17} />
        <input type="date" aria-label="Kayıt tarihi" value={logDate} max={date} disabled={store.saving}
          onClick={event => event.currentTarget.showPicker?.()}
          onChange={event => setLogDate(event.target.value)} />
      </span>
    </label>
    {logDate && logDate <= date && <ProgramSets key={logDate} date={logDate} program={program} store={store} onSet={logDate === date ? onSet : undefined} />}
  </article>;
}

function findProgramWorkout(workouts: WorkoutEntry[] = [], program: PlanDay) {
  const id = program.id ?? program.day;
  const identified = workouts.find(entry => entry?.programId === id)
    ?? workouts.find(entry => entry && !entry.programId && entry.programDay === id);
  if (identified) return identified;

  for (let index = workouts.length - 1; index >= 0; index--) {
    const entry = workouts[index];
    if (entry && !entry.programId && !entry.programDay && entry.name === program.name && recordedLifts(entry).length) return entry;
  }
}

function ExtraExerciseDialog({ lift, store, onClose, onSave }: {
  lift?: Lift; store: FitnessStore; onClose: () => void; onSave: (lift: Lift) => Promise<boolean>;
}) {
  const savedSets = recordedSets(lift);
  const [setCount, setSetCount] = useState(Math.max(savedSets.length, 1));
  const [error, setError] = useState('');
  const groupsId = useId();

  return <FormDialog open title={lift ? 'Ekstra hareketi düzenle' : 'Ekstra hareket ekle'} onClose={onClose}
    saving={store.saving} submitDisabled={store.status !== 'ready'} onSave={async form => {
      const name = String(form.get('name')).trim();
      const group = String(form.get('group')).trim();
      if (!name || !group) {
        setError('Hareket adını ve kas grubunu gir.');
        return false;
      }
      const sets: LiftSet[] = [];
      for (let number = 1; number <= setCount; number++) {
        const weight = form.get(`kg-${number}`);
        const kg = weight === '' ? undefined : Number(weight);
        const reps = Number(form.get(`reps-${number}`));
        if (!Number.isSafeInteger(reps) || reps < 1 || (kg !== undefined && (!Number.isFinite(kg) || kg < 0))) {
          setError(`${number}. set için geçerli ağırlık ve tekrar değerleri gir.`);
          return false;
        }
        sets.push({ number, reps, ...(kg === undefined ? {} : { kg }) });
      }
      setError('');
      return onSave({ name, group, sets, customId: lift?.customId ?? crypto.randomUUID() });
    }}>
    <Field name="name" label="Hareket adı" value={lift?.name} text />
    <label>Kas grubu<input name="group" type="text" list={groupsId} defaultValue={lift?.group} maxLength={100} required /></label>
    <datalist id={groupsId}>{planGroups.map(group => <option key={group} value={group} />)}</datalist>
    <fieldset className="extra-set-fields">
      <legend>Setler</legend>
      {Array.from({ length: setCount }, (_, index) => {
        const number = index + 1;
        const saved = savedSets[index];
        return <div className="extra-set-row" key={number}>
          <span>{number}. set</span>
          <Field name={`kg-${number}`} label="Ağırlık (kg)" value={saved?.kg} step={0.01} optional />
          <label>Tekrar<input name={`reps-${number}`} type="number" min={1} step={1} required
            defaultValue={saved && 'reps' in saved ? saved.reps : undefined} /></label>
        </div>;
      })}
      <div className="extra-set-actions">
        <button type="button" className="secondary" onClick={() => setSetCount(count => count + 1)}>
          <Icon name="plus" size={16} /> Set ekle
        </button>
        {setCount > 1 && <button type="button" className="secondary" onClick={() => setSetCount(count => count - 1)}>
          Son seti kaldır
        </button>}
      </div>
    </fieldset>
    <Feedback message={error || store.error} />
  </FormDialog>;
}

function ProgramSets({ store, program, date, onSet }: {
  store: FitnessStore; program: PlanDay; date: string; onSet?: () => void;
}) {
  const history = useMemo(() => liftSessions(store.data.days, shiftDate(date, -1)).reverse(), [store.data.days, date]);
  const [pending, setPending] = useState<Array<(day: Day) => Day>>([]);
  const day = pending.reduce((current, change) => change(current), store.data.days?.[date] ?? {});
  const workout = findProgramWorkout(recordedWorkouts(day), program);
  const malformedRecords = (day.workouts != null && !Array.isArray(day.workouts)) ||
    (workout?.lifts != null && !Array.isArray(workout.lifts));
  const readOnly = store.status !== 'ready' || malformedRecords;
  const [editedMinutes, setEditedMinutes] = useState<string>();
  const [extra, setExtra] = useState<Lift | 'new'>();
  const minutes = editedMinutes ?? recordedNumber(workout?.minutes)?.toString() ?? '';
  const lifts = recordedLifts(workout);
  const plannedLifts = lifts.filter(lift => !lift.customId);
  const extraLifts = lifts.filter(lift => lift.customId);
  const completed = program.exercises.filter(exercise => plannedLifts.some(lift =>
    exercise.group === lift.group && exercise.options.includes(lift.name) && recordedSets(lift).length >= exercise.sets,
  )).length;
  const progress = completed / (program.exercises.length || 1);
  const duration = Number(minutes);
  const invalidDuration = !Number.isInteger(duration) || duration < 0 || duration > 1440;

  async function saveLift(lift: Lift, isNew = false) {
    if (readOnly || invalidDuration) return false;
    const id = crypto.randomUUID();
    const change = (day: Day): Day => {
      const workouts = day.workouts ?? [];
      if (!Array.isArray(workouts)) throw new Error('Invalid workout records');
      const existing = findProgramWorkout(workouts, program);
      const savedLifts = existing?.lifts ?? [];
      if (!Array.isArray(savedLifts)) throw new Error('Invalid lift records');
      const previousLift = savedLifts.find(item => item && (lift.customId
        ? item.customId === lift.customId
        : !item.customId && item.name === lift.name && item.group === lift.group));
      const sets = lift.customId ? lift.sets : [
        ...recordedSets(previousLift).filter(item => recordedNumber(item.number) !== lift.sets[0].number),
        ...lift.sets,
      ].sort((a, b) => a.number - b.number);
      const nextLift = { ...lift, sets };
      const savedMinutes = editedMinutes === undefined ? recordedNumber(existing?.minutes) : duration;
      const nextWorkout = {
        id: existing?.id ?? id,
        name: program.name,
        programDay: program.day,
        programId: program.id ?? program.day,
        lifts: previousLift ? savedLifts.map(item => item === previousLift ? nextLift : item) : [...savedLifts, nextLift],
        ...(typeof savedMinutes === 'number' && savedMinutes > 0 ? { minutes: savedMinutes } : {}),
      };
      return { ...day, workouts: existing ? workouts.map(entry => entry === existing ? nextWorkout : entry) : [...workouts, nextWorkout] };
    };

    setPending(previous => [...previous, change]);
    try {
      const saved = await store.updateDay(date, change, { enqueue: true });
      if (saved && isNew) onSet?.();
      return saved;
    } finally {
      setPending(previous => previous.filter(item => item !== change));
    }
  }

  return <>
    <div className="program-log-toolbar">
      <label>Süre (dk, isteğe bağlı)
        <input type="number" min={0} max={1440} value={minutes} disabled={readOnly || store.saving} placeholder="—"
          aria-invalid={invalidDuration} onChange={event => setEditedMinutes(event.target.value)} />
      </label>
      {program.exercises.length > 0 && <div className="program-progress" role="status" aria-label={`${completed} / ${program.exercises.length} hareket tamamlandı`}
        style={{ '--program-progress': `${progress * 100}%` } as React.CSSProperties}>
        <b>{completed}/{program.exercises.length}</b>
      </div>}
    </div>
    {malformedRecords && <p className="muted" role="status">Bu tarihteki antrenman kayıtları okunamadı. Programı inceleyebilir veya başka bir tarih seçebilirsin.</p>}
    <Feedback className="program-set-error" message={invalidDuration ? 'Süreyi 0 ile 1440 arasında tam sayı olarak gir.' : ''} />
    {program.exercises.length === 0 && <p className="empty">Bu gün için antrenman planlanmadı.</p>}
    {(program.exercises.length > 0 || extraLifts.length > 0) && <ul className="program-list">{program.exercises.map(exercise =>
      <ExerciseRow key={JSON.stringify([exercise.group, exercise.options[0]])} exercise={exercise} lifts={plannedLifts.filter(lift => lift.group === exercise.group)}
        previous={exercise.options.flatMap(name => history.find(({ lift }) =>
          lift.name === name && lift.group === exercise.group && recordedSets(lift).some(set =>
            ('seconds' in set) === (name === exercise.timedOption)))?.lift ?? [])}
        readOnly={readOnly} onSave={saveLift} />,
    )}{extraLifts.map(lift => <li key={lift.customId} className="program-exercise">
      <button className="program-exercise-toggle extra-exercise" type="button" aria-haspopup="dialog"
        disabled={readOnly || store.saving || invalidDuration} onClick={() => setExtra(lift)}>
        <span className="program-exercise-name"><strong>{lift.name}</strong><small>{lift.group} · Ekstra hareket</small></span>
        <span className="program-target">{recordedSets(lift).length} set</span><Icon name="edit" size={17} />
      </button>
    </li>)}</ul>}
    <button type="button" className="secondary extra-exercise-add" aria-haspopup="dialog"
      disabled={readOnly || store.saving || invalidDuration} onClick={() => setExtra('new')}>
      <Icon name="plus" size={18} /> Ekstra hareket ekle
    </button>
    {extra && <ExtraExerciseDialog lift={extra === 'new' ? undefined : extra} store={store}
      onClose={() => setExtra(undefined)} onSave={saveLift} />}
  </>;
}

export function WorkoutProgram({ selected, onSelect, date, store, onStartRest }: {
  selected: number; onSelect: (index: number) => void; date: string; store: FitnessStore; onStartRest: (seconds: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const plan = accountPlan(store.account.workoutPlan);
  const savedRest = recordedNumber(store.account.restSeconds);
  const restSeconds = savedRest !== undefined && restOptions.includes(savedRest) ? savedRest : 120;
  const startRest = () => onStartRest(restSeconds);
  return <div className="stack">
    <div className="feature-actions">
      <button type="button" className="secondary" disabled={store.status !== 'ready' || store.saving}
        onClick={() => setEditing(true)}>Programı düzenle</button>
    </div>
    <label className="workout-rest-setting">
      <span className="workout-rest-icon"><Icon name="clock" size={20} /></span>
      <span className="workout-rest-label">Set arası dinlenme</span>
      <span className="workout-rest-control">
        <select value={restSeconds} disabled={store.status !== 'ready' || store.saving}
          onChange={event => { const restSeconds = Number(event.target.value); void store.updateAccount(() => ({ restSeconds })); }}>
          {restOptions.map(value => <option key={value} value={value}>
            {value ? `${minutesFormat.format(value / 60)} dk` : 'Kapalı'}
          </option>)}
        </select>
        <Icon name="chevron" size={15} />
      </span>
    </label>
    <button type="button" className="secondary" disabled={!restSeconds} onClick={startRest}>
      Dinlenme sayacını başlat
    </button>
    <div className="week-picker" aria-label="Program günü">{plan.map(({ day, name }, index) =>
      <button key={day} type="button" aria-pressed={index === selected} onClick={() => onSelect(index)}>
        <span>{day}</span><small>{index === planDayIndex(date) ? 'Bugün' : name.split(' (')[0]}</small>
      </button>,
    )}</div>
    <ProgramDay key={JSON.stringify(plan[selected])} store={store} program={plan[selected]} date={date} onSet={startRest} />
    {editing && <ProgramEditor store={store} selected={selected} onClose={() => setEditing(false)} />}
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
  return <article className="card stack lift-history">
    <Title icon="dumbbell">Kaldırış geçmişi</Title>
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
  </article>;
}
