import React, { ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { symbols } from './icons';

export function Icon({ name, size = 24 }: { name: keyof typeof symbols; size?: number }) {
  const path = symbols[name].replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
  return <svg className="material-symbol" width={size} height={size} viewBox="0 -960 960 960" fill="currentColor"
    aria-hidden="true" dangerouslySetInnerHTML={{ __html: path }} />;
}

export function Title({ icon, children }: { icon: keyof typeof symbols; children: ReactNode }) {
  return <div className="card-title"><Icon name={icon} /><span>{children}</span></div>;
}

export function Tabs({ labels, selected, onSelect, disabled }: { labels: string[]; selected: number; onSelect: (index: number) => void; disabled?: boolean }) {
  return <div className="tabs">{labels.map((label, index) => (
    <button key={label} className={index === selected ? 'active' : ''} aria-pressed={index === selected}
      disabled={disabled} onClick={() => onSelect(index)}>{label}</button>
  ))}</div>;
}

export function Meter({ percent, color }: { percent: number; color?: string }) {
  return <div className="bar"><i style={{ transform: `scaleX(${Math.max(0, Math.min(percent, 100)) / 100})`, background: color }} /></div>;
}

export function Check({ done }: { done: boolean }) {
  return <span className="checkcircle" data-checked={done}><Icon name="check" size={16} /></span>;
}

export function Feedback({ message, className = '', role = 'alert' }: {
  message: string; className?: string; role?: 'alert' | 'status';
}) {
  const [lastMessage, setLastMessage] = useState(message);
  if (message && message !== lastMessage) setLastMessage(message);
  return <p className={`inline-feedback ${className}`} role={role} hidden={!message} inert={!message}>
    {message || lastMessage}
  </p>;
}

type DismissibleDialogProps = Omit<React.ComponentPropsWithRef<'dialog'>, 'onPointerDown' | 'onPointerCancel' | 'onClick'> & {
  onDismiss?: () => void;
};

export function DismissibleDialog({ onDismiss, ...props }: DismissibleDialogProps) {
  const backdropPress = useRef<{ x: number; y: number } | null>(null);

  function isBackdrop(event: React.MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false;
    const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  }

  return <dialog {...props} onPointerDown={event => {
    backdropPress.current = event.isPrimary && event.button === 0 && isBackdrop(event)
      ? { x: event.clientX, y: event.clientY } : null;
  }} onPointerCancel={() => { backdropPress.current = null; }} onClick={event => {
    const start = backdropPress.current;
    backdropPress.current = null;
    if (!start || !isBackdrop(event) || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return;
    if (onDismiss) onDismiss();
    else event.currentTarget.close();
  }} />;
}

export function DialogClose({ onClick, autoFocus }: { onClick: () => void; autoFocus?: boolean }) {
  return <button type="button" className="ryven-dialog-close" aria-label="Kapat" onClick={onClick} autoFocus={autoFocus}>
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  </button>;
}

export function FormDialog({ title, children, open, onClose, onSave, onChange, saving, submitDisabled, submitLabel = 'Kaydet', className = '', actions }: {
  title: string; children: ReactNode; open: boolean; onClose: () => void; onSave: (data: FormData) => Promise<boolean>; saving: boolean; submitDisabled?: boolean; submitLabel?: string;
  onChange?: React.FormEventHandler<HTMLFormElement>; className?: string;
  actions?: (close: () => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const session = useRef(0);
  const submitting = useRef(false);
  const titleId = useId();

  useLayoutEffect(() => {
    if (open && !dialog.current?.open) {
      session.current++;
      submitting.current = false;
      form.current?.reset();
      dialog.current?.showModal();
    }
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  const submit = <button type="submit" className="primary" disabled={saving || submitDisabled}>{saving ? 'Kaydediliyor…' : submitLabel}</button>;

  return <DismissibleDialog onDismiss={close} ref={dialog} className={className ? `dialog ${className}` : 'dialog'} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="row between"><h2 id={titleId}>{title}</h2><DialogClose onClick={close} /></div>
    <form ref={form} onChange={onChange} onSubmit={async event => {
      event.preventDefault();
      if (saving || submitDisabled || submitting.current) return;
      const submittedSession = session.current;
      submitting.current = true;
      try {
        const saved = await onSave(new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter));
        if (saved && session.current === submittedSession && dialog.current?.open) close();
      } finally {
        if (session.current === submittedSession) submitting.current = false;
      }
    }}>
      {children}
      {actions ? <div className="dialog-actions">{submit}{actions(close)}</div> : submit}
    </form>
  </DismissibleDialog>;
}

export function Field({ label, name, value, text, optional, max, step = 1 }: {
  label: string; name: string; value?: string | number; text?: boolean; optional?: boolean; max?: number; step?: number;
}) {
  return <label>{label}<input name={name} defaultValue={value} type={text ? 'text' : 'number'}
    required={!optional} min={text ? undefined : 0} max={max} step={step} maxLength={text ? 100 : undefined} /></label>;
}
