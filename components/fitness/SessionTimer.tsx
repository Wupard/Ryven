import { useEffect, useState } from 'react';

export function useCountdown(deadline: number | undefined) {
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === undefined) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) window.clearInterval(interval);
    }, 250);
    return () => window.clearInterval(interval);
  }, [deadline]);
  return deadline === undefined ? undefined : Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function useElapsed(start: number | undefined) {
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    if (start === undefined) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [start]);
  return start === undefined ? 0 : Math.max(0, Math.floor((Date.now() - start) / 1000));
}
