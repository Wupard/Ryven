import type { Announcement } from '../../services/announcements';

export const unreadLifetime = 48 * 60 * 60 * 1000;
export type InboxPreferences = {
  announcementPins?: Announcement[];
  announcementDeleted?: string[];
};
export type InboxAction = 'pin' | 'unpin' | 'delete';

function savedPins(prefs: InboxPreferences): Announcement[] {
  if (!Array.isArray(prefs.announcementPins)) return [];
  return prefs.announcementPins.filter(item =>
    item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.body === 'string' &&
    Number.isFinite(new Date(item.publishedAt).getTime()) && typeof item.url === 'string' &&
    /^https:\/\/github\.com\/Wupard\/Ryven\//i.test(item.url));
}

export function changeInbox(previous: InboxPreferences, notice: Announcement, action: InboxAction) {
  const deleted = Array.isArray(previous.announcementDeleted) ? previous.announcementDeleted : [];
  const pins = savedPins(previous).filter(item => item.id !== notice.id);
  if (action === 'pin' && !deleted.includes(notice.id)) pins.unshift(notice);
  if (action === 'delete') return {
    announcementPins: pins,
    announcementDeleted: [...new Set([notice.id, ...deleted])],
  };
  return { announcementPins: pins };
}

export function inboxItems(feed: Announcement[], prefs: InboxPreferences, read: string[], now: number) {
  const deleted = new Set(Array.isArray(prefs.announcementDeleted) ? prefs.announcementDeleted : []);
  const saved = savedPins(prefs);
  const pins = new Set(saved.map(item => item.id));
  const seen = new Set(read);
  // Keep pinned releases after they leave the feed. Prefer fresh text when available.
  const entries = new Map(saved.map(item => [item.id, item]));
  for (const item of feed) entries.set(item.id, item);
  const latest = feed.reduce((code, item) => Math.max(code, item.versionCode ?? 0), 0);
  const items = [...entries.values()].filter(item => !deleted.has(item.id)).map(notice => ({
    notice,
    pinned: pins.has(notice.id),
    unread: !seen.has(notice.id) && notice.publishedAt + unreadLifetime > now,
    latest: latest > 0 && notice.versionCode === latest,
  }));
  return items.sort((a,b) => Number(b.pinned) - Number(a.pinned) || b.notice.publishedAt - a.notice.publishedAt);
}
