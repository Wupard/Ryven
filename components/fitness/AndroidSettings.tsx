import React, { useEffect, useId, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { checkAndroidVersion } from '../../services/androidRelease';
import { openUpdateCenter } from './AndroidUpdatePrompt';
import { AnnouncementSettings } from './AnnouncementSettings';
import { Icon, Title } from './ui';

const reminderId = 41;

export function AndroidSettings() {
  const [time, setTime] = useState('18:00');
  const [scheduledTime, setScheduledTime] = useState<string>();
  const [loadingReminder, setLoadingReminder] = useState(true);
  const reminderTitle = useId();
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
        const savedTime = [schedule.hour, schedule.minute].map(value => String(value).padStart(2, '0')).join(':');
        setScheduledTime(savedTime);
        setTime(savedTime);
      }
    }).catch(() => {
      if (active) setReminderStatus('Hatırlatma durumu alınamadı.');
    }).finally(() => {
      if (active) setLoadingReminder(false);
    });
    return () => { active = false; };
  }, []);

  async function setReminder(remove: boolean) {
    setSaving(true);
    setReminderStatus('');
    try {
      if (remove) {
        await LocalNotifications.cancel({ notifications: [{ id: reminderId }] });
        setScheduledTime(undefined);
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
      setScheduledTime(time);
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
    <article className="card daily-reminder" aria-labelledby={reminderTitle}>
      <div className="daily-reminder-heading">
        <span className="daily-reminder-icon"><Icon name="bell" size={23} /></span>
        <h2 id={reminderTitle}>Günlük hatırlatma</h2>
        <span className="daily-reminder-state" data-active={Boolean(scheduledTime)}>
          {loadingReminder ? 'Yükleniyor…' : scheduledTime ? 'Açık' : 'Kapalı'}
        </span>
      </div>
      <p className="muted">Antrenman ve postür planın için her gün bildirim al.</p>
      <div className="daily-reminder-time">
        <label>Saat<input type="time" value={time} required disabled={loadingReminder || saving}
          onChange={event => setTime(event.target.value)} /></label>
        {scheduledTime && <small>Ayarlanan saat <strong>{scheduledTime}</strong></small>}
      </div>
      <div className="daily-reminder-actions">
        <button type="button" className="primary" disabled={loadingReminder || saving || !time}
          onClick={() => void setReminder(false)}>
          {scheduledTime ? time === scheduledTime ? 'Saati kaydet' : 'Saati güncelle' : 'Hatırlatmayı aç'}
        </button>
        {scheduledTime && <button type="button" className="secondary" disabled={saving}
          onClick={() => void setReminder(true)}>Kapat</button>}
      </div>
      {reminderStatus && <p className="muted daily-reminder-feedback" role="status">{reminderStatus}</p>}
    </article>
    <article className="card stack">
      <Title icon="info">Uygulama sürümü</Title>
      <div><button type="button" className="secondary" disabled={checking} onClick={openUpdateCenter}>
        {checking ? 'Kontrol ediliyor…' : 'Güncellemeleri kontrol et'}
      </button></div>
      {versionStatus && <p className="muted" role="status">{versionStatus}</p>}
      {update && <button className="primary" onClick={openUpdateCenter}>Güncelleme merkezini aç</button>}
    </article>
  </>;
}
