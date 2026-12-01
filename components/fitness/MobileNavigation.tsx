import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Folder } from 'lucide-react';

type Props = {
  shortcuts: React.ReactNode;
  destinations: React.ReactNode;
  active: boolean;
  open: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
  onClose: () => void;
};

export function MobileNavigation({ shortcuts, destinations, active, open, onOpen, onClose }: Props) {
  const sheet = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const handledSwipe = useRef(false);
  const backdropPress = useRef(false);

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
    <nav className="bottomnav" aria-label="Mobil navigasyon"
      onPointerDown={event => {
        if (event.pointerType === 'mouse') handledSwipe.current = false;
        else start(event);
      }}
      onPointerCancel={resetDrag}
      onPointerUp={event => {
        if (finish(event) < -32 && more.current) onOpen(more.current);
      }}
      onClickCapture={event => {
        // A compatibility click after a drag must not activate a shortcut.
        if (handledSwipe.current && event.detail > 0) {
          event.stopPropagation();
          handledSwipe.current = false;
        }
      }}>
      {shortcuts}
      <button ref={more} className={open || active ? 'active' : ''} type="button" aria-expanded={open}
        aria-haspopup="dialog" aria-controls="mobile-tools-panel" onClick={event => onOpen(event.currentTarget)}>
        <Folder aria-hidden="true" /><span>Diğer</span>
      </button>
    </nav>
    <dialog ref={sheet} id="mobile-tools-panel" className="mobile-sheet" aria-labelledby="mobile-tools-heading"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onPointerDown={event => { backdropPress.current = event.target === event.currentTarget; }}
      onClick={event => { if (backdropPress.current && event.target === event.currentTarget) onClose(); }}>
      <div className="mobile-sheet-surface">
        <button className="mobile-sheet-handle" type="button" aria-label="Menüyü kapat" autoFocus
          onPointerDown={event => start(event, true)} onPointerMove={drag} onPointerCancel={resetDrag}
          onPointerUp={event => { if (finish(event) > 50) onClose(); }}
          onLostPointerCapture={resetDrag}
          onClick={event => {
            if (!handledSwipe.current || event.detail === 0) onClose();
            handledSwipe.current = false;
          }}><span aria-hidden="true" /></button>
        <h2 id="mobile-tools-heading">Diğer Araçlar</h2>
        <nav className="nav mobile-sheet-links" aria-labelledby="mobile-tools-heading">{destinations}</nav>
      </div>
    </dialog>
  </div>;
}
