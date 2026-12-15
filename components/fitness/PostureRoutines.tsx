import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { dateLabel, type FitnessStore, type RoutinePeriod } from './data';
import {
  periods,
  slots,
  weekdays,
  percentage,
  postureStats,
  postureProgress,
  postureRoutine,
  completedPosture,
  estimate,
} from './postureModel';
import { Planner, description } from './PosturePlanner';
import { GuidedPosture } from './GuidedPosture';
import { planDayIndex } from './workoutPlan';
import { shiftDate } from './trainingMetrics';
import { readWorkoutDraft } from './workoutDraft';
import { Meter, Feedback, Check } from './ui';
export { postureProgress, completedPosture, postureRoutine } from './postureModel';

export const percentLabel = (value?: number) => (value === undefined ? '—' : '%' + value);

export function Posture({
  store,
  date,
  scope,
  initial,
  reminderError,
}: {
  store: FitnessStore;
  date: string;
  scope: string;
  initial?: RoutinePeriod;
  reminderError: string;
}) {
  const [session, start] = useState(initial);
  const [editor, edit] = useState<{ index: number; period: RoutinePeriod }>();
  const [permission, notice] = useState('');
  const day = store.data.days?.[date] ?? {};
  const counts = postureProgress(store.account, day, date),
    stats = postureStats(store.account, date);
  const total = counts.reduce((n, x) => n + x.total, 0),
    done = counts.reduce((n, x) => n + x.done, 0);
  const current = counts.find((x) => x.period === session);
  const disabled = store.saving || store.status !== 'ready';
  const reminders = store.account.postureReminders;
  async function remind(period: RoutinePeriod, time: string) {
    notice('');
    try {
      if (
        time &&
        Capacitor.getPlatform() === 'android' &&
        (await LocalNotifications.requestPermissions()).display !== 'granted'
      ) {
        notice('Hatırlatma için bildirim izni gerekiyor.');
        return;
      }
      await store.updateAccount((prev) => ({
        postureReminders: { ...prev.postureReminders, [period]: time },
      }));
    } catch {
      notice('Bildirim izni kontrol edilemedi.');
    }
  }
  if (current?.total)
    return (
      <section className="page eb-screen ef-posture">
        <GuidedPosture
          key={current.period}
          period={current.period}
          steps={current.steps}
          store={store}
          scope={scope}
          date={date}
          exit={() => start(undefined)}
        />
      </section>
    );
  return (
    <section className="page eb-screen ef-posture">
      <section className="eb-hero">
        <small>{dateLabel(new Date(date + 'T12:00:00'))}</small>
        <div className="eb-big">{total ? percentLabel(percentage(done, total)) : 'Dinlenme'}</div>
        <p>
          {done} / {total} hareket tamamlandı
        </p>
        <Meter percent={percentage(done, total) ?? 0} color="var(--nav-primary)" />
      </section>
      {counts.map(({ period, steps, done, total, complete }) => {
        const checked = completedPosture(day, period);
        const partial = readWorkoutDraft(scope + ':posture:' + date + ':' + period);
        return (
          <article className="card stack" key={period}>
            <h2>
              {periods[period]} · {total ? done + '/' + total : 'Dinlenme'}
            </h2>
            {!!total && (
              <>
                <small>
                  Yaklaşık {Math.ceil(steps.reduce((n, s) => n + estimate(s), 0) / 60)} dk ·{' '}
                  {[...new Set(steps.map((x) => x.region))].join(', ')}
                </small>
                {!complete && (
                  <button className="primary" onClick={() => start(period)}>
                    {done || partial ? 'Devam et' : 'Rutini başlat'}
                  </button>
                )}
                <details>
                  <summary>{complete ? 'Tamamlanan rutini görüntüle' : 'Hareketleri incele'}</summary>
                  {steps.map((x) => (
                    <button
                      key={x.exercise}
                      className="exercise"
                      disabled={disabled}
                      aria-pressed={checked.includes(x.exercise)}
                      onClick={() =>
                        void store.updateDay(date, (prev) => {
                          const list = completedPosture(prev, period);
                          return {
                            ...prev,
                            postureRoutines: {
                              ...prev.postureRoutines,
                              [period]: list.includes(x.exercise)
                                ? list.filter((id) => id !== x.exercise)
                                : [...list, x.exercise],
                            },
                          };
                        })
                      }
                    >
                      <Check done={checked.includes(x.exercise)} />
                      <span>
                        {x.name} · {description(x)}
                        <small>
                          {x.instructions} {x.note}
                        </small>
                      </span>
                    </button>
                  ))}
                </details>
              </>
            )}
            <button className="secondary" onClick={() => edit({ period, index: planDayIndex(date) })}>
              Rutini düzenle
            </button>
          </article>
        );
      })}
      <article className="card stack">
        <h2>Haftalık plan</h2>
        {weekdays.map((dayName, index) => {
          const key = shiftDate(stats.week, index),
            record = stats.history.find((d) => d.date === key);
          return (
            <div className="routine-week" key={key}>
              <b>
                {dayName} <small>{record ? record.done + '/' + record.total : key > date ? '' : '—'}</small>
              </b>
              {slots.map((period) => (
                <button key={period} className="secondary" onClick={() => edit({ period, index })}>
                  {periods[period]} ·{' '}
                  {postureRoutine(store.account, period, shiftDate(date, 7), index).length || 'Ara'}
                </button>
              ))}
            </div>
          );
        })}
      </article>
      <article className="card stack">
        <h2>Rutin geçmişi</h2>
        <p>
          Bu hafta {percentLabel(stats.weekly)} · Bu ay {percentLabel(stats.monthly)}
        </p>
        <p>
          Seri {stats.streak} gün · En uzun {stats.longest} gün
        </p>
        <p>
          {stats.completed} rutin · {stats.exercises} hareket
        </p>
        <p>
          {slots
            .map(
              (p) => periods[p] + ' ' + percentLabel(percentage(stats.byPeriod[p][0], stats.byPeriod[p][1])),
            )
            .join(' · ')}
        </p>
        <details>
          <summary>Günlük kayıtlar</summary>
          {stats.history
            .slice()
            .reverse()
            .map((d) => (
              <p key={d.date}>
                {d.date} · {d.done}/{d.total} rutin
              </p>
            ))}
        </details>
      </article>
      <section className="card stack">
        <h2>Hatırlatmalar</h2>
        <small>
          {Capacitor.getPlatform() === 'android'
            ? 'Yalnızca planlı günler. Pil ayarları teslimi geciktirebilir.'
            : 'Saatlerin kaydedilir. Zamanlanmış bildirimler Android uygulamasında çalışır.'}
        </small>
        {slots.map((p) => (
          <div className="row between" key={p}>
            <label>
              <input
                type="checkbox"
                disabled={disabled}
                checked={!!reminders?.[p]}
                onChange={(e) => remind(p, e.target.checked ? (p === 'morning' ? '08:00' : '20:00') : '')}
              />{' '}
              {periods[p]}
            </label>
            {!!reminders?.[p] && (
              <input
                type="time"
                aria-label={periods[p]}
                disabled={disabled}
                value={reminders[p]}
                onChange={(e) => {
                  if (e.target.value) void remind(p, e.target.value);
                }}
              />
            )}
          </div>
        ))}
        <Feedback message={permission || reminderError} />
      </section>
      {editor && <Planner {...editor} store={store} date={date} onClose={() => edit(undefined)} />}
    </section>
  );
}
