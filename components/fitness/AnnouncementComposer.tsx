import React, { useState } from 'react';
import { auth } from '../../services/firebase';
import { isAnnouncementAdmin } from '../../services/announcements';
import { Feedback, Icon } from './ui';

export function AnnouncementComposer({ accountId }: { accountId: string }) {
  const [error, setError] = useState('');

  function compose(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = auth.currentUser;
    if (!current || current.uid !== accountId || !isAnnouncementAdmin(current)) {
      setError('Duyuru göndermek için yönetici hesabınla tekrar giriş yap.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const body = String(form.get('body') ?? '').trim();
    if (!title || !body) {
      setError('Başlık ve mesajı doldur.');
      return;
    }

    const url = new URL('https://github.com/Wupard/Ryven/issues/new');
    url.search = new URLSearchParams({ labels: 'duyuru', title, body }).toString();
    if (url.href.length > 7500) {
      setError('GitHub’a aktarmak için mesajı biraz kısalt.');
      return;
    }

    setError('');
    window.location.assign(url.href);
  }

  return <section className="page stack">
    <div className="sectionhead"><h1>Duyuru Gönder</h1></div>
    <form className="card stack announcement-composer" onSubmit={compose}>
      <p className="muted">Başlık ve mesajı yaz. GitHub’da yayımladığında duyuru Ryven kullanıcılarına görünür.</p>
      <label className="account-field">Başlık<input name="title" maxLength={120} required /></label>
      <label className="account-field">Mesaj<textarea name="body" rows={5} maxLength={2000} required /></label>
      <Feedback message={error} />
      <button className="primary" type="submit"><Icon name="bell" size={19} /> GitHub’da yayımla</button>
    </form>
  </section>;
}
