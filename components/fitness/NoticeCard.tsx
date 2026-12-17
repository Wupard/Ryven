import React, { useEffect, useRef, useState } from 'react';
import { Download, Ellipsis, Github, Pin, PinOff, Trash2 } from 'lucide-react';
import type { Announcement } from '../../services/announcements';
import type { InboxAction } from './inbox';
import { DismissibleDialog, Icon } from './ui';

const dateLabel = new Intl.DateTimeFormat('tr', { day: 'numeric', month: 'long', year: 'numeric' });

type Props = {
  notice: Announcement;
  pinned: boolean;
  unread: boolean;
  targeted: boolean;
  download?: () => void;
  onToggle: (open: boolean) => void;
  onAction: (action: InboxAction) => Promise<boolean>;
};

export function NoticeCard({notice, pinned, unread, targeted, download, onToggle, onAction}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const press = useRef<{x:number; y:number; timer:number}>(undefined);
  const held = useRef(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const update = notice.versionCode !== undefined;
  const body = !update ? notice.body : download
    ? 'Yenilikleri inceleyip en son sürümü indirebilirsin.'
    : 'Bu sürümün notlarını GitHub’da inceleyebilirsin.';

  function stopPress() {
    window.clearTimeout(press.current?.timer);
    press.current = undefined;
  }
  useEffect(() => stopPress, []);

  function menu() {
    stopPress();
    setConfirm(false);
    setFailed(false);
    dialog.current?.showModal();
  }
  async function apply(action: InboxAction) {
    setSaving(true);
    const saved = await onAction(action);
    setSaving(false);
    setFailed(!saved);
    if (saved) dialog.current?.close();
  }

  return <article className="notice-card" id={targeted ? 'ryven-notice-target' : undefined}>
    <details className="ef-notice" data-unread={unread} data-pinned={pinned}
      onToggle={event => onToggle(event.currentTarget.open)}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button,a')) return;
        held.current = false;
        press.current = { x:e.clientX, y:e.clientY, timer:window.setTimeout(() => {
          held.current = true;
          menu();
        }, 500) };
      }}
      onPointerMove={e => {
        const start = press.current;
        if (start && Math.hypot(e.clientX-start.x, e.clientY-start.y) > 10) stopPress();
      }}
      onPointerCancel={stopPress} onPointerLeave={stopPress} onPointerUp={stopPress}
      onContextMenu={e => {
        if ((e.target as Element).closest('a,button')) return;
        e.preventDefault();
        held.current = true;
        menu();
      }}
      onClickCapture={e => {
        if (held.current && e.detail) { e.preventDefault(); e.stopPropagation(); }
        held.current = false;
      }}>
      <summary>
        <span className="eb-symbol">{pinned ? <Pin size={21} aria-label="Sabitlendi"/> : <Icon name={download?'download':'bell'} size={21}/>}</span>
        <div>
          <small>{update?'Güncelleme':'Duyuru'} · {dateLabel.format(notice.publishedAt)}</small>
          <b>{notice.title}</b><p>{body}</p>
        </div>
      </summary>
      <div className="ef-notice-body">
        <p>{body}</p>
        <div className="notice-actions">
          {download && <button type="button" className="notice-primary" onClick={download}>
            <Download size={20} aria-hidden/>Güncellemeyi indir
          </button>}
          <a href={notice.url} target="_blank" rel="noopener noreferrer"><Github size={20} aria-hidden/>GitHub’da aç</a>
        </div>
      </div>
    </details>
    <button type="button" className="notice-more" aria-haspopup="dialog"
      aria-label={notice.title + ' için işlemler'} onClick={menu}><Ellipsis size={22}/></button>
    <DismissibleDialog ref={dialog} className="notice-menu" aria-label="Bildirim işlemleri">
      <h3>{confirm ? 'Bildirim silinsin mi?' : notice.title}</h3>
      {confirm && <p>“{notice.title}” gelen kutundan kaldırılacak.</p>}
      {failed && <p role="alert">Kaydedilemedi. Bağlantını kontrol edip tekrar dene.</p>}
      <div className="notice-actions">
        {!confirm && <button type="button" disabled={saving} onClick={() => void apply(pinned?'unpin':'pin')}>
          {pinned ? <PinOff size={20}/> : <Pin size={20}/>}{pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
        </button>}
        <button type="button" disabled={saving} className="notice-delete"
          onClick={() => confirm ? void apply('delete') : setConfirm(true)}>
          <Trash2 size={20}/>{confirm ? 'Evet, sil' : 'Sil'}
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>Vazgeç</button>
      </div>
    </DismissibleDialog>
  </article>;
}
