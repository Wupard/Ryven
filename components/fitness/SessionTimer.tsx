import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';

export function useCountdown(deadline: number | undefined) {
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === undefined) return;
    let active = true;
    const sync = () => {
      if (!active) return;
      const now = Date.now();
      setNow(now);
      if (now >= deadline) window.clearInterval(interval);
    };
    const interval = window.setInterval(sync, 250);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    const listener = Capacitor.getPlatform() === 'android' && App.addListener('resume', sync);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
      if (listener) void listener.then(handle => handle.remove()).catch(() => {});
    };
  }, [deadline]);
  return deadline === undefined ? undefined : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
