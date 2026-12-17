import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';


const channelId = 'ryven-set-rest';
const sound = 'ryven_rest.wav';
const body = 'Set arası dinlenme tamamlandı.';

let audio: AudioContext | undefined;
let chime: Promise<AudioBuffer | undefined> | undefined;
let permissionRequest: Promise<boolean> | undefined;

export function restSecondsSetting(value?: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3600 ? value : 120;
}

function nativeNotifications() {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('LocalNotifications');
}

export function playWorkoutChime() {
  prepareRestSound();
  return playRestSound();
}

export { playWorkoutChime as previewRestSound };

export function prepareRestSound() {
  if (typeof AudioContext === 'undefined') return;
  try {
    audio ??= new AudioContext();
  } catch {
    return;
  }
  void audio.resume().catch(() => {});
  const context = audio;
  chime ??= fetch(`${import.meta.env.BASE_URL}fitness/ryven-rest.wav`)
    .then(response => {
      if (!response.ok) throw new Error('Rest sound unavailable');
      return response.arrayBuffer();
    })
    .then(buffer => context.decodeAudioData(buffer))
    .catch(() => { chime = undefined; return undefined; });
}

async function playRestSound() {
  const buffer = await chime;
  if (!audio || audio.state !== 'running' || !buffer) return false;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
  return true;
}

export async function enableRestNotifications(exact = false) {
  if (!nativeNotifications()) return false;
  let { display } = await LocalNotifications.checkPermissions();
  if (display.startsWith('prompt')) ({ display } = await LocalNotifications.requestPermissions());
  if (display !== 'granted') return false;
  if (exact && (await LocalNotifications.checkExactNotificationSetting()).exact_alarm !== 'granted') {
    return (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted';
  }
  return true;
}

export async function restNotificationPermission() {
  if (!nativeNotifications()) return undefined;
  const { display } = await LocalNotifications.checkPermissions();
  const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting();
  return display === 'granted' && exact_alarm === 'granted';
}

export function armRestSound() {
  prepareRestSound();
  if (nativeNotifications() && !permissionRequest) {
    permissionRequest = enableRestNotifications().catch(() => false);
    void permissionRequest.finally(() => { permissionRequest = undefined; });
  }
}

function notificationSlot(restNotificationId: number) {
  let pending = Promise.resolve();
  let lastAlert: number | undefined;
  let currentDeadline: number | undefined;
  let scheduled: { deadline: number; exact: boolean } | undefined;

  function updateRestNotification(deadline?: number, retry = false) {
    if (!retry && currentDeadline === deadline) return pending;
    if (retry && scheduled && scheduled.deadline === deadline && scheduled.exact) return pending;
    currentDeadline = deadline;
    if (!nativeNotifications()) return;
    pending = pending.then(async () => {
      if (currentDeadline !== deadline) return;
      // Cancel even when a replacement expired while waiting for the native bridge.
      scheduled = undefined;
      await LocalNotifications.cancel({ notifications: [{ id: restNotificationId }] });
      if (!deadline || deadline <= Date.now()) return;
      await permissionRequest;
      if (currentDeadline !== deadline || deadline <= Date.now() || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
      const exact = await LocalNotifications.checkExactNotificationSetting().then(result => result.exact_alarm === 'granted').catch(() => false);
      await LocalNotifications.createChannel({
        id: channelId, name: 'Ryven · Set arası dinlenme', importance: 4, sound, vibration: true,
      });
      if (currentDeadline !== deadline || deadline <= Date.now()) return;
      await LocalNotifications.schedule({ notifications: [{
        id: restNotificationId,
        title: 'Ryven',
        body,
        channelId,
        sound,
        isExactNotification: exact,
        extra: { deadline },
        schedule: { at: new Date(deadline), allowWhileIdle: true },
      }] });
      scheduled = { deadline, exact };
    }).catch(() => {
      // The foreground timer can still play the chime.
    });
    return pending;
  }

  async function alertRestEnded(deadline: number) {
    if (lastAlert === deadline || currentDeadline !== deadline) return;
    lastAlert = deadline;
    if (nativeNotifications()) {
      await pending;
      if (currentDeadline !== deadline) return;
      if (scheduled?.deadline === deadline && (scheduled.exact || document.visibilityState !== 'visible')) return;
      if (scheduled?.deadline === deadline) {
        try {
          const { notifications } = await LocalNotifications.getDeliveredNotifications();
          if (notifications.some(item => item.id === restNotificationId && item.extra?.deadline === deadline)) return;
        } catch {
          // Use the foreground chime when notification state is unavailable.
        }
        if (currentDeadline !== deadline) return;
        await LocalNotifications.cancel({ notifications: [{ id: restNotificationId }] }).catch(() => {});
      }
    }
    if (currentDeadline === deadline) {
      globalThis.navigator?.vibrate?.(150);
      await playRestSound();
    }
  }
  return { updateRestNotification, alertRestEnded };
}

export const workoutAlarm = notificationSlot(42);
export const postureAlarm = notificationSlot(43);
export const { updateRestNotification, alertRestEnded } = workoutAlarm;
