import React, { useEffect, useId, useRef, useState } from 'react';
import { loadAnnouncements, subscribeAnnouncements, watchAnnouncementResume, type Announcement } from '../../services/announcements';
import type {FitnessStore} from './data';
import { Icon } from './ui';
import './expressiveFinal.css';

const dateLabel = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long', year: 'numeric' });

function readIds(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved)) return saved.filter(id => typeof id === 'string').slice(0, 512);
  } catch { /* Storage may be unavailable. */ }
  return [];
}

export function NotificationBell({ accountId, store, open, onToggle, page = false }: {
  store: FitnessStore;
  accountId: string;
  open: boolean;
  onToggle?: () => void;
  page?: boolean;
}) {
  const panel = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const storage = 'ryven:announcements:read:' + accountId;
  const [local, setSeen] = useState(() => readIds(storage));
  useEffect(() => {
    const sync = () => setSeen(readIds(storage));
    sync();
    window.addEventListener('ryven:announcement-read', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('ryven:announcement-read', sync); window.removeEventListener('storage', sync); };
  }, [open, storage]);
  const cloud = Array.isArray(store.account.announcementReads) ? store.account.announcementReads : [];
  const seen = [...new Set([...local,...cloud])];
  const [notices, setNotices] = useState<Announcement[]>();
  const [failed, setFailed] = useState(false);
  const [filter,setFilter]=useState('all');

  useEffect(() => {
    let active = true;
    function refresh() {
      if (document.hidden) return;
      void loadAnnouncements(open).then(data => {
        if (!active) return;
        setNotices(data);
        setFailed(false);
      }).catch(() => { if (active) setFailed(true); });
    }

    const unsubscribe = subscribeAnnouncements(data => { if (active) { setNotices(data); setFailed(false); } });
    const stopResume = watchAnnouncementResume(refresh);
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = !page ? window.setInterval(refresh, 180_000) : undefined;
    return () => {
      active = false;
      unsubscribe();
      stopResume();
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [open, page]);

  function markRead(ids: string[]) {
    const next = [...new Set([...ids, ...readIds(storage), ...seen])].slice(0, 512);
    setSeen(next);
    if(store.status==='ready') void store.updateAccount(previous=>({
      announcementReads:[...new Set([...ids,...(Array.isArray(previous.announcementReads)?previous.announcementReads:[]),...next])].slice(0, 512)
    }),{enqueue:true});
    try { localStorage.setItem(storage, JSON.stringify(next)); window.dispatchEvent(new Event('ryven:announcement-read')); } catch { /* Keep the in-session state. */ }
  }

  const unread = notices?.filter(notice => !seen.includes(notice.id)) ?? [];
  const visible=(notices??[]).filter(notice=>filter==='all'||(filter==='unread'?!seen.includes(notice.id):filter==='update'?notice.versionCode!==undefined:notice.versionCode===undefined));
  if(page)return <section className="page eb-screen ef-notifications"><section className="eb-hero"><div className="eb-row"><div><small>Gelen kutun</small><div className="eb-big">{notices?unread.length:'—'} yeni</div><small>{unread.length?'Okunmamış bildirimlerin var.':'Gelen bildirimlerini takip et.'}</small></div><span className="eb-symbol"><Icon name="bell" size={34}/></span></div></section><div className="ef-chips">{[['all','Tümü'],['unread','Okunmamış'],['announcement','Duyurular'],['update','Güncellemeler']].map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div><div className="eb-section"><h2>Gelen bildirimler</h2><button type="button" className="ef-textbtn" disabled={!unread.length} onClick={()=>markRead(unread.map(notice=>notice.id))}>Tümünü okundu işaretle</button></div>{failed && notices && <p role="alert">Güncelleme başarısız. Son kayıtlar gösteriliyor.</p>}{visible.map(notice=><details key={notice.id} className="ef-notice" data-unread={!seen.includes(notice.id)} onToggle={event=>{if(event.currentTarget.open&&!seen.includes(notice.id))markRead([notice.id]);}}><summary><span className="eb-symbol"><Icon name="bell"/></span><div><small>{notice.versionCode!==undefined?'Güncelleme':'Duyuru'} · {dateLabel.format(notice.publishedAt)}</small><b>{notice.title}</b><p>{notice.body}</p></div></summary><div className="ef-notice-body"><p>{notice.body}</p><a href={notice.url}>Ayrıntıları aç ↗</a></div></details>)}{!visible.length&&<div className="eb-panel" role="status">{failed?'Bildirimler alınamadı.':notices?'Bildirim bulunamadı.':'Bildirimler yükleniyor…'}</div>}</section>;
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
