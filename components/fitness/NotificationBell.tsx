import { Capacitor } from '@capacitor/core';
import React, { useEffect, useState } from 'react';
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

export function NotificationBell({ accountId, store, open, onToggle, page = false, target }: {
  store: FitnessStore;
  accountId: string;
  open: boolean;
  onToggle?: () => void;
  page?: boolean;
  target?: {id:string};
}) {
  const [status,setStatus] = useState('');
  useEffect(() => {
    if (!page) return;
    const update = (event:Event) => setStatus((event as CustomEvent<string>).detail);
    window.addEventListener('ryven-job',update);
    window.dispatchEvent(new Event('ryven-job-request'));
    return () => window.removeEventListener('ryven-job',update);
  }, [page]);
  const showUpdate = () => {
    if (Capacitor.getPlatform() === 'android') window.dispatchEvent(new Event('ryven-update'));
    else {
      history.pushState(null,'',import.meta.env.BASE_URL+'app');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };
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
  useEffect(() => {
    if (target) setFilter('all');
  },[target]);
  const found = !!target && (target.id === 'update-session' ? !!status : visible.some(item => item.id === target.id));
  useEffect(() => {
    if (found) document.getElementById('ryven-notice-target')?.scrollIntoView({block:'center'});
  },[target,found]);

  if (!page) return <button type="button" className="round notification-bell"
    aria-label={unread.length ? `Bildirimler, ${unread.length} okunmamış` : 'Bildirimler'} onClick={onToggle}>
    <Icon name="bell" />
    {unread.length > 0 && <span aria-hidden="true" />}
  </button>;

  return <section className="page eb-screen ef-notifications">
    <section className="eb-hero"><div className="eb-row"><div><small>Gelen kutun</small>
      <div className="eb-big">{notices?unread.length:'—'} yeni</div>
      <small>{unread.length?'Okunmamış bildirimlerin var.':'Gelen bildirimlerini takip et.'}</small>
    </div><span className="eb-symbol"><Icon name="bell" size={34}/></span></div></section>
    {status && <button className="eb-panel" id={target?.id==='update-session'?'ryven-notice-target':undefined}
      onClick={showUpdate}><Icon name="download"/> {status} · Güncellemeyi görüntüle</button>}
    <div className="ef-chips">{[['all','Tümü'],['unread','Okunmamış'],['announcement','Duyurular'],['update','Güncellemeler']]
      .map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>
    <div className="eb-section"><h2>Gelen bildirimler</h2><button type="button" className="ef-textbtn" disabled={!unread.length}
      onClick={()=>markRead(unread.map(notice=>notice.id))}>Tümünü okundu işaretle</button></div>
    {failed && notices && <p role="alert">Güncelleme başarısız. Son kayıtlar gösteriliyor.</p>}
    {visible.map(notice=><details key={notice.id} className="ef-notice" data-unread={!seen.includes(notice.id)}
      id={target?.id===notice.id?'ryven-notice-target':undefined}
      onToggle={event=>{if(event.currentTarget.open&&!seen.includes(notice.id))markRead([notice.id]);}}>
      <summary><span className="eb-symbol"><Icon name="bell"/></span><div>
        <small>{notice.versionCode!==undefined?'Güncelleme':'Duyuru'} · {dateLabel.format(notice.publishedAt)}</small>
        <b>{notice.title}</b><p>{notice.body}</p></div></summary>
      <div className="ef-notice-body"><p>{notice.body}</p>
        {notice.versionCode!==undefined && <button className="ef-textbtn" onClick={showUpdate}>Güncellemeyi görüntüle</button>}
        <a href={notice.url}>GitHub’da aç ↗</a>
      </div>
    </details>)}
    {!visible.length&&<div className="eb-panel" role="status">{failed?'Bildirimler alınamadı.':notices?'Bildirim bulunamadı.':'Bildirimler yükleniyor…'}</div>}
  </section>;
}
