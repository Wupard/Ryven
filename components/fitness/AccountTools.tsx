import './expressiveFinal.css';
import { Capacitor } from '@capacitor/core';
import { AndroidSettings } from './AndroidSettings';
import { RestSettings } from './RestSettings';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AppSettings, StickyNote, User } from '../../types';
import { auth, logoutUser, sendPasswordResetEmail } from '../../services/firebase';
import { dateLabel, FitnessStore } from './data';
import { DismissibleDialog, DialogClose, Feedback, FormDialog, Icon, Tabs, Title } from './ui';

export { defaultSettings } from './materialAppearance';
import { defaultSettings } from './materialAppearance';

export function AccountProfile({ user, store, onAppearance, onSettings, onAbout }: { user: User; store: FitnessStore; onAppearance: () => void; onSettings: () => void; onAbout: () => void }) {
  const [editor, setEditor] = useState({ open: false, revision: 0 });
  const profile = store.account.profile;
  const canEdit = store.status === 'ready' && !store.saving;
  const days = Object.entries(store.data.days ?? {});
  const workoutDays = days.filter(([, day]) => day.workouts?.length || day.workout?.completed);
  const workoutCount = workoutDays.reduce((sum, [, day]) => sum + (day.workouts?.length ?? 0) + Number(!!day.workout?.completed), 0);
  const workoutDates = workoutDays.map(([date]) => date).sort();
  const lastWorkout = workoutDates[workoutDates.length - 1];

  return <section className="page eb-screen ef-profile">
    <div className="stack">
      <article className="eb-hero profile-hero">
        <div className="account-profile">
          <img className="account-avatar" src={user.photoUrl || `${import.meta.env.BASE_URL}fitness/avatar.webp`} alt="" />
          <div><h2>{user.name}</h2><p className="muted">{user.email}</p></div>
        </div>
        <div className="ef-metrics"><div><small>Boy</small><b>{profile?.height ?? '—'} cm</b></div><div><small>Hedef ağırlık</small><b>{profile?.goalWeight ?? '—'} kg</b></div></div><p>Başarmak için ilk önce kendinizi bulmanız gerekir.</p><button className="eb-primary" disabled={!canEdit} onClick={() => setEditor(current => ({ open: true, revision: current.revision + 1 }))}>Profili düzenle</button>
      </article>
      <div className="account-grid">
        <article className="card stack">
          <Title icon="user">Hakkımda</Title>
          <p className={profile?.bio ? 'note-content' : 'muted'}>{profile?.bio || 'Kendini birkaç cümleyle tanıt.'}</p>
        </article>
        <article className="card stack">
          <Title icon="dumbbell">Antrenman hedefim</Title>
          <p className={profile?.goal ? undefined : 'muted'}>{profile?.goal || 'Üzerinde çalıştığın hedefi ekle.'}</p>
        </article>
      </div>
      <article className="card stack">
        <Title icon="chart">Aktivite özeti</Title>
        <dl className="profile-stats">
          <div><dt>Antrenman kaydı</dt><dd>{workoutCount}</dd></div>
          <div><dt>Ölçüm kaydı</dt><dd>{days.filter(([, day]) => day.measurement).length}</dd></div>
          <div><dt>Son antrenman</dt><dd>{lastWorkout ? dateLabel(new Date(lastWorkout + 'T12:00:00')) : 'Henüz kayıt yok'}</dd></div>
        </dl>
      </article>
      <div className="eb-section"><h2>Görünüm ve hesap</h2></div><button type="button" className="ef-setting" onClick={onAppearance}><Icon name="settings"/><span><b>Renkler ve tema</b><small>Görünümü kişiselleştir</small></span>›</button><button type="button" className="ef-setting" onClick={onSettings}><Icon name="user"/><span><b>Hesap ayarları</b><small>Güvenlik, dil ve kayıt yönetimi</small></span>›</button><button type="button" className="ef-setting" onClick={onAbout}><Icon name="info"/><span><b>Ryven hakkında</b><small>Uygulama ve geliştirici</small></span>›</button>
    </div>
    {editor.revision > 0 && <ProfileEditor key={editor.revision} open={editor.open} user={user} store={store}
      onClose={() => setEditor(current => ({ ...current, open: false }))} />}
  </section>;
}

function ProfileEditor({ user, store, open, onClose }: { open: boolean; user: User; store: FitnessStore; onClose: () => void }) {
  const [photo, setPhoto] = useState<string>();
  const [status, setStatus] = useState('');
  const [reading, setReading] = useState(false);
  const avatar = photo ?? user.photoUrl;
  const profile = store.account.profile;
  return <FormDialog open={open} title="Profili düzenle" saving={store.saving} submitDisabled={reading} onClose={onClose} onSave={form =>
    store.updateAccount(() => ({
      profile: {
        ...profile,
        ...(form.get('height') ? { height: Number(form.get('height')) } : {}),
        ...(form.get('goalWeight') ? { goalWeight: Number(form.get('goalWeight')) } : {}),
        bio: String(form.get('bio')).trim(),
        goal: String(form.get('goal')).trim(),
      },
      ...(photo !== undefined ? { photoUrl: photo } : {}),
    }))
  }>
    <div className="account-profile">
      <img className="account-avatar" src={avatar || `${import.meta.env.BASE_URL}fitness/avatar.webp`} alt="" />
      <div className="stack">
        <label>Profil fotoğrafı
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={reading || store.saving} onChange={async event => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            setStatus('');
            setReading(true);
            try {
              const image = await createImageBitmap(file);
              const scale = Math.min(1, 320 / Math.max(image.width, image.height));
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(image.width * scale));
              canvas.height = Math.max(1, Math.round(image.height * scale));
              try {
                canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
                setPhoto(canvas.toDataURL('image/webp', .82));
              } finally {
                image.close();
              }
            } catch {
              setStatus('Bu görsel açılamadı.');
            } finally {
              setReading(false);
            }
          }} />
        </label>
        {avatar && <div><button className="secondary" type="button" disabled={reading || store.saving}
          onClick={() => setPhoto('')}>Fotoğrafı kaldır</button></div>}
      </div>
    </div>
    <label>Boy (cm)<input name="height" type="number" min={50} max={250} step={0.1} defaultValue={profile?.height}/></label><label>Hedef kilo (kg)<input name="goalWeight" type="number" min={25} max={400} step={0.1} defaultValue={profile?.goalWeight}/></label><label>Hakkımda<textarea name="bio" rows={4} maxLength={500} defaultValue={profile?.bio} /></label>
    <label>Antrenman hedefim<input name="goal" type="text" maxLength={150} defaultValue={profile?.goal} /></label>
    <Feedback message={status || store.error} />
  </FormDialog>;
}

export function AppearanceOptions({ settings, disabled, updateSettings }: {
  settings: AppSettings; disabled: boolean; updateSettings: (patch: Partial<AppSettings>) => Promise<boolean>;
}) {
  return <>
    <div className="appearance-option"><label htmlFor="appearance-mode">Tema</label>
      <select id="appearance-mode" disabled={disabled} value={settings.theme}
        onChange={event => void updateSettings({ theme: event.target.value as AppSettings['theme'] })}>
        <option value="system">Sistem</option><option value="light">Aydınlık</option><option value="dark">Karanlık</option>
      </select>
    </div>
    <div className="appearance-option"><label htmlFor="appearance-palette">Renk paleti</label>
      <select id="appearance-palette" disabled={disabled} value={settings.palette ?? 'system'}
        onChange={event => void updateSettings({ palette: event.target.value as AppSettings['palette'] })}>
        <option value="system">Otomatik</option><option value="rose">Gül</option>
        <option value="ocean">Okyanus</option><option value="forest">Orman</option>
        <option value="lavender">Lavanta</option><option value="turquoise">Turkuaz</option>
        <option value="amber">Kehribar</option><option value="coral">Mercan</option>
        <option value="slate">Arduvaz</option>
      </select>
    </div>
  </>;
}

export function updateAccountSettings(store: FitnessStore, patch: Partial<AppSettings>) {
  return store.updateAccount(previous => ({ settings: { ...defaultSettings, ...previous.settings, ...patch } }));
}

export function AccountSettings({ user, settings, store }: { user: User; settings: AppSettings; store: FitnessStore }) {
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState('');
  const [sending, setSending] = useState(false);
  const canWrite = store.status === 'ready' && !store.saving;
  const updateSettings = (patch: Partial<AppSettings>) => updateAccountSettings(store, patch);
  return <section className="page account-settings">
    <div className="account-grid">
      <article className="card stack">
        <Title icon="settings">Uygulama tercihleri</Title>
        <div className="account-options"><div><strong>Dil</strong><p className="muted">Araçların görüntüleme dili</p></div><Tabs labels={['Türkçe', 'English']} selected={settings.language === 'tr' ? 0 : 1}
          disabled={!canWrite} onSelect={index => void updateSettings({ language: index === 0 ? 'tr' : 'en' })} /></div>
        <label className="row"><input type="checkbox" disabled={!canWrite} checked={settings.autoHideNavigation !== false}
          onChange={event => void updateSettings({ autoHideNavigation: event.target.checked })} />
          {settings.language === 'en' ? 'Automatically hide bottom navigation while scrolling' : 'Kaydırırken alt gezinme çubuğunu otomatik gizle'}</label>
        <AppearanceOptions settings={settings} disabled={!canWrite} updateSettings={updateSettings} />
      </article>
      <article className="card stack">
        <Title icon="user">Hesap güvenliği</Title><p className="muted">{user.email}</p>
        <div className="tool-actions">
          <button className="secondary" disabled={!user.email || sending} onClick={async () => {
            setSending(true);
            try {
              await sendPasswordResetEmail(auth, user.email);
              setStatus('Şifre sıfırlama bağlantısı gönderildi.');
            } catch {
              setStatus('Şifre sıfırlama bağlantısı gönderilemedi.');
            } finally {
              setSending(false);
            }
          }}>Şifre sıfırlama bağlantısı gönder</button>
          <button className="secondary" disabled={store.saving} onClick={async () => {
            try { await logoutUser(); } catch { setStatus('Oturum kapatılamadı. Tekrar dene.'); }
          }}>Çıkış yap</button>
        </div>
      </article>
      <RestSettings store={store} />
      <article className="card stack settings-records">
        <Title icon="layers">Kayıt yönetimi</Title>
        <p className="muted">Antrenman, beslenme ve ölçüm kayıtlarını, postür ve su takibini, hedefleri, notları ve sohbet geçmişini temizle.</p>
        <div><button className="secondary danger-action" disabled={!canWrite} onClick={() => setConfirm(true)}>Tüm kayıtları temizle</button></div>
      </article>
    </div>
    {Capacitor.getPlatform() === 'android' && <div className="account-grid native-account-settings"><AndroidSettings /></div>}
    <Feedback className="account-status" role="status" message={status} />
    <FormDialog open={confirm} title="Tüm kayıtları temizle?" submitLabel="Kayıtları kalıcı olarak sil"
      onClose={() => setConfirm(false)} saving={store.saving}
      onSave={async () => {
        const saved = await store.resetRecords();
        if (saved) setStatus('Bu hesaptaki kayıtlar temizlendi.');
        return saved;
      }}>
      <p>Bu işlem kalıcıdır. Profil ve uygulama tercihlerin korunur.</p>
      <Feedback message={store.error} />
    </FormDialog>
  </section>;
}

function NoteCard({ note, ready, onEdit, onActions, onToggle }: {
  note: StickyNote; ready: boolean; onEdit: () => void; onActions: () => void; onToggle: (id: string) => void;
}) {
  const press = useRef<{ timer: number; x: number; y: number } | undefined>(undefined);
  const longPressed = useRef(false);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = undefined;
  }

  useEffect(() => cancelPress, []);

  return <article className="ef-note" data-tone={note.tone ?? '0'}>
    <button type="button" className="ef-note-open" onClick={event => {
      if (event.detail > 0 && longPressed.current) return;
      onEdit();
    }} onPointerDown={event => {
      cancelPress();
      longPressed.current = false;
      if (!ready || !event.isPrimary || event.button !== 0) return;
      const { clientX: x, clientY: y, currentTarget } = event;
      press.current = { x, y, timer: window.setTimeout(() => {
        cancelPress();
        longPressed.current = true;
        currentTarget.focus({ preventScroll: true });
        onActions();
      }, 500) };
    }} onPointerMove={event => {
      if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) cancelPress();
    }} onPointerUp={cancelPress} onPointerCancel={cancelPress} onPointerLeave={cancelPress}
      onContextMenu={event => {
        event.preventDefault();
        cancelPress();
        if (ready) { longPressed.current = true; onActions(); }
      }}>
      <h2>{note.title}</h2>{note.kind !== 'checklist' && <p>{note.text}</p>}
    </button>
    {note.kind === 'checklist' && <div className="ef-note-items">
      {(note.items ?? []).map(item => <label key={item.id} className="ef-note-item" data-done={item.done}>
        <input type="checkbox" checked={item.done} disabled={!ready} onChange={() => onToggle(item.id)} />
        <span>{item.text}</span>
      </label>)}
      <small>{(note.items ?? []).filter(item => item.done).length} / {(note.items ?? []).length} tamamlandı</small>
    </div>}
    <div className="ef-note-foot">
      <small>{new Date(note.createdAt).toLocaleDateString('tr-TR')}{note.pinned ? ' · Sabitlendi' : ''}</small>
      <button type="button" className="note-options" disabled={!ready} aria-haspopup="dialog"
        aria-label={`${note.title} seçenekleri`} onClick={onActions}>⋯</button>
    </div>
  </article>;
}

function NoteActions({ note, busy, onClose, onRemove, onPin }: {
  note: StickyNote; busy: boolean; onClose: () => void; onRemove: () => void; onPin: () => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);

  return <DismissibleDialog ref={dialog} className="dialog note-actions" aria-labelledby={titleId} onClose={onClose}>
    <div className="row between"><h2 id={titleId}>{note.title}</h2><DialogClose onClick={() => dialog.current?.close()} /></div>
    <button type="button" className="secondary" disabled={busy || saving} onClick={async () => {
      setSaving(true);
      try {
        if (await onPin()) dialog.current?.close();
        else setError('Not güncellenemedi. Tekrar dene.');
      } finally { setSaving(false); }
    }}>{note.pinned ? 'Sabitlemeyi kaldır' : 'Notu sabitle'}</button>
    <button type="button" className="secondary danger-action" disabled={busy || saving} onClick={onRemove}>Notu sil</button>
    <Feedback message={error} />
  </DismissibleDialog>;
}

export function Notes({ store }: { store: FitnessStore }) {
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<string>();
  const [actions, setActions] = useState<string>();
  const [query, setQuery] = useState('');
  const [pinned, setPinned] = useState(false);
  const [tone, setTone] = useState('0');
  const [kind, setKind] = useState<'text' | 'checklist'>('text');
  const [body, setBody] = useState('');
  const notes = store.account.notes ?? [];
  const current = notes.find(note => note.id === editing);
  const actionNote = notes.find(note => note.id === actions);
  const ready = store.status === 'ready' && !store.saving;
  const visible = notes.filter(note => (!pinned || note.pinned)
    && (note.title + ' ' + note.text).toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));
  const pinnedNotes = visible.filter(note => note.pinned);
  const otherNotes = visible.filter(note => !note.pinned);

  function edit(id: string) {
    const note = notes.find(note => note.id === id);
    setTone(note?.tone ?? '0');
    setKind(note?.kind ?? 'text');
    setBody(note?.kind === 'checklist' ? (note.items ?? []).map(item => item.text).join('\n') : note?.text ?? '');
    setEditing(id);
  }

  function cards(items: StickyNote[]) {
    return <div className="ef-note-grid">{items.map(note =>
      <NoteCard key={note.id} note={note} ready={ready} onEdit={() => edit(note.id)} onActions={() => setActions(note.id)} onToggle={id => {
        void store.updateAccount(previous => ({ notes: (previous.notes ?? []).map(item => item.id === note.id ? {
          ...item, items: (item.items ?? []).map(task => task.id === id ? { ...task, done: !task.done } : task),
        } : item) }));
      }} />)}</div>;
  }

  return <section className="page eb-screen ef-notes">
    <label className="ef-search"><Icon name="search" /><input aria-label="Not ara" placeholder="Notlarında ara..."
      value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="ef-chips"><button type="button" aria-pressed={!pinned} onClick={() => setPinned(false)}>Tümü</button>
      <button type="button" aria-pressed={pinned} onClick={() => setPinned(true)}>Sabitlenenler</button></div>
    {!!pinnedNotes.length && <><h2>Sabitlenenler</h2>{cards(pinnedNotes)}</>}
    {!!otherNotes.length && <><h2>Diğer notlar</h2>{cards(otherNotes)}</>}
    {!visible.length && <div className="eb-panel">{notes.length ? 'Eşleşen not bulunamadı.' : 'Henüz notun yok.'}</div>}
    <button type="button" disabled={!ready} className="ef-fab" onClick={() => edit('new')}><Icon name="plus" />Yeni not</button>
    {actionNote && <NoteActions note={actionNote} busy={!ready} onClose={() => setActions(undefined)}
      onRemove={() => { setActions(undefined); setRemoving(actionNote.id); }}
      onPin={() => store.updateAccount(previous => ({
        notes: (previous.notes ?? []).map(note => note.id === actionNote.id ? { ...note, pinned: !note.pinned } : note),
      }))} />}
    {editing !== undefined && <FormDialog open title={current ? 'Notu düzenle' : 'Yeni not'} saving={store.saving}
      submitDisabled={!ready} onClose={() => setEditing(undefined)} onSave={form => {
        const title = String(form.get('title')).trim();
        const text = String(form.get('note')).trim();
        if (!title || !text) return Promise.resolve(false);
        const existing = [...(current?.items ?? [])];
        const items = kind === 'checklist' ? text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
          const index = existing.findIndex(item => item.text === line);
          return index >= 0 ? existing.splice(index, 1)[0] : { id: crypto.randomUUID(), text: line, done: false };
        }) : [];
        if (kind === 'checklist' && !items.length) return Promise.resolve(false);
        const colors = ['#a4e3cb', '#ffd9e6', '#dce5ff', '#ffdfa6', '#ded0ff', '#cbe8c5'];
        const contents = { title, text, tone, kind, items, color: colors[Number(tone)] ?? colors[0] };
        const note = { ...contents, id: crypto.randomUUID(), createdAt: new Date().toISOString(), pinned: false };
        return store.updateAccount(previous => ({
          notes: current ? (previous.notes ?? []).map(item => item.id === current.id ? { ...item, ...contents } : item)
            : [note, ...previous.notes ?? []],
        }));
      }}>
      <label>Başlık<input name="title" required maxLength={100} defaultValue={current?.title} /></label>
      <div className="ef-chips"><button type="button" aria-pressed={kind === 'text'} onClick={() => setKind('text')}>Düz not</button>
        <button type="button" aria-pressed={kind === 'checklist'} onClick={() => setKind('checklist')}>Yapılacaklar</button></div>
      <label>{kind === 'checklist' ? 'Maddeler (her satıra bir madde)' : 'Not'}<textarea name="note" required rows={8} maxLength={3000} value={body} onChange={event => setBody(event.target.value)} placeholder={kind === 'checklist' ? 'İlk madde\nİkinci madde' : 'Notunu yaz…'} /></label>
      <small>Kart rengi</small><div className="ef-tones">{['0', '1', '2', '3', '4', '5'].map(value =>
        <button type="button" key={value} data-tone={value} aria-label={['Mint', 'Pembe', 'Mavi', 'Sarı', 'Mor', 'Yeşil'][Number(value)]}
          aria-pressed={tone === value} onClick={() => setTone(value)} />)}</div>
      {current && <button type="button" className="secondary" onClick={() => { setEditing(undefined); setRemoving(current.id); }}>Sil</button>}
      <Feedback message={store.error} />
    </FormDialog>}
    <FormDialog open={!!removing} title="Notu sil?" submitLabel="Notu sil" saving={store.saving} submitDisabled={!ready}
      onClose={() => setRemoving(undefined)} onSave={() => store.updateAccount(previous => ({
        notes: (previous.notes ?? []).filter(note => note.id !== removing),
      }))}>
      <p>Seçili not hesabından kaldırılacak.</p><Feedback message={store.error} />
    </FormDialog>
  </section>;
}
