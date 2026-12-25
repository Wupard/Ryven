import { resizePhoto } from './photo';
import './expressiveFinal.css';
import './accountSettings.css';
import { ChevronRight, ChartNoAxesCombined, Dumbbell, Info, Palette, Settings, Target, UserRound, Database, KeyRound, Languages, LogOut, PanelBottom, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import { AccountLandscape } from './AccountLandscape';
import { AppearanceOptions } from './AccountAppearance';
import { SettingsPanel } from './SettingsPanel';
import { Capacitor } from '@capacitor/core';
import { AndroidSettings } from './AndroidSettings';
import { RestSettings } from './RestSettings';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AppSettings, StickyNote, User } from '../../types';
import { auth, logoutUser, sendPasswordResetEmail } from '../../services/firebase';
import { dateLabel, FitnessStore } from './data';
import { DismissibleDialog, DialogClose, Feedback, FormDialog, Icon } from './ui';

export { defaultSettings } from './materialAppearance';
import { defaultSettings } from './materialAppearance';

function ProfileBanner({ user, disabled, onEdit }: { user: User; disabled: boolean; onEdit: () => void }) {
  return (
    <header className="pref-profile">
      <AccountLandscape />
      <img src={user.photoUrl || `${import.meta.env.BASE_URL}fitness/avatar.webp`} alt="" />
      <div><h2>{user.name}</h2><p>{user.email}</p></div>
      <button type="button" disabled={disabled} onClick={onEdit} aria-label="Profili düzenle">
        <Pencil size={19} aria-hidden />
      </button>
    </header>
  );
}

export function AccountProfile({ user, store, onAppearance, onSettings, onAbout }: { user: User; store: FitnessStore; onAppearance: () => void; onSettings: () => void; onAbout: () => void }) {
  const [editor, setEditor] = useState({ open: false, revision: 0 });
  const profile = store.account.profile;
  const canEdit = store.status === 'ready' && !store.saving;
  const days = Object.entries(store.data.days ?? {});
  const workoutDays = days.filter(([, day]) => day.workouts?.length || day.workout?.completed);
  const workoutCount = workoutDays.reduce((sum, [, day]) => sum + (day.workouts?.length ?? 0) + Number(!!day.workout?.completed), 0);
  const workoutDates = workoutDays.map(([date]) => date).sort();
  const lastWorkout = workoutDates[workoutDates.length - 1];

  const edit = () => setEditor(current => ({ open: true, revision: current.revision + 1 }));
  return <section className="page account-settings profile-page">
    <ProfileBanner user={user} disabled={!canEdit} onEdit={edit} />
    <div className="pref-column">
      <section className="pref-group profile-info">
        <div className="profile-numbers">
          <div><small>Boy</small><b>{profile?.height ?? '—'} <small>cm</small></b></div>
          <div><small>Hedef ağırlık</small><b>{profile?.goalWeight ?? '—'} <small>kg</small></b></div>
        </div>
        <div><h2><UserRound size={19} /> Hakkımda</h2>
          <p>{profile?.bio || 'Kendini birkaç cümleyle tanıt.'}</p></div>
        <div><h2><Target size={19} /> Antrenman hedefim</h2>
          <p>{profile?.goal || 'Üzerinde çalıştığın hedefi ekle.'}</p></div>
        <button className="primary" type="button" disabled={!canEdit} onClick={edit}>
          <Pencil size={17} /> Profili düzenle
        </button>
      </section>
    </div>
    <div className="pref-column">
      <section className="pref-group profile-info">
        <h2><ChartNoAxesCombined size={20} /> Aktivite özeti</h2>
        <div className="profile-numbers">
          <div><small>Antrenman kaydı</small><b>{workoutCount}</b></div>
          <div><small>Ölçüm kaydı</small><b>{days.filter(([, day]) => day.measurement).length}</b></div>
        </div>
        <div className="profile-last"><Dumbbell size={18} /> Son antrenman
          <strong>{lastWorkout ? dateLabel(new Date(lastWorkout + 'T12:00:00')) : 'Henüz kayıt yok'}</strong>
        </div>
      </section>
      <section className="pref-group" aria-label="Görünüm ve hesap">
        {[
          { label: 'Renkler ve tema', icon: Palette, run: onAppearance },
          { label: 'Hesap ayarları', icon: Settings, run: onSettings },
          { label: 'Ryven hakkında', icon: Info, run: onAbout },
        ].map(({ label, icon: Symbol, run }) => (
          <button key={label} type="button" className="pref-row" onClick={run}>
            <span className="pref-icon"><Symbol size={20} /></span>
            <strong>{label}</strong><ChevronRight size={18} className="pref-arrow" />
          </button>
        ))}
      </section>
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
              setPhoto(await resizePhoto(file, 320));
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

export { AppearanceOptions };

export function updateAccountSettings(store: FitnessStore, patch: Partial<AppSettings>) {
  return store.updateAccount(previous => ({ settings: { ...defaultSettings, ...previous.settings, ...patch } }));
}

export function AccountSettings({ user, settings, store }: { user: User; settings: AppSettings; store: FitnessStore }) {
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState('');
  const [sending, setSending] = useState(false);
  const [recordsStatus, setRecordsStatus] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [editing, setEditing] = useState(false);
  const canWrite = store.status === 'ready' && !store.saving;
  const updateSettings = (patch: Partial<AppSettings>) => updateAccountSettings(store, patch);
  const autoHide = settings.autoHideNavigation !== false;
  return <section className="page account-settings">
    <ProfileBanner user={user} disabled={!canWrite} onEdit={() => setEditing(true)} />
    {editing && <ProfileEditor open user={user} store={store} onClose={() => setEditing(false)} />}
    <div className="pref-column">
      <AppearanceOptions settings={settings} disabled={!canWrite} updateSettings={updateSettings} />
      <section className="pref-group" aria-label="Uygulama tercihleri">
        <div className="pref-row">
          <span className="pref-icon"><Languages size={20} aria-hidden /></span>
          <strong>Araç dili</strong>
          <div role="group" aria-label="Araç dili" className="pref-language">
            {(['tr', 'en'] as const).map(language => <button type="button" key={language}
              disabled={!canWrite} aria-pressed={settings.language === language}
              onClick={() => void updateSettings({ language })}>{language === 'tr' ? 'Türkçe' : 'English'}</button>)}
          </div>
        </div>
        <button type="button" className="pref-row" role="switch" aria-checked={autoHide}
          disabled={!canWrite} onClick={() => void updateSettings({ autoHideNavigation: !autoHide })}>
          <span className="pref-icon"><PanelBottom size={20} aria-hidden /></span>
          <strong>{settings.language === 'en' ? 'Bottom navigation' : 'Alt menü'}
            <small>{settings.language === 'en' ? 'Hide while scrolling' : 'Kaydırırken gizle'}</small>
          </strong>
          <span className="pref-toggle" aria-hidden />
        </button>
      </section>
    </div>
    <div className="pref-column">
      <section className="pref-group" aria-label="Antrenman ve uygulama">
        <RestSettings store={store} />
        {Capacitor.getPlatform() === 'android' && <AndroidSettings />}
      </section>
      <section className="pref-group" aria-label="Hesap ve veriler">
        <SettingsPanel icon={ShieldCheck} title="Hesap güvenliği">
          <button type="button" className="secondary" disabled={!user.email || sending} onClick={async () => {
            setSending(true);
            try {
              await sendPasswordResetEmail(auth, user.email);
              setStatus('Şifre sıfırlama bağlantısı gönderildi.');
            } catch {
              setStatus('Şifre sıfırlama bağlantısı gönderilemedi.');
            } finally {
              setSending(false);
            }
          }}><KeyRound size={17} />{sending ? 'Gönderiliyor…' : 'Şifre sıfırlama bağlantısı gönder'}</button>
          <Feedback role="status" message={status} />
        </SettingsPanel>
        <SettingsPanel icon={Database} title="Kayıt yönetimi">
          <p>Antrenman, beslenme, ölçüm, postür ve su kayıtların, hedeflerin, notların ve sohbet geçmişin silinir.</p>
          <button type="button" className="secondary danger-action" disabled={!canWrite} onClick={() => setConfirm(true)}>
            <Trash2 size={17} /> Tüm kayıtları temizle
          </button>
          <Feedback role="status" message={recordsStatus} />
        </SettingsPanel>
      </section>
      <button type="button" className="pref-signout" disabled={store.saving} onClick={async () => {
        try { await logoutUser(); } catch { setLogoutError('Oturum kapatılamadı. Tekrar dene.'); }
      }}><LogOut size={18} /> Çıkış yap</button>
      <Feedback message={logoutError} />
    </div>
    <FormDialog open={confirm} title="Tüm kayıtları temizle?" submitLabel="Kayıtları kalıcı olarak sil"
      onClose={() => setConfirm(false)} saving={store.saving}
      onSave={async () => {
        const saved = await store.resetRecords();
        if (saved) setRecordsStatus('Bu hesaptaki kayıtlar temizlendi.');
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
  const preview = useRef<HTMLParagraphElement>(null);
  const [clipped, setClipped] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const items = note.items ?? [];
  useLayoutEffect(() => {
    const node = preview.current;
    if (!node) return;
    const measure = () => setClipped(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [note.text, note.kind]);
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
      <h2>{note.title}</h2>{note.kind !== 'checklist' && note.text && <p ref={preview}>{note.text}</p>}
    </button>
    {note.kind !== 'checklist' && clipped && <button className="note-more" onClick={onEdit}>Devamını oku</button>}
    {note.kind === 'checklist' && <div className="ef-note-items">
      {(expanded ? items : items.slice(0, 2)).map(item => <label key={item.id} className="ef-note-item" data-done={item.done}>
        <input type="checkbox" checked={item.done} disabled={!ready} onChange={() => onToggle(item.id)} />
        <span>{item.text}</span>
      </label>)}
      {items.length > 2 && <button type="button" className="note-more" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? 'Daha az göster' : (items.length - 2) + ' madde daha'}</button>}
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
  const [recordsStatus, setRecordsStatus] = useState('');
  const [logoutError, setLogoutError] = useState('');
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
    const last = Number(notes[0]?.tone ?? -1);
    const choices = [0,1,2,3,4,5].filter(n=>n!==last);
    setTone(note ? note.tone ?? '0' : String(choices[Math.floor(Math.random()*choices.length)]));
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
        const colors = ['#d9f0e9', '#f9e1e9', '#e1ebfa', '#fff0ce', '#eae4fa', '#e4efda'];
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
