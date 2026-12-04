import React from 'react';
import type { ViewState } from '../../types';
import { dateLabel, totals, type FitnessStore } from './data';
import { DailyChecklist } from './DailyChecklist';
import { PostureSummary } from './PostureRoutines';
import { measurements } from './Progress';
import { WeeklySummary } from './TrainingInsights';
import { metric, strengthChange, weeklyTraining, workoutCalendar } from './trainingMetrics';
import { accountPlan, planDayIndex } from './workoutPlan';
import { Icon, Title } from './ui';

const dayLabels = {
  complete: 'Tamamlandı',
  partial: 'Kısmi kayıt',
  rest: 'Dinlenme',
  today: 'Bugün',
  missing: 'Kayıt yok',
};

export function Home({ store, date, onNavigate, onStart }: {
  store: FitnessStore; date: string; onNavigate: (view: ViewState) => void; onStart: () => void;
}) {
  const days = store.data.days ?? {};
  const today = days[date] ?? {};
  const plan = accountPlan(store.account.workoutPlan);
  const program = plan[planDayIndex(date)];
  const setCount = program.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const calendar = workoutCalendar(days, plan, date);
  const logged = calendar.filter(day => day.status === 'complete').length;
  const week = weeklyTraining(days, date);
  const strength = strengthChange(days, date);
  const { kcal, protein } = totals(today.meals);
  const goals = store.data.goals;
  const latestWeight = measurements(days).filter(entry => entry.date <= date && typeof entry.weight === 'number').at(-1);
  const hasMeals = !!today.meals?.length;
  const signed = strength.change === undefined ? '—' : `${strength.change > 0 ? '+' : ''}${metric(strength.change)}%`;

  return <section className="page" id="home">
    <div className="home-date">{dateLabel(new Date(date + 'T12:00:00'))}</div>
    <div className="material-home">
      <article className="card hero workout-home">
        <Title icon="dumbbell">Bugünkü antrenman</Title>
        <h1>{program.name}</h1>
        {program.exercises.length > 0
          ? <div className="home-chips"><span>{program.exercises.length} hareket</span><span>{setCount} set</span></div>
          : <p>Bugün programında antrenman yok.</p>}
        <button type="button" className="workout-launch" onClick={program.exercises.length ? onStart : () => onNavigate('workout')}>
          <Icon name={program.exercises.length ? 'play' : 'calendar'} size={20} />
          {program.exercises.length ? 'Antrenmana başla' : 'Programı aç'}
          <Icon name="chevron" size={20} />
        </button>
      </article>
      <dl className="home-stats" aria-label="Bu haftanın antrenman kayıtları">
        <div className="home-stat"><dt>Bu hafta süre</dt><dd>{week.minutes === undefined ? '—' : `${metric(week.minutes / 60)} sa`}</dd></div>
        <div className="home-stat"><dt>Bu hafta tekrar</dt><dd>{week.reps === undefined ? '—' : metric(week.reps)}</dd></div>
        <div className="home-stat"><dt>{week.record?.name ?? 'Haftanın rekoru'}</dt><dd>{week.record ? `${metric(week.record.kg)} kg` : '—'}</dd></div>
      </dl>
      <article className="card home-consistency">
        <div className="row between"><Title icon="calendar">Son 30 gün</Title><span>{logged} tamamlandı</span></div>
        <ol className="completion-grid" aria-label="Günlük antrenman durumu">{calendar.map(({ date, status }) =>
          <li key={date} data-status={status} aria-label={`${dateLabel(new Date(date + 'T12:00:00'))}, ${dayLabels[status]}`}
            title={`${date}: ${dayLabels[status]}`} />)}</ol>
        <ul className="completion-legend" aria-label="Durum renkleri">{(Object.keys(dayLabels) as (keyof typeof dayLabels)[]).map(status =>
          <li key={status} data-status={status}>{dayLabels[status]}</li>)}</ul>
      </article>
      <article className="card home-strength">
        <Title icon="chart">Güç gelişimi</Title>
        <strong className="home-reading">{signed}</strong>
        <p>{strength.movements ? `8 hafta · ${strength.movements} karşılaştırılabilir hareket` : 'Karşılaştırma için iki dönemde de ağırlıklı set kaydet.'}</p>
        <details><summary>Hesaplama yöntemi</summary>
          <p>Son sekiz hafta iki eşit döneme ayrılır. Her iki dönemde kaydı bulunan hareketlerin en yüksek tahmini 1RM değerlerindeki yüzde değişimler eşit ağırlıkla ortalanır.
            Tek tekrarda kayıtlı ağırlık, 2–10 tekrarda Epley (kg × (1 + tekrar / 30)) kullanılır.</p>
          <p>Vücut ağırlığı setleri: {strength.bodyweightSets} · Diğer ağırlıksız veya ağırlığı kaydedilmemiş setler: {strength.unloadedSets}.</p>
        </details>
      </article>
      <PostureSummary day={today} account={store.account} open={() => onNavigate('posture')} />
      <article className="card home-intake">
        <Title icon="food">Günlük takip</Title>
        <dl>
          <div><dt>Kalori</dt><dd>{hasMeals ? metric(kcal) : '—'} kcal {goals?.kcal ? <small>/ {metric(goals.kcal)}</small> : null}</dd></div>
          <div><dt>Protein</dt><dd>{hasMeals ? metric(protein) : '—'} g {goals?.protein ? <small>/ {metric(goals.protein)}</small> : null}</dd></div>
          <div><dt>Son kilo ölçümü</dt><dd>{latestWeight?.weight === undefined ? '—' : `${metric(latestWeight.weight)} kg`}</dd></div>
        </dl>
      </article>
      <DailyChecklist store={store} date={date} onNavigate={onNavigate} />
      <WeeklySummary store={store} date={date} />
    </div>
  </section>;
}
