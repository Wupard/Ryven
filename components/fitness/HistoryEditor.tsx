import React, { useState } from 'react';
import { Plus, Trash2, MinusCircle } from 'lucide-react';
import type { Lift, LiftSet } from './data';
import { emptySet, readActiveSet, type ActiveSet } from './activeWorkout';
import { recordedSets } from './trainingMetrics';
import { editorLifts, sessionStats, type HistoryRecord, type HistoryEdit } from './workoutHistoryModel';
import { accountPlan, type PlanDay, planGroups } from './workoutPlan';

type Row = ActiveSet & { number: number; original?: LiftSet; timed: boolean };
type Exercise = { planKey?: string; planned?: boolean; id: string; original: Lift; rows: Row[] };

function exerciseDraft(lift: Lift): Exercise {
  return {
    id: crypto.randomUUID(), original: lift,
    rows: recordedSets(lift).map((set, i) => ({
      ...emptySet(), number: Number(set.number) || i + 1, original: set, kg: String(set.kg ?? ''), rir: set.rir,
      timed: 'seconds' in set, count: String(('seconds' in set ? set.seconds : set.reps) ?? ''),
    })),
  };
}

function readSet(row: Row) {
  const set = readActiveSet(row, row.number, row.timed);
  if (!set) throw new Error('Ağırlık ve tekrar değerlerini kontrol et.');
  const { kg, rir, ...rest } = row.original ?? {};
  return { ...rest, ...set };
}

export function HistoryEditor({ plan, record, date, onDirty, save, busy, cancel }: {
  plan?: readonly PlanDay[]; record: HistoryRecord; date: string; onDirty: () => void; save: (edit: HistoryEdit) => void;
  busy: boolean; cancel: () => void;
}) {
  const { minutes } = sessionStats(record);
  const [initial] = useState(() => editorLifts(record, accountPlan(plan)).map(({ lift, planKey, plannedSets, timed }) => {
    const draft: Exercise = { ...exerciseDraft(lift), planKey, planned: !!plannedSets };
    if (plannedSets) draft.rows = Array.from({ length: plannedSets }, (_, i) =>
      ({ ...emptySet(), number: i + 1, timed: !!timed }));
    return draft;
  }));
  const [exercises, setExercises] = useState(initial);
  const [error, setError] = useState('');

  function updateRows(exercise: Exercise, rows: Row[]) {
    onDirty();
    setExercises(items => items.map(item => item === exercise ? { ...item, rows } : item));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const invalid = (message: string) => {
      setError(message);
      form.closest('dialog')?.scrollTo(0, 0);
    };
    const value = (key: string) => String(fields.get(key) ?? '').trim();
    const edit: HistoryEdit = { title: value('title'), date: value('date') };
    if (!edit.title) return invalid('Antrenman adını gir.');
    if (record.source === 'historyLog') edit.details = value('details');
    if (record.source === 'workouts') {
      edit.minutes = Number(value('minutes')) || undefined;
      try {
        const excluded = new Set(record.original.excludedExercises);
        for (const item of initial) {
          if (item.planKey && !exercises.some(e => e.id === item.id)) excluded.add(item.planKey);
        }
        edit.excludedExercises = [...excluded];
        edit.lifts = exercises.flatMap(({ original, rows, id, planned }) => {
          const filled = planned ? rows.filter(row => row.count || row.kg || row.rir !== undefined) : rows;
          if (planned && !filled.length) return [];
          const name = value(id);
          const group = value(id + '-group');
          if (!name || !group) throw new Error('Hareket adını ve kas grubunu gir.');
          return { ...original, name, group, sets: filled.map(readSet) };
        });
      } catch (err) {
        return invalid((err as Error).message);
      }
    }
    setError('');
    save(edit);
  }

  return <form id="history-editor" onSubmit={submit} onChange={onDirty}>
    {error && <p role="alert">{error}</p>}
    <label>Antrenman adı<input name="title" required defaultValue={record.title} maxLength={100} /></label>
    <div className="history-fields">
      <label>Tarih<input name="date" type="date" required max={date} defaultValue={record.date} /></label>
      {record.source === 'workouts' && <label>Süre (dk)<input name="minutes" type="number" min={1} max={1440}
        inputMode="numeric" placeholder="—" defaultValue={minutes || ''} /></label>}
    </div>
    {record.source === 'historyLog' && <label>Detay<input name="details" defaultValue={record.original.details} /></label>}
    {exercises.some(item => item.planned) && <p>Programdan gelen boş setler kaydedilmez. Hareketi çıkarmak için çöp kutusuna dokun. Haftalık programın değişmez.</p>}
    {exercises.map((exercise, i) => {
      const { id, original, rows } = exercise;
      const patch = (row: Row, change: Partial<Row>) =>
        updateRows(exercise, rows.map(item => item === row ? { ...item, ...change } : item));
      return <section className="history-exercise" key={id}>
        <div className="history-heading">
          <h3>{i + 1}. hareket{exercise.planned && ' · Programdan'}</h3>
          <button type="button" aria-label={`${i + 1}. hareketi sil`} className="danger-action" onClick={() => {
            onDirty();
            setExercises(items => items.filter(item => item !== exercise));
          }}><Trash2 size={18}/></button>
        </div>
        <label>Hareket adı<input required name={id} defaultValue={original.name} maxLength={100}/></label>
        <label>Kas grubu<input required list="history-groups" name={id + '-group'} defaultValue={original.group} maxLength={60}/></label>
        {rows.map(row => {
          const { number } = row;
          return <div key={row.id} className="history-set">
            <b>{number}.</b>
            <label>kg<input aria-label={number + '. set ağırlık'} type="number" inputMode="decimal" min={0} step="any"
              placeholder="—" value={row.kg} onChange={e => patch(row, { kg: e.target.value })}/></label>
            <label>{row.timed ? 'Saniye' : 'Tekrar'}<input type="number" inputMode="numeric" min={1} required={!exercise.planned || !!row.kg || row.rir !== undefined}
              value={row.count} onChange={e => patch(row, { count: e.target.value })}/></label>
            {!row.timed && <label>RIR<input type="number" inputMode="numeric" min={0} max={5} placeholder="—"
              value={row.rir ?? ''} onChange={e => patch(row, { rir: e.target.value === '' ? undefined : Number(e.target.value) })}/></label>}
            <button type="button" className="danger-action" disabled={rows.length === 1}
              aria-label={number + '. seti sil'} onClick={() => updateRows(exercise, rows.filter(item => item !== row).map((item, n) => ({ ...item, number: n + 1 })))}>
              <MinusCircle size={18}/>
            </button>
          </div>;
        })}
        <div className="history-add">
          {[false, true].map(timed => <button key={String(timed)} type="button" onClick={() =>
            updateRows(exercise, [...rows, { ...emptySet(), number: Math.max(0, ...rows.map(row => row.number)) + 1, timed }])}><Plus size={16}/>{timed ? 'Süreli set' : 'Set'}</button>)}
        </div>
      </section>;
    })}
    {record.source === 'workouts' && <>
      <datalist id="history-groups">{planGroups.map(name => <option key={name} value={name}/>)}</datalist>
      <button type="button" className="secondary" onClick={() => {
        onDirty();
        const next = exerciseDraft({ name: '', group: '', sets: [] });
        next.rows.push({ ...emptySet(), number: 1, timed: false });
        setExercises(items => [...items, next]);
      }}><Plus size={18}/>Hareket ekle</button>
    </>}
    <div className="history-actions">
      <button type="button" className="secondary" onClick={cancel}>Vazgeç</button>
      <button type="submit" className="primary" disabled={busy}>Kaydet</button>
    </div>
  </form>;
}
