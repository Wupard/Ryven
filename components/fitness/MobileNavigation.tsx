import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import type { symbols } from './icons';
import { NavigationIcon } from './navigationIcons';
import { maxPinned, visiblePins } from './navigationPreferences';
import { DismissibleDialog, DialogClose } from './ui';
import { useAutoHideNavigation } from './useAutoHideNavigation';
import './navigation.css';

export type Destination = readonly [ViewState, keyof typeof symbols, string, string?];

type Props = {
  menuButton: React.RefObject<HTMLButtonElement | null>;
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
  menuButton, autoHide, destinations, pins, syncError, onPinsChange, onRetry, view, open, onNavigate, onOpen, onClose,
}: Props) {
  const { dock, hidden } = useAutoHideNavigation(view, autoHide && !open);
  const sheetId = useId();
  const titleId = useId();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const sheet = useRef<HTMLDialogElement>(null);


  const editButton = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number }>(undefined);
  const suppressDockClick = useRef(false);
  const suppressSheetClick = useRef(false);
  const held = useRef(false);
  const [dragging, setDragging] = useState<Destination>();
  const [dragTarget, setDragTarget] = useState<string>();
  const preview = useRef<HTMLDivElement>(null);
  const position = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  useLayoutEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);

  function movePreview() {
    frame.current = 0;
    if (!preview.current) return;
    const { x, y } = position.current;
    setDragTarget(zoneAt(x, y));
    preview.current.style.translate = x + 'px ' + y + 'px';
  }
  const press = useRef<{ pointer: number; x: number; y: number; timer: number; dragging: boolean }>(undefined);

  function clearPress() {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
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
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    if (!open && dialog?.open) {
      clearPress();
      dialog.close();
      setEditing(false);
      setNotice('');
    }
  }, [open]);

  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog || !open) return;
    let origin: {x:number; y:number; start:number} | undefined;
    let tap: { button: HTMLButtonElement; x: number; y: number } | undefined;
    let distance = 0;
    let motion: Animation | undefined;
    function begin(e: TouchEvent | PointerEvent) {
      if ('pointerType' in e && e.pointerType !== 'mouse') return;
      const point = 'touches' in e ? e.touches[0] : e;
      const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button') : null;
      tap = 'touches' in e && e.touches.length === 1 && button
        ? { button, x: point.clientX, y: point.clientY } : undefined;
      origin = dialog!.scrollTop <= 0 ? {x:point.clientX,y:point.clientY,start:e.timeStamp} : undefined;
      distance = 0;
      suppressSheetClick.current = false;
    }
    function move(e: TouchEvent | PointerEvent) {
      if ('pointerType' in e && e.pointerType !== 'mouse') return;
      if (tap && 'touches' in e && (e.touches.length !== 1 ||
        Math.hypot(e.touches[0].clientX - tap.x, e.touches[0].clientY - tap.y) >= 8)) tap = undefined;
      if (press.current?.dragging) {
        if (e.cancelable) e.preventDefault();
        origin = undefined;
        return;
      }
      if (!origin) return;
      const point = 'touches' in e ? e.touches[0] : e;
      const dy = point.clientY-origin.y;
      if (!distance && (dy < 0 || Math.abs(point.clientX-origin.x)>Math.abs(dy) || dialog!.scrollTop>0)) {
        origin = undefined;
        return;
      }
      // Keep native taps intact until the gesture becomes a downward swipe.
      if (!suppressSheetClick.current && dy < 8) return;
      if (e.cancelable) e.preventDefault();
      clearPress();
      distance = Math.max(0,dy);
      suppressSheetClick.current = true;
      dialog!.style.setProperty('--navigation-drag',distance+'px');
    }
    function end(e: TouchEvent | PointerEvent) {
      if ('pointerType' in e && e.pointerType !== 'mouse') return;
      // After a swipe, WebView can deliver touchend without a compatibility click.
      // Consume only a completed tap and activate the button exactly once.
      const candidate = tap;
      tap = undefined;
      if (candidate && 'changedTouches' in e && e.type === 'touchend' && e.cancelable &&
          !held.current && !suppressSheetClick.current && e.changedTouches.length === 1) {
        const { clientX, clientY } = e.changedTouches[0];
        if (Math.hypot(clientX - candidate.x, clientY - candidate.y) < 8 &&
            candidate.button.contains(document.elementFromPoint(clientX, clientY))) {
          e.preventDefault();
          candidate.button.click();
        }
      }
      if (!origin) return;
      const speed = distance/Math.max(1,e.timeStamp-origin.start);
      origin = undefined;
      if (!distance) return;
      const close = !e.type.endsWith('cancel') && (distance>90 || (distance>32 && speed>.55));
      dialog!.style.removeProperty('--navigation-drag');
      motion?.cancel();
      motion = dialog!.animate([{translate:'0 '+distance+'px'},{translate:close?'0 100%':'none'}],
        { duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:220, easing:'cubic-bezier(.2,0,0,1)',fill:'forwards' });
      motion.onfinish = () => { if (close) onClose(); else motion?.cancel(); };
    }
    const events = {touchstart:begin,touchmove:move,touchend:end,touchcancel:end,
      pointerdown:begin,pointermove:move,pointerup:end,pointercancel:end};
    for (const [key,fn] of Object.entries(events)) dialog.addEventListener(key,fn as EventListener,{passive:false});
    return () => {
      for (const [key,fn] of Object.entries(events)) dialog.removeEventListener(key,fn as EventListener);
      motion?.cancel();
      dialog.style.removeProperty('--navigation-drag');
      window.clearTimeout(press.current?.timer);
    };
  }, [open,onClose]);

  useEffect(() => {
    if (!open) return;
    const mobile = matchMedia('(max-width: 760px)');
    const check = () => { if (!mobile.matches) onClose(); };
    check();
    mobile.addEventListener('change', check);
    return () => mobile.removeEventListener('change', check);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || Capacitor.getPlatform() !== 'android') return;
    const subscription = App.addListener('backButton', onClose);
    return () => { void subscription.then(handle => handle.remove()); };
  }, [open,onClose]);

  function toggle(id: ViewState) {
    if (!pins.includes(id) && pins.length >= maxPinned) {
      setNotice('En fazla 5 kısayol sabitleyebilirsin. Önce birini kaldır.');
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
          position.current = { x, y };
        }, 400);
        press.current = { pointer: pointerId, x, y, timer, dragging: false };
      },
      onPointerMove(event: React.PointerEvent) {
        const current = press.current;
        if (current?.pointer !== event.pointerId) return;
        const { clientX: x, clientY: y } = event;
        if (current.dragging) {
          position.current = { x, y };
          if (!frame.current) frame.current = requestAnimationFrame(movePreview);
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
          else if (zone === 'pins' && pins.includes(id)) {
            const over = document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-pin]')?.dataset.pin;
            const index = pins.findIndex(pin=>pin===over);
            if (index >= 0) {
              const next = pins.filter(pin=>pin!==id);
              next.splice(index,0,id);
              onPinsChange(next);
            }
          }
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

  function swipeHandlers() {
    return {
      onPointerDown(event: React.PointerEvent) {
        if (!event.isPrimary || event.button !== 0) return;
        suppressDockClick.current = false;
        held.current = false;
        swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        // Preserve the original button as the click target during pointer capture.
        if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId);
      },
      onPointerUp(event: React.PointerEvent) {
        const dy = verticalDistance(event);
        suppressDockClick.current = Math.abs(dy) > 8;
        resetSwipe();
        if (dy < -20 && !held.current && menuButton.current) onOpen(menuButton.current);

      },
      onPointerCancel: resetSwipe,
      onLostPointerCapture: resetSwipe,
      onClickCapture(event: React.MouseEvent) {
        if (suppressDockClick.current && event.detail > 0) event.stopPropagation();
        suppressDockClick.current = false;
      },
    };
  }

  const shortcuts = pins.flatMap(id => destinations.filter(([key]) => key === id));
  const remaining = destinations.filter(([id]) => !pins.includes(id));
  const visible = visiblePins(pins,view).flatMap(id=>destinations.filter(([key])=>key===id));

  return <div className="expressive-navigation mobileonly">
    <nav ref={dock} inert={hidden} data-hidden={hidden} className="expressive-dock" aria-label="Ana navigasyon" {...swipeHandlers()}>
      <span className="grip" aria-hidden="true" onClick={() => menuButton.current && onOpen(menuButton.current)} />
      <div className="dockrow">
        {visible.map(item => <button key={item[0]} type="button" className={view === item[0] ? 'active' : ''}
          aria-current={view === item[0] ? 'page' : undefined} {...holdHandlers(item, false)}>
          <span className="dock-indicator"><NavigationIcon id={item[0]} /></span>
          <span className="dock-label">{item[2]}</span>
        </button>)}
      </div>
    </nav>

    <DismissibleDialog ref={sheet} id={sheetId} className="expressive-sheet" aria-labelledby={titleId}
      onClickCapture={e=>{if(suppressSheetClick.current && e.detail) e.stopPropagation();}}
      onDismiss={onClose} onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="sheethead">
        <span className="sheetgrip" />
        <div className="heading">
          <h2 id={titleId}>Diğer bölümler</h2>
          <DialogClose autoFocus onClick={onClose} />
        </div>
      </div>
      {open && <div className="sheetbody">
        <div className="sheet-section-heading">
          <strong>Alt bara sabitlenenler</strong>
          <button ref={editButton} type="button" className="edit" aria-pressed={editing}
            onClick={() => { setEditing(!editing); setNotice(''); }}>{editing ? 'Bitti' : 'Düzenle'}</button>
        </div>
        <div className="pinned" data-drop-zone="pins" data-drag-over={dragTarget === 'pins'}>
          {shortcuts.map(item => <button key={item[0]} type="button" className="pinitem" data-pin={item[0]} {...holdHandlers(item)}
            aria-label={editing ? `${item[2]} sabitlemesini kaldır` : undefined}
            aria-current={view === item[0] ? 'page' : undefined}>
            <NavigationIcon id={item[0]} /><span className="pinlabel">{item[2]}</span>
            {editing && <span className="mini" aria-hidden="true">−</span>}
          </button>)}
          {!shortcuts.length && <div className="empty">Henüz sabitlenen bölüm yok.</div>}
        </div>
        <p className="hint">En iyi kullanım deneyimi için 3 bölüm sabitlemeniz önerilir. En fazla 5 bölüm sabitleyebilirsiniz.</p>
        <p className="hint">{editing ? 'Kısayolu kaldırmak için −, eklemek için + kullan.'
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
      </div>}
      {dragging && <div ref={preview} className="nav-drag-preview" style={{ left: 0, top: 0, translate: position.current.x + 'px ' + position.current.y + 'px' }} aria-hidden="true">
        <NavigationIcon id={dragging[0]} />{dragging[2]}
      </div>}
    </DismissibleDialog>
  </div>;
}
