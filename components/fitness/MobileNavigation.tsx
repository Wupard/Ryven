import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import type { symbols } from './icons';
import { Icon } from './ui';

export type Destination = readonly [ViewState, keyof typeof symbols, string];

type Props = {
  accountId: string;
  defaults: readonly Destination[];
  destinations: readonly Destination[];
  view: ViewState;
  open: boolean;
  onNavigate: (view: ViewState) => void;
  onOpen: (trigger: HTMLButtonElement) => void;
  onClose: () => void;
};

const maxPinned = 5;

export function MobileNavigation({ accountId, defaults, destinations, view, open, onNavigate, onOpen, onClose }: Props) {
  const storageKey = `ryven:mobile-tabs:${accountId}`;
  const defaultTabs = defaults.map(([id]) => id);
  const [pinned, setPinned] = useState<ViewState[] | null>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      if (Array.isArray(saved)) {
        return [...new Set(saved.filter((id): id is ViewState => destinations.some(([key]) => key === id)))].slice(0, maxPinned);
      }
    } catch { /* Use defaults when storage is unavailable. */ }
    return null;
  });
  const pinnedTabs = pinned ?? defaultTabs;
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState<ViewState>();
  const [notice, setNotice] = useState('');
  const sheet = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const handledSwipe = useRef(false);
  const backdropPress = useRef(false);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const longPressed = useRef(false);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }

  useEffect(() => cancelPress, []);
  useEffect(() => {
    try {
      if (pinned !== null) localStorage.setItem(storageKey, JSON.stringify(pinned));
    } catch { /* Changes still work for the current session. */ }
  }, [pinned, storageKey]);

  function close() {
    setAction(undefined);
    setEditing(false);
    setNotice('');
    onClose();
  }

  function togglePin(id: ViewState) {
    const remove = pinnedTabs.includes(id);
    if (!remove && pinnedTabs.length >= maxPinned) {
      setNotice('Alt çubuk dolu. Sabitlenen bir sekmeyi kaldır.');
      return;
    }
    setPinned(remove ? pinnedTabs.filter(tab => tab !== id) : [...pinnedTabs, id]);
    setAction(undefined);
    setNotice('');
    if (!open) more.current?.focus({ preventScroll: true });
  }

  function movePress(event: React.PointerEvent) {
    if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 9) cancelPress();
  }

  function tab([id, icon, label]: Destination, inSheet = false) {
    return <button type="button" className={view === id ? 'active' : ''}
      aria-current={view === id ? 'page' : undefined} aria-label={label}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        cancelPress();
        longPressed.current = false;
        const { clientX: x, clientY: y } = event;
        press.current = { x, y, timer: window.setTimeout(() => {
          longPressed.current = true;
          setNotice('');
          setAction(id);
          press.current = null;
        }, 500) };
      }}
      onContextMenu={event => {
        event.preventDefault();
        cancelPress();
        longPressed.current = true;
        setNotice('');
        setAction(id);
      }}
      onClick={event => {
        if (longPressed.current && event.detail > 0) return;
        if (inSheet && editing) {
          togglePin(id);
          return;
        }
        setAction(undefined);
        setEditing(false);
        setNotice('');
        onNavigate(id);
      }}><Icon name={icon} />{inSheet && <span>{label}</span>}</button>;
  }

  const shortcuts = pinnedTabs.flatMap(id => destinations.filter(([key]) => key === id));
  const remaining = destinations.filter(([id]) => !pinnedTabs.includes(id));

  useLayoutEffect(() => {
    const dialog = sheet.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    const closeOnDesktop = () => { if (!mobile.matches) onClose(); };
    if (!open) return;
    closeOnDesktop();
    mobile.addEventListener('change', closeOnDesktop);
    return () => mobile.removeEventListener('change', closeOnDesktop);
  }, [open, onClose]);

  function start(event: React.PointerEvent, capture = false) {
    if (!event.isPrimary || event.button !== 0) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    handledSwipe.current = false;
    longPressed.current = false;
    if (capture) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function distance(event: React.PointerEvent) {
    const origin = swipe.current;
    if (!origin || origin.id !== event.pointerId) return 0;
    const vertical = event.clientY - origin.y;
    return Math.abs(vertical) > Math.abs(event.clientX - origin.x) ? vertical : 0;
  }

  function drag(event: React.PointerEvent) {
    if (swipe.current?.id !== event.pointerId) return;
    const dragY = Math.max(0, distance(event));
    sheet.current?.toggleAttribute('data-dragging', dragY > 4);
    sheet.current?.style.setProperty('--sheet-drag', `${dragY}px`);
  }

  function resetDrag() {
    swipe.current = null;
    sheet.current?.removeAttribute('data-dragging');
    sheet.current?.style.removeProperty('--sheet-drag');
  }

  function finish(event: React.PointerEvent) {
    const origin = swipe.current;
    if (!origin || origin.id !== event.pointerId) return 0;
    const vertical = distance(event);
    handledSwipe.current = Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 8;
    resetDrag();
    return vertical;
  }

  return <div className="mobileonly">
    {!open && action && <div className="mobile-pin-popover" role="group" aria-label="Sekme seçenekleri">
      <button type="button" className="secondary" onClick={() => togglePin(action)}>Sabitlemeyi kaldır</button>
      <button type="button" className="secondary" onClick={() => setAction(undefined)}>Vazgeç</button>
    </div>}
    <nav className="bottomnav" aria-label="Mobil navigasyon" data-empty={!shortcuts.length}
      style={{ '--tab-count': Math.max(1, shortcuts.length) } as React.CSSProperties}
      onPointerDown={event => {
        start(event);
      }}
      onPointerMove={movePress}
      onPointerLeave={cancelPress}
      onPointerCancel={() => { cancelPress(); resetDrag(); }}
      onPointerUp={event => {
        cancelPress();
        if (finish(event) < -32 && more.current && !longPressed.current) {
          setAction(undefined);
          onOpen(more.current);
        }
      }}
      onKeyDown={event => { if (event.key === 'Escape') setAction(undefined); }}
      onClickCapture={event => {
        if (handledSwipe.current && event.detail > 0) {
          event.stopPropagation();
          handledSwipe.current = false;
        }
      }}>
      <button ref={more} className="bottomnav-handle" type="button" aria-expanded={open}
        aria-label="Diğer sekmeleri aç" aria-haspopup="dialog" aria-controls="mobile-tools-panel"
        onPointerDown={event => {
          if (event.isPrimary && event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onClick={event => { setAction(undefined); onOpen(event.currentTarget); }}><span aria-hidden="true" /></button>
      {shortcuts.map(item => <div className="bottomnav-tab" key={item[0]}>{tab(item)}</div>)}
    </nav>
    <dialog ref={sheet} id="mobile-tools-panel" className="mobile-sheet" aria-labelledby="mobile-tools-heading"
      onCancel={event => { event.preventDefault(); close(); }}
      onPointerMove={movePress} onPointerLeave={cancelPress} onPointerCancel={cancelPress} onPointerUp={cancelPress}
      onPointerDown={event => { backdropPress.current = event.target === event.currentTarget; }}
      onClick={event => { if (backdropPress.current && event.target === event.currentTarget) close(); }}>
      <div className="mobile-sheet-surface">
        <button className="mobile-sheet-handle" type="button" aria-label="Menüyü kapat" autoFocus
          onPointerDown={event => start(event, true)} onPointerMove={drag} onPointerCancel={resetDrag}
          onPointerUp={event => { if (finish(event) > 50) close(); }}
          onLostPointerCapture={resetDrag}
          onClick={event => {
            if (!handledSwipe.current || event.detail === 0) close();
            handledSwipe.current = false;
          }}><span aria-hidden="true" /></button>
        <div className="mobile-sheet-heading">
          <h2 id="mobile-tools-heading">Diğer</h2>
          <button type="button" className="secondary" aria-pressed={editing}
            onClick={() => { setEditing(!editing); setAction(undefined); setNotice(''); }}>
            {editing ? 'Bitti' : 'Düzenle'}
          </button>
        </div>
        {notice && <p className="mobile-pin-notice" role="status">{notice}</p>}
        <nav className="nav mobile-sheet-links" aria-labelledby="mobile-tools-heading">
          {editing && <>
            <h3>Sabitlenenler · {pinnedTabs.length}/{maxPinned}</h3>
            {shortcuts.map(item => <div key={item[0]} className="mobile-sheet-tab">
              {tab(item, true)}
              <button type="button" className="secondary" aria-label={`${item[2]} sabitlemesini kaldır`}
                onClick={() => togglePin(item[0])}>Kaldır</button>
            </div>)}
            <h3>Diğer sekmeler</h3>
          </>}
          {(editing ? remaining : destinations).map(item => <div key={item[0]} className="mobile-sheet-tab">
            {tab(item, true)}
            {(editing || action === item[0]) && <button type="button" className="secondary"
              aria-label={`${item[2]} sekmesini sabitle`} onClick={() => togglePin(item[0])}>Sabitle</button>}
          </div>)}
        </nav>
      </div>
    </dialog>
  </div>;
}
