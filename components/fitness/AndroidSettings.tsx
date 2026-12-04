import React, { useEffect, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { checkAndroidVersion, latestApkUrl } from '../../services/androidRelease';
import { AnnouncementSettings } from './AnnouncementSettings';
import { Title } from './ui';

const reminderId = 41;

export function AndroidSettings() {
  const [time, setTime] = useState('18:00');
  const [enabled, setEnabled] = useState(false);
  const [reminderStatus, setReminderStatus] = useState('');
  const [versionStatus, setVersionStatus] = useState('');
  const [update, setUpdate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let active = true;
    void LocalNotifications.getPending().then(({ notifications }) => {
      if (!active) return;
      const reminder = notifications.find(({ id }) => id === reminderId);
      const schedule = reminder?.schedule?.on;
      if (schedule?.hour !== undefined && schedule.minute !== undefined) {
        setEnabled(true);
        setTime([schedule.hour, schedule.minute].map(value => String(value).padStart(2, '0')).join(':'));
      }
    }).catch(() => { if (active) setReminderStatus('Hatırlatma durumu alınamadı.'); });
    return () => { active = false; };
  }, []);

  async function setReminder(remove: boolean) {
    setSaving(true);
    setReminderStatus('');
    try {
      if (remove) {
        await LocalNotifications.cancel({ notifications: [{ id: reminderId }] });
        setEnabled(false);
        setReminderStatus('Hatırlatma kapatıldı.');
        return;
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Invalid time');
      let permission = await LocalNotifications.checkPermissions();
      if (permission.display.startsWith('prompt')) permission = await LocalNotifications.requestPermissions();
      if (permission.display !== 'granted') {
        setReminderStatus('Ryven için Android ayarlarından bildirim iznini aç.');
        return;
      }
      const [hour, minute] = time.split(':').map(Number);
      await LocalNotifications.schedule({ notifications: [{
        id: reminderId, title: 'Ryven', body: 'Bugünkü antrenman ve postür planına göz at.',
        schedule: { on: { hour, minute } },
      }] });
      setEnabled(true);
      setReminderStatus('Günlük hatırlatma ayarlandı.');
    } catch {
      setReminderStatus('Hatırlatma güncellenemedi. Tekrar dene.');
    } finally {
      setSaving(false);
    }
  }

  async function checkVersion() {
    setChecking(true);
    setUpdate(false);
    setVersionStatus('');
    try {
      const { available, installed, update: version } = await checkAndroidVersion();
      if (!available) {
        setVersionStatus('Henüz indirilebilir sürüm yok.');
        return;
      }
      setUpdate(Boolean(version));
      setVersionStatus(version ? `Ryven ${version} indirilebilir.` : `Ryven ${installed} güncel.`);
    } catch {
      setVersionStatus('Sürüm kontrolü yapılamadı. Tekrar dene.');
    } finally {
      setChecking(false);
    }
  }

  return <>
    <AnnouncementSettings />
    <article className="card stack">
      <Title icon="bell">Günlük hatırlatma</Title>
      <label>Saat<input type="time" value={time} required disabled={saving} onChange={event => setTime(event.target.value)} /></label>
      <div className="tool-actions">
        <button type="button" className="secondary" disabled={saving || !time} onClick={() => void setReminder(false)}>Hatırlatmayı ayarla</button>
        {enabled && <button type="button" className="secondary" disabled={saving} onClick={() => void setReminder(true)}>Hatırlatmayı kapat</button>}
      </div>
      {reminderStatus && <p className="muted" role="status">{reminderStatus}</p>}
    </article>
    <article className="card stack">
      <Title icon="info">Uygulama sürümü</Title>
      <div><button type="button" className="secondary" disabled={checking} onClick={() => void checkVersion()}>
        {checking ? 'Kontrol ediliyor…' : 'Güncellemeleri kontrol et'}
      </button></div>
      {versionStatus && <p className="muted" role="status">{versionStatus}</p>}
      {update && <a href={latestApkUrl}>Yeni APK’yı indir</a>}
    </article>
  </>;
}
