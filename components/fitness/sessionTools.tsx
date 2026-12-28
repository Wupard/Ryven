import React, { createContext, useContext, useEffect, useRef } from 'react';
import type { ActiveSession } from './activeWorkout';
import type { SessionSelection } from './sessionMovements';

export const SessionTools = createContext<{
  session?: ActiveSession;
  showRecorded?: (name:string,group:string) => void;
  menu: (id: string) => void;
  apply: (id: string, choices: SessionSelection[], replaceId?: string) => boolean;
}>({ menu: () => {}, apply: () => false });

export function MovementButton({ id, onClick, children, beforeMenu, onHold, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { id: string; onHold?: () => void; beforeMenu?: () => void }) {
  const { menu } = useContext(SessionTools);
  const hold = useRef<{ timer: number; x: number; y: number } | undefined>(undefined);
  const consumed = useRef(false);
  function cancel() { window.clearTimeout(hold.current?.timer); hold.current = undefined; }
  useEffect(() => cancel, [id]);
  return <button {...props} type="button" onClick={event => {
    if (!consumed.current) onClick?.(event);
    consumed.current = false;
  }} onPointerDown={event => {
    cancel(); consumed.current = false;
    if (!event.isPrimary || event.button !== 0) return;
    hold.current = { x: event.clientX, y: event.clientY, timer: window.setTimeout(() => {
      consumed.current = true; beforeMenu?.(); if (onHold) onHold(); else menu(id);
    }, 500) };
  }} onPointerMove={e => {
    if (hold.current && Math.hypot(e.clientX-hold.current.x, e.clientY-hold.current.y) > 9) cancel();
  }} onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
    onContextMenu={e => { e.preventDefault(); cancel(); consumed.current = true; beforeMenu?.(); if (onHold) onHold(); else menu(id); }}>{children}</button>;
}
