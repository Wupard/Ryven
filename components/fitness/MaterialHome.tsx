import { FlexWeek, weekOrder } from './FlexWeek';
import { HistoryDialog } from './HistoryDialog';
import { latestCompletedRecord, sessionStats, type HistoryRecord } from './workoutHistoryModel';
import { Check, ChevronRight, Play } from 'lucide-react';
import { Welcome, StrengthPanel } from './HomeInsights';
import { routineTime } from './insights';
import {performanceHistory} from './performance';
import {WeeklyRecord} from './PerformanceChart';
import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import { totals, type FitnessStore, type RoutinePeriod } from './data';
import { postureProgress } from './PostureRoutines';
import {

  metric,
} from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { DismissibleDialog, DialogClose, Feedback, Icon } from './ui';
import './materialHome.css';
import { daily, layout, nutritionStatus, type CardId } from './dashboardModel';
import { Personalize, PeriodSummary } from './DashboardCards';
import { MealEntryDialog } from './Nutrition';
import { nextRoutine, periods, postureStats } from './postureModel';
import { readWorkoutDraft, workoutDraftScope } from './workoutDraft';
import { PeriodIcon, RoutineList } from './RoutineUI';
import { percentLabel } from './PostureRoutines';
import { shiftDate } from './trainingMetrics';

const dateLabelForDay = (key:string) => new Date(key+'T12:00:00').toLocaleDateString('tr-TR',{weekday:'long'});
function HomePosture({
  store,
  date,
  start,
}: {
  start: (period?: RoutinePeriod) => void;
  store: FitnessStore;
  date: string;
}) {
  const [period, setPeriod] = useState<RoutinePeriod>();
  const sheet = useRef<HTMLDialogElement>(null);
  const day = store.data.days?.[date] ?? {};
  const routines = postureProgress(store.account, day, date);
  const stats = React.useMemo(() => postureStats(store.account, date), [store.account, date]);
  const scheduled = routines.filter((x) => x.total).length;
  const scope = workoutDraftScope(store.userId, store.account.resetId);
  const hasDraft = (item: RoutinePeriod) => Boolean(readWorkoutDraft(scope + ':posture:' + date + ':' + item));
  const primary = nextRoutine(routines, routineTime(new Date().getHours()), hasDraft);
  let next = primary ? 'Bugün · ' + periods[primary.period] : '';
  for (let offset = 1; offset <= 7 && !next; offset++) {
    const key = shiftDate(date, offset);
    const pending = postureProgress(store.account, store.data.days?.[key] ?? {}, key).find(
      (x) => x.total && !x.complete,
    );
    if (pending) next = (offset ? key : 'Bugün') + ' · ' + periods[pending.period];
  }
  const completedRoutines = routines.filter(({ done, total }) => total > 0 && done === total).length;
  const done = routines.reduce((sum, routine) => sum + routine.sets, 0);
  const total = routines.reduce((sum, routine) => sum + routine.target, 0);
  const percent = total ? Math.round((100 * done) / total) : 0;
  const partial = period && hasDraft(period);
  const selected = routines.find((routine) => routine.period === period);
  const disabled = store.saving || store.status !== 'ready';

  useLayoutEffect(() => {
    if (period && !sheet.current?.open) sheet.current?.showModal();
  }, [period]);

  return (
    <section className="card home-posture">
      <div className="row between">
        <h2>Postür {scheduled > 0 && <small>{completedRoutines}/{scheduled}</small>}</h2>
        <button className="home-link" onClick={() => start()}>
          Postür merkezi <Icon name="chevron" size={15} />
        </button>
      </div>
      <div className="routine-agenda">
        {routines.map(row => {
          const preferred = row.period === primary?.period;
          const started = row.sets > 0 || hasDraft(row.period);
          const state = row.complete ? 'Tamamlandı' : !row.total ? 'Dinlenme'
            : (started ? 'Devam et' : 'Başlat') + ' · ≈ ' + Math.ceil(row.secondsLeft / 60) + ' dk';
          return <button key={row.period} type="button" data-featured={preferred}
            aria-haspopup={preferred ? undefined : 'dialog'} disabled={preferred && disabled}
            onClick={() => preferred ? start(row.period) : setPeriod(row.period)}>
            <PeriodIcon period={row.period}/>
            <span><b>{periods[row.period]}</b><small>{state}</small></span>
            {row.complete ? <Check size={18}/> : preferred ? <Play size={18}/> : <ChevronRight size={18}/>}
          </button>;
        })}
      </div>
      <div className="home-posture-summary">
        <small>{total ? 'Bugün %' + percent : 'Dinlenme'} · Hafta {percentLabel(stats.weekly)}</small>
        <small>{next ? 'Sıradaki · ' + next : 'Plan yok'}</small>
      </div>
      <DismissibleDialog
        className="dialog home-routine-dialog"
        aria-labelledby="home-routine-title"
        ref={sheet}
        onClose={() => setPeriod(undefined)}
      >
        {period && selected && (
          <>
            <div className="row between">
              <h2 id="home-routine-title">{periods[period]} rutini</h2>
              <DialogClose onClick={() => sheet.current?.close()} />
            </div>
            <p className="muted">
              {selected.total ? selected.done + ' / ' + selected.total + ' hareket' : 'Dinlenme'}
            </p>
            <RoutineList store={store} date={date} period={period} steps={selected.steps} />
            {!!selected.total && selected.done < selected.total && (
              <button className="primary" disabled={disabled} onClick={() => start(period)}>
                {selected.sets || partial ? 'Devam et' : 'Rutini başlat'}
              </button>
            )}
            <Feedback message={store.error} />
            {(selected.complete || !selected.total) && (
              <button type="button" className="secondary" onClick={() => sheet.current?.close()}>Kapat</button>
            )}
          </>
        )}
      </DismissibleDialog>
    </section>
  );
}

export function Home({
  store,
  date,
  name,
  activeSession, hasActiveSession,
  onNavigate,
  onStart,
  onRoutine,
  onMovement,
}: {
  onMovement: (key:string)=>void;
  onRoutine: (period?: RoutinePeriod) => void;
  store: FitnessStore;
  date: string;
  name: string;
  activeSession?: import('./activeWorkout').ActiveSession;
  hasActiveSession: boolean;
  onNavigate: (view: ViewState) => void;
  onStart: () => void;
}) {
  const days = store.data.days ?? {};
  const today = days[date];
  const plan = accountPlan(store.account.workoutPlan);
  const weekday = planDayIndex(date);
  const program = plan[weekOrder(store.data,date)[weekday]];
  const [selected, setSelected] = useState<HistoryRecord>();
  const completed = latestCompletedRecord(today, date, program);
  const finishedStats = !hasActiveSession && completed ? sessionStats(completed) : undefined;
  const hasProgram = program.exercises.length > 0;
  const setCount = program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const history = React.useMemo(()=>performanceHistory(store.data.days,date),[store.data.days,date]);
  const { kcal, protein, carbs, fat } = totals(today?.meals);
  const goals = store.data.goals;
  const hasMeals = !!today?.meals?.length;

  const summary = daily(store.account, date);
  const [customize, setCustomize] = useState(false),
    [meal, setMeal] = useState(false);
  const config = layout(store.account.dashboard);
  const cards: Record<CardId, React.ReactElement> = {
    progress: <PeriodSummary history={history} store={store} date={date} onOpen={() => onNavigate('progress')} />,
    workout: (
      <article className="card hero workout-home">
        <div className="row between">
          <strong>Bugünkü antrenman</strong>
          <span className="home-chip">
            {hasActiveSession
              ? 'Sürüyor'
              : completed
                ? 'Tamamlandı'
                : hasProgram
                  ? 'Hazır'
                  : 'Dinlenme'}
          </span>
        </div>
        <h2>{!hasActiveSession && completed ? completed.title : program.name}</h2>
        <small>
          {program.day}
          {summary.previous ? ' · Son seans ' + summary.previous : ''}
        </small>
        {finishedStats ? (
          <div className="home-chips">{finishedStats.lifts.length > 0 && <>
            <span className="home-chip">{finishedStats.lifts.length} hareket</span>
            <span className="home-chip">{finishedStats.sets} set</span>
          </>}</div>
        ) : hasProgram ? (
          <div className="home-chips">
            <span className="home-chip">{program.exercises.length} hareket</span>
            <span className="home-chip">{setCount} set</span>
          </div>
        ) : (
          <p>Bugün programında antrenman yok.</p>
        )}
        <button
          type="button"
          className="primary home-launch"
          onClick={() => {
            if (hasActiveSession) onStart();
            else if (completed) setSelected(completed);
            else if (hasProgram) onStart();
            else onNavigate('workout');
          }}
        >
          <Icon name={completed && !hasActiveSession ? 'chart' : hasProgram || hasActiveSession ? 'play' : 'calendar'} size={19} />
          {hasActiveSession
            ? 'Antrenmana devam et'
            : completed ? 'Seans özetini gör' : hasProgram
              ? 'Antrenmana başla'
              : summary.hasPlan
                ? 'Programı aç'
                : 'Program oluştur'}
        </button>
      </article>
    ),

    strength: <StrengthPanel store={store} date={date} open={onMovement}>
      <WeeklyRecord history={history} store={store} date={date}/>
    </StrengthPanel>,
    posture: <HomePosture store={store} date={date} start={onRoutine} />,

    nutrition: (
      <section className="home-intake" aria-labelledby="home-intake-heading">
        <div className="row between">
          <h2 id="home-intake-heading">Günlük takip</h2>
          <button type="button" className="home-link" onClick={() => onNavigate('nutrition')}>
            Diyet <Icon name="chevron" size={15} />
          </button>
          <button className="secondary" disabled={store.status !== 'ready'} onClick={() => setMeal(true)}>
            Öğün ekle
          </button>
        </div>
        <div className="home-nutrients">
          {(
            [
              { label: 'Kalori', value: kcal, target: goals?.kcal, unit: 'kcal' },
              { label: 'Protein', value: protein, target: goals?.protein, unit: 'g' },
              { label: 'Karbonhidrat', value: carbs, target: goals?.carbs, unit: 'g' },
              { label: 'Yağ', value: fat, target: goals?.fat, unit: 'g' },
            ] as const
          ).map(({ label, value, target, unit }) => (
            <article key={label} className="card">
              <h3>{label}</h3>
              <strong className="home-reading">
                {hasMeals ? metric(value) : '—'} <small>{unit}</small>
              </strong>
              {nutritionStatus(value, target) && target ? (
                <>
                  <progress
                    value={Math.min(value, target)}
                    max={target}
                    aria-label={`Günlük ${label.toLocaleLowerCase('tr')} hedefi`}
                  />
                  <small>
                    / {metric(target)} {unit} {value > target ? '· Hedef aşıldı' : ''}
                  </small>
                </>
              ) : (
                <small>Hedef belirlenmedi</small>
              )}
            </article>
          ))}
        </div>
      </section>
    ),
  };
  const modern = !store.account.settings?.classicLayout;
  const routines = postureProgress(store.account,today ?? {},date);
  const routine = nextRoutine(routines,routineTime(new Date().getHours()),p=>!!readWorkoutDraft(workoutDraftScope(store.userId,store.account.resetId)+':posture:'+date+':'+p));
  const rest = !hasProgram && !hasActiveSession && !completed;
  const future = Array.from({length:7},(_,i)=>shiftDate(date,i+1)).find(key=>plan[weekOrder(store.data,key)[planDayIndex(key)]].exercises.length);
  const exercise = activeSession?.exercises.find(x=>x.id===activeSession.activeId) ?? activeSession?.exercises[activeSession.index];
  const setIndex = exercise?.rows.findIndex(row=>!row.done) ?? -1;
  const resume = exercise ? 'Devam et · '+exercise.name+(setIndex<0?'':' · '+(setIndex+1)+'. set') : 'Antrenmana devam et';
  const routineLabel = routine ? periods[routine.period]+' postürü · ≈ '+Math.ceil(routine.secondsLeft/60)+' dk' : 'Postür merkezi';
  return (
    <section className="page material-home" id="home" aria-label="Ana sayfa">
      <Welcome store={store} date={date} name={name} customize={()=>setCustomize(true)}/>
      {modern && <article className="today-hero">
        <div className="row between"><strong>Bugün</strong><FlexWeek store={store} date={date} index={weekday} activeDate={activeSession?.date}/></div>
        <h2>{activeSession?.program.name ?? completed?.title ?? (rest?'Dinlenme günü':program.name)}</h2>
        <p>{rest ? future ? 'Sıradaki · '+plan[weekOrder(store.data,future)[planDayIndex(future)]].name+' · '+dateLabelForDay(future) : 'Bu hafta planlanmış antrenman yok' : completed && !hasActiveSession ? 'Tamamlandı' : (activeSession?.exercises.length ?? program.exercises.length)+' hareket · '+(activeSession?.exercises.reduce((n,x)=>n+x.rows.length,0) ?? setCount)+' set'}</p>
        <button className="primary home-launch" onClick={()=>{if(hasActiveSession)onStart();else if(completed)setSelected(completed);else if(hasProgram)onStart();else if(routine)onRoutine(routine.period);else onNavigate('workout')}}>{hasActiveSession?resume:completed?'Seans özetini gör':hasProgram?'Antrenmana başla':routine?routineLabel:'Programı aç'}</button>
      </article>}
      {modern && <div className="today-links">{!(rest&&routine)&&!config.hidden.includes('posture')&&<button onClick={()=>onRoutine(routine?.period)}>{routineLabel}<Icon name="chevron"/></button>}
        {!config.hidden.includes('nutrition')&&<button onClick={()=>onNavigate('nutrition')}>Protein · {goals?.protein ? Math.max(0,Math.round((goals.protein-protein)*10)/10)+' g kaldı':'Hedef belirle'}<Icon name="chevron"/></button>}</div>}
      {config.order.filter(id=>!modern || !['workout','nutrition','posture'].includes(id))
        .filter((id) => !config.hidden.includes(id))
        .map((id) => (
          <React.Fragment key={id}>{cards[id]}</React.Fragment>
        ))}
      {selected && <HistoryDialog record={selected} store={store} date={date} onClose={() => setSelected(undefined)}>
        {hasProgram && <button type="button" className="secondary" onClick={() => { setSelected(undefined); onStart(); }}>Yeni seans başlat</button>}
      </HistoryDialog>}
      {customize && <Personalize store={store} close={() => setCustomize(false)} />}
      {meal && <MealEntryDialog quick store={store} date={date} onClose={() => setMeal(false)} />}
    </section>
  );
}
