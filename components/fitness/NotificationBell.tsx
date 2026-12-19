import { ChevronDown } from 'lucide-react';
import { latestApkUrl } from '../../services/androidRelease';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import React, { useEffect, useState } from 'react';
import { loadAnnouncements, subscribeAnnouncements, watchAnnouncementResume, type Announcement } from '../../services/announcements';
import type {FitnessStore} from './data';
import { Icon } from './ui';
import { changeInbox, inboxItems, unreadLifetime } from './inbox';
import { NoticeCard } from './NoticeCard';
import './expressiveFinal.css';
import './inbox.css';

const previewCount = 5;
const android = Capacitor.getPlatform() === 'android';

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
  const [installed,setInstalled] = useState(android ? Infinity : 0);
  useEffect(() => {
    if (page && android) void App.getInfo().then(info => setInstalled(Number(info.build))).catch(() => {});
  }, [page]);
  const [status,setStatus] = useState('');
  useEffect(() => {
    if (!page) return;
    const update = (event:Event) => setStatus((event as CustomEvent<string>).detail);
    window.addEventListener('ryven-job',update);
    window.dispatchEvent(new Event('ryven-job-request'));
    return () => window.removeEventListener('ryven-job',update);
  }, [page]);
  const showUpdate = () => {
    if (android) window.dispatchEvent(new Event('ryven-update'));
    else window.location.assign(latestApkUrl);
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
  const [showAll, setShowAll] = useState(false);
  const [filter,setFilter]=useState('all');
  const [expanded,setExpanded] = useState<string[]>([]);
  const [now,setNow] = useState(Date.now);

  useEffect(() => {
    let active = true;
    function refresh() {
      if (document.hidden) return;
      setNow(Date.now());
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

  const items = inboxItems(notices ?? [], store.account, seen, now);
  const unread = items.filter(item => item.unread);
  const nextExpiry = Math.min(...unread.map(item => item.notice.publishedAt + unreadLifetime));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(unreadLifetime, Math.max(0, nextExpiry - Date.now())));
    return () => window.clearTimeout(timer);
  }, [nextExpiry,now]);

  const filtered = items.filter(({notice,unread,pinned}) => {
    switch (filter) {
      case 'pinned': return pinned;
      case 'unread': return unread || expanded.includes(notice.id);
      case 'announcement': return notice.versionCode === undefined;
      case 'update': return notice.versionCode !== undefined;
      default: return true;
    }
  });
  const handledTarget = React.useRef<typeof target>(undefined);
  const targetIndex = target ? items.findIndex(item => item.notice.id === target.id) : -1;
  useEffect(() => {
    if (!target || handledTarget.current === target) return;
    if (target.id !== 'update-session' && targetIndex < 0) return;
    handledTarget.current = target;
    setFilter('all');
    setShowAll(targetIndex >= previewCount);
  }, [target, targetIndex]);
  const visible = showAll ? filtered : filtered.slice(0, previewCount);
  const targetUnread = !!target && unread.some(item => item.notice.id === target.id);
  useEffect(() => {
    if (target && targetUnread) markRead([target.id]);
  }, [target, targetUnread]);

  const found = !!target && (target.id === 'update-session' ? !!status : visible.some(item => item.notice.id === target.id));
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
    <div className="ef-chips">{[['all','Tümü'],['unread','Okunmamış'],['announcement','Duyurular'],['update','Güncellemeler'],['pinned','Sabitlenenler']]
      .map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>{setFilter(id);setExpanded([]);setShowAll(false);}}>{label}</button>)}</div>
    <div className="eb-section"><h2>{filter==='pinned'?'Sabitlenenler':'Gelen bildirimler'}</h2><button type="button" className="ef-textbtn" disabled={!unread.length}
      onClick={()=>markRead(unread.map(item=>item.notice.id))}>Tümünü okundu işaretle</button></div>
    {failed && notices && <p role="alert">Güncelleme başarısız. Son kayıtlar gösteriliyor.</p>}
    {visible.map(({notice, pinned, unread, latest}) =>
      <NoticeCard key={notice.id} notice={notice} pinned={pinned} unread={unread}
        targeted={target?.id===notice.id}
        download={latest && (notice.versionCode ?? 0) > installed ? showUpdate : undefined}
        onToggle={isOpen => {
          if (filter === 'unread') setExpanded(ids => isOpen ? [...ids,notice.id] : ids.filter(id => id !== notice.id));
          if (isOpen && unread) markRead([notice.id]);
        }}
        onAction={action => store.updateAccount(previous => changeInbox(previous, notice, action), {enqueue:true})}
      />)}
    {!showAll && filtered.length > previewCount && (
      <button className="notice-show-all" type="button" onClick={() => setShowAll(true)}>
        Tamamını gör <ChevronDown size={18} aria-hidden />
      </button>
    )}
    {!visible.length&&<div className="eb-panel" role="status">{failed?'Bildirimler alınamadı.':!notices?'Bildirimler yükleniyor…':filter==='pinned'?'Henüz bildirim sabitlemedin.':'Bildirim bulunamadı.'}</div>}
  </section>;
}
