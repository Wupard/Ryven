import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { LoadingSkeleton } from './LoadingSkeleton';
import './pullToRefresh.css';

const threshold = 72;
const skeletonMs = 1500;
export function PullToRefresh({ view, refresh }: { view: string; refresh: () => Promise<void> }) {
  const anchor = useRef<HTMLDivElement>(null);
  const latest = useRef(refresh);
  latest.current = refresh;
  const busy = useRef(false);
  const [distance, setDistance] = useState(0);
  const [state, setState] = useState<'idle' | 'skeleton' | 'loading' | 'done' | 'error'>('idle');
  useEffect(() => {
    const main = anchor.current?.parentElement;
    if (!main) return;
    let start: { x: number; y: number; target: Element } | undefined;
    let pulled = 0;
    let feedback = false;
    let timeout: number | undefined;
    let alive = true;
    const top = () => window.scrollY <= 1 && main.scrollTop <= 1 && (document.scrollingElement?.scrollTop ?? 0) <= 1;
    const reset = () => { start = undefined; pulled = 0; feedback = false; if (!busy.current) setDistance(0); };
    const begin = (event: TouchEvent) => {
      if (busy.current || event.touches.length !== 1 || !top() || !(event.target instanceof Element)) return;
      if (event.target.closest('input, textarea, select, dialog, [contenteditable], [role="slider"], svg')) return;
      for (let el: Element | null = event.target; el && el !== main; el = el.parentElement) {
        if (el.scrollTop > 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
      }
      window.clearTimeout(timeout);
      setState('idle');
      const t = event.touches[0];
      start = { x: t.clientX, y: t.clientY, target: event.target };
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      if (event.touches.length !== 1 || !top()) { reset(); return; }
      const t = event.touches[0], dy = t.clientY - start.y, dx = Math.abs(t.clientX - start.x);
      if (dy < -8 || dx > Math.max(12, dy)) { reset(); return; }
      if (dy < 10) return;
      if (event.cancelable) event.preventDefault();
      pulled = Math.min(106, dy * .55);
      setDistance(pulled);
      if (pulled >= threshold && !feedback) { feedback = true; navigator.vibrate?.(12); }
    };
    const end = () => {
      if (!start) return;
      const fire = pulled >= threshold;
      reset();
      if (!fire) return;
      busy.current = true;
      setDistance(threshold);
      setState('skeleton');
      // Restore the page after the animation even when the network is slow.
      const animation = new Promise<void>(resolve => {
        timeout = window.setTimeout(() => {
          if (alive) setState('loading');
          resolve();
        }, skeletonMs);
      });
      void Promise.allSettled([latest.current(), animation]).then(([result]) => {
        if (!alive) return;
        busy.current = false;
        setState(result.status === 'fulfilled' ? 'done' : 'error');
        timeout = window.setTimeout(() => { setDistance(0); setState('idle'); }, 850);
      });
    };
    main.addEventListener('touchstart', begin, { passive: true });
    main.addEventListener('touchmove', move, { passive: false });
    main.addEventListener('touchend', end);
    main.addEventListener('touchcancel', reset);
    return () => { alive = false; window.clearTimeout(timeout); busy.current = false; setDistance(0); setState('idle');
      main.removeEventListener('touchstart', begin); main.removeEventListener('touchmove', move);
      main.removeEventListener('touchend', end); main.removeEventListener('touchcancel', reset); };
  }, [view]);
  return <>
    <div ref={anchor} className="ryven-pull-anchor">
      {state !== 'skeleton' && distance > 0 && <div className="ryven-pull-indicator" data-state={state} role="status" aria-live="polite" style={{ transform: `translate(-50%, ${distance - 58}px)`, opacity: Math.min(1, distance / 38) }}>
        <span className="ryven-pull-icon" style={state === 'idle' ? { transform: `rotate(${distance * 4}deg)` } : undefined}><RefreshCw size={23} strokeWidth={2.5}/></span>
        <span>{state === 'loading' ? 'Yenileniyor' : state === 'done' ? 'Güncellendi' : state === 'error' ? 'Tekrar dene' : distance >= threshold ? 'Bırak ve yenile' : 'Yenilemek için çek'}</span>
      </div>}
    </div>
    {state === 'skeleton' && <div className="ryven-refresh-placeholder">
      <LoadingSkeleton screen={view} />
    </div>}
  </>;
}
