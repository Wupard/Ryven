import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';

export type Announcement = {
  id: string;
  title: string;
  body: string;
  publishedAt: number;
  url: string;
  versionCode?: number;
};

export const AnnouncementNotifications = registerPlugin<{
  takeRoute(): Promise<{id?:string}>;
  addListener(event: "inbox", listener: () => void): Promise<import("@capacitor/core").PluginListenerHandle>;
  getStatus(): Promise<{ enabled: boolean }>;
  setEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  refresh(): Promise<void>;
  getReceived(): Promise<{ notices: Announcement[] }>;
  sendTest(): Promise<{ shown: boolean }>;
}>('AnnouncementNotifications');

export function isAnnouncementAdmin(user: { email: string | null; emailVerified?: boolean }) {
  return user.emailVerified === true && user.email?.toLowerCase() === 'wupard@gmail.com';
}

const permissionKey = 'ryven:announcement-permission-requested';
let initialPermissionCheck: Promise<void> | undefined;

export function requestInitialAnnouncementPermission() {
  return initialPermissionCheck ??= (async () => {
    try { if (localStorage.getItem(permissionKey)) return; } catch { /* Use the in-session check. */ }
    const permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'prompt') return;

    const choice = await LocalNotifications.requestPermissions();
    try { localStorage.setItem(permissionKey, 'true'); } catch { /* Use the in-session check. */ }
    if (choice.display === 'granted') await AnnouncementNotifications.setEnabled({ enabled: true });
  })();
}

const feedPath = 'Ryven/api/notifications';
const feedUrl = Capacitor.isNativePlatform()
  ? 'https://www.wupard.xyz/' + feedPath
  : import.meta.env.BASE_URL + 'api/notifications';

let lastResponse: { loadedAt: number; notices: Announcement[] } | undefined;
let pending: Promise<Announcement[]> | undefined;
const listeners = new Set<(notices: Announcement[]) => void>();

export function subscribeAnnouncements(listener: (notices: Announcement[]) => void) {
  listeners.add(listener);
  if (lastResponse) listener(lastResponse.notices);
  return () => { listeners.delete(listener); };
}

async function receivedNotices(): Promise<Announcement[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    const { notices } = await AnnouncementNotifications.getReceived();
    return notices.map(n => ({ ...n, publishedAt: Number(n.publishedAt),
      ...(n.versionCode === undefined ? {} : { versionCode: Number(n.versionCode) }) }));
  } catch { return []; }
}

export function loadAnnouncements(force = false): Promise<Announcement[]> {
  if (pending) return pending;
  if (!force && lastResponse && Date.now() - lastResponse.loadedAt < 30_000) return Promise.resolve(lastResponse.notices);
  pending = (async () => {
    const native = await receivedNotices();
    let remote: Announcement[];
    try {
      const response = await fetch(feedUrl + '?history=1', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Notifications unavailable');
      const payload = await response.json() as { notices: Announcement[] };
      if (!Array.isArray(payload?.notices)) throw new Error('Invalid notice feed');
      remote = payload.notices;
    } catch (error) {
      if (!native.length) throw error;
      remote = lastResponse?.notices ?? [];
    }
    const notices = [...new Map([...native, ...remote].filter(n =>
      n && typeof n.id === 'string' && n.id && typeof n.title === 'string' && typeof n.body === 'string'
      && typeof n.url === 'string' && /^(https:\/\/|\/(?!\/))/i.test(n.url)
      && Number.isFinite(new Date(n.publishedAt).getTime())).map(n => [n.id, n])).values()]
      .sort((a, b) => b.publishedAt - a.publishedAt);
    lastResponse = { loadedAt: Date.now(), notices };
    listeners.forEach(listener => listener(notices));
    return notices;
  })().finally(() => { pending = undefined; });
  return pending;
}

export const refreshAnnouncements = () => loadAnnouncements(true);

export function watchAnnouncementResume(refresh: () => void) {
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = App.addListener('appStateChange', ({ isActive }) => { if (isActive) refresh(); });
  return () => { void handle.then(listener => listener.remove()).catch(() => {}); };
}
