import React, { useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import { dateLabel, totals, type FitnessStore, type RoutinePeriod } from './data';
import { completedPosture, postureProgress, postureRoutine } from './PostureRoutines';
import {
  isWorkoutComplete,
  metric,
  signedPercent,
  strengthChange,
  strengthDirection,
  strengthLabel,
  weeklyTraining,
} from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { DismissibleDialog, Check, DialogClose, Feedback, Icon } from './ui';
import './materialHome.css';
import { daily, layout, nutritionStatus, type CardId } from './dashboardModel';
import { Personalize, PeriodSummary } from './DashboardCards';
import { MealEntryDialog } from './Nutrition';
import { setExercise, postureStats } from './postureModel';
import { description } from './PosturePlanner';
import { percentLabel } from './PostureRoutines';
import { shiftDate } from './trainingMetrics';

const periods: Record<RoutinePeriod, string> = { morning: 'Sabah', evening: 'Akşam' };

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
  let next = '';
  for (let offset = 0; offset <= 7 && !next; offset++) {
    const key = shiftDate(date, offset);
    const pending = postureProgress(store.account, store.data.days?.[key] ?? {}, key).find(
      (x) => x.total && !x.complete,
    );
    if (pending) next = (offset ? key : 'Bugün') + ' · ' + periods[pending.period];
  }
  const completedRoutines = routines.filter(({ done, total }) => total > 0 && done === total).length;
  const done = routines.reduce((sum, routine) => sum + routine.done, 0);
  const total = routines.reduce((sum, routine) => sum + routine.total, 0);
  const percent = total ? Math.round((100 * done) / total) : 0;
  const selected = routines.find((routine) => routine.period === period);
  const checkedSteps = period ? completedPosture(day, period) : [];
  const disabled = store.saving || store.status !== 'ready';

  useLayoutEffect(() => {
    if (period && !sheet.current?.open) sheet.current?.showModal();
  }, [period]);

  return (
    <section className="card home-posture">
      <div className="row between">
        <div>
          <small>Günlük rutin</small>
          <h2>Postür</h2>
        </div>
        <span className="home-flower" aria-label={`${completedRoutines} / ${scheduled} rutin tamamlandı`}>
          {completedRoutines}/{scheduled}
        </span>
      </div>
      <div className="home-routine-actions">
        {routines.map(({ period: item, done, total }) => (
          <button
            key={item}
            type="button"
            aria-haspopup="dialog"
            data-complete={total > 0 && done === total}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setPeriod(item);
            }}
          >
            {item === 'morning' ? (
              <span className="home-routine-icon" aria-hidden="true">
                ☀
              </span>
            ) : (
              <span className="home-routine-icon" aria-hidden="true">
                ☾
              </span>
            )}
            <b>{periods[item]}</b>
            <small>{total ? done + '/' + total + ' hareket' : 'Dinlenme'}</small>
          </button>
        ))}
      </div>
      <progress max={100} value={percent} aria-label="Günlük postür ilerlemesi" />
      <small>
        {total ? 'Bugün %' + percent : 'Dinlenme'} · Hafta {percentLabel(stats.weekly)}
      </small>
      <small>{next ? 'Sıradaki · ' + next : 'Plan yok'}</small>
      <button className="secondary" onClick={() => start()}>
        Postür merkezi
      </button>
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
              {selected.done} / {selected.total} hareket
            </p>
            <ul>
              {postureRoutine(store.account, period, date).map((item) => {
                const { exercise, name } = item;
                const checked = checkedSteps.includes(exercise);
                return (
                  <li key={exercise}>
                    <button
                      type="button"
                      className="home-routine-step"
                      aria-pressed={checked}
                      disabled={disabled}
                      onClick={() => {
                        void setExercise(store, date, period, exercise, !checked);
                      }}
                    >
                      <Check done={checked} />
                      <span>
                        <b>{name}</b>
                        <small>{description(item)}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!!selected.total && selected.done < selected.total && (
              <button className="primary" disabled={disabled} onClick={() => start(period)}>
                {selected.done ? 'Devam et' : 'Rutini başlat'}
              </button>
            )}
            <Feedback message={store.error} />
            <button autoFocus type="button" className="primary" onClick={() => sheet.current?.close()}>
              Bitti
            </button>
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
  hasActiveSession,
  onNavigate,
  onStart,
  onHistory,
  onRoutine,
}: {
  onRoutine: (period?: RoutinePeriod) => void;
  store: FitnessStore;
  date: string;
  name: string;
  hasActiveSession: boolean;
  onNavigate: (view: ViewState) => void;
  onStart: () => void;
  onHistory: () => void;
}) {
  const days = store.data.days ?? {};
  const today = days[date];
  const plan = accountPlan(store.account.workoutPlan);
  const weekday = planDayIndex(date);
  const program = plan[weekday];
  const hasProgram = program.exercises.length > 0;
  const setCount = program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const { record } = weeklyTraining(days, date);
  const strength = strengthChange(days, date);
  const strengthEnd = 16 - Math.max(-13, Math.min(13, (strength.change ?? 0) / 2));
  const { kcal, protein, carbs, fat } = totals(today?.meals);
  const goals = store.data.goals;
  const hasMeals = !!today?.meals?.length;
  const signed = strength.change === undefined ? '—' : signedPercent(strength.change);

  const summary = daily(store.account, date);
  const [customize, setCustomize] = useState(false),
    [meal, setMeal] = useState(false);
  const config = layout(store.account.dashboard);
  const hour = new Date().getHours();
  const cards: Record<CardId, React.ReactElement> = {
    progress: <PeriodSummary store={store} date={date} onOpen={() => onNavigate('progress')} />,
    workout: (
      <article className="card hero workout-home">
        <div className="row between">
          <strong>Bugünkü antrenman</strong>
          <span className="home-chip">
            {hasActiveSession
              ? 'Sürüyor'
              : isWorkoutComplete(today, program)
                ? 'Tamamlandı'
                : hasProgram
                  ? 'Hazır'
                  : 'Dinlenme'}
          </span>
        </div>
        <h2>{program.name}</h2>
        <small>
          {program.day}
          {summary.previous ? ' · Son seans ' + summary.previous : ''}
        </small>
        {hasProgram ? (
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
          onClick={hasProgram || hasActiveSession ? onStart : () => onNavigate('workout')}
        >
          <Icon name={hasProgram || hasActiveSession ? 'play' : 'calendar'} size={19} />
          {hasActiveSession
            ? 'Antrenmana devam et'
            : hasProgram
              ? 'Antrenmana başla'
              : summary.hasPlan
                ? 'Programı aç'
                : 'Program oluştur'}
        </button>
      </article>
    ),

    record: (
      <button type="button" className="card home-record" onClick={onHistory}>
        <Icon name="dumbbell" size={24} />
        <span className="home-record-info">
          <small>Haftanın rekoru</small>
          <strong className="home-reading">
            {record ? (
              <>
                {metric(record.kg)} <small>kg</small>
              </>
            ) : (
              '—'
            )}
          </strong>
          {record && <small>{record.name}</small>}
        </span>
        <Icon name="chevron" size={18} />
      </button>
    ),

    strength: (
      <article
        className="card home-strength"
        data-direction={strength.change === undefined ? undefined : strengthDirection(strength.change)}
      >
        <h2>Güç gelişimi</h2>
        <strong className="home-reading">{signed}</strong>
        {strength.change !== undefined && (
          <svg
            className="home-trend"
            viewBox="0 0 100 32"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Son 14 günde değişim ${signed}`}
          >
            <path d={`M3 16 L97 ${strengthEnd}`} />
          </svg>
        )}
        <small>
          {strength.change === undefined
            ? 'Son 14 gün · Karşılaştırmaya yetecek kayıt yok'
            : `${strengthLabel(strength.change)} · Son 14 gün · ${strength.movements} hareket`}
        </small>
        <button type="button" className="ryven-chart-link" onClick={() => onNavigate('progress')}>
          Grafikleri incele <Icon name="chevron" size={14} />
        </button>
        <details>
          <summary>Hesaplama yöntemi</summary>
          <p>
            Son 14 günde, her hareketin ilk ve son geçerli seansındaki en yüksek tahmini 1RM karşılaştırılır.
            Hareketlerin yüzde değişimlerinin ortalaması gösterilir. Tek tekrarda kayıtlı ağırlık, 2–10
            tekrarda Epley (kg × (1 + tekrar / 30)) kullanılır.
          </p>
        </details>
      </article>
    ),

    posture: <HomePosture store={store} date={date} start={onRoutine} />,

    nutrition: (
      <section className="home-intake" aria-labelledby="home-intake-heading">
        <div className="row between">
          <h2 id="home-intake-heading">Günlük takip</h2>
          <button type="button" className="home-link" onClick={() => onNavigate('nutrition')}>
            Diyet <Icon name="chevron" size={15} />
          </button>
        </div>
        <button className="secondary" disabled={store.status !== 'ready'} onClick={() => setMeal(true)}>
          Öğün ekle
        </button>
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
  return (
    <section className="page material-home" id="home" aria-label="Ana sayfa">
      <header className="home-greeting">
        <div className="row between">
          <div>
            <time dateTime={date}>{dateLabel(new Date(date + 'T12:00:00'))}</time>
            <h2>
              {hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar'}
              {name && name !== 'Ryven' ? ', ' + name : ''}
            </h2>
          </div>
          <button type="button" className="home-customize" aria-haspopup="dialog"
            aria-label="Ana sayfayı düzenle" disabled={store.status !== 'ready'} onClick={() => setCustomize(true)}>
            <Icon name="edit" size={18} /> Düzenle
          </button>
        </div>
        <ol className="home-week" aria-label="Bu haftanın antrenmanları">
          {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((label, i) => {
            const key = shiftDate(date, i - weekday);
            const done = key <= date && isWorkoutComplete(days[key], plan[i]);
            const planned = !!plan[i].exercises.length;
            return (
              <li key={key} aria-current={key === date ? 'date' : undefined}
                aria-label={dateLabel(new Date(key + 'T12:00:00')) + (done ? ', tamamlandı' : planned ? ', antrenman' : ', dinlenme')}>
                {label}
                <b>{Number(key.slice(-2))}</b>
                {done ? <Icon name="check" size={14} /> : <span data-planned={planned} />}
              </li>
            );
          })}
        </ol>
      </header>
      {config.order
        .filter((id) => !config.hidden.includes(id))
        .map((id) => (
          <React.Fragment key={id}>{cards[id]}</React.Fragment>
        ))}
      {customize && <Personalize store={store} close={() => setCustomize(false)} />}
      {meal && <MealEntryDialog quick store={store} date={date} onClose={() => setMeal(false)} />}
    </section>
  );
}
