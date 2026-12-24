import { Ellipsis, Pencil, Send, Trash2, Megaphone, Radio } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { auth } from '../../services/firebase';
import { isAnnouncementAdmin, loadAnnouncements, type Announcement } from '../../services/announcements';
import {
  deleteAnnouncement, editAnnouncement, listAnnouncementIssues, publishAnnouncement, type AnnouncementIssue,
} from '../../services/announcementAdmin';
import { DismissibleDialog, DialogClose, Feedback, FormDialog, Icon, Title } from './ui';
import './expressiveFinal.css';

const dateLabel = new Intl.DateTimeFormat('tr', { dateStyle: 'medium', timeStyle: 'short' });

function NoticeCard({issue,busy,open}: {issue:AnnouncementIssue;busy:boolean;open:()=>void}) {
  const press=useRef<{x:number;y:number;timer:number}>(undefined);
  function cancel(){
    if (press.current) window.clearTimeout(press.current.timer);
    press.current=undefined;
  }
  useEffect(()=>cancel,[]);
  return <li className="rv-notice" onPointerDown={e=>{
    if (busy || !e.isPrimary || e.button!==0 || (e.target as Element).closest('button')) return;
    cancel();
    press.current={x:e.clientX,y:e.clientY,timer:window.setTimeout(()=>{cancel();open();},500)};
  }} onPointerMove={e=>{
    const p=press.current;
    if(p && Math.hypot(e.clientX-p.x,e.clientY-p.y)>10) cancel();
  }} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
  onContextMenu={e=>{e.preventDefault();cancel();if(!busy)open();}}>
    <div className="row between"><strong>{issue.title}</strong>
      <button type="button" disabled={busy} aria-haspopup="dialog" aria-label={issue.title+' seçenekleri'} onClick={open}><Ellipsis/></button>
    </div>
    <p>{issue.body}</p>
    <div className="ry-notice-meta"><small>{dateLabel.format(new Date(issue.created_at))}</small>
      <span data-open={issue.state==='open'}>{issue.state==='open'?'Yayında':'Kapalı'}</span>
    </div>
  </li>;
}

export function AnnouncementComposer({ accountId }: { accountId: string }) {
  const [token, setToken] = useState('');
  const [issues, setIssues] = useState<AnnouncementIssue[]>([]);
  const [publicNotices, setPublicNotices] = useState<Announcement[] | null>();
  const titleField = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<AnnouncementIssue>();
  const [copy,setCopy] = useState(false);
  const [subject,setSubject] = useState('');
  const [text,setText] = useState('');
  const [action,setAction] = useState<AnnouncementIssue>();
  const sheet = useRef<HTMLDialogElement>(null);
  function draft(issue?: AnnouncementIssue, resend=false) {
    setEditing(issue);
    setCopy(resend);
    setSubject(issue?.title ?? '');
    setText(issue?.body ?? '');
    setMessage('');
    setError('');
  }
  function openActions(issue:AnnouncementIssue) {
    setAction(issue);
    if (!sheet.current?.open) sheet.current?.showModal();
  }
  const [deleting, setDeleting] = useState<AnnouncementIssue>();
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void loadAnnouncements().then(notices => {
      if (active) setPublicNotices(notices.filter(notice => notice.id.startsWith('duyuru-')));
    }).catch(() => { if (active) setPublicNotices(null); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (editing) titleField.current?.focus();
  }, [editing,copy]);

  function requireAdmin() {
    const current = auth.currentUser;
    if (!current || current.uid !== accountId || !isAnnouncementAdmin(current)) {
      throw new Error('Duyuruları yönetmek için yönetici hesabınla tekrar giriş yap.');
    }
  }

  async function connect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const entered = String(new FormData(form).get('token') ?? '').trim();
    if (!entered) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      requireAdmin();
      setIssues(await listAnnouncementIssues(entered));
      setToken(entered);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'GitHub bağlantısı kurulamadı.');
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  async function compose(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const title = String(form.get('title') ?? '').trim();
    const body = String(form.get('body') ?? '').trim();
    if (!title || !body) {
      setError('Başlık ve mesajı doldur.');
      return;
    }

    setError('');
    setMessage('');
    setBusy(true);
    try {
      requireAdmin();
      if (!token) {
        const url = new URL('https://github.com/Wupard/Ryven/issues/new');
        url.search = new URLSearchParams({ labels: 'duyuru', title, body }).toString();
        if (url.href.length > 7500) throw new Error('GitHub’a aktarmak için mesajı biraz kısalt.');
        window.location.assign(url.href);
        return;
      }

      if (editing && !copy) {
        const revised = await editAnnouncement(token, editing.number, title, body);
        setIssues(previous => previous.map(issue => issue.number === revised.number ? revised : issue));
        draft();
        setMessage('Duyuru güncellendi.');
      } else {
        const published = await publishAnnouncement(token, title, body);
        setIssues(previous => [published, ...previous]);
        draft();
        setMessage('Duyuru yayımlandı.');
      }

    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Duyuru kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!deleting) return false;
    setBusy(true);
    setDeleteError('');
    try {
      requireAdmin();
      await deleteAnnouncement(token, deleting.number);
      setIssues(previous => previous.filter(issue => issue.number !== deleting.number));
      if (editing?.number === deleting.number) draft();
      setMessage('Duyuru silindi.');
      return true;
    } catch (failure) {
      setDeleteError(failure instanceof Error ? failure.message : 'Duyuru silinemedi.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    setError('');
    try {
      requireAdmin();
      setIssues(await listAnnouncementIssues(token));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Duyurular yenilenemedi.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="page stack ry-announcements">
    <header className="ry-admin-hero"><Megaphone size={36}/><div><small>RYVEN · YÖNETİM</small><h1>Duyuru merkezi</h1><p>Mesajları hazırla, önizle ve yönet.</p></div></header>
    <Feedback message={error} />
    {message && <p className="muted" role="status">{message}</p>}
    <form className="card stack announcement-composer" key={editing?.number ?? 'new'} onSubmit={compose}>
      <Title icon="bell">{copy ? 'Tekrar gönder' : editing ? 'Duyuruyu düzenle' : 'Yeni duyuru'}</Title>
      <p className="muted">{copy ? 'Yeni bir duyuru oluşturulacak. Önceki duyuru korunacak.' : 'Ryven kullanıcılarına iletilecek mesajı hazırla.'}</p>
      <label className="account-field">Başlık · {subject.length}/120<input ref={titleField} name="title" value={subject} onChange={e=>setSubject(e.target.value)} maxLength={120} placeholder="Kısa ve açıklayıcı bir başlık" required /></label>
      <label className="account-field">Mesaj · {text.length}/2000<textarea name="body" value={text} onChange={e=>setText(e.target.value)} rows={5} maxLength={2000} placeholder="Duyurunun içeriğini yaz…" required /></label>
      {(subject || text) && <div className="rv-preview"><small><Radio size={15}/> Önizleme</small>
        <strong>{subject}</strong><p>{text}</p></div>}
      <div className="tool-actions">
        <button className="primary" disabled={busy || subject.length>120 || text.length>2000} type="submit"><Send size={18}/>
          {copy ? 'Yeni duyuru olarak gönder' : editing ? 'Değişiklikleri kaydet' : token ? 'Duyuruyu yayımla' : 'GitHub’da yayımla'}
        </button>
        {editing && <button type="button" className="secondary" disabled={busy} onClick={() => draft()}>Vazgeç</button>}
      </div>
    </form>
    <article className="card stack announcement-composer">
      <div className="row between"><Title icon="layers">Mevcut duyurular</Title>
        {token && <button type="button" className="secondary" disabled={busy} onClick={() => void refresh()}>Yenile</button>}
      </div>
      {token ? <>
        {issues.length === 0 && <p className="muted">Duyuru bulunamadı.</p>}
        {issues.length>0 && <small>İşlemler için duyuruya basılı tut veya üç noktaya dokun.</small>}
        <ul className="rv-notices">
          {issues.map(issue=><NoticeCard key={issue.number} issue={issue} busy={busy} open={()=>openActions(issue)}/>)}
        </ul>
        <div><button type="button" className="secondary" disabled={busy} onClick={() => {
          setToken('');
          setIssues([]);
          draft();
        }}>GitHub bağlantısını kapat</button></div>
      </> : <>
        {publicNotices?.length ? <ul className="notification-list">
          {publicNotices.map(notice => <li key={notice.id}><a href={notice.url}><strong>{notice.title}</strong><p>{notice.body}</p></a></li>)}
        </ul> : <p className="muted">{publicNotices === null ? 'Duyurular alınamadı.'
          : publicNotices ? 'Yayında duyuru yok.' : 'Duyurular yükleniyor…'}</p>}
        <form className="stack ry-github-connect" onSubmit={connect}>
          <Title icon="settings">GitHub bağlantısı</Title>
          <p className="muted">Düzenleme ve silme için GitHub erişim anahtarınla bağlan. Anahtar yalnızca bu ekran açıkken kullanılır.</p>
          <label className="account-field">GitHub erişim anahtarı<input name="token" type="password" autoComplete="off" required /></label>
          <div className="tool-actions">
            <button className="secondary" type="submit" disabled={busy}>GitHub’a bağlan</button>
            <a href="https://github.com/settings/personal-access-tokens/new?name=Ryven%20duyurular%C4%B1">Erişim anahtarı oluştur</a>
          </div>
        </form>
      </>}
    </article>
    <DismissibleDialog className="dialog rv-actions" ref={sheet} aria-label="Duyuru işlemleri" onClose={()=>setAction(undefined)}>
      {action && <>
        <div className="row between"><h2>{action.title}</h2><DialogClose onClick={()=>sheet.current?.close()}/></div>
        <button type="button" onClick={()=>{sheet.current?.close();draft(action);}}><Pencil/> Düzenle</button>
        <button type="button" onClick={()=>{sheet.current?.close();draft(action,true);}}><Send/> Tekrar gönder</button>
        <button type="button" className="danger-action" onClick={()=>{sheet.current?.close();setDeleteError('');setDeleting(action);}}><Trash2/> Sil</button>
      </>}
    </DismissibleDialog>
    {deleting && <FormDialog open title="Duyuruyu sil?" saving={busy} submitLabel="Kalıcı olarak sil"
      onClose={() => setDeleting(undefined)} onSave={remove}>
      <p>“{deleting.title}” GitHub’dan ve Ryven’in duyuru listesinden kaldırılacak.</p>
      <Feedback message={deleteError} />
    </FormDialog>}
  </section>;
}
