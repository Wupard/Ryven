import React, { useEffect, useId, useRef, useState } from 'react';
import { clearedWorkoutHistory, FitnessStore, WorkoutEntry } from './data';
import { MovementStats, SetBreakdown } from './TrainingInsights';
import { MotionList } from './MotionList';
import { Feedback, Field, FormDialog, Icon, Tabs, Title } from './ui';
import { LiftHistory, WorkoutProgram } from './WorkoutProgram';
import { accountPlan, type PlanDay, planDayIndex } from './workoutPlan';
import { recordedLifts, recordedSets, recordedWorkouts } from './trainingMetrics';
import { clock, useCountdown } from './SessionTimer';
import { ActiveWorkout, WorkoutHeading } from './ActiveWorkout';
import { type ActiveSession, activeSessionKey, appendWorkout, startSession, workoutEntry } from './activeWorkout';
import './expressiveWorkout.css';
import { useWorkoutDraft, workoutDraftScope, WorkoutFormDraft } from './workoutDraft';

class WorkoutContent extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null } as { error: Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error('Antrenman içeriği yüklenemedi.') };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <article className="card stack">
      <p role="alert">{this.props.fallback ? 'Kayıt ekranı yüklenemedi. Programı aşağıdan inceleyebilirsin.' : 'Bu antrenman bölümü yüklenemedi.'}</p>
      {this.props.fallback}
      <button type="button" className="secondary" onClick={() => this.setState({ error: null })}>Tekrar dene</button>
      <details>
        <summary>Hata ayrıntısı</summary>
        <code style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
          {(error.stack || error.message).split('\n').slice(0, 4).join('\n')}
        </code>
      </details>
    </article>;
  }
}

function ProgramPreview({ plan, selected }: { plan: FitnessStore['account']['workoutPlan']; selected: number }) {
  const [index, setIndex] = useState(selected);
  const days = accountPlan(plan);
  const day = days[index] ?? days[0];
  return <>
    <label>Program günü<select value={index} onChange={event => setIndex(Number(event.target.value))}>
      {days.map(({ day }, index) => <option key={day} value={index}>{day}</option>)}
    </select></label>
    <h2>{day.name}</h2>
    {day.exercises.length ? <ul className="insight-list">
      {day.exercises.map((exercise, index) => <li key={index} className="logrow">
        <span>{exercise.options.join(' veya ')}</span><b>{exercise.sets} set</b>
      </li>)}
    </ul> : <p className="empty">Bu gün için antrenman planlanmadı.</p>}
  </>;
}

function RestTimer({ deadline, onExtend, onClose }: {
  deadline: number; onExtend: () => void; onClose: () => void;
}) {
  const remaining = useCountdown(deadline) ?? 0;
  return <aside className="card feature-timer" aria-label="Set arası dinlenme">
    <div className="rest-timer-reading">
      <strong role="status">{remaining ? 'Dinlenme' : 'Dinlenme tamamlandı'}</strong>
      <span role="timer" aria-label="Kalan süre">{clock(remaining)}</span>
    </div>
    <div className="rest-timer-actions">
      <button type="button" className="secondary" onClick={onExtend} aria-label="30 saniye ekle">+30 sn</button>
      <button type="button" className="secondary" onClick={onClose}>{remaining ? 'Durdur' : 'Kapat'}</button>
    </div>
  </aside>;
}

export function Workout({ accountId, store, date, onBack, startDay, onStarted, onAppearance }: {
  accountId: string; store: FitnessStore; date: string; onBack: () => void; startDay?: number; onStarted: () => void; onAppearance: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState(false);
  const draftScope = workoutDraftScope(accountId, store.account.resetId);
  const [cachedPlan, updateCachedPlan] = useWorkoutDraft<{ plan?: PlanDay[]; rest?: number }>(`${draftScope}:plan-cache`);
  const [session, updateSession] = useWorkoutDraft<ActiveSession>(activeSessionKey(draftScope));
  // Opening Program from navigation always shows the plan; only an explicit start/resume opens the session.
  const [sessionOpen, setSessionOpen] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const writeAttempt = useRef<number | undefined>(undefined);
  const [restDeadline, setRestDeadline] = useWorkoutDraft<number>(`${draftScope}:rest:${date}`);
  const [selectedDay, updateSelectedDay] = useWorkoutDraft<number>(`${draftScope}:day:${date}`);
  const [manualDraft, updateManualDraft] = useWorkoutDraft<WorkoutFormDraft>(`${draftScope}:manual`);
  const planDay = Number.isInteger(selectedDay) && selectedDay >= 0 && selectedDay < 7
    ? selectedDay : startDay ?? planDayIndex(date);
  const ready = store.status === 'ready';
  const savedPlan = store.account.workoutPlan;
  const savedRest = store.account.restSeconds;
  const plan = accountPlan(ready ? savedPlan : savedPlan ?? cachedPlan?.plan);
  const canStart = ready || Boolean(cachedPlan);
  useEffect(() => {
    if (ready) updateCachedPlan(() => ({ plan: savedPlan, rest: savedRest }));
  }, [ready, savedPlan, savedRest, updateCachedPlan]);
  const restSetting = ready ? savedRest : savedRest ?? cachedPlan?.rest;
  const defaultRest = typeof restSetting === 'number' && restSetting >= 0 && restSetting <= 3600 ? restSetting : 120;

  function startWorkout(index: number, exerciseIndex?: number) {
    const program = plan[index];
    if (!session && (!canStart || !program?.exercises.length)) return;
    if (!session) {
      updateSession(previous => previous ?? { ...startSession(program, date, index), index: exerciseIndex ?? 0 });
      setSessionError('');
    } else if (exerciseIndex !== undefined && session.planIndex === index && !session.finish) {
      updateSession(previous => previous ? { ...previous, index: Math.min(exerciseIndex, previous.exercises.length - 1) } : previous);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    setSessionOpen(true);
  }

  useEffect(() => {
    if (startDay === undefined) return;
    if (!canStart && !session) {
      if (store.status !== 'loading') onStarted();
      return;
    }
    updateSelectedDay(() => startDay);
    startWorkout(startDay);
    onStarted();
  }, [startDay, canStart, session, store.status]);

  useEffect(() => {
    const finish = session?.finish;
    if (!session || !finish || !ready || writeAttempt.current === finish) return;
    const entry = workoutEntry(session);
    if (!entry) return;
    writeAttempt.current = finish;
    void store.updateDay(session.date, previous => appendWorkout(previous, entry), { enqueue: true }).then(saved => {
      if (saved) {
        updateSession(previous => previous?.id === entry.id ? undefined : previous);
        setSessionOpen(false);
        setTab(1);
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else {
        setSessionError('Antrenman cihazda saklandı. Kaydı yeniden deneyebilirsin.');
      }
    });
  }, [session, ready, store.updateDay, updateSession]);

  if (session && sessionOpen) {
    return <section className="page workout-page">
      <ActiveWorkout session={session} onAppearance={onAppearance} defaultRest={defaultRest} busy={store.saving}
        status={sessionError || (session.finish && !ready ? 'Antrenman cihazda saklandı. Bağlantı gelince kaydedilecek.' : '')}
        update={change => updateSession(previous => previous ? change(previous) : previous)}
        onProgram={() => {
          updateSelectedDay(() => session.planIndex);
          setTab(0);
          setSessionOpen(false);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onDiscard={() => { updateSession(() => undefined); setSessionOpen(false); }}
        onFinish={() => updateSession(previous => previous ? { ...previous, finish: previous.finish ?? Date.now(), restUntil: undefined } : undefined)} />
      {sessionError && <button type="button" className="secondary" disabled={!ready || store.saving} onClick={() => {
        writeAttempt.current = undefined;
        setSessionError('');
        updateSession(previous => previous ? { ...previous } : previous);
      }}>Kaydı yeniden dene</button>}
    </section>;
  }

  const statusMessage = {
    loading: 'Antrenman kayıtların yükleniyor…',
    offline: cachedPlan ? 'Çevrimdışısın. Son eşitlenen programı kullanabilirsin.'
      : 'Çevrimdışısın. Bu cihazda eşitlenmiş bir program yok.',
    error: 'Antrenman kayıtları alınamadı.',
  };
  return <section className="page workout-page">
    {tab !== 0 && <div className="expressive-workout"><WorkoutHeading onAppearance={onAppearance} /></div>}
    {!ready && <p className="fitness-status" role="status">{statusMessage[store.status]}
      {store.status === 'error' && <button type="button" className="secondary" onClick={store.reloadAccount}>Tekrar dene</button>}
    </p>}
    {tab !== 0 && <div className="work-tabs"><Tabs labels={['Program', 'Geçmiş', 'İstatistik']} selected={tab} onSelect={setTab} /></div>}
    {restDeadline !== undefined && <RestTimer deadline={restDeadline}
      onExtend={() => setRestDeadline(current => Math.max(current ?? 0, Date.now()) + 30_000)}
      onClose={() => setRestDeadline(() => undefined)} />}
    <WorkoutContent key={tab} fallback={tab === 0 && <ProgramPreview plan={store.account.workoutPlan} selected={planDay} />}>
      {tab === 0 && <WorkoutProgram selected={planDay} onSelect={day => updateSelectedDay(() => day)}
        date={date} store={store} draftScope={draftScope} onAppearance={onAppearance}
        plan={plan} restSeconds={defaultRest} canStart={canStart} hasSession={Boolean(session)} onStart={() => startWorkout(planDay)} onExercise={index => startWorkout(planDay, index)} sessionPlanIndex={session?.planIndex}
        tools={<div className="workout-tool-grid">
          <button type="button" className="secondary" onClick={onBack}><Icon name="home"/>Ana sayfa</button>
          <button type="button" className="secondary" onClick={() => setTab(1)}><Icon name="clock"/>Geçmiş</button>
          <button type="button" className="secondary" onClick={() => setTab(2)}><Icon name="chart"/>İstatistik</button>
          <button type="button" className="secondary" disabled={!ready} onClick={() => setEditing(true)}><Icon name="plus"/>Antrenman ekle</button>
        </div>}
        onStartRest={seconds => setRestDeadline(() => seconds ? Date.now() + seconds * 1000 : undefined)} />}
      {tab === 1 && <WorkoutHistory store={store} date={date} />}
      {tab === 2 && <MovementStats store={store} date={date} />}
    </WorkoutContent>
    <FormDialog open={editing} title="Antrenman ekle" saving={store.saving} submitDisabled={!ready} onClose={() => setEditing(false)}
      onChange={event => {
        if (!(event.target instanceof HTMLInputElement)) return;
        const { name, value } = event.target;
        updateManualDraft(previous => ({ ...previous, fields: { ...previous?.fields, [name]: value } }));
      }} onSave={async form => {
      const name = String(form.get('name')).trim();
      if (!name) return false;
      const minutes = Number(form.get('minutes'));
      const id = manualDraft?.id ?? crypto.randomUUID();
      const submitted = { ...manualDraft, id };
      updateManualDraft(() => submitted);
      const saved = await store.updateDay(String(form.get('date')), previous => {
        const workouts = previous.workouts ?? [];
        if (workouts.some(workout => workout?.id === id)) return previous;
        return { ...previous, workouts: [...workouts, { id, name, ...(minutes ? { minutes } : {}) }] };
      });
      if (saved) {
        updateManualDraft(current => {
          if (current?.id !== id) return current;
          return JSON.stringify(current) === JSON.stringify(submitted) ? undefined : { ...current, id: undefined };
        });
        setTab(1);
      }
      return saved;
    }}>
      <Field label="Antrenman adı" name="name" value={manualDraft?.fields?.name} text />
      <label>Tarih<input name="date" type="date" defaultValue={manualDraft?.fields?.date ?? date} max={date} required /></label>
      <Field label="Süre (dakika)" name="minutes" value={manualDraft?.fields?.minutes} optional max={1440} />
      <Feedback message={store.error} />
    </FormDialog>
  </section>;
}

type HistoryEvent = {
  id: string; title: string; date: string; details?: string; workout?: WorkoutEntry;
  source: 'workouts' | 'workout' | 'historyLog';
};

function deleteHistoryEvent(store: FitnessStore, event: HistoryEvent) {
  if (event.source === 'historyLog') {
    return store.updateAccount(account => ({
      historyLog: (account.historyLog ?? []).filter(item => item?.id !== event.id || item?.date !== event.date),
    }));
  }

  return store.write(fitness => {
    const day = fitness.days?.[event.date];
    if (!day) return fitness;
    const { workout, ...otherRecords } = day;
    if (event.source === 'workout') {
      if (!workout?.completed) return fitness;
      return { ...fitness, days: { ...fitness.days, [event.date]: otherRecords } };
    }

    if (!Array.isArray(day.workouts)) return fitness;
    const index = day.workouts.findIndex(item => item && item.id === event.id);
    if (index === -1) return fitness;
    const workouts = [...day.workouts.slice(0, index), ...day.workouts.slice(index + 1)];
    return { ...fitness, days: { ...fitness.days, [event.date]: { ...day, workouts } } };
  });
}

function WorkoutLogDetails({ event, onClose }: { event: HistoryEvent; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const lifts = recordedLifts(event.workout);
  return <dialog ref={dialog} className="dialog workout-log-dialog" aria-labelledby={titleId} onClose={onClose}>
    <div className="row between">
      <h2 id={titleId}>{event.title}</h2>
      <button type="button" aria-label="Kapat" onClick={() => dialog.current?.close()}>×</button>
    </div>
    <p className="muted"><time dateTime={event.date}>{event.date}</time>{event.details && ` · ${event.details}`}</p>
    <div className="stack">
      {!lifts.length && <p className="empty">Bu antrenmanda hareket veya set kaydı yok.</p>}
      {lifts.map((lift, index) => {
        const sets = recordedSets(lift);
        return <section className="lift-record" key={index}>
          <div className="row between"><div><h3>{lift.name}</h3><p className="muted">{lift.group}</p></div></div>
          <SetBreakdown sets={sets} />
        </section>;
      })}
    </div>
  </dialog>;
}

export function WorkoutHistory({ store, date }: { store: FitnessStore; date: string }) {
  const [clearing, setClearing] = useState(false);
  const [selected, setSelected] = useState<HistoryEvent>();
  const [deleting, setDeleting] = useState<HistoryEvent>();
  const ready = store.status === 'ready';
  const completed: HistoryEvent[] = Object.entries(store.data.days ?? {}).flatMap(([day, entry]) => [
    ...recordedWorkouts(entry).map(workout => ({
      id: workout.id, workout, title: typeof workout.name === 'string' ? workout.name : 'Antrenman', date: day,
      source: 'workouts' as const,
      details: typeof workout.minutes === 'number' && workout.minutes ? `${workout.minutes} dk` : '',
    })),
    ...(entry.workout?.completed ? [{ id: day, title: 'Antrenman', date: day, source: 'workout' as const }] : []),
  ]);
  const accountEvents: HistoryEvent[] = (store.account.historyLog ?? []).filter(event => typeof event?.date === 'string')
    .map(event => ({ ...event, source: 'historyLog' }));
  const history = [...completed, ...accountEvents].sort((a, b) => b.date.localeCompare(a.date));
  return <div className="stack"><LiftHistory days={store.data.days} date={date} plan={accountPlan(store.account.workoutPlan)} /><article className="card">
      <div className="row between workout-history-head">
        <Title icon="clock">Antrenman geçmişi</Title>
        {history.length > 0 && <button type="button" className="secondary danger-action" disabled={!ready || store.saving}
          onClick={() => setClearing(true)}>Geçmişi temizle</button>}
      </div>
      <MotionList rows={history.map(event => {
        const lifts = recordedLifts(event.workout);
        const sets = lifts.reduce((count, lift) => count + recordedSets(lift).length, 0);
        return <div className="logrow workout-log-row" key={JSON.stringify([event.source, event.date, event.id])}
          data-motion-version={`${event.title}|${event.date}|${event.details ?? ''}|${lifts.length}|${sets}`}>
          <button type="button" className="workout-log-button" aria-haspopup="dialog" onClick={() => setSelected(event)}>
            <span><strong>{event.title}</strong><small>
              <time dateTime={event.date}>{event.date.split('-').reverse().join('.')}</time>
              {event.details && ` · ${event.details}`}{lifts.length > 0 && ` · ${lifts.length} hareket · ${sets} set`}
            </small></span>
            <Icon name="chevron" size={16} />
          </button>
          <button type="button" className="secondary danger-action" aria-haspopup="dialog" disabled={!ready || store.saving}
            aria-label={`${event.title} kaydını sil`} onClick={() => setDeleting(event)}>Sil</button>
        </div>;
      })} empty={<p className="empty">Henüz antrenman kaydı yok.</p>} />
    </article>
    {selected && <WorkoutLogDetails event={selected} onClose={() => setSelected(undefined)} />}
    <FormDialog open={Boolean(deleting)} title="Antrenman kaydı silinsin mi?" submitLabel="Kaydı sil"
      onClose={() => setDeleting(undefined)} saving={store.saving} submitDisabled={!ready}
      onSave={() => deleting ? deleteHistoryEvent(store, deleting) : Promise.resolve(false)}>
      {deleting && <p><strong>{deleting.title}</strong> · <time dateTime={deleting.date}>{deleting.date.split('-').reverse().join('.')}</time></p>}
      <Feedback message={store.error} />
    </FormDialog>
    <FormDialog open={clearing} title="Antrenman geçmişi temizlensin mi?" submitLabel="Geçmişi sil"
      onClose={() => setClearing(false)} saving={store.saving} submitDisabled={!ready} onSave={() => store.updateAccount(clearedWorkoutHistory)}>
      <p>Antrenman ve kaldırış kayıtları hesabından kalıcı olarak silinecek.</p>
      <Feedback message={store.error} />
    </FormDialog>
  </div>;
}
