import { SkyPattern } from './SkyPattern';
import { routineTime } from './insights';
import { openReminderSettings } from './postureReminders';
import type { PostureStore } from './postureSync';
import { Bell, CalendarDays, Check, ChevronDown, Clock3, Flame, History, Pencil, Play } from 'lucide-react';
import { PeriodIcon, Ring, RoutineList } from './RoutineUI';
import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { dateLabel, type RoutinePeriod } from './data';
import {
  nextRoutine,
  periods,
  slots,
  weekdays,
  percentage,
  postureStats,
  postureProgress,
  postureRoutine,
  completedSets,
  estimate,
} from './postureModel';
import { Planner } from './PosturePlanner';
import { GuidedPosture } from './GuidedPosture';
import { planDayIndex } from './workoutPlan';
import { shiftDate } from './trainingMetrics';
import { readWorkoutDraft } from './workoutDraft';
import { Feedback } from './ui';
export { postureProgress, completedPosture, postureRoutine } from './postureModel';

export const percentLabel = (value?: number) => (value === undefined ? '—' : '%' + value);

export function Posture({
  store,
  date,
  scope,
  initial,
  reminderError,
}: {
  store: PostureStore;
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
  const sets = counts.reduce((n, x) => n + x.sets, 0);
  const target = counts.reduce((n, x) => n + x.target, 0);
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
  const hasDraft = (period: RoutinePeriod) => Boolean(readWorkoutDraft(scope + ':posture:' + date + ':' + period));
  const next = nextRoutine(counts, routineTime(new Date().getHours()), hasDraft);
  const ordered = next ? [next, ...counts.filter(row => row !== next)] : counts;
  const remaining = counts.reduce((seconds, routine) => {
    return seconds + routine.steps.reduce((n, step) => {
      const left = step.sets - completedSets(day, routine.period, step);
      const active = store.rest?.owner === [date, routine.period, step.exercise].join(':');
      const rest = active ? Math.max(0, Math.ceil((store.rest!.deadline - Date.now()) / 1000)) : 0;
      return n + (left ? estimate({ ...step, sets: left }) + rest : 0);
    }, 0);
  }, 0);
  if (current?.total)
    return (
      <section className="page posture-hub">
        <GuidedPosture
          key={current.period + current.steps.map(x => x.exercise).join()}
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
    <section className="page posture-hub">
      <section className="routine-overview">
        <Ring fraction={target ? sets / target : 0}>
          {total ? <b>{percentLabel(percentage(sets, target))}</b> : <Clock3/>}
        </Ring>
        <div>
          <small>{dateLabel(new Date(date + 'T12:00:00'))}</small>
          <h2>{!total ? 'Dinlenme günü' : done + ' / ' + total + ' hareket'}</h2>
          <div className="routine-facts">
            {!!target && <span>{sets} / {target} set</span>}
            {!!remaining && <span><Clock3 size={15}/>≈ {Math.ceil(remaining / 60)} dk kaldı</span>}
            <span><Flame size={16}/>{stats.streak} günlük seri</span>
          </div>
        </div>
      </section>
      {ordered.map(({ period, steps, done, total, complete, sets, target, secondsLeft }) => {
        const partial = hasDraft(period);
        const minutes = Math.ceil(secondsLeft / 60);
        return (
          <article className="routine-card" key={period} data-sky={period} data-now={period === routineTime(new Date().getHours())} data-next={period === next?.period}>
            <div className="routine-heading">
              <PeriodIcon period={period}/>
              <div>
                <h2>{periods[period]} rutini</h2>
                <small>{total ? (complete ? 'Tamamlandı' : '≈ ' + minutes + ' dk kaldı') + ' · ' + done + '/' + total + ' hareket · ' + sets + '/' + target + ' set' : 'Dinlenme'}</small>
              </div>
              <button className="routine-icon" disabled={disabled} aria-label={periods[period] + ' rutinini düzenle'}
                onClick={() => edit({ period, index: planDayIndex(date) })}><Pencil size={18}/></button>
            </div>
            {!!total && <>
              {complete ? <div className="routine-complete routine-action">
                <SkyPattern evening={period === 'evening'} />
                <span><Check size={18} aria-hidden="true"/></span>Tamamlandı
              </div> :
                <button type="button" className="primary routine-action" onClick={() => start(period)}>
                  <SkyPattern evening={period === 'evening'} />
                  <span><Play size={16} fill="currentColor" aria-hidden="true"/></span>
                  {sets || partial ? 'Devam et · ' + periods[period] : 'Rutini başlat'}
                </button>}
              <details className="routine-preview">
                <summary>Hareketleri incele <ChevronDown size={18}/></summary>
                <RoutineList {...{store, date, period, steps}}/>
              </details>
            </>}
          </article>
        );
      })}
      <div className="routine-tools">
        <details>
          <summary><CalendarDays size={21}/>Haftalık plan<ChevronDown size={18}/></summary>
          {weekdays.map((dayName, index) => {
            const key = shiftDate(stats.week, index),
              record = stats.history.find((d) => d.date === key);
            return (
              <div className="routine-day" data-today={key === date} key={key}>
                <b>
                  {dayName} <small>{record ? record.done + '/' + record.total : key > date ? '' : '—'}</small>
                </b>
                {slots.map((period) => (
                  <button disabled={disabled} key={period} aria-label={dayName + " " + periods[period] + " rutinini düzenle"} onClick={() => edit({ period, index })}>
                    {periods[period]} ·{' '}
                    {postureRoutine(store.account, period, shiftDate(date, 7), index).length || 'Ara'}
                  </button>
                ))}
              </div>
            );
          })}
        </details>
        <details>
          <summary><History size={21}/>Rutin geçmişi<ChevronDown size={18}/></summary>
          <dl className="routine-history">
            {[
              ['Bu hafta', percentLabel(stats.weekly)],
              ['Bu ay', percentLabel(stats.monthly)],
              ['Güncel seri', stats.streak + ' gün'],
              ['En uzun seri', stats.longest + ' gün'],
              ['Tamamlanan rutin', stats.completed],
              ['Toplam hareket', stats.exercises],
              ...slots.map(p => [periods[p], percentLabel(percentage(stats.byPeriod[p][0], stats.byPeriod[p][1]))]),
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <details>
            <summary>Günlük kayıtlar<ChevronDown size={18}/></summary>
            {!stats.history.length && <small>Henüz kayıt yok.</small>}
            {stats.history.slice().reverse().map(d => (
              <p className="routine-record" key={d.date}>
                <time dateTime={d.date}>{d.date.split('-').reverse().join('.')}</time>
                <b>{d.done}/{d.total} rutin</b>
              </p>
            ))}
          </details>
        </details>
        <details open={!!(permission || reminderError)}>
          <summary><Bell size={21}/>Hatırlatmalar<ChevronDown size={18}/></summary>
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
          {(permission || reminderError) && Capacitor.getPlatform() === 'android' &&
            <button type="button" className="secondary" onClick={() => void openReminderSettings(permission || reminderError)
              .catch(() => notice('Ayarlar açılamadı. Android ayarlarından Ryven izinlerini kontrol et.'))}>
              İzin ayarlarını aç
            </button>}
        </details>
      </div>
      {editor && (
        <Planner scope={scope} {...editor} store={store} date={date} onClose={() => edit(undefined)} />
      )}
    </section>
  );
}
