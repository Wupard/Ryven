import React, { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { CapacitorHttp } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Title } from './ui';

const reminderId = 41;
const releases = 'https://github.com/Wupard/Ryven/releases';
const releaseApi = 'https://api.github.com/repos/Wupard/Ryven/releases/latest';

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
      const [installed, latest] = await Promise.all([
        App.getInfo(),
        CapacitorHttp.get({ url: releaseApi, headers: { Accept: 'application/vnd.github+json' }, readTimeout: 8000, connectTimeout: 8000 }),
      ]);
      if (latest.status === 404) {
        setVersionStatus('Henüz indirilebilir sürüm yok.');
        return;
      }
      const version = /^android-v(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(latest.data?.tag_name);
      if (latest.status !== 200 || !version || !latest.data?.assets?.some((asset: { name?: string }) => asset.name === 'Ryven.apk')) {
        throw new Error('Invalid Android release');
      }
      const [, major, minor, patch] = version.map(Number);
      const newer = major * 1_000_000 + minor * 1_000 + patch > Number(installed.build);
      setUpdate(newer);
      setVersionStatus(newer ? `Ryven ${major}.${minor}.${patch} indirilebilir.` : `Ryven ${installed.version} güncel.`);
    } catch {
      setVersionStatus('Sürüm kontrolü yapılamadı. Tekrar dene.');
    } finally {
      setChecking(false);
    }
  }

  return <>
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
      <Title icon="info">Android sürümü</Title>
      <div><button type="button" className="secondary" disabled={checking} onClick={() => void checkVersion()}>
        {checking ? 'Kontrol ediliyor…' : 'Güncellemeleri kontrol et'}
      </button></div>
      {versionStatus && <p className="muted" role="status">{versionStatus}</p>}
      {update && <a href={`${releases}/latest/download/Ryven.apk`}>Yeni APK’yı indir</a>}
    </article>
  </>;
}
