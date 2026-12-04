import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ViewState } from '../../types';
import type { symbols } from './icons';
import { NavigationIcon } from './navigationIcons';
import { maxPinned } from './navigationPreferences';
import { DialogClose } from './ui';
import './navigation.css';

export type Destination = readonly [ViewState, keyof typeof symbols, string, string?];

type Props = {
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
  destinations, pins, syncError, onPinsChange, onRetry, view, open, onNavigate, onOpen, onClose,
}: Props) {
  const sheetId = useId();
  const titleId = useId();
  const contextTitleId = useId();
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState<Destination>();
  const [notice, setNotice] = useState('');
  const sheet = useRef<HTMLDialogElement>(null);
  const context = useRef<HTMLDialogElement>(null);
  const grip = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number }>(undefined);
  const suppressClick = useRef(false);
  const held = useRef(false);
  const backdrop = useRef(false);
  const [dragging,setDragging]=useState<ViewState>();
  const [dragTarget,setDragTarget]=useState<'pins'|'list'>();
  const [dragPosition,setDragPosition]=useState({x:0,y:0});
  const drag=useRef<{item:Destination;pointer:number;active:boolean;x:number;y:number;timer:number}|undefined>(undefined);
  function clearDrag(){if(drag.current)window.clearTimeout(drag.current.timer);drag.current=undefined;setDragging(undefined);setDragTarget(undefined);}
  function zoneAt(x:number,y:number){const element=document.elementFromPoint(x,y);return element?.closest('[data-drop-zone="pins"]')?'pins':element?.closest('[data-drop-zone="list"]')?'list':undefined;}
  const press = useRef<{ timer: number; x: number; y: number }>(undefined);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = undefined;
  }

  useEffect(() => cancelPress, []);
  useLayoutEffect(() => {
    const dialog = sheet.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) {
      context.current?.close();
      dialog.close();
      setAction(undefined);
      setEditing(false);
      setNotice('');
    }
  }, [open]);

  useLayoutEffect(() => {
    if (action && !context.current?.open) context.current?.showModal();
    if (!action && context.current?.open) context.current.close();
  }, [action]);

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
    (open ? editButton.current : grip.current)?.focus();
  }

  function showAction(item: Destination) {
    held.current = true;
    setNotice('');
    setAction(item);
  }

  function holdHandlers(item: Destination) {
    return {
      onPointerDown(event: React.PointerEvent) {
        if (!event.isPrimary || event.button !== 0) return;
        if(open && (editing || pins.includes(item[0]))){clearDrag();held.current=false;const pointer=event.pointerId,x=event.clientX,y=event.clientY;const node=event.currentTarget;drag.current={item,pointer,x,y,active:false,timer:window.setTimeout(()=>{if(!drag.current)return;drag.current.active=true;held.current=true;setDragging(item[0]);setDragPosition({x,y});try{node.setPointerCapture(pointer);}catch{}},400)};return;}
        cancelPress();
        held.current = false;
        press.current = { x: event.clientX, y: event.clientY, timer: window.setTimeout(() => {
          cancelPress();
          showAction(item);
        }, 550) };
      },
      onPointerMove(event: React.PointerEvent) {
        if(drag.current?.pointer===event.pointerId){if(drag.current.active){setDragPosition({x:event.clientX,y:event.clientY});setDragTarget(zoneAt(event.clientX,event.clientY));}else if(Math.abs(event.clientX-drag.current.x)+Math.abs(event.clientY-drag.current.y)>12)clearDrag();return;}
        if (press.current && Math.abs(event.clientX - press.current.x) + Math.abs(event.clientY - press.current.y) > 12) {
          cancelPress();
        }
      },
      onPointerUp(event:React.PointerEvent){const current=drag.current;if(current?.pointer===event.pointerId){if(current.active){const zone=zoneAt(event.clientX,event.clientY);if((zone==='pins'&&!pins.includes(item[0]))||(zone==='list'&&pins.includes(item[0])))toggle(item[0]);else if(!zone)setNotice('Kısayolu sabitlenenler veya diğer bölümler alanına bırak.');held.current=true;}clearDrag();}cancelPress();},
      onPointerLeave(){cancelPress();if(drag.current&&!drag.current.active)clearDrag();},
      onPointerCancel(){cancelPress();clearDrag();},
      onContextMenu(event: React.MouseEvent) {
        event.preventDefault();
        cancelPress();
        if(!open || !editing)showAction(item);
      },
      onClick(event: React.MouseEvent) {
        if (held.current && event.detail > 0) { held.current = false; return; }
        if (editing) toggle(item[0]);
        else onNavigate(item[0]);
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
        if (direction === 'up' && dy < -20 && !held.current && grip.current) onOpen(grip.current);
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
  // Preserve the selected shortcuts while opening and closing the sheet.

  return <div className="expressive-navigation mobileonly">
    <nav className="expressive-dock" aria-label="Ana navigasyon" {...swipeHandlers('up')}>
      <button ref={grip} className="grip" type="button" aria-expanded={open}
        aria-label="Diğer bölümler" aria-haspopup="dialog" aria-controls={sheetId}
        onClick={event => onOpen(event.currentTarget)}><span /></button>
      <div className="dockrow">
        {shortcuts.map(item => <button key={item[0]} type="button" className={view === item[0] ? 'active' : ''}
          aria-current={view === item[0] ? 'page' : undefined} aria-label={item[2]}
          {...holdHandlers(item)}><NavigationIcon id={item[0]} /></button>)}
        {otherActive && <button type="button" className="active dock-other" aria-label="Diğer bölümler, mevcut bölüm"
          aria-current="page" aria-haspopup="dialog" aria-controls={sheetId} aria-expanded={open}
          onClick={event => onOpen(event.currentTarget)}>
          <NavigationIcon id="other" />
        </button>}
      </div>
    </nav>

    <dialog ref={sheet} id={sheetId} className="expressive-sheet" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onPointerDown={event => { backdrop.current = event.target === event.currentTarget; }}
      onClick={event => { if (backdrop.current && event.target === event.currentTarget) onClose(); }}>
      <div className="sheethead" {...swipeHandlers('down')}>
        <span className="sheetgrip" />
        <div className="heading">
          <h2 id={titleId}>Diğer bölümler</h2>
          <DialogClose autoFocus onClick={onClose} />
        </div>
      </div>
      <div className="sheetbody">
        <div className="sectionhead">
          <strong>Alt bara sabitlenenler</strong>
          <button ref={editButton} type="button" className="edit" aria-pressed={editing}
            onClick={() => { setEditing(!editing); setNotice(''); }}>{editing ? 'Bitti' : 'Düzenle'}</button>
        </div>
        <div className="pinned" data-drop-zone="pins" data-drag-over={dragTarget==='pins'}>
          {shortcuts.map(item => <button key={item[0]} type="button" className="pinitem" {...holdHandlers(item)}
            aria-label={editing ? `${item[2]} sabitlemesini kaldır` : undefined}
            aria-current={view === item[0] ? 'page' : undefined}>
            <NavigationIcon id={item[0]} /><span className="pinlabel">{item[2]}</span>
            {editing && <span className="mini" aria-hidden="true">−</span>}
          </button>)}
          {!shortcuts.length && <div className="empty">Henüz sabitlenen bölüm yok.</div>}
        </div>
        <p className="hint">{editing ? 'Kısayolu kaldırmak için −, eklemek için + kullan. En fazla 3 bölüm.'
          : 'Düzenle’ye dokun, bir bölüme basılı tut ve yukarı sürükle. Kaldırmak için aşağıya bırak.'}</p>
        {notice && <p className="hint" role="status">{notice}</p>}
        {syncError && <p className="hint" role="status">Kısayollar bu cihazda saklandı. <button className="edit"
          type="button" onClick={onRetry}>Senkronizasyonu tekrar dene</button></p>}
        <div className="sectionhead"><strong>Tüm diğer bölümler</strong><small>{remaining.length} bölüm</small></div>
        <div className="list" data-drop-zone="list" data-drag-over={dragTarget==='list'}>
          {remaining.map(item => <button key={item[0]} type="button" className="item" data-editing={editing} {...holdHandlers(item)}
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
      {dragging && <div className="nav-drag-preview" style={{left:dragPosition.x,top:dragPosition.y}} aria-hidden="true"><NavigationIcon id={dragging}/>{destinations.find(item=>item[0]===dragging)?.[2]}</div>}
    </dialog>

    <dialog ref={context} className="expressive-sheet context" aria-labelledby={contextTitleId}
      onCancel={event => { event.preventDefault(); setAction(undefined); }}>
      <h2 id={contextTitleId}>{action?.[2]}</h2>
      <button type="button" onClick={() => {
        context.current?.close();
        if (action) toggle(action[0]);
        setAction(undefined);
      }}>{action && pins.includes(action[0]) ? 'Sabitlemeyi kaldır' : 'Alt bara sabitle'}</button>
      <button type="button" onClick={() => setAction(undefined)}>Vazgeç</button>
    </dialog>
  </div>;
}
