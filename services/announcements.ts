import { Capacitor, registerPlugin } from '@capacitor/core';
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
  getStatus(): Promise<{ enabled: boolean }>;
  setEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  refresh(): Promise<void>;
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

export function loadAnnouncements() {
  if (lastResponse && Date.now() - lastResponse.loadedAt < 120_000) return Promise.resolve(lastResponse.notices);
  pending ??= fetch(feedUrl, { signal: AbortSignal.timeout(8000) })
    .then(async response => {
      if (!response.ok) throw new Error('Notifications unavailable');
      const { notices } = await response.json() as { notices: Announcement[] };
      lastResponse = { loadedAt: Date.now(), notices };
      return notices;
    })
    .finally(() => { pending = undefined; });
  return pending;
}
