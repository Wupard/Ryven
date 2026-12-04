import React, { useEffect, useId, useRef, useState } from 'react';
import { loadAnnouncements, type Announcement } from '../../services/announcements';
import { Icon } from './ui';

const dateLabel = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long', year: 'numeric' });

function readIds(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved)) return saved.filter(id => typeof id === 'string').slice(0, 100);
  } catch { /* Storage may be unavailable. */ }
  return [];
}

export function NotificationBell({ accountId, open, onToggle, page = false }: {
  accountId: string;
  open: boolean;
  onToggle?: () => void;
  page?: boolean;
}) {
  const panel = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const storage = 'ryven:announcements:read:' + accountId;
  const [seen, setSeen] = useState(() => readIds(storage));
  useEffect(() => { if (open) setSeen(readIds(storage)); }, [open, storage]);
  const [notices, setNotices] = useState<Announcement[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    function refresh() {
      if (document.hidden) return;
      void loadAnnouncements().then(data => {
        if (!active) return;
        setNotices(data);
        setFailed(false);
      }).catch(() => { if (active) setFailed(true); });
    }

    refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 120_000);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [open]);

  function markRead(ids: string[]) {
    const next = [...new Set([...ids, ...seen])].slice(0, 100);
    setSeen(next);
    try { localStorage.setItem(storage, JSON.stringify(next)); } catch { /* Keep the in-session state. */ }
  }

  const unread = notices?.filter(notice => !seen.includes(notice.id)) ?? [];
  return <>
    {!page && <button ref={trigger} type="button" className="round notification-bell" aria-controls={panel} aria-expanded={open}
      aria-label={unread.length ? `Bildirimler, ${unread.length} okunmamış` : 'Bildirimler'} onClick={onToggle}>
      <Icon name="bell" />
      {unread.length > 0 && <span aria-hidden="true" />}
    </button>}
    <section id={panel} className={page ? 'card notification-page' : 'card notifications'} aria-label="Bildirimler" hidden={!open} inert={!open}
      onKeyDown={event => {
        if (event.key === 'Escape' && onToggle) {
          onToggle();
          trigger.current?.focus();
        }
      }}>
      <div className="row between notification-heading">
        <h2>Bildirimler</h2>
        {unread.length > 0 && <button type="button" className="secondary"
          onClick={() => markRead(unread.map(notice => notice.id))}>Tümünü okundu işaretle</button>}
      </div>
      {!notices?.length && <p className="muted" role="status">{failed ? 'Bildirimler alınamadı.' : notices ? 'Yeni bildirimin yok.' : 'Bildirimler yükleniyor…'}</p>}
      {!!notices?.length && <ul className="notification-list">
        {notices.map(notice => <li key={notice.id}>
          <a href={notice.url} data-unread={!seen.includes(notice.id)} onClick={() => markRead([notice.id])}>
            <strong>{notice.title}</strong>
            <time dateTime={new Date(notice.publishedAt).toISOString()}>{dateLabel.format(notice.publishedAt)}</time>
            <p>{notice.body}</p>
          </a>
        </li>)}
      </ul>}
    </section>
  </>;
}
