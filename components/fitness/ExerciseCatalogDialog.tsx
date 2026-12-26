import React, { useState } from 'react';
import type { FitnessStore } from './data';
import { buildCatalog, catalogGroups, sameItem, searchKey, type CatalogItem } from './exerciseCatalog';
import { matchesMuscleGroup } from './intelligence';
import { Feedback, FormDialog, Icon } from './ui';
import { accountPlan, weeklyPlan } from './workoutPlan';
import './intelligence.css';

export function ExerciseCatalogDialog({ store, selected, onClose, initialQuery = '', initialGroup = '' }: {
  store: FitnessStore; selected: number; onClose: () => void; initialQuery?: string; initialGroup?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState(initialGroup);
  const [item, setItem] = useState<CatalogItem>();
  const [manual, setManual] = useState(false);
  const [dayIndex, setDayIndex] = useState(selected);
  const [error, setError] = useState('');
  const plan = accountPlan(store.account.workoutPlan);
  const catalog = buildCatalog([...weeklyPlan, ...plan], store.account.exerciseCatalog);
  const groups = [...new Set([...catalogGroups, ...(initialGroup ? [initialGroup] : []), ...catalog.flatMap(entry => entry.group.split(' / '))])];
  const found = catalog.filter(entry => (!filter || matchesMuscleGroup(entry.group, filter))
    && searchKey(entry.name).startsWith(searchKey(query)));
  const duplicate = (day: typeof plan[number], entry: CatalogItem) => day.exercises.some(exercise =>
    exercise.options.some(name => sameItem({ name, group: exercise.group }, entry)));
  const exists = item && duplicate(plan[dayIndex], item);

  return <FormDialog open title={item ? manual ? 'Manuel hareket ekle' : item.name : 'Egzersiz veritabanı'}
    onClose={onClose} saving={store.saving} submitLabel="Programa ekle"
    submitDisabled={!item?.name.trim() || !item.group || exists || store.status !== 'ready'}
    className="program-editor" onSave={async form => {
      if (!item) return false;
      const entry = { name: item.name.trim(), group: item.group.trim() };
      const sets = Number(form.get('sets'));
      const target = Number(form.get('target'));
      const kg = String(form.get('kg') ?? '').trim();
      if (!entry.name || !entry.group || !Number.isInteger(sets) || sets < 1 || sets > 20 ||
        !Number.isSafeInteger(target) || target < 1 || (kg && (!Number.isFinite(Number(kg)) || Number(kg) < 0))) return false;
      let conflict = false;
      const saved = await store.updateAccount(previous => {
        const latest = accountPlan(previous.workoutPlan);
        if (duplicate(latest[dayIndex], entry)) {
          conflict = true;
          throw new Error('Duplicate exercise');
        }
        const exercise = { group: entry.group, options: [entry.name], sets, target: String(target),
          ...(item.timed ? { timedOption: entry.name } : {}), ...(kg ? { startingKg: Number(kg) } : {}) };
        const workoutPlan = latest.map((day, index) => index === dayIndex ? {
          day: day.day, id: day.id ?? day.day, name: day.name === 'Dinlenme' ? 'Antrenman' : day.name,
          exercises: [...day.exercises, exercise],
        } : day);
        const custom = previous.exerciseCatalog ?? [];
        return manual && !custom.some(other => sameItem(other, entry))
          ? { workoutPlan, exerciseCatalog: [...custom, entry] } : { workoutPlan };
      });
      if (conflict) setError('Bu hareket seçili günde zaten var.');
      return saved;
    }}>
    {!item ? <>
      <label>Hareket ara<input type="search" value={query} maxLength={100} placeholder="Örn. dumbell"
        onChange={event => setQuery(event.target.value)} /></label>
      <div className="intel-chips" role="group" aria-label="Kas grubuna göre filtrele">
        <button type="button" aria-pressed={!filter} onClick={() => setFilter('')}>Tümü</button>
        {groups.map(group => <button key={group} type="button" aria-pressed={filter === group}
          onClick={() => setFilter(filter === group ? '' : group)}>{group}<span>{catalog.filter(entry => matchesMuscleGroup(entry.group, group)).length}</span></button>)}
      </div>
      <div className="stack" style={{ maxHeight: '38dvh', overflowY: 'auto' }}>
        {found.map(entry => <button type="button" className="secondary row between" key={JSON.stringify([entry.group, entry.name])}
          onClick={() => { setItem(entry); setManual(false); }}>{entry.name}<small>{entry.group}</small></button>)}
        {!found.length && <><p role="status">Bu aramayla eşleşen hareket bulunamadı.</p>
          <button type="button" className="secondary" onClick={() => { setManual(true); setItem({ name: query.trim(), group: filter }); }}>
            <Icon name="plus" /> Manuel hareket ekle</button></>}
      </div>
    </> : <>
      <button type="button" className="secondary" onClick={() => { setItem(undefined); setError(''); }}>Aramaya dön</button>
      {manual ? <>
        <label>Hareket adı<input required maxLength={100} value={item.name} onChange={e => setItem({ ...item, name: e.target.value })} /></label>
        <label>Kas grubu<select required value={item.group} onChange={e => setItem({ ...item, group: e.target.value })}>
          <option value="">Kas grubu seç</option>{groups.map(group => <option key={group}>{group}</option>)}
        </select></label>
      </> : <p>{item.group}</p>}
      <label>Program günü<select value={dayIndex} onChange={e => { setDayIndex(Number(e.target.value)); setError(''); }}>
        {plan.map((day, index) => <option key={day.day} value={index}>{day.day} · {day.name}</option>)}
      </select></label>
      <div className="program-editor-fields">
        <label>Set<input required type="number" name="sets" min="1" max="20" defaultValue="3" /></label>
        <label>{item.timed ? 'Süre (sn)' : 'Tekrar'}<input required type="number" name="target" min="1" defaultValue={item.timed ? 30 : 10} /></label>
      </div>
      <label>Ağırlık (kg)<input type="number" inputMode="decimal" name="kg" min="0" step="any" placeholder="İsteğe bağlı" /></label>
      {exists && <p role="status">Bu hareket seçili günde zaten var.</p>}
    </>}
    <Feedback message={error || store.error} />
  </FormDialog>;
}
