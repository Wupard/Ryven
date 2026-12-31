import { weekPlan } from './weekMovements';
import { weekOrder } from './FlexWeek';
import {selectExercise} from './activeWorkout';
import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { dayKey, FitnessStore, WorkoutEntry } from './data';
import { MovementStats } from './TrainingInsights';
import { WorkoutHistory } from './WorkoutHistory';
import { Icon, Tabs } from './ui';
import { WorkoutProgram } from './WorkoutProgram';
import { accountPlan, type PlanDay, planDayIndex, workoutMatchesPlan } from './workoutPlan';
import { ReportPanel, MusclePanel } from './IntelligencePanels';
import { ActiveWorkout } from './WorkoutSessionView';
import { type WorkoutTimerPreferences, startSession } from './activeWorkout';
import './expressiveWorkout.css';
import { useWorkoutDraft, workoutDraftScope } from './workoutDraft';
import type { ActiveWorkoutSession } from './useActiveWorkoutSession';
import { restSecondsSetting } from './restNotification';

export { WorkoutHistory };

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

export function Workout({ accountId, store, workout, date, startDay, onStarted }: {
  accountId: string; store: FitnessStore; workout: ActiveWorkoutSession; date: string; startDay?: number; onStarted: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [report,setReport] = useState<{entry:WorkoutEntry;date:string}>();
  const draftScope = workoutDraftScope(accountId, store.account.resetId);
  const [cachedPlan, updateCachedPlan] = useWorkoutDraft<{ plan?: PlanDay[]; rest?: number }>(`${draftScope}:plan-cache`);
  const { session, updateSession, receipt, failed, retrySave } = workout;
  const [timers] = useWorkoutDraft<WorkoutTimerPreferences>(`${draftScope}:timers`);
  // Opening Program from navigation always shows the plan; only an explicit start/resume opens the session.
  const [sessionOpen, setSessionOpen] = useState(false);
  const finishing = useRef<string | undefined>(undefined);
  const [selectedDay, updateSelectedDay] = useWorkoutDraft<number>(`${draftScope}:day:${date}`);
  const planDay = Number.isInteger(selectedDay) && selectedDay >= 0 && selectedDay < 7
    ? selectedDay : startDay ?? planDayIndex(date);
  const ready = store.status === 'ready';
  const savedPlan = store.account.workoutPlan;
  const savedRest = store.account.restSeconds;
  const source = ready ? savedPlan : savedPlan ?? cachedPlan?.plan;
  const plan = React.useMemo(() => {
    const effective = weekPlan(accountPlan(source), store.data, date);
    return weekOrder(store.data, date).map(index => effective[index]);
  }, [source, store.data.movementWeek, store.data.weekOrders, date]);
  const canStart = ready || Boolean(cachedPlan);
  useEffect(() => {
    if (ready) updateCachedPlan(() => ({ plan: savedPlan, rest: savedRest }));
  }, [ready, savedPlan, savedRest, updateCachedPlan]);
  const restSetting = ready ? savedRest : savedRest ?? cachedPlan?.rest;
  const configuredRest = restSetting === undefined ? undefined : restSecondsSetting(restSetting);

  function startWorkout(index: number) {
    const program = plan[index];
    if (!session && (!canStart || !program?.exercises.length)) return;
    if (!session) {
      updateSession(previous => previous ?? startSession(program, date, index, timers));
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
    if (!receipt || finishing.current !== receipt.entry.id) return;
    finishing.current = undefined;
    setReport(receipt);
    setSessionOpen(false);
    setTab(1);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [receipt]);

  function finishWorkout(name?: string) {
    if (!session) return;
    finishing.current = session.id;
    const finish = Date.now();
    updateSession(previous => previous ? { ...previous, program: { ...previous.program, name: name?.trim() || previous.program.name }, finish: previous.finish ?? finish, restUntil: undefined, restSetId: undefined } : previous);
    void confetti({
      particleCount: 100, spread: 85, startVelocity: 39, origin: { y: .72 },
      disableForReducedMotion: true, zIndex: 1000,
    });
  }

  function resumeButton(entry: WorkoutEntry, savedDate: string) {
    if (session || savedDate !== date || savedDate !== dayKey() || !entry.completed || !entry.lifts?.length) return null;
    const matched = plan.findIndex(day => workoutMatchesPlan(entry, day));
    const index = matched < 0 ? planDayIndex(date) : matched;
    return <button type="button" className="secondary" disabled={!ready || store.saving}
      onClick={async () => {
        if (await workout.resume(entry, savedDate, plan[index], index)) {
          updateSelectedDay(() => index);
          setReport(undefined);
          setSessionOpen(true);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      }}>Tamamlanan seansa devam et · {entry.name}</button>;
  }
  const finishedToday = (store.data.days?.[date]?.workouts ?? []).filter(entry => entry.completed && entry.lifts?.length);
  if (report && !sessionOpen) return <section className="page workout-page">
    <ReportPanel workout={report.entry} store={store} date={report.date} onClose={()=>setReport(undefined)}/>
    {resumeButton(report.entry, report.date)}
    {store.error && <p role="alert">{store.error}</p>}
  </section>;

  if (session && sessionOpen && !session.exercises.length) return <section className="page workout-page card stack">
    <h2>Seans hareketleri</h2><p>Bu seansta hareket kalmadı. Programdan seansa hareket ekleyebilirsin.</p>
    <button className="primary" onClick={()=>{setSessionOpen(false);setTab(0);updateSelectedDay(()=>session.planIndex);}}>Programı aç</button>
    <button className="secondary" onClick={()=>{updateSession(s=>s && {...s,finish:Date.now()});setSessionOpen(false);}}>Boş seansı kapat</button>
  </section>;
  if (session && sessionOpen) {
    return <section className="page workout-page">
      <ActiveWorkout session={session} days={store.data.days} store={store} defaultRest={configuredRest} busy={store.saving}
        status={failed || !ready ? 'Tamamlanan setler cihazda. Bağlantı gelince eşitlenecek.' : ''}
        update={change => updateSession(previous => previous ? change(previous) : previous)}
        onProgram={() => {
          updateSelectedDay(() => session.planIndex);
          setTab(0);
          setSessionOpen(false);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onDiscard={() => {
          updateSession(previous => previous && { ...previous, finish: Date.now(), restUntil: undefined, restSetId: undefined });
          setSessionOpen(false);
        }}
        onFinish={finishWorkout} />
      {failed && <button type="button" className="secondary" disabled={!ready || store.saving}
        onClick={retrySave}>Kaydı yeniden dene</button>}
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
    {failed && <button type="button" className="secondary" disabled={!ready || store.saving}
      onClick={retrySave}>Kaydı yeniden dene</button>}
    {tab !== 0 && <div className="work-tabs"><Tabs labels={['Program', 'Geçmiş', 'İstatistik']} selected={tab} onSelect={setTab} /></div>}
    <WorkoutContent key={tab} fallback={tab === 0 && <ProgramPreview plan={store.account.workoutPlan} selected={planDay} />}>
      {tab === 0 && <WorkoutProgram selected={planDay} onSelect={day => updateSelectedDay(() => day)}
        date={date} store={store} draftScope={draftScope}
        plan={plan} restSeconds={configuredRest} canStart={canStart} session={session}
        onToday={exercises => {
          const today = dayKey();
          const index = planDayIndex(today);
          const oneOff = startSession({ day: today, id: 'today:' + crypto.randomUUID(),
            name: 'Bugüne özel antrenman', exercises }, today, index, timers);
          updateSession(previous => previous ?? { ...oneOff, editedLayout: true });
          updateSelectedDay(() => index);
          setSessionOpen(true);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }}
        onStart={id => {
          if (id) updateSession(previous => previous && selectExercise(previous,id));
          startWorkout(planDay);
        }}
        tools={<div className="workout-tool-grid">
          <button type="button" className="secondary" onClick={() => { setTab(1); window.scrollTo({ top: 0, behavior: 'instant' }); }}><Icon name="clock"/>Geçmiş</button>
          <button type="button" className="secondary" onClick={() => setTab(2)}><Icon name="chart"/>İstatistik</button>
        </div>} />}
      {tab === 0 && !session && finishedToday.map(entry => <React.Fragment key={entry.id}>{resumeButton(entry, date)}</React.Fragment>)}
      {tab === 0 && store.error && <p role="alert">{store.error}</p>}
      {tab === 1 && <WorkoutHistory store={store} date={date} />}
      {tab === 2 && <><MusclePanel store={store} date={date}/><MovementStats store={store} date={date} /></>}
    </WorkoutContent>
  </section>;
}
