import React, { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { remainingSeconds } from './lifecycle';
import { Toast } from '../ui/Toast';
import { workoutAlarm, enableRestNotifications, restNotificationPermission } from './restNotification';

export function RestAlert({ deadline, alarm = workoutAlarm }: { deadline?: number; alarm?: typeof workoutAlarm }) {
  const { updateRestNotification, alertRestEnded } = alarm;
  const [completed, setCompleted] = useState<number>();
  useEffect(() => {
    if (!deadline || !remainingSeconds(deadline)) {
      void updateRestNotification(undefined, true);
      return;
    }
    let ended = false;
    let timer: number;
    void updateRestNotification(deadline);
    function reconcile() {
      if (ended || !deadline) return;
      window.clearTimeout(timer);
      if (remainingSeconds(deadline)) {
        timer = window.setTimeout(reconcile, Math.max(0, deadline - Date.now()));
        return;
      }
      ended = true;
      setCompleted(deadline);
      void alertRestEnded(deadline);
    }
    reconcile();
    const resume = () => {
      reconcile();
      if (!ended) void updateRestNotification(deadline, true);
    };
    document.addEventListener('visibilitychange', reconcile);
    window.addEventListener('pageshow', resume);
    const listener = Capacitor.getPlatform() === 'android' && App.addListener('resume', resume);
    return () => {
      ended = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', reconcile);
      window.removeEventListener('pageshow', resume);
      if (listener) void listener.then(handle => handle.remove()).catch(() => {});
    };
  }, [deadline, alarm]);

  return <Toast appearance="fitness" type="info" duration={4500}
    message="Ryven · Set arası dinlenme tamamlandı."
    isVisible={Boolean(deadline && completed === deadline)} revision={completed}
    onClose={() => setCompleted(undefined)} />;
}

export function RestCountdown({ deadline, startedAt, onSkip, onExtend }: { deadline?: number; startedAt?: number; onSkip: () => void; onExtend: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!deadline || deadline <= Date.now()) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) window.clearInterval(timer);
    }, 250);
    const sync = () => setNow(Date.now());
    document.addEventListener('visibilitychange', sync);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', sync); };
  }, [deadline]);
  const seconds = remainingSeconds(deadline, now);
  if (!seconds) return null;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const duration = deadline && startedAt ? deadline - startedAt : 0;
  const fraction = duration > 0 && deadline ? Math.min(1, (deadline - now) / duration) : 1;
  return <aside className="workout-rest-countdown" aria-label="Set arası dinlenme">
    <div className="rest-clock">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="21" opacity=".16" />
        <circle cx="24" cy="24" r="21" pathLength="100" strokeDasharray="100"
          strokeDashoffset={100 * (1 - fraction)} transform="rotate(-90 24 24)" />
        <path d="M20 18v12m8-12v12" />
      </svg>
      <div><small>{seconds <= 10 ? 'Hazırlan' : 'Dinlenme'}</small><b role="timer">{time}</b></div>
    </div>
    <div className="rest-actions">
      <button type="button" className="secondary" aria-label="Dinlenmeyi 15 saniye uzat" onClick={onExtend}>+15 sn</button>
      <button type="button" className="primary" onClick={onSkip}>Atla</button>
    </div>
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
    return () => { active = false; void listener.then(handle => handle.remove()).catch(() => {}); };
  }, []);
  if (enabled !== false) return null;
  return <aside className="card stack"><b>Dinlenme bildirimleri</b><small className="muted">Kilit ekranında sesli uyarı için bildirimlere ve kesin alarmlara izin ver. “Set arası dinlenme” bildirimlerinin sesi açık olmalı.</small>
    <button type="button" className="secondary" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await enableRestNotifications(true); const value = await restNotificationPermission(); setEnabled(value); if (!value) setFeedback('Android ayarlarında Bildirimler ve Alarmlar ve hatırlatıcılar izinlerini kontrol et.'); }
      catch { setFeedback('İzin kontrolü yapılamadı. Android uygulama ayarlarını kontrol et.'); }
      finally { setBusy(false); }
    }}>Bildirim ve alarm ayarlarını kontrol et</button>{feedback && <small role="status">{feedback}</small>}</aside>;
}
