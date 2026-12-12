import React, { useEffect, useState } from 'react';
import { Toast } from '../ui/Toast';
import { alertRestEnded, updateRestNotification } from './restNotification';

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
