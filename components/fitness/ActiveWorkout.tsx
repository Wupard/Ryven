import { ArrowLeft, ArrowRight } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { type ActiveSession, emptySet, readActiveSet, setActiveWeight } from './activeWorkout';
import type { FitnessStore } from './data';
import { weightAdvice } from './intelligence';
import { WarmupPanel, WeightSuggestion } from './IntelligencePanels';
import { findRecordedSet, previousWeekSets, recordedNumber } from './trainingMetrics';
import { updateRestNotification } from './restNotification';
import { Feedback, FormDialog, Icon } from './ui';

export function WorkoutFlower() {
  return <svg className="workout-flower" viewBox="0 0 100 100" aria-hidden="true">
    <path fill="currentColor" d="M50 3Q65 0 69 18Q91 9 83 32Q104 50 83 68Q91 91 69 82Q50 104 31 82Q9 91 17 68Q-4 50 17 32Q9 9 31 18Q35 0 50 3Z" />
  </svg>;
}

export function PreviousWeekButton({ available, disabled, onLoad, unavailableLabel = 'Bir hafta önce bu hareket için kayıt yok.' }: {
  available: boolean; disabled?: boolean; onLoad: () => void; unavailableLabel?: string;
}) {
  return <div className="previous-week-action">
    <button type="button" className="ryven-list-toggle" disabled={disabled || !available} onClick={onLoad}>
      <Icon name="clock" size={20} /> Bir hafta önceki veriyi yükle
    </button>
    {!available && <small>{unavailableLabel}</small>}
  </div>;
}

export function ActiveWorkout({ session, days, update, onFinish, onProgram, onDiscard, busy, status, defaultRest }: {
  session: ActiveSession;
  days: FitnessStore['data']['days'];
  update: (change: (session: ActiveSession) => ActiveSession) => void;
  onFinish: () => void;
  onProgram: () => void;
  onDiscard: () => void;
  busy: boolean;
  status: string;
  defaultRest: number;
}) {
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<number>();
  const [discarding, setDiscarding] = useState(false);
  const exerciseHeading = useRef<HTMLHeadingElement>(null);
  const exercise = session.exercises[session.index];
  const timed = exercise.name === exercise.timedOption;
  const rows = session.exercises.flatMap(item => item.rows);
  const done = rows.filter(row => row.done).length;
  const exerciseDone = exercise.rows.filter(row => row.done).length;
  const current = exercise.rows.findIndex(row => !row.done);
  const locked = Boolean(session.finish);
  const restSeconds = session.restSeconds ?? exercise.restSeconds ?? defaultRest;
  const lastSets = previousWeekSets(days, session.date, exercise, timed);
  const firstRow = exercise.rows[0];
  const firstSet = firstRow?.done ? readActiveSet(firstRow, 1, timed) : undefined;
  const advice = timed ? undefined : weightAdvice(days, session.date, exercise, exercise.target, exercise.weightStepKg ?? 2.5, { firstSet });
  const warmWeight = Number(exercise.rows[0]?.kg) || advice?.kg || 0;
  const canLoad = exercise.rows.some((row, index) => !row.done && findRecordedSet(lastSets, index + 1));

  function applySuggestedWeight(kg: string) {
    setError('');
    editExercise(previous => ({ ...previous, rows: previous.rows.map((row, index) =>
      row.done || (!firstSet && index !== 0) ? row : { ...row, kg }) }));
  }

  function loadPreviousWeek() {
    setError('');
    editExercise(previous => ({
      ...previous,
      rows: previous.rows.map((row, index) => {
        const set = findRecordedSet(lastSets, index + 1);
        if (row.done || !set) return row;
        return {
          ...row,
          kg: recordedNumber(set.kg)?.toString() ?? '',
          kgOverride: index > 0,
          count: String('seconds' in set ? set.seconds : set.reps),
        };
      }),
    }));
  }

  function select(offset: number) {
    setError('');
    update(previous => ({ ...previous, index: Math.min(previous.exercises.length - 1, Math.max(0, previous.index + offset)) }));
  }

  function selectFromFooter(offset: number) {
    select(offset);
    requestAnimationFrame(() => {
      exerciseHeading.current?.focus({ preventScroll: true });
      exerciseHeading.current?.scrollIntoView({ block: 'start' });
    });
  }

  function editExercise(change: (previous: typeof exercise) => typeof exercise, restUntil?: number) {
    if (locked) return;
    update(previous => ({
      ...previous,
      restUntil: restUntil ?? previous.restUntil,
      exercises: previous.exercises.map((item, index) => index === session.index ? change(item) : item),
    }));
  }

  return <div className="expressive-workout active-workout-screen">
    <button type="button" className="workout-soft workout-return" onClick={onProgram} aria-label="Normal programa dön"><ArrowLeft size={17} aria-hidden="true" /> Programa dön</button>
    <section className="workout-hero">
      <div className="workout-session-label"><span><Icon name="dumbbell" size={17} /> Aktif oturum</span><small>{session.index + 1} / {session.exercises.length} hareket</small></div>
      <h2 ref={exerciseHeading} tabIndex={-1}>{exercise.name}</h2>
      <p className="workout-exercise-target">{exercise.sets} set
        {timed ? ' · Süreli' : exercise.target ? ` · ${exercise.target} tekrar` : ''}
      </p>
      <div className="workout-session-progress">
        <div><small>{done} / {rows.length} set tamamlandı</small>
          <div className="workout-progress" role="progressbar" aria-label="Antrenman ilerlemesi" aria-valuenow={done} aria-valuemax={rows.length}>
            <span style={{ width: `${100 * done / rows.length}%` }} />
          </div>
        </div>
        <button type="button" className="workout-round" aria-label="Önceki hareket" disabled={!session.index} onClick={() => select(-1)}><ArrowLeft size={19} /></button>
        <button type="button" className="workout-round" aria-label="Sonraki hareket" disabled={session.index + 1 === session.exercises.length}
          onClick={() => select(1)}><ArrowRight size={19} /></button>
      </div>
    </section>

    {!timed && <WeightSuggestion key={JSON.stringify([exercise.name, session.index, firstSet, advice?.kg, advice?.reps])}
      advice={advice} remaining={Boolean(firstSet)} onApply={applySuggestedWeight}
      disabled={locked || busy || exercise.rows.every(row => row.done)} />}
    {!timed && <WarmupPanel key={exercise.name+session.index} weight={warmWeight} step={exercise.weightStepKg || 2.5}/>}
    <div className="workout-sectionhead">
      <div><h2>Setler</h2><small className="workout-set-counter" aria-live="polite">{exerciseDone} / {exercise.rows.length} set tamamlandı</small></div>
      <button type="button" className="workout-round workout-add-set" disabled={locked || exercise.rows.length >= 30}
        onClick={() => editExercise(previous => ({
          ...previous, rows: [...previous.rows, { ...emptySet(), kg: advice ? '' : previous.rows[0].kg, kgOverride: false }],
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
        function change(patch: Partial<typeof row>, restUntil?: number) {
          setError('');
          editExercise(previous => ({ ...previous, rows: previous.rows.map(item => item.id === row.id ? { ...item, ...patch } : item) }), restUntil);
        }
        return <div className="workout-set-row" key={row.id} data-state={row.done ? 'complete' : index === current ? 'current' : undefined}>
          <button className="workout-set-index" type="button" disabled={locked || exercise.rows.length <= 1} aria-label={`${index + 1}. seti kaldır`}
            title="Seti kaldır" aria-haspopup="dialog" onClick={() => setRemoving(index)}>{number}</button>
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
              value={row.count} readOnly={locked} placeholder={exercise.target?.match(/\d+/)?.[0] ?? '—'} onChange={event => {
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
                const deadline = checked && !session.restDisabled && restSeconds > 0 ? Date.now() + restSeconds * 1000 : undefined;
                change({ done: checked }, deadline);
                if (deadline) updateRestNotification(deadline);
              }} />
            <span className="workout-set-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4 10-10" /></svg></span>
          </label>
        </div>;
      })}
    </div>
    <PreviousWeekButton available={canLoad} disabled={locked || busy} onLoad={loadPreviousWeek}
      unavailableLabel={lastSets.length ? 'Yüklenecek boş kayıt yok.' : undefined} />
    <div className="workout-set-footer">
      <nav className="workout-stepper" aria-label="Hareketler arasında gezin">
        <button type="button" aria-label="Önceki hareket" disabled={!session.index} onClick={() => selectFromFooter(-1)}>
          <ArrowLeft size={20} aria-hidden="true" /><span>Önceki</span>
        </button>
        <span aria-hidden="true">{session.index + 1}<small> / {session.exercises.length}</small></span>
        <button type="button" aria-label="Sonraki hareket" disabled={session.index + 1 === session.exercises.length} onClick={() => selectFromFooter(1)}>
          <span>Sonraki</span><ArrowRight size={20} aria-hidden="true" />
        </button>
      </nav>
      <button className="workout-cta" type="button" disabled={busy || locked} onClick={() => {
        if (!done) setError('Önce en az bir set tamamla.');
        else {
          updateRestNotification();
          onFinish();
        }
      }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>Antrenmanı bitir</button>
    </div>
    <Feedback message={error || status} />
    <div className="feature-actions workout-secondary-actions">
      {exercise.options.length > 1 && <label>Hareket seçeneği<select value={exercise.name} disabled={locked || exerciseDone > 0}
        onChange={event => { const name = event.target.value; editExercise(previous => ({ ...previous, name })); }}>
        {exercise.options.map(name => <option key={name}>{name}</option>)}
      </select></label>}
      {!locked && <button type="button" className="secondary" onClick={() => setDiscarding(true)}>Oturumu iptal et</button>}
    </div>
    <FormDialog saving={false} open={removing !== undefined} title="Set kaldırılsın mı?" submitLabel="Kaldır" onClose={() => setRemoving(undefined)}
      onSave={async () => {
        editExercise(previous => ({ ...previous, rows: previous.rows.filter((_, index) => index !== removing) }));
        return true;
      }}><p>Bu set oturumdan kaldırılacak.</p></FormDialog>
    <FormDialog saving={false} open={discarding} title="Oturum iptal edilsin mi?" submitLabel="Oturumu iptal et" onClose={() => setDiscarding(false)}
      onSave={async () => { updateRestNotification(); onDiscard(); return true; }}><p>Bu oturumdaki kaydedilmemiş setler kaldırılacak.</p></FormDialog>
  </div>;
}
