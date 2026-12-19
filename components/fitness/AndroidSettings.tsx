import React, { useEffect, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AnnouncementSettings } from './AnnouncementSettings';
import { AlarmClock, RefreshCw } from 'lucide-react';
import { SettingsPanel } from './SettingsPanel';

const reminderId = 41;

export function AndroidSettings() {
  const [time, setTime] = useState('18:00');
  const [scheduledTime, setScheduledTime] = useState<string>();
  const [loadingReminder, setLoadingReminder] = useState(true);
  const [reminderStatus, setReminderStatus] = useState('');
  const [saving, setSaving] = useState(false);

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

  return <>
    <AnnouncementSettings />
    <SettingsPanel icon={AlarmClock} title="Günlük hatırlatma"
      value={loadingReminder ? '…' : scheduledTime ?? 'Kapalı'}>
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
    </SettingsPanel>
    <SettingsPanel icon={RefreshCw} title="Uygulama sürümü">
      <button type="button" className="secondary" onClick={() => window.dispatchEvent(new Event("ryven-update"))}>Güncellemeleri kontrol et</button>
    </SettingsPanel>
  </>;
}
