import React, { useId, useState } from 'react';
import { dateLabel, Day, FitnessStore, Lift, LiftSet, WorkoutEntry } from './data';
import { Feedback, Field, FormDialog, Icon, Title } from './ui';
import { dateFilter, planDayIndex, planGroups, PlannedExercise, weeklyPlan } from './workoutPlan';

type SetDraft = { kg: string; count: string };
type ExerciseDraft = { rows: SetDraft[]; overrides: Set<string> };

function setDraft(set?: LiftSet): SetDraft {
  return {
    kg: set?.kg?.toString() ?? '',
    count: set ? ('seconds' in set ? set.seconds : set.reps).toString() : '',
  };
}

function ExerciseRow({ exercise, lifts, onSave }: {
  exercise: PlannedExercise; lifts: Lift[]; onSave: (lift: Lift) => Promise<boolean>;
}) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState(() => lifts.find(lift => exercise.options.includes(lift.name))?.name ?? exercise.options[0]);
  const [drafts, setDrafts] = useState<Record<string, ExerciseDraft>>({});
  const [error, setError] = useState('');
  const savedSets = lifts.find(lift => lift.name === name)?.sets ?? [];
  const savedRows = Array.from({ length: exercise.sets }, (_, index) => savedSets.find(set => set.number === index + 1));
  const initialDraft = { rows: savedRows.map(setDraft), overrides: new Set<string>() };
  const draft = drafts[name] ?? initialDraft;
  const timed = name === exercise.timedOption;
  const countLabel = timed ? 'Süre (sn)' : 'Tekrar';
  const title = name !== exercise.options[0] || drafts[name] || savedSets.length ? name : exercise.options.join(' veya ');

  function updateSet(index: number, field: keyof SetDraft, value: string) {
    setError('');
    setDrafts(previous => {
      const current = previous[name] ?? initialDraft;
      const overrides = new Set(current.overrides);
      if (index > 0) overrides.add(`${index}-${field}`);
      const rows = current.rows.map((row, i) =>
        i === index || (index === 0 && !savedRows[i] && !overrides.has(`${i}-${field}`)) ? { ...row, [field]: value } : row,
      );
      return { ...previous, [name]: { rows, overrides } };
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
    if (!await onSave({ name, group: exercise.group, sets: [set] })) {
      setError('Set kaydedilemedi. Tekrar dene.');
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
    <div id={panelId} hidden={!expanded} inert={!expanded} className="program-set-panel">
      {exercise.options.length > 1 && <label className="program-option">Hareket
        <select value={name} onChange={event => { setName(event.target.value); setError(''); }}>
          {exercise.options.map(option => <option key={option}>{option}</option>)}
        </select>
      </label>}
      {draft.rows.map((row, index) => {
        const saved = savedRows[index];
        const original = setDraft(saved);
        const unchanged = !!saved && row.kg === original.kg && row.count === original.count;
        const action = unchanged ? 'set kaydedildi' : saved ? 'seti güncelle' : 'seti kaydet';
        return <form className="program-set-row" key={index} onSubmit={event => {
          event.preventDefault();
          if (!unchanged) void saveSet(index);
        }}>
          <span>{index + 1}. set</span>
          <label className="program-set-input">
            <input type="number" min={0} step="any" inputMode="decimal" value={row.kg} placeholder="—"
              aria-label={`${name}, ${index + 1}. set, ağırlık (kg)`}
              onChange={event => updateSet(index, 'kg', event.target.value)} />
            <span aria-hidden="true">kg</span>
          </label>
          <label className="program-set-input">
            <input type="number" min={1} step={1} inputMode="numeric" value={row.count} placeholder={timed ? '—' : exercise.target?.split('–')[0]}
              aria-label={`${name}, ${index + 1}. set, ${countLabel}`}
              onChange={event => updateSet(index, 'count', event.target.value)} />
            <span aria-hidden="true">{timed ? 'sn' : 'tekrar'}</span>
          </label>
          <button className="program-set-confirm" type="submit" data-saved={unchanged} disabled={unchanged}
            aria-label={`${name}, ${index + 1}. ${action}`} title={`${index + 1}. ${action}`}>
            <Icon name="check" size={19} />
          </button>
        </form>;
      })}
      <Feedback className="program-set-error" message={error} />
    </div>
  </li>;
}

function ProgramDay({ store, selected, date }: { store: FitnessStore; selected: number; date: string }) {
  const program = weeklyPlan[selected];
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
    {logDate && logDate <= date && <ProgramSets key={logDate} date={logDate} selected={selected} store={store} />}
  </article>;
}

function findProgramWorkout(workouts: WorkoutEntry[] = [], program: (typeof weeklyPlan)[number]) {
  return workouts.find(entry => entry.programDay === program.day)
    ?? workouts.filter(entry => !entry.programDay && entry.name === program.name && entry.lifts?.length).at(-1);
}

function ExtraExerciseDialog({ lift, store, onClose, onSave }: {
  lift?: Lift; store: FitnessStore; onClose: () => void; onSave: (lift: Lift) => Promise<boolean>;
}) {
  const [setCount, setSetCount] = useState(lift?.sets.length ?? 1);
  const [error, setError] = useState('');
  const groupsId = useId();

  return <FormDialog open title={lift ? 'Ekstra hareketi düzenle' : 'Ekstra hareket ekle'} onClose={onClose}
    saving={store.saving} onSave={async form => {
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
        const saved = lift?.sets[index];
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

function ProgramSets({ store, selected, date }: { store: FitnessStore; selected: number; date: string }) {
  const program = weeklyPlan[selected];
  const [pending, setPending] = useState<Array<(day: Day) => Day>>([]);
  const day = pending.reduce((current, change) => change(current), store.data.days?.[date] ?? {});
  const workout = findProgramWorkout(day.workouts, program);
  const [editedMinutes, setEditedMinutes] = useState<string>();
  const [extra, setExtra] = useState<Lift | 'new'>();
  const minutes = editedMinutes ?? workout?.minutes?.toString() ?? '';
  const lifts = workout?.lifts ?? [];
  const plannedLifts = lifts.filter(lift => !lift.customId);
  const extraLifts = lifts.filter(lift => lift.customId);
  const completed = program.exercises.filter(exercise => plannedLifts.some(lift =>
    exercise.group === lift.group && exercise.options.includes(lift.name) && lift.sets.length >= exercise.sets,
  )).length;
  const progress = completed / (program.exercises.length || 1);
  const duration = Number(minutes);
  const invalidDuration = !Number.isInteger(duration) || duration < 0 || duration > 1440;

  async function saveLift(lift: Lift) {
    if (invalidDuration) return false;
    const id = crypto.randomUUID();
    const change = (day: Day): Day => {
      const workouts = day.workouts ?? [];
      const existing = findProgramWorkout(workouts, program);
      const savedLifts = existing?.lifts ?? [];
      const previousLift = savedLifts.find(item => lift.customId
        ? item.customId === lift.customId
        : !item.customId && item.name === lift.name && item.group === lift.group);
      const sets = lift.customId ? lift.sets : [
        ...(previousLift?.sets ?? []).filter(item => item.number !== lift.sets[0].number),
        ...lift.sets,
      ].sort((a, b) => a.number - b.number);
      const nextLift = { ...lift, sets };
      const savedMinutes = editedMinutes === undefined ? existing?.minutes : duration;
      const nextWorkout = {
        id: existing?.id ?? id,
        name: program.name,
        programDay: program.day,
        lifts: previousLift ? savedLifts.map(item => item === previousLift ? nextLift : item) : [...savedLifts, nextLift],
        ...(savedMinutes ? { minutes: savedMinutes } : {}),
      };
      return { ...day, workouts: existing ? workouts.map(entry => entry === existing ? nextWorkout : entry) : [...workouts, nextWorkout] };
    };

    setPending(previous => [...previous, change]);
    try {
      return await store.updateDay(date, change, { enqueue: true });
    } finally {
      setPending(previous => previous.filter(item => item !== change));
    }
  }

  return <>
    <div className="program-log-toolbar">
      <label>Süre (dk, isteğe bağlı)
        <input type="number" min={0} max={1440} value={minutes} disabled={store.saving} placeholder="—"
          aria-invalid={invalidDuration} onChange={event => setEditedMinutes(event.target.value)} />
      </label>
      {program.exercises.length > 0 && <div className="program-progress" role="status" aria-label={`${completed} / ${program.exercises.length} hareket tamamlandı`}
        style={{ '--program-progress': `${progress * 100}%` } as React.CSSProperties}>
        <b>{completed}/{program.exercises.length}</b>
      </div>}
    </div>
    <Feedback className="program-set-error" message={invalidDuration ? 'Süreyi 0 ile 1440 arasında tam sayı olarak gir.' : ''} />
    {program.exercises.length === 0 && <p className="empty">Bu gün için antrenman planlanmadı.</p>}
    {(program.exercises.length > 0 || extraLifts.length > 0) && <ul className="program-list">{program.exercises.map(exercise =>
      <ExerciseRow key={exercise.options[0]} exercise={exercise} lifts={plannedLifts.filter(lift => lift.group === exercise.group)}
        onSave={saveLift} />,
    )}{extraLifts.map(lift => <li key={lift.customId} className="program-exercise">
      <button className="program-exercise-toggle extra-exercise" type="button" aria-haspopup="dialog"
        disabled={store.saving || invalidDuration} onClick={() => setExtra(lift)}>
        <span className="program-exercise-name"><strong>{lift.name}</strong><small>{lift.group} · Ekstra hareket</small></span>
        <span className="program-target">{lift.sets.length} set</span><Icon name="edit" size={17} />
      </button>
    </li>)}</ul>}
    <button type="button" className="secondary extra-exercise-add" aria-haspopup="dialog"
      disabled={store.saving || invalidDuration} onClick={() => setExtra('new')}>
      <Icon name="plus" size={18} /> Ekstra hareket ekle
    </button>
    {extra && <ExtraExerciseDialog lift={extra === 'new' ? undefined : extra} store={store}
      onClose={() => setExtra(undefined)} onSave={saveLift} />}
  </>;
}

export function WorkoutProgram({ selected, onSelect, date, store }: {
  selected: number; onSelect: (index: number) => void; date: string; store: FitnessStore;
}) {
  return <div className="stack">
    <div className="week-picker" aria-label="Program günü">{weeklyPlan.map(({ day, name }, index) =>
      <button key={day} type="button" aria-pressed={index === selected} onClick={() => onSelect(index)}>
        <span>{day}</span><small>{index === planDayIndex(date) ? 'Bugün' : name.split(' (')[0]}</small>
      </button>,
    )}</div>
    <ProgramDay key={selected} store={store} selected={selected} date={date} />
  </div>;
}

export function LiftHistory({ days, date }: { days: FitnessStore['data']['days']; date: string }) {
  const [group, setGroup] = useState('');
  const [movement, setMovement] = useState('');
  const [period, setPeriod] = useState('all');
  const [exact, setExact] = useState(date);
  const sessions = Object.entries(days ?? {}).flatMap(([date, day]) => (day.workouts ?? []).flatMap(workout =>
    (workout.lifts ?? []).map((lift, index) => ({ lift, date, workout, key: `${workout.id}-${index}` })),
  ));
  const groups = [...new Set([...planGroups, ...sessions.map(({ lift }) => lift.group)])];
  const exercises = [...new Set([
    ...weeklyPlan.flatMap(day => day.exercises.filter(exercise => exercise.group === group).flatMap(exercise => exercise.options)),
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
    {results.map(({ lift, workout, date, key }) => <section className="lift-record" key={key}>
      <div className="row between"><div><h3>{lift.name}</h3>
        <p className="muted"><time dateTime={date}>{dateLabel(new Date(date + 'T12:00:00'))} {date.slice(0, 4)}</time> · {workout.name}</p>
      </div><strong>{lift.sets.length} set</strong></div>
      <ul>{lift.sets.map(set => <li key={set.number}>
        <span>{set.number}. set</span><b>{set.kg !== undefined ? `${set.kg.toLocaleString('tr-TR')} kg` : '—'}</b>
        <span>{'seconds' in set ? `${set.seconds} sn` : `${set.reps} tekrar`}</span>
      </li>)}</ul>
    </section>)}
  </article>;
}
