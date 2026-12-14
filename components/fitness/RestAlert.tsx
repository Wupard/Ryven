import React, { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Toast } from '../ui/Toast';
import { alertRestEnded, enableRestNotifications, restNotificationPermission, updateRestNotification } from './restNotification';

export function RestAlert({ deadline }: { deadline?: number }) {
  const [completed, setCompleted] = useState<number>();
  useEffect(() => {
    if (!deadline || deadline <= Date.now()) return;
    void updateRestNotification(deadline);
    const timer = window.setTimeout(() => {
      setCompleted(deadline);
      void alertRestEnded(deadline);
    }, Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  useEffect(() => {
    if (!deadline) void updateRestNotification();
    if (!deadline || Capacitor.getPlatform() !== 'android') return;
    const listener = App.addListener('resume', () => {
      if (deadline > Date.now()) void updateRestNotification(deadline, true);
    });
    return () => { void listener.then(handle => handle.remove()); };
  }, [deadline]);

  return <Toast appearance="fitness" type="info" duration={4500}
    message="Ryven · Set arası dinlenme tamamlandı."
    isVisible={Boolean(deadline && completed === deadline)} revision={completed}
    onClose={() => setCompleted(undefined)} />;
}

export function RestCountdown({ deadline, onSkip }: { deadline?: number; onSkip: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!deadline || deadline <= Date.now()) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil(((deadline ?? 0) - now) / 1000));
  if (!seconds) return null;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return <aside className="workout-rest-countdown" aria-label="Set arası dinlenme">
    <span>Dinlenme <b role="timer">{time}</b></span>
    <button type="button" className="secondary" onClick={onSkip}>Atla</button>
  </aside>;
}

export function RestPermissionNotice() {
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let active = true;
    const refresh = () => { void restNotificationPermission().then(value => { if (active) setEnabled(value); }).catch(() => { if (active) setEnabled(false); }); };
    refresh();
    const listener = App.addListener('resume', refresh);
    return () => { active = false; void listener.then(handle => handle.remove()); };
  }, []);
  if (enabled !== false) return null;
  return <aside className="card stack"><b>Dinlenme bildirimleri</b><small className="muted">Ekran kilitliyken zamanında bildirim almak için Android bildirim ve kesin alarm izinlerini aç.</small>
    <button type="button" className="secondary" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await enableRestNotifications(true); const value = await restNotificationPermission(); setEnabled(value); if (!value) setFeedback('Android ayarlarında Bildirimler ve Alarmlar ve hatırlatıcılar izinlerini kontrol et.'); }
      catch { setFeedback('İzin kontrolü yapılamadı. Android uygulama ayarlarını kontrol et.'); }
      finally { setBusy(false); }
    }}>Bildirim ve alarm iznini aç</button>{feedback && <small role="status">{feedback}</small>}</aside>;
}
