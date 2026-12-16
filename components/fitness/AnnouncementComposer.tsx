import React, { useEffect, useRef, useState } from 'react';
import { auth } from '../../services/firebase';
import { isAnnouncementAdmin, loadAnnouncements, type Announcement } from '../../services/announcements';
import {
  deleteAnnouncement, editAnnouncement, listAnnouncementIssues, publishAnnouncement, type AnnouncementIssue,
} from '../../services/announcementAdmin';
import { Feedback, FormDialog, Icon, Title } from './ui';
import './expressiveFinal.css';

const dateLabel = new Intl.DateTimeFormat('tr', { dateStyle: 'medium', timeStyle: 'short' });

export function AnnouncementComposer({ accountId }: { accountId: string }) {
  const [token, setToken] = useState('');
  const [issues, setIssues] = useState<AnnouncementIssue[]>([]);
  const [publicNotices, setPublicNotices] = useState<Announcement[] | null>();
  const titleField = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<AnnouncementIssue>();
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
  }, [editing]);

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

      if (editing) {
        const revised = await editAnnouncement(token, editing.number, title, body);
        setIssues(previous => previous.map(issue => issue.number === revised.number ? revised : issue));
        setEditing(undefined);
        setMessage('Duyuru güncellendi.');
      } else {
        const published = await publishAnnouncement(token, title, body);
        setIssues(previous => [published, ...previous]);
        setMessage('Duyuru yayımlandı.');
      }
      element.reset();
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
      if (editing?.number === deleting.number) setEditing(undefined);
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
    <header className="ry-admin-hero"><Icon name="bell" size={30}/><div><small>RYVEN / YÖNETİM</small><h1>Duyuru merkezi</h1><p>Yeni duyurular oluştur ve yayımlanan mesajları yönet.</p></div></header>
    <Feedback message={error} />
    {message && <p className="muted" role="status">{message}</p>}
    <form className="card stack announcement-composer" key={editing?.number ?? 'new'} onSubmit={compose}>
      <Title icon="bell">{editing ? 'Duyuruyu düzenle' : 'Yeni duyuru'}</Title>
      <p className="muted">Ryven kullanıcılarına iletilecek mesajı hazırla.</p>
      <label className="account-field">Başlık<input ref={titleField} name="title" defaultValue={editing?.title} maxLength={120} placeholder="Kısa ve açıklayıcı bir başlık" required /></label>
      <label className="account-field">Mesaj<textarea name="body" defaultValue={editing?.body ?? ''} rows={5} maxLength={2000} placeholder="Duyurunun içeriğini yaz…" required /></label>
      <div className="tool-actions">
        <button className="primary" disabled={busy} type="submit"><Icon name="bell" size={19} />
          {editing ? 'Değişiklikleri kaydet' : token ? 'Duyuruyu yayımla' : 'GitHub’da yayımla'}
        </button>
        {editing && <button type="button" className="secondary" disabled={busy} onClick={() => setEditing(undefined)}>Vazgeç</button>}
      </div>
    </form>
    <article className="card stack announcement-composer">
      <div className="row between"><Title icon="layers">Mevcut duyurular</Title>
        {token && <button type="button" className="secondary" disabled={busy} onClick={() => void refresh()}>Yenile</button>}
      </div>
      {token ? <>
        {issues.length === 0 && <p className="muted">Duyuru bulunamadı.</p>}
        <ul className="notification-list">
          {issues.map(issue => <li key={issue.number} className="stack announcement-issue">
            <strong>{issue.title}</strong><p>{issue.body}</p>
            <div className="ry-notice-meta"><small>{dateLabel.format(new Date(issue.created_at))}</small><span data-open={issue.state === 'open'}>{issue.state === 'open' ? 'Yayında' : 'Kapalı'}</span></div>
            <div className="tool-actions">
              <button type="button" className="secondary" disabled={busy} onClick={() => setEditing(issue)}>Düzenle</button>
              <button type="button" className="secondary danger-action" disabled={busy} onClick={() => {
                setDeleteError('');
                setDeleting(issue);
              }}>Sil</button>
            </div>
          </li>)}
        </ul>
        <div><button type="button" className="secondary" disabled={busy} onClick={() => {
          setToken('');
          setIssues([]);
          setEditing(undefined);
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
    {deleting && <FormDialog open title="Duyuruyu sil?" saving={busy} submitLabel="Kalıcı olarak sil"
      onClose={() => setDeleting(undefined)} onSave={remove}>
      <p>“{deleting.title}” GitHub’dan ve Ryven’in duyuru listesinden kaldırılacak.</p>
      <Feedback message={deleteError} />
    </FormDialog>}
  </section>;
}
