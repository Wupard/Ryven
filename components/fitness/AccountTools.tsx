import './expressiveFinal.css';
import { Capacitor } from '@capacitor/core';
import { AndroidSettings } from './AndroidSettings';
import React, { ReactNode, useState } from 'react';
import { AppSettings, User } from '../../types';
import { auth, logoutUser, sendPasswordResetEmail } from '../../services/firebase';
import { dateLabel, FitnessStore } from './data';
import { MotionList } from './MotionList';
import { Feedback, Field, FormDialog, Icon, Tabs, Title } from './ui';

export { defaultSettings } from './materialAppearance';
import { defaultSettings } from './materialAppearance';

export function ToolPage({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="page tool-page"><div className="sectionhead"><h1>{title}</h1>{action}</div>{children}</section>;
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

  return <section className="page eb-screen ef-profile"><header className="eb-heading"><div><small>RYVEN / HESAP</small><h1>Profil ve ayarlar</h1></div><button type="button" className="eb-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings"/></button></header>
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
  return <ToolPage title="Ayarlar">
    <div className="account-grid">
      <article className="card stack">
        <Title icon="settings">Uygulama tercihleri</Title>
        <div className="account-options"><div><strong>Dil</strong><p className="muted">Araçların görüntüleme dili</p></div><Tabs labels={['Türkçe', 'English']} selected={settings.language === 'tr' ? 0 : 1}
          disabled={!canWrite} onSelect={index => void updateSettings({ language: index === 0 ? 'tr' : 'en' })} /></div>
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
      <article className="card stack settings-records">
        <Title icon="layers">Kayıt yönetimi</Title>
        <p className="muted">Antrenman, beslenme ve ölçüm kayıtlarını, postür ve su takibini, hedefleri, notları ve sohbet geçmişini temizle.</p>
        <div><button className="secondary danger-action" disabled={!canWrite} onClick={() => setConfirm(true)}>Tüm kayıtları temizle</button></div>
      </article>
    </div>
    {Capacitor.getPlatform() === 'android' && <AndroidSettings />}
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
  </ToolPage>;
}

export function Notes({ store, onAppearance }: { store: FitnessStore; onAppearance: () => void }) {
 const [editing,setEditing]=useState<string>();
 const [removing,setRemoving]=useState<string>();
 const [query,setQuery]=useState('');
 const [pinned,setPinned]=useState(false);
 const [tone,setTone]=useState('0');
 const notes=store.account.notes ?? [];
 const current=notes.find(note=>note.id===editing);
 const ready=store.status==='ready'&&!store.saving;
 const visible=notes.filter(note=>(!pinned||note.pinned)&& (note.title+' '+note.text).toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));
 function edit(id:string){setTone(notes.find(note=>note.id===id)?.tone ?? '0');setEditing(id);}
 function cards(items:typeof notes){return <div className="ef-note-grid">{items.map(note=><article className="ef-note" data-tone={note.tone ?? '0'} key={note.id}><button type="button" className="ef-note-open" onClick={()=>edit(note.id)}><h2>{note.title}</h2><p>{note.text}</p></button><div className="ef-note-foot"><small>{new Date(note.createdAt).toLocaleDateString('tr-TR')}</small><button type="button" disabled={!ready} aria-pressed={!!note.pinned} aria-label={note.pinned?'Sabitlemeyi kaldır':'Notu sabitle'} onClick={()=>void store.updateAccount(previous=>({notes:(previous.notes??[]).map(item=>item.id===note.id?{...item,pinned:!item.pinned}:item)}))}>{note.pinned?'★':'☆'}</button></div></article>)}</div>}
 return <section className="page eb-screen ef-notes"><header className="eb-heading"><div><small>RYVEN · KİŞİSEL ALAN</small><h1>Notlar.</h1></div><button type="button" className="eb-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings"/></button></header><label className="ef-search"><Icon name="search"/><input aria-label="Not ara" placeholder="Notlarında ara..." value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="ef-chips"><button type="button" aria-pressed={!pinned} onClick={()=>setPinned(false)}>Tümü</button><button type="button" aria-pressed={pinned} onClick={()=>setPinned(true)}>Sabitlenenler</button></div>{visible.some(note=>note.pinned)&&<><h2>Sabitlenenler</h2>{cards(visible.filter(note=>note.pinned))}</>}{visible.some(note=>!note.pinned)&&<><h2>Diğer notlar</h2>{cards(visible.filter(note=>!note.pinned))}</>}{!visible.length&&<div className="eb-panel"> {notes.length?'Eşleşen not bulunamadı.':'Henüz notun yok.'}</div>}<button type="button" disabled={!ready} className="ef-fab" onClick={()=>edit('new')}><Icon name="plus"/>Yeni not</button>
 {editing!==undefined&&<FormDialog open title={current?'Notu düzenle':'Yeni not'} saving={store.saving} onClose={()=>setEditing(undefined)} onSave={form=>{const title=String(form.get('title')).trim(),text=String(form.get('note')).trim();if(!title||!text)return Promise.resolve(false);const note={id:current?.id??crypto.randomUUID(),title,text,createdAt:current?.createdAt??new Date().toISOString(),color:current?.color??'#a4e3cb',pinned:current?.pinned??false,tone};return store.updateAccount(previous=>({notes:current?(previous.notes??[]).map(item=>item.id===current.id?note:item):[note,...previous.notes??[]]}));}}><label>Başlık<input name="title" required maxLength={100} defaultValue={current?.title}/></label><label>Not<textarea name="note" required rows={8} maxLength={3000} defaultValue={current?.text}/></label><small>Kart rengi</small><div className="ef-tones">{['0','1','2'].map(value=><button type="button" key={value} data-tone={value} aria-label={'Renk '+value} aria-pressed={tone===value} onClick={()=>setTone(value)}/>)}</div>{current&&<button type="button" className="secondary" onClick={()=>{setRemoving(current.id);setEditing(undefined);}}>Sil</button>}<Feedback message={store.error}/></FormDialog>}
 <FormDialog open={!!removing} title="Notu sil?" submitLabel="Notu sil" saving={store.saving} onClose={()=>setRemoving(undefined)} onSave={()=>store.updateAccount(previous=>({notes:(previous.notes??[]).filter(note=>note.id!==removing)}))}><p>Seçili not hesabından kaldırılacak.</p><Feedback message={store.error}/></FormDialog>
 </section>;
}
