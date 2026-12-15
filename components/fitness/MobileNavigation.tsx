import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import type { symbols } from './icons';
import { NavigationIcon } from './navigationIcons';
import { maxPinned } from './navigationPreferences';
import { DismissibleDialog, DialogClose } from './ui';
import { useAutoHideNavigation } from './useAutoHideNavigation';
import './navigation.css';

export type Destination = readonly [ViewState, keyof typeof symbols, string, string?];

type Props = {
  autoHide: boolean;
  destinations: readonly Destination[];
  pins: readonly ViewState[];
  syncError: boolean;
  onPinsChange: (pins: ViewState[]) => void;
  onRetry: () => void;
  view: ViewState;
  open: boolean;
  onNavigate: (view: ViewState) => void;
  onOpen: (trigger: HTMLButtonElement) => void;
  onClose: () => void;
};

export function MobileNavigation({
  autoHide, destinations, pins, syncError, onPinsChange, onRetry, view, open, onNavigate, onOpen, onClose,
}: Props) {
  const { dock, hidden } = useAutoHideNavigation(view, autoHide && !open && view !== 'workout');
  const sheetId = useId();
  const titleId = useId();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const sheet = useRef<HTMLDialogElement>(null);
  const sheetBody = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number }>(undefined);
  const suppressClick = useRef(false);
  const held = useRef(false);
  const [dragging, setDragging] = useState<Destination>();
  const [dragTarget, setDragTarget] = useState<string>();
  const [dragPosition, setDragPosition] = useState({ x: 0, y: 0 });
  const press = useRef<{ pointer: number; x: number; y: number; timer: number; dragging: boolean }>(undefined);

  function clearPress() {
    window.clearTimeout(press.current?.timer);
    press.current = undefined;
    setDragging(undefined);
    setDragTarget(undefined);
  }

  function zoneAt(x: number, y: number) {
    return document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-zone]')?.dataset.dropZone;
  }

  useLayoutEffect(() => {
    const dialog = sheet.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) {
      clearPress();
      dialog.close();
      setEditing(false);
      setNotice('');
    }
  }, [open]);

  useEffect(() => {
    const body = sheetBody.current;
    // Allow native scrolling until a long press starts a drag.
    function preventDragScroll(event: TouchEvent) {
      if (press.current?.dragging && event.cancelable) event.preventDefault();
    }
    body?.addEventListener('touchmove', preventDragScroll, { passive: false });
    return () => {
      body?.removeEventListener('touchmove', preventDragScroll);
      window.clearTimeout(press.current?.timer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const mobile = matchMedia('(max-width: 760px)');
    const check = () => { if (!mobile.matches) onClose(); };
    check();
    mobile.addEventListener('change', check);
    return () => mobile.removeEventListener('change', check);
  }, [open, onClose]);

  function toggle(id: ViewState) {
    if (!pins.includes(id) && pins.length >= maxPinned) {
      setNotice('En fazla 3 kısayol sabitleyebilirsin. Önce birini kaldır.');
      editButton.current?.focus();
      return;
    }
    onPinsChange(pins.includes(id) ? pins.filter(pin => pin !== id) : [...pins, id]);
    setNotice('');
    (open ? editButton.current : menuButton.current)?.focus();
  }

  function holdHandlers(item: Destination, canDrag = true) {
    const id = item[0];
    return {
      onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0) return;
        clearPress();
        held.current = false;
        const { pointerId, clientX: x, clientY: y, currentTarget: button } = event;
        const timer = window.setTimeout(() => {
          const current = press.current;
          if (current?.pointer !== pointerId) return;
          held.current = true;
          if (!canDrag) return;
          current.dragging = true;
          button.setPointerCapture(pointerId);
          setNotice('');
          setDragging(item);
          setDragPosition({ x, y });
        }, 400);
        press.current = { pointer: pointerId, x, y, timer, dragging: false };
      },
      onPointerMove(event: React.PointerEvent) {
        const current = press.current;
        if (current?.pointer !== event.pointerId) return;
        const { clientX: x, clientY: y } = event;
        if (current.dragging) {
          setDragPosition({ x, y });
          setDragTarget(zoneAt(x, y));
        } else if (Math.hypot(x - current.x, y - current.y) > 10) {
          clearPress();
        }
      },
      onPointerUp(event: React.PointerEvent) {
        const current = press.current;
        if (current?.pointer !== event.pointerId) return;
        if (current.dragging) {
          const zone = zoneAt(event.clientX, event.clientY);
          const target = pins.includes(id) ? 'list' : 'pins';
          if (zone === target) toggle(id);
        }
        clearPress();
      },
      onPointerLeave() {
        if (!press.current?.dragging) clearPress();
      },
      onPointerCancel: clearPress,
      onLostPointerCapture: clearPress,
      onContextMenu(event: React.MouseEvent) {
        event.preventDefault();
      },
      onClick(event: React.MouseEvent) {
        if (held.current && event.detail > 0) {
          held.current = false;
          return;
        }
        if (canDrag && editing) toggle(id);
        else onNavigate(id);
      },
    };
  }

  function resetSwipe() {
    swipe.current = undefined;
    sheet.current?.style.removeProperty('--navigation-drag');
  }

  function verticalDistance(event: React.PointerEvent) {
    const from = swipe.current;
    if (!from || from.id !== event.pointerId) return 0;
    const dy = event.clientY - from.y;
    return Math.abs(dy) > Math.abs(event.clientX - from.x) ? dy : 0;
  }

  function swipeHandlers(direction: 'up' | 'down') {
    return {
      onPointerDown(event: React.PointerEvent) {
        if (!event.isPrimary || event.button !== 0 || (direction === 'down' && (event.target as Element).closest('button'))) return;
        suppressClick.current = false;
        held.current = false;
        swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        // Preserve the original button as the click target during pointer capture.
        if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId);
      },
      onPointerMove(event: React.PointerEvent) {
        if (direction === 'down') sheet.current?.style.setProperty('--navigation-drag', `${Math.max(0, verticalDistance(event))}px`);
      },
      onPointerUp(event: React.PointerEvent) {
        const dy = verticalDistance(event);
        suppressClick.current = Math.abs(dy) > 8;
        resetSwipe();
        if (direction === 'up' && dy < -20 && !held.current && menuButton.current) onOpen(menuButton.current);
        if (direction === 'down' && dy > 30) onClose();
      },
      onPointerCancel: resetSwipe,
      onLostPointerCapture: resetSwipe,
      onClickCapture(event: React.MouseEvent) {
        if (suppressClick.current && event.detail > 0) event.stopPropagation();
        suppressClick.current = false;
      },
    };
  }

  const shortcuts = pins.flatMap(id => destinations.filter(([key]) => key === id));
  const remaining = destinations.filter(([id]) => !pins.includes(id));
  const otherActive = !pins.includes(view);

  return <div className="expressive-navigation mobileonly">
    <nav ref={dock} inert={hidden} data-hidden={hidden} className="expressive-dock" aria-label="Ana navigasyon" {...swipeHandlers('up')}>
      <span className="grip" aria-hidden="true" onClick={() => menuButton.current && onOpen(menuButton.current)} />
      <div className="dockrow">
        {shortcuts.map(item => <button key={item[0]} type="button" className={view === item[0] ? 'active' : ''}
          aria-current={view === item[0] ? 'page' : undefined} {...holdHandlers(item, false)}>
          <span className="dock-indicator"><NavigationIcon id={item[0]} /></span>
          <span className="dock-label">{item[2]}</span>
        </button>)}
        <button ref={menuButton} type="button" className={otherActive ? 'active dock-other' : 'dock-other'}
          aria-label="Diğer bölümler" aria-current={otherActive ? 'page' : undefined}
          aria-haspopup="dialog" aria-controls={sheetId} aria-expanded={open}
          onClick={event => onOpen(event.currentTarget)}>
          <span className="dock-indicator"><NavigationIcon id="other" /></span>
          <span className="dock-label">Diğer</span>
        </button>
      </div>
    </nav>

    <DismissibleDialog ref={sheet} id={sheetId} className="expressive-sheet" aria-labelledby={titleId}
      onDismiss={onClose} onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="sheethead" {...swipeHandlers('down')}>
        <span className="sheetgrip" />
        <div className="heading">
          <h2 id={titleId}>Diğer bölümler</h2>
          <DialogClose autoFocus onClick={onClose} />
        </div>
      </div>
      <div className="sheetbody" ref={sheetBody}>
        <div className="sheet-section-heading">
          <strong>Alt bara sabitlenenler</strong>
          <button ref={editButton} type="button" className="edit" aria-pressed={editing}
            onClick={() => { setEditing(!editing); setNotice(''); }}>{editing ? 'Bitti' : 'Düzenle'}</button>
        </div>
        <div className="pinned" data-drop-zone="pins" data-drag-over={dragTarget === 'pins'}>
          {shortcuts.map(item => <button key={item[0]} type="button" className="pinitem" {...holdHandlers(item)}
            aria-label={editing ? `${item[2]} sabitlemesini kaldır` : undefined}
            aria-current={view === item[0] ? 'page' : undefined}>
            <NavigationIcon id={item[0]} /><span className="pinlabel">{item[2]}</span>
            {editing && <span className="mini" aria-hidden="true">−</span>}
          </button>)}
          {!shortcuts.length && <div className="empty">Henüz sabitlenen bölüm yok.</div>}
        </div>
        <p className="hint">{editing ? 'Kısayolu kaldırmak için −, eklemek için + kullan. En fazla 3 bölüm.'
          : 'Sabitlemek için bir bölüme basılı tutup yukarı sürükle. Kaldırmak için aşağıya bırak.'}</p>
        {notice && <p className="hint" role="status">{notice}</p>}
        {syncError && <p className="hint" role="status">Kısayollar bu cihazda saklandı. <button className="edit"
          type="button" onClick={onRetry}>Senkronizasyonu tekrar dene</button></p>}
        <div className="sheet-section-heading"><strong>Bölümler</strong></div>
        <div className="list" data-drop-zone="list" data-drag-over={dragTarget === 'list'}>
          {remaining.map(item => <button key={item[0]} type="button" className="item" {...holdHandlers(item)}
            aria-label={editing ? `${item[2]} bölümünü alt bara sabitle` : undefined}
            aria-current={view === item[0] ? 'page' : undefined}>
            <span className="itemicon"><NavigationIcon id={item[0]} /></span>
            <span className="itemtext"><strong>{item[2]}</strong><small>{item[3]}</small></span>
            <svg className="end" viewBox="0 0 24 24" aria-hidden="true">
              <path d={editing ? 'M12 5v14M5 12h14' : 'm9 6 6 6-6 6'} />
            </svg>
          </button>)}
        </div>
      </div>
      {dragging && <div className="nav-drag-preview" style={{ left: dragPosition.x, top: dragPosition.y }} aria-hidden="true">
        <NavigationIcon id={dragging[0]} />{dragging[2]}
      </div>}
    </DismissibleDialog>
  </div>;
}
