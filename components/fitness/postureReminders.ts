import { useEffect, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { periods, postureRoutine, slots } from './postureModel';
import type { FitnessStore } from './data';
import { shiftDate } from './trainingMetrics';
import { planDayIndex } from './workoutPlan';

const ids = Array.from({ length: 14 }, (_, i) => ({ id: 710 + i }));
let queue = Promise.resolve();
export function reminderPlan(account: FitnessStore['account'], date: string) {
  return slots.flatMap((period, p) => {
    const time = account.postureReminders?.[period];
    if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return [];
    const [hour, minute] = time.split(':').map(Number);
    return Array.from({ length: 7 }, (_, i) => i)
      .filter(
        (i) => postureRoutine(account, period, shiftDate(date, (i - planDayIndex(date) + 7) % 7), i).length,
      )
      .map((i) => ({
        id: 710 + p * 7 + i,
        title: 'Ryven',
        body: periods[period] + ' postür rutinin hazır.',
        channelId: 'ryven-posture',
        schedule: { on: { weekday: ((i + 1) % 7) + 1, hour, minute } },
      }));
  });
}
export function usePostureReminders(store: FitnessStore, date: string) {
  const [error, setError] = useState('');
  const plan = JSON.stringify(reminderPlan(store.account, date));
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || store.status !== 'ready') return;
    let active = true;
    function sync() {
      queue = queue
        .then(async () => {
          if (!active) return;
          const notifications = JSON.parse(plan);
          const pending = await LocalNotifications.getPending();
          const stale = pending.notifications.filter((item) => ids.some((x) => x.id === item.id));
          if (stale.length)
            await LocalNotifications.cancel({ notifications: stale.map(({ id }) => ({ id })) });
          if (notifications.length) {
            if ((await LocalNotifications.checkPermissions()).display !== 'granted') throw Error();
            await LocalNotifications.createChannel({
              id: 'ryven-posture',
              name: 'Postür hatırlatmaları',
              importance: 3,
            });
            if (active) await LocalNotifications.schedule({ notifications });
          }
          if (active) setError('');
        })
        .catch(() => {
          if (active) setError('Hatırlatma kurulamadı. Android bildirim izinlerini kontrol et.');
        });
    }
    sync();
    const listener = App.addListener('resume', sync);
    return () => {
      active = false;
      void listener.then((h) => h.remove()).catch(() => {});
    };
  }, [plan, date, store.status]);
  return error;
}
export function cancelPostureReminders() {
  if (Capacitor.getPlatform() === 'android')
    queue = queue.then(() => LocalNotifications.cancel({ notifications: ids })).catch(() => {});
}
