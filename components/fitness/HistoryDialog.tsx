import React, { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Trash2 } from 'lucide-react';
import type { FitnessStore } from './data';
import { SetBreakdown } from './TrainingInsights';
import { DialogClose, DismissibleDialog, Icon } from './ui';
import { recordedSets, setLabel } from './trainingMetrics';
import { HistoryEditor } from './HistoryEditor';
import { changeHistory, comparisonRows, previousComparableSession, sessionStats, type HistoryEdit, type HistoryRecord } from './workoutHistoryModel';

const shortDate = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('tr-TR');

export function HistoryDialog({ record, store, date, onClose, children }: React.PropsWithChildren<{
  record: HistoryRecord; store: FitnessStore; date: string; onClose: () => void;
}>) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'delete' | 'discard'>();
  const [error, setError] = useState('');
  const dirty = useRef(false);
  const submitting = useRef(false);
  const busy = store.saving || store.status !== 'ready';

  function close() {
    ref.current?.close();
    if (window.history.state?.workoutDialog === title) window.history.back();
    onClose();
  }

  function dismiss() {
    if (submitting.current) return;
    if (confirm) setConfirm(undefined);
    else if (dirty.current) setConfirm('discard');
    else close();
  }

  const back = useEffectEvent(dismiss);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    if (Capacitor.getPlatform() === 'android') {
      const listener = App.addListener('backButton', () => back());
      return () => { void listener.then(handle => handle.remove()); };
    }
    // Keep browser Back on the same tab and restore the entry if a draft still needs confirmation.
    const push = () => window.history.pushState({ ...window.history.state, workoutDialog: title }, '');
    if (window.history.state?.workoutDialog !== title) push();
    function pop() {
      if (!dialog.open) return;
      back();
      if (dialog.open) push();
    }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [title]);

  async function save(edit?: HistoryEdit) {
    if (busy || submitting.current) return;
    submitting.current = true;
    setError('');
    try {
      const saved = await store.updateAccount(account => changeHistory(account, record, edit));
      if (saved) close();
      else {
        setError(edit ? 'Değişiklikler kaydedilemedi. Kaydı yeniden açıp tekrar dene.'
          : 'Kayıt silinemedi. Kaydı yeniden açıp tekrar dene.');
        ref.current?.scrollTo(0, 0);
      }
    } finally {
      submitting.current = false;
    }
  }

  function switchMode(edit: boolean) {
    dirty.current = false;
    setEditing(edit);
    setError('');
    ref.current?.scrollTo(0, 0);
  }

  const [compare, setCompare] = useState(false);
  const previous = React.useMemo(() => previousComparableSession(store.data.days, record), [store.data.days, record]);
  const { lifts } = sessionStats(record);
  return <DismissibleDialog ref={ref} className="dialog history-dialog" aria-labelledby={title}
    onDismiss={dismiss} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <div className="history-toolbar">
      <DialogClose onClick={dismiss}/>
      <span id={title}>{editing ? 'Düzenle' : 'Detay'}</span>
      {!confirm && !editing && <button type="button" className="history-edit" disabled={busy}
        onClick={() => switchMode(true)}><Icon name="edit" size={17}/>Düzenle</button>}
      {!confirm && editing && <button className="history-edit" type="submit" form="history-editor" disabled={busy}>
        <Icon name="check" size={18}/>Kaydet</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {confirm && <section className="history-confirm" role="alert">
      <h2>{confirm === 'delete' ? 'Antrenman kaydı silinsin mi?' : 'Kaydetmeden çıkılsın mı?'}</h2>
      <p>{confirm === 'delete' ? record.title + ' kaydı kalıcı olarak silinecek.' : 'Yaptığın değişiklikler kaybolacak.'}</p>
      <div className="history-actions">
        <button type="button" className="secondary" onClick={() => setConfirm(undefined)}>Vazgeç</button>
        <button type="button" className="primary" disabled={store.saving} onClick={() => confirm === 'delete' ? save() : close()}>
          {confirm === 'delete' ? 'Kaydı sil' : 'Çık'}</button>
      </div>
    </section>}
    <div hidden={!!confirm} inert={store.saving}>
      {editing ? <HistoryEditor plan={store.account.workoutPlan} record={record} date={date} onDirty={() => { dirty.current = true; }}
        save={save} busy={busy} cancel={() => switchMode(false)}/> : <>
        <header className="history-detail">
          <time dateTime={record.date}>{new Date(record.date + 'T12:00:00').toLocaleDateString('tr-TR',
            { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</time>
          <h2>{record.title}</h2>
          {children}
        </header>
        {previous && record.source === 'workouts' && <section className="session-compare">
          <button type="button" className="secondary" aria-expanded={compare} onClick={() => setCompare(!compare)}>
            {compare ? 'Karşılaştırmayı kapat' : 'Önceki seansla karşılaştır'}
          </button>
          {compare && <>
            <h3>{record.title} · Seans karşılaştırması</h3>
            <div className="compare-columns"><strong>Önceki · {shortDate(previous.date)}</strong><strong>Seçili · {shortDate(record.date)}</strong></div>
            {comparisonRows(previous.original, record.original).map(row => <section key={JSON.stringify([row.group, row.name])}>
              <h4>{row.name}</h4>
              <div className="compare-columns">{[row.before, row.after].map((sets, i) => <div key={i}>
                {sets.length ? sets.map((set, index) => <div key={index}>{set.number}. set · {setLabel(set)}</div>) : 'Bu seansta yok'}
              </div>)}</div>
            </section>)}
          </>}
        </section>}
        {lifts.map((lift, i) => <section className="history-exercise" key={i}>
          <small>{lift.group}</small>
          <h3>{lift.name}</h3>
          <SetBreakdown sets={recordedSets(lift)}/>
        </section>)}
        <button type="button" className="history-remove danger-action" disabled={busy}
          onClick={() => setConfirm('delete')}><Trash2 size={17}/>Kaydı sil</button>
      </>}
    </div>
  </DismissibleDialog>;
}
