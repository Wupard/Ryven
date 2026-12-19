import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';


const restAlarm = registerPlugin<{
  update(options: { deadline: number }): Promise<{ exact: boolean }>;
  openSettings(): Promise<void>;
  finish(options: { deadline: number }): Promise<{ handled: boolean }>;
}>('RyvenRestAlarm');

const channelId = 'ryven-set-rest';
const sound = 'ryven_rest.wav';
const body = 'Set arası dinlenme tamamlandı.';

let audio: AudioContext | undefined;
let chime: Promise<AudioBuffer | undefined> | undefined;
let permissionRequest: Promise<boolean> | undefined;

export function restSecondsSetting(value?: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3600 ? value : 120;
}

export function restLabel(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return [m && m + ' dk', s && s + ' sn'].filter(Boolean).join(' ') || 'Kapalı';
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

async function channelMuted() {
  const result = await LocalNotifications.listChannels().catch(() => undefined);
  const channel = result?.channels.find(item => item.id === channelId);
  return !!channel && ((channel.importance ?? 3) < 3 || !channel.sound);
}

export async function enableRestNotifications(exact = false) {
  if (!nativeNotifications()) return false;
  let { display } = await LocalNotifications.checkPermissions();
  if (display.startsWith('prompt')) ({ display } = await LocalNotifications.requestPermissions());
  if (display !== 'granted' || (exact && await channelMuted())) {
    if (exact && Capacitor.isPluginAvailable('RyvenRestAlarm')) await restAlarm.openSettings();
    return false;
  }
  if (exact && (await LocalNotifications.checkExactNotificationSetting()).exact_alarm !== 'granted') {
    return (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted';
  }
  return true;
}

export async function restNotificationPermission() {
  if (!nativeNotifications()) return undefined;
  const { display } = await LocalNotifications.checkPermissions();
  const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting();
  return display === 'granted' && exact_alarm === 'granted' && !await channelMuted();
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
  let scheduled: { deadline: number; exact: boolean; native?: boolean } | undefined;

  function updateRestNotification(deadline?: number, retry = false) {
    if (!retry && currentDeadline === deadline) return pending;
    if (retry && scheduled && scheduled.deadline === deadline && scheduled.exact) return pending;
    currentDeadline = deadline;
    if (!nativeNotifications()) return;
    if (restNotificationId === 42 && Capacitor.isPluginAvailable('RyvenRestAlarm')) {
      // Send immediately while the WebView still has the set-completion gesture.
      // Android serializes replacements even if JS is suspended before the reply.
      scheduled = undefined;
      pending = restAlarm.update({ deadline: deadline ?? 0 }).then(({ exact }) => {
        if (deadline && currentDeadline === deadline) scheduled = { deadline, exact, native: true };
      }).catch(() => {
        // Allow a retry on resume and retain the foreground chime.
      });
      return pending;
    }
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
      if (scheduled?.native && scheduled.deadline === deadline) {
        const result = await restAlarm.finish({ deadline }).catch(() => undefined);
        if (result?.handled || currentDeadline !== deadline) return;
      } else if (scheduled?.deadline === deadline && (scheduled.exact || document.visibilityState !== 'visible')) return;
      else if (scheduled?.deadline === deadline) {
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
