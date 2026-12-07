import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import { dateLabel, posturePlan, toggleItem, totals, type FitnessStore, type RoutinePeriod } from './data';
import { completedPosture, postureProgress, postureRoutine } from './PostureRoutines';
import { MealEntryDialog } from './Nutrition';
import { metric, shiftDate, signedPercent, strengthChange, strengthDirection, strengthLabel, weeklyTraining, workoutCalendar } from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { DismissibleDialog, Check, DialogClose, Feedback, Icon } from './ui';
import { QuickWorkoutLog } from './WorkoutProgram';
import './materialHome.css';
import MovementTrendChart from './MovementTrendChart';

const dayLabels = {
  complete: 'Tamamlandı',
  partial: 'Kısmi kayıt',
  rest: 'Dinlenme',
  missing: 'Kayıt yok',
};
const calendarDates = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const periods: Record<RoutinePeriod, string> = { morning: 'Sabah', evening: 'Akşam' };

function WorkoutCalendar({ calendar, date, onHistory }: {
  calendar: ReturnType<typeof workoutCalendar>; date: string; onHistory: () => void;
}) {
  const [selection, setSelection] = useState<string>();
  const selected = calendar.find(day => day.date === selection) ?? calendar.at(-1)!;
  const selectedStatus = selected.status === 'today' ? 'missing' : selected.status;
  const logged = calendar.filter(day => day.status === 'complete').length;
  const range = calendarDates.formatRange(
    new Date(shiftDate(date, -29) + 'T12:00:00'), new Date(date + 'T12:00:00'));

  return <article className="card home-consistency" aria-labelledby="home-calendar-title">
    <header className="home-calendar-header">
      <span className="home-calendar-icon"><Icon name="calendar" size={21} /></span>
      <div><h2 id="home-calendar-title">Son 30 gün</h2><small>{range}</small></div>
      <button type="button" className="home-link" onClick={onHistory} aria-label={`${logged} tamamlanan antrenman, geçmişi aç`}>
        {logged} antrenman <Icon name="chevron" size={16} />
      </button>
    </header>
    <div className="home-calendar-body">
      <div className="completion-weekdays" aria-hidden="true">
        {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(day => <span key={day}>{day}</span>)}
      </div>
      <ol className="completion-grid" aria-label="Günlük antrenman durumu">
        {calendar.map(({ date: day, status }, index) => {
          const dayStatus = status === 'today' ? 'missing' : status;
          const label = `${dateLabel(new Date(day + 'T12:00:00'))} · ${dayLabels[dayStatus]}`;
          return <li key={day} style={index === 0 ? { gridColumnStart: planDayIndex(day) + 1 } : undefined}>
            <button type="button" data-status={dayStatus} aria-current={day === date ? 'date' : undefined}
              aria-pressed={selected.date === day} aria-label={label} onClick={() => setSelection(day)}>
              <time dateTime={day} aria-hidden="true">{Number(day.slice(-2))}</time>
              <span className="completion-marker" aria-hidden="true" />
            </button>
          </li>;
        })}
      </ol>
    </div>
    <div className="home-calendar-selection" aria-live="polite">
      <time dateTime={selected.date}>{selected.date === date ? 'Bugün · ' : ''}{calendarDates.format(new Date(selected.date + 'T12:00:00'))}</time>
      <span data-status={selectedStatus}>{dayLabels[selectedStatus]}</span>
    </div>
    <ul className="completion-legend" aria-label="Antrenman durumları">
      {(['complete', 'partial', 'rest', 'missing'] as const).map(status =>
        <li key={status} data-status={status}>{dayLabels[status]}</li>)}
      <li className="completion-today-key">Bugün</li>
    </ul>
  </article>;
}

function HomePosture({ store, date }: { store: FitnessStore; date: string }) {
  const [period, setPeriod] = useState<RoutinePeriod>();
  const sheet = useRef<HTMLDialogElement>(null);
  const day = store.data.days?.[date] ?? {};
  const routines = postureProgress(store.account, day);
  const completedRoutines = routines.filter(({ done, total }) => total > 0 && done === total).length;
  const done = routines.reduce((sum, routine) => sum + routine.done, 0);
  const total = routines.reduce((sum, routine) => sum + routine.total, 0);
  const percent = total ? Math.round(100 * done / total) : 0;
  const selected = routines.find(routine => routine.period === period);
  const checkedSteps = period ? completedPosture(day, period) : [];
  const disabled = store.saving || store.status !== 'ready';

  useLayoutEffect(() => {
    if (period && !sheet.current?.open) sheet.current?.showModal();
  }, [period]);

  return <section className="card home-posture">
    <div className="row between">
      <div><small>Günlük rutin</small><h2>Postür</h2></div>
      <span className="home-flower" aria-label={`${completedRoutines} / ${routines.length} rutin tamamlandı`}>
        {completedRoutines}/{routines.length}
      </span>
    </div>
    <div className="home-routine-actions">{routines.map(({ period: item, done, total }) =>
      <button key={item} type="button" aria-haspopup="dialog" data-complete={total > 0 && done === total}
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); setPeriod(item); }}>
        {item === 'morning'
          ? <span className="home-routine-icon" aria-hidden="true">☀</span>
          : <span className="home-routine-icon" aria-hidden="true">☾</span>}
        <b>{periods[item]}</b><small>{done}/{total} hareket</small>
      </button>)}</div>
    <progress max={100} value={percent} aria-label="Günlük postür ilerlemesi" />
    <small>Günlük ilerleme · %{percent}</small>
    <DismissibleDialog className="dialog home-routine-dialog" aria-labelledby="home-routine-title" ref={sheet} onClose={() => setPeriod(undefined)}>
      {period && selected && <>
        <div className="row between"><h2 id="home-routine-title">{periods[period]} rutini</h2>
          <DialogClose onClick={() => sheet.current?.close()} /></div>
        <p className="muted">{selected.done} / {selected.total} hareket</p>
        <ul>{postureRoutine(store.account, period).map(({ exercise, seconds }) => {
          const checked = checkedSteps.includes(exercise);
          return <li key={exercise}>
            <button type="button" className="home-routine-step" aria-pressed={checked} disabled={disabled} onClick={() => {
              void store.updateDay(date, previous => ({
                ...previous,
                postureRoutines: {
                  ...previous.postureRoutines,
                  [period]: toggleItem(completedPosture(previous, period), exercise),
                },
              }));
            }}>
              <Check done={checked} /><span><b>{posturePlan[exercise][0]}</b><small>{seconds} sn · {posturePlan[exercise][1]}</small></span>
            </button>
          </li>;
        })}</ul>
        <Feedback message={store.error} />
        <button autoFocus type="button" className="primary" onClick={() => sheet.current?.close()}>Bitti</button>
      </>}
    </DismissibleDialog>
  </section>;
}

export function Home({ store, date, draftScope, name, hasActiveSession, onNavigate, onStart, onHistory }: {
  store: FitnessStore; date: string; draftScope: string; name: string; hasActiveSession: boolean; onNavigate: (view: ViewState) => void; onStart: () => void; onHistory: () => void;
}) {
  const [quickLog, setQuickLog] = useState<'workout' | 'nutrition'>();
  const [repDay, setRepDay] = useState<string>();
  const weightChart = useRef<HTMLDialogElement>(null);
  const days = store.data.days ?? {};
  const today = days[date] ?? {};
  const plan = accountPlan(store.account.workoutPlan);
  const weekday = planDayIndex(date);
  const program = plan[weekday];
  const hasProgram = program.exercises.length > 0;
  const setCount = program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const calendar = workoutCalendar(days, plan, date);
  const week = weeklyTraining(days, date);
  const previousWeek = weeklyTraining(days, shiftDate(date, -7));
  const repetitionChange = week.reps !== undefined && previousWeek.reps ? 100 * (week.reps / previousWeek.reps - 1) : undefined;
  const daily = Array.from({ length: 7 }, (_, index) => {
    const day = shiftDate(date, index - weekday);
    return { day, reps: index <= weekday ? weeklyTraining({ [day]: days[day] ?? {} }, day).reps : undefined };
  });
  const maxReps = Math.max(1, ...daily.map(day => day.reps ?? 0));
  const strength = strengthChange(days, date);
  const strengthEnd = 16 - Math.max(-13, Math.min(13, (strength.change ?? 0) / 2));
  const { kcal, protein, carbs, fat } = totals(today.meals);
  const goals = store.data.goals;
  const weightDate = Object.keys(days).filter(key => key <= date && typeof days[key].measurement?.weight === 'number').sort().at(-1);
  const latestWeight = weightDate && days[weightDate].measurement?.weight;
  const hasMeals = !!today.meals?.length;
  const selectedRep = daily.find(item => item.day === repDay);
  const weightPoints = Object.entries(days).filter(([key, day]) => key <= date && typeof day.measurement?.weight === 'number')
    .sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({ date, weight: day.measurement?.weight }));
  const signed = strength.change === undefined ? '—' : signedPercent(strength.change);

  return <section className="page material-home" id="home" aria-label="Ana sayfa">
    <div className="home-greeting">
      <p>Merhaba, {name}</p><time dateTime={date}>{dateLabel(new Date(date + 'T12:00:00'))}</time>
    </div>
    <article className="card hero workout-home">
      <div className="row between"><strong>Bugünkü antrenman</strong>
        <span className="home-chip">{hasActiveSession ? 'Sürüyor' : calendar.at(-1)?.status === 'complete' ? 'Tamamlandı' : hasProgram ? 'Hazır' : 'Dinlenme'}</span>
      </div>
      <h2>{program.name}</h2>
      {hasProgram
        ? <div className="home-chips"><span className="home-chip">{program.exercises.length} hareket</span>
          <span className="home-chip">{setCount} set</span></div>
        : <p>Bugün programında antrenman yok.</p>}
      <button type="button" className="primary home-launch" onClick={hasProgram || hasActiveSession ? onStart : () => onNavigate('workout')}>
        <Icon name={hasProgram || hasActiveSession ? 'play' : 'calendar'} size={19} />
        {hasActiveSession ? 'Antrenmana devam et' : hasProgram ? 'Antrenmana başla' : 'Programı aç'}
      </button>
    </article>

    <div className="home-stats" aria-label="Bu haftanın antrenman kayıtları">
      <button type="button" className="home-stat home-quick-log" aria-haspopup="dialog" onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        setQuickLog('workout');
      }}>
        <Icon name="dumbbell" size={24} /><strong>Hızlı set kaydı</strong>
      </button>
      <button type="button" className="home-stat home-quick-log" aria-haspopup="dialog"
        disabled={store.status !== 'ready'} onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          setQuickLog('nutrition');
        }}>
        <Icon name="food" size={24} /><strong>Hızlı diyet kaydı</strong>
      </button>
      <button type="button" className="home-stat" onClick={onHistory}>
        <Icon name="chart" size={24} /><strong>{week.reps === undefined ? '—' : metric(week.reps)}</strong><small>Tekrar</small>
      </button>
      <button type="button" className="home-stat" onClick={onHistory}>
        <Icon name="dumbbell" size={24} /><strong>{week.record ? <>{metric(week.record.kg)} <small>kg</small></> : '—'}</strong>
        <small>{week.record?.name ?? 'Haftanın rekoru'}</small>
      </button>
    </div>

    <WorkoutCalendar calendar={calendar} date={date} onHistory={onHistory} />

    <div className="home-pair">
      <article className="card home-strength" data-direction={strength.change === undefined ? undefined : strengthDirection(strength.change)}>
        <h2>Güç gelişimi</h2>
        <strong className="home-reading">{signed}</strong>
        {strength.change !== undefined && <svg className="home-trend" viewBox="0 0 100 32" preserveAspectRatio="none"
          role="img" aria-label={`Son 14 günde değişim ${signed}`}>
          <path d={`M3 16 L97 ${strengthEnd}`} />
        </svg>}
        <small>{strength.change === undefined ? 'Son 14 gün · Karşılaştırmaya yetecek kayıt yok'
          : `${strengthLabel(strength.change)} · Son 14 gün · ${strength.movements} hareket`}</small>
        <button type="button" className="ryven-chart-link" onClick={() => onNavigate('progress')}>Grafikleri incele <Icon name="chevron" size={14} /></button>
        <details><summary>Hesaplama yöntemi</summary>
          <p>Son 14 günde, her hareketin ilk ve son geçerli seansındaki en yüksek tahmini 1RM karşılaştırılır. Hareketlerin yüzde değişimlerinin ortalaması gösterilir.
            Tek tekrarda kayıtlı ağırlık, 2–10 tekrarda Epley (kg × (1 + tekrar / 30)) kullanılır.</p>
        </details>
      </article>
      <article className="card home-repetitions">
        <h2>Bu hafta</h2>
        <div className="home-week-value"><strong className="home-reading">{week.reps === undefined ? '—' : metric(week.reps)}</strong>
          {repetitionChange !== undefined && <small aria-label="Geçen haftanın aynı günlerine göre değişim">
            {repetitionChange > 0 ? '+' : ''}{metric(repetitionChange)}%
          </small>}
        </div>
        <ul className="home-rep-bars" aria-label="Haftanın günlük tekrar sayıları">{daily.map(({ day, reps }) =>
          <li key={day} title={`${day}: ${reps === undefined ? 'kayıt yok' : `${reps} tekrar`}`}>
            <button type="button" className="ryven-rep-point" aria-pressed={repDay === day}
              aria-label={`${dateLabel(new Date(day + 'T12:00:00'))}, ${reps === undefined ? 'kayıt yok' : `${reps} tekrar`}`}
              onClick={() => setRepDay(day)}>
              <span data-recorded={reps !== undefined} style={{ blockSize: reps === undefined ? '3px' : `${100 * reps / maxReps}%` }} />
            </button>
          </li>)}</ul>
        <small aria-live="polite">{selectedRep ? `${dateLabel(new Date(selectedRep.day + 'T12:00:00'))} · ${selectedRep.reps === undefined ? 'Kayıt yok' : metric(selectedRep.reps) + ' tekrar'}` : 'Günlük tekrar'}</small>
      </article>
    </div>

    <HomePosture store={store} date={date} />

    <section className="home-intake" aria-labelledby="home-intake-heading">
      <div className="row between">
        <h2 id="home-intake-heading">Günlük takip</h2>
        <button type="button" className="home-link" onClick={() => onNavigate('nutrition')}>Diyet <Icon name="chevron" size={15} /></button>
      </div>
      <div className="home-pair">
        {([{ label: 'Kalori', value: kcal, target: goals?.kcal, unit: 'kcal' },
          { label: 'Protein', value: protein, target: goals?.protein, unit: 'g' },
          { label: 'Karbonhidrat', value: carbs, target: goals?.carbs, unit: 'g' },
          { label: 'Yağ', value: fat, target: goals?.fat, unit: 'g' }] as const).map(({ label, value, target, unit }) =>
          <article key={label} className="card">
            <h3>{label}</h3><strong className="home-reading">{hasMeals ? metric(value) : '—'} <small>{unit}</small></strong>
            {target ? <><progress value={Math.min(value, target)} max={target} aria-label={`Günlük ${label.toLocaleLowerCase('tr')} hedefi`} />
              <small>/ {metric(target)} {unit}</small></> : <small>Hedef belirlenmedi</small>}
          </article>)}
      </div>
      <article className="card home-weight">
        <h3>Vücut ağırlığı</h3>
        <strong className="home-reading">{typeof latestWeight === 'number' ? `${metric(latestWeight)} kg` : '—'}</strong>
        <small>{weightDate ? dateLabel(new Date(weightDate + 'T12:00:00')) : 'Ölçüm kaydı yok'}</small>
        {weightPoints.length > 0 && <button type="button" className="ryven-chart-link" aria-haspopup="dialog" onClick={event => {
          event.currentTarget.focus({ preventScroll: true }); weightChart.current?.showModal();
        }}>Grafiği aç <Icon name="chevron" size={14} /></button>}
      </article>
    </section>

    <DismissibleDialog ref={weightChart} className="dialog ryven-weight-chart" aria-label="Vücut ağırlığı grafiği">
      <div className="row between"><h2>Vücut ağırlığı</h2><DialogClose onClick={() => weightChart.current?.close()} /></div>
      <MovementTrendChart points={weightPoints} series="weight" label="Vücut ağırlığı" through={date} />
    </DismissibleDialog>
    {quickLog === 'workout' && <QuickWorkoutLog store={store} date={date} draftScope={draftScope} onClose={() => setQuickLog(undefined)} />}
    {quickLog === 'nutrition' && <MealEntryDialog store={store} date={date} quick onClose={() => setQuickLog(undefined)} />}
  </section>;
}
