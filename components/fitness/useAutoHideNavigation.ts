import { useLayoutEffect, useRef, useState } from 'react';

export function scrollTracker(start = 0) {
  let previous = start,
    distance = 0,
    hidden = false;
  return (position: number, max: number, enabled = true, nested = false) => {
    if (nested) return hidden;
    const top = Math.max(0, Math.min(max, position));
    const delta = top - previous;
    previous = top;
    if (!enabled || top <= 1) {
      distance = 0;
      return (hidden = false);
    }
    distance = distance * delta < 0 ? delta : distance + delta;
    if (distance >= 24 || distance <= -16) {
      hidden = distance > 0;
      distance = 0;
    }
    return hidden;
  };
}

export function useAutoHideNavigation(view: string, enabled: boolean) {
  const dock = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  useLayoutEffect(() => {
    setHidden(false);
    const main = document.querySelector<HTMLElement>('.wfit-design > main.main');
    const root = document.scrollingElement;
    if (!enabled || !main || !root) return;
    // The document and the workspace can exchange scrolling as the layout changes.
    let container = main.scrollHeight > main.clientHeight && /auto|scroll/.test(getComputedStyle(main).overflowY)
      ? main : root;
    let track = scrollTracker(container.scrollTop);
    // Route changes, restored scroll positions and scrollIntoView are not user swipes.
    let userScrolling = false;
    const arm = () => { userScrolling = true; };
    let frame = 0,
      last = false;
    const sync = (reset = false) => {
      const focus = document.activeElement;
      const locked =
        reset || !userScrolling ||
        !!document.querySelector('dialog[open]') ||
        (dock.current?.contains(focus) && focus?.matches(':focus-visible'));
      const next = track(container.scrollTop, container.scrollHeight - container.clientHeight, !locked);
      if (next !== last) setHidden((last = next));
    };
    const scroll = (event: Event) => {
      const source = event.target === document || event.target === window ? root : event.target;
      if (source !== main && source !== root) return;
      if (source !== container) {
        container = source === main ? main : root;
        track = scrollTracker();
      }
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          sync();
        });
    };
    const reset = () => sync(true);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') reset();
      else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) arm();
    };
    const observer = new ResizeObserver(() => {
      if (container.scrollHeight <= container.clientHeight) reset();
    });
    observer.observe(main);
    observer.observe(document.body);
    window.addEventListener('touchmove', arm, { passive: true, capture: true });
    window.addEventListener('wheel', arm, { passive: true, capture: true });
    window.addEventListener('scroll', scroll, { passive: true, capture: true });
    window.addEventListener('keydown', key, true);
    window.addEventListener('focusin', reset);
    window.addEventListener('resize', reset);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('touchmove', arm, true);
      window.removeEventListener('wheel', arm, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('focusin', reset);
      window.removeEventListener('resize', reset);
    };
  }, [view, enabled]);
  return { dock, hidden: enabled && hidden };
}
