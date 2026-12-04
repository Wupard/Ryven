import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import { dateLabel, posturePlan, toggleItem, totals, type FitnessStore, type RoutinePeriod } from './data';
import { DailyChecklist } from './DailyChecklist';
import { completedPosture, postureProgress, postureRoutine } from './PostureRoutines';
import { measurements } from './Progress';
import { WeeklySummary } from './TrainingInsights';
import { metric, shiftDate, strengthChange, weeklyTraining, workoutCalendar } from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { DismissibleDialog, Check, DialogClose, Feedback, Icon } from './ui';
import { QuickWorkoutLog } from './WorkoutProgram';
import './materialHome.css';

const dayLabels = {
  complete: 'Tamamlandı',
  partial: 'Kısmi kayıt',
  rest: 'Dinlenme',
  today: 'Bugün',
  missing: 'Kayıt yok',
};
const periods: Record<RoutinePeriod, string> = { morning: 'Sabah', evening: 'Akşam' };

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
  const [quickLog, setQuickLog] = useState(false);
  const days = store.data.days ?? {};
  const today = days[date] ?? {};
  const plan = accountPlan(store.account.workoutPlan);
  const weekday = planDayIndex(date);
  const program = plan[weekday];
  const hasProgram = program.exercises.length > 0;
  const setCount = program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const calendar = workoutCalendar(days, plan, date);
  const logged = calendar.filter(day => day.status === 'complete').length;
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
  const latestWeight = measurements(days).filter(entry => entry.date <= date && typeof entry.weight === 'number').at(-1);
  const hasMeals = !!today.meals?.length;
  const signed = strength.change === undefined ? '—' : `${strength.change > 0 ? '+' : ''}${metric(strength.change)}%`;

  return <section className="page material-home" id="home" aria-label="Ana sayfa">
    <p className="home-greeting">Merhaba, {name}</p>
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
      <button type="button" className="home-stat home-quick-log" aria-haspopup="dialog" onClick={() => setQuickLog(true)}>
        <Icon name="plus" size={24} /><strong>Hızlı kayıt</strong><small>Set ekle</small>
      </button>
      <button type="button" className="home-stat" onClick={onHistory}>
        <Icon name="chart" size={24} /><strong>{week.reps === undefined ? '—' : metric(week.reps)}</strong><small>Tekrar</small>
      </button>
      <button type="button" className="home-stat" onClick={onHistory}>
        <Icon name="dumbbell" size={24} /><strong>{week.record ? <>{metric(week.record.kg)} <small>kg</small></> : '—'}</strong>
        <small>{week.record?.name ?? 'Haftanın rekoru'}</small>
      </button>
    </div>

    <article className="card home-consistency">
      <div className="row between"><h2>Son 30 gün</h2>
        <button type="button" className="home-link" onClick={onHistory} aria-label={`${logged} tamamlanan antrenman, geçmişi aç`}>
          {logged} antrenman <Icon name="chevron" size={15} />
        </button>
      </div>
      <ol className="completion-grid" aria-label="Günlük antrenman durumu">{calendar.map(({ date, status }) =>
        <li key={date} data-status={status} aria-label={`${dateLabel(new Date(date + 'T12:00:00'))}, ${dayLabels[status]}`}
          title={`${date}: ${dayLabels[status]}`} />)}</ol>
      <ul className="completion-legend" aria-label="Durum renkleri">{(Object.keys(dayLabels) as (keyof typeof dayLabels)[]).map(status =>
        <li key={status} data-status={status}>{dayLabels[status]}</li>)}</ul>
    </article>

    <div className="home-pair">
      <article className="card home-strength">
        <h2>Güç gelişimi</h2>
        <strong className="home-reading">{signed}</strong>
        {strength.change !== undefined && <svg className="home-trend" viewBox="0 0 100 32" preserveAspectRatio="none"
          role="img" aria-label={`İki dört haftalık dönem arasındaki değişim ${signed}`}>
          <path d={`M3 16 L97 ${strengthEnd}`} />
        </svg>}
        <small>{strength.movements ? `8 hafta · ${strength.movements} ortak hareket` : '8 hafta · Karşılaştırmaya yetecek kayıt yok'}</small>
        <details><summary>Hesaplama yöntemi</summary>
          <p>Son sekiz hafta iki eşit döneme ayrılır. Her iki dönemde de kaydı bulunan hareketlerin en yüksek tahmini 1RM değerlerindeki değişim ortalanır.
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
          <li key={day} aria-label={`${dateLabel(new Date(day + 'T12:00:00'))}, ${reps === undefined ? 'kayıt yok' : `${reps} tekrar`}`}
            title={`${day}: ${reps === undefined ? 'kayıt yok' : `${reps} tekrar`}`}>
            <span data-recorded={reps !== undefined} style={{ blockSize: reps === undefined ? '3px' : `${100 * reps / maxReps}%` }} />
          </li>)}</ul>
        <small>Günlük tekrar</small>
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
        <div className="row between"><h3>Vücut ağırlığı</h3>
          <button type="button" className="home-link" onClick={() => onNavigate('progress')}>Gelişim <Icon name="chevron" size={15} /></button>
        </div>
        <strong className="home-reading">{latestWeight?.weight === undefined ? '—' : `${metric(latestWeight.weight)} kg`}</strong>
        <small>{latestWeight ? dateLabel(new Date(latestWeight.date + 'T12:00:00')) : 'Ölçüm kaydı yok'}</small>
      </article>
    </section>

    {quickLog && <QuickWorkoutLog store={store} date={date} draftScope={draftScope} onClose={() => setQuickLog(false)} />}
    <details className="home-extra"><summary>Diğer takipler</summary>
      <DailyChecklist store={store} date={date} onNavigate={onNavigate} />
      <WeeklySummary store={store} date={date} />
    </details>
  </section>;
}
