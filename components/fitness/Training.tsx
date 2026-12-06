import React, { useEffect, useId, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { clearedWorkoutHistory, FitnessStore, WorkoutEntry } from './data';
import { MovementStats, SetBreakdown } from './TrainingInsights';
import { MotionList } from './MotionList';
import { DismissibleDialog, DialogClose, Feedback, FormDialog, Icon, Tabs, Title } from './ui';
import { LiftHistory, WorkoutProgram } from './WorkoutProgram';
import { accountPlan, type PlanDay, planDayIndex } from './workoutPlan';
import { recordedLifts, recordedSets, recordedWorkouts } from './trainingMetrics';
import { ReportPanel, MusclePanel } from './IntelligencePanels';
import { ActiveWorkout } from './ActiveWorkout';
import { type ActiveSession, type WorkoutTimerPreferences, activeSessionKey, appendWorkout, startSession, workoutEntry } from './activeWorkout';
import './expressiveWorkout.css';
import { useWorkoutDraft, workoutDraftScope } from './workoutDraft';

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

export function Workout({ accountId, store, date, startDay, onStarted }: {
  accountId: string; store: FitnessStore; date: string; startDay?: number; onStarted: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [report,setReport] = useState<{entry:WorkoutEntry;date:string}>();
  const draftScope = workoutDraftScope(accountId, store.account.resetId);
  const [cachedPlan, updateCachedPlan] = useWorkoutDraft<{ plan?: PlanDay[]; rest?: number }>(`${draftScope}:plan-cache`);
  const [session, updateSession] = useWorkoutDraft<ActiveSession>(activeSessionKey(draftScope));
  const [timers, updateTimers] = useWorkoutDraft<WorkoutTimerPreferences>(`${draftScope}:timers`);
  // Opening Program from navigation always shows the plan; only an explicit start/resume opens the session.
  const [sessionOpen, setSessionOpen] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const writeAttempt = useRef<number | undefined>(undefined);
  const [selectedDay, updateSelectedDay] = useWorkoutDraft<number>(`${draftScope}:day:${date}`);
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

  function startWorkout(index: number) {
    const program = plan[index];
    if (!session && (!canStart || !program?.exercises.length)) return;
    if (!session) {
      updateSession(previous => previous ?? startSession(program, date, index, timers));
      setSessionError('');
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
        setReport({entry,date:session.date});
        updateSession(previous => previous?.id === entry.id ? undefined : previous);
        setSessionOpen(false);
        setTab(1);
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else {
        setSessionError('Antrenman cihazda saklandı. Kaydı yeniden deneyebilirsin.');
      }
    });
  }, [session, ready, store.updateDay, updateSession]);

  function finishWorkout() {
    const finish = Date.now();
    updateSession(previous => previous ? { ...previous, finish: previous.finish ?? finish, restUntil: undefined } : previous);
    void confetti({
      particleCount: 100, spread: 85, startVelocity: 39, origin: { y: .72 },
      disableForReducedMotion: true, zIndex: 1000,
    });
  }

  if (report && !sessionOpen) return <section className="page workout-page"><ReportPanel workout={report.entry} store={store} date={report.date} onClose={()=>setReport(undefined)}/></section>;

  if (session && sessionOpen) {
    return <section className="page workout-page">
      <ActiveWorkout session={session} days={store.data.days} defaultRest={defaultRest} busy={store.saving}
        status={sessionError || (session.finish && !ready ? 'Antrenman cihazda saklandı. Bağlantı gelince kaydedilecek.' : '')}
        update={change => updateSession(previous => previous ? change(previous) : previous)}
        onTimerPreference={preference => updateTimers(previous => ({ ...previous, ...preference }))}
        onProgram={() => {
          updateSelectedDay(() => session.planIndex);
          setTab(0);
          setSessionOpen(false);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onDiscard={() => { updateSession(() => undefined); setSessionOpen(false); }}
        onFinish={finishWorkout} />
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
    {!ready && <p className="fitness-status" role="status">{statusMessage[store.status]}
      {store.status === 'error' && <button type="button" className="secondary" onClick={store.reloadAccount}>Tekrar dene</button>}
    </p>}
    {tab !== 0 && <div className="work-tabs"><Tabs labels={['Program', 'Geçmiş', 'İstatistik']} selected={tab} onSelect={setTab} /></div>}
    <WorkoutContent key={tab} fallback={tab === 0 && <ProgramPreview plan={store.account.workoutPlan} selected={planDay} />}>
      {tab === 0 && <WorkoutProgram selected={planDay} onSelect={day => updateSelectedDay(() => day)}
        date={date} store={store} draftScope={draftScope}
        plan={plan} restSeconds={defaultRest} canStart={canStart} session={session}
        onStart={index => {
          if (index !== undefined) updateSession(previous => previous ? { ...previous, index } : previous);
          startWorkout(planDay);
        }}
        tools={<div className="workout-tool-grid">
          <button type="button" className="secondary" onClick={() => setTab(1)}><Icon name="clock"/>Geçmiş</button>
          <button type="button" className="secondary" onClick={() => setTab(2)}><Icon name="chart"/>İstatistik</button>
        </div>} />}
      {tab === 1 && <WorkoutHistory store={store} date={date} />}
      {tab === 2 && <><MusclePanel store={store} date={date}/><MovementStats store={store} date={date} /></>}
    </WorkoutContent>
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
  return <DismissibleDialog ref={dialog} className="dialog workout-log-dialog" aria-labelledby={titleId} onClose={onClose}>
    <div className="row between">
      <h2 id={titleId}>{event.title}</h2>
      <DialogClose onClick={() => dialog.current?.close()} />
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
  </DismissibleDialog>;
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
