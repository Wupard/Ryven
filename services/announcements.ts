import { Capacitor, registerPlugin } from '@capacitor/core';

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
}>('AnnouncementNotifications');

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
