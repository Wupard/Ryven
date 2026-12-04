import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const restNotificationId = 42;
let pending = Promise.resolve();

export function updateRestNotification(deadline?: number) {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('LocalNotifications')) return;
  pending = pending.then(async () => {
    await LocalNotifications.cancel({ notifications: [{ id: restNotificationId }] });
    if (!deadline || deadline <= Date.now()) return;
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    if (deadline <= Date.now()) return;
    await LocalNotifications.schedule({ notifications: [{
      id: restNotificationId,
      title: 'Ryven',
      body: 'Set arası dinlenme tamamlandı.',
      schedule: { at: new Date(deadline), allowWhileIdle: true },
    }] });
  }).catch(() => {
    // The in-app deadline remains usable if Android cannot schedule the notification.
  });
}
