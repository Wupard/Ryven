import React, { useState } from 'react';
import { FitnessStore } from './data';
import { Feedback, FormDialog } from './ui';
import { accountPlan, PlanDay, validWeightStep, weeklyPlan } from './workoutPlan';

function blankExercise() {
  return { id: crypto.randomUUID(), group: '', options: '', sets: '3', target: '8–12', timed: '', weightStep: '2.5', rest: '' };
}

export function ProgramEditor({ store, selected, initialExercise, onClose }: {
  store: FitnessStore; selected: number; initialExercise?: number | 'new'; onClose: () => void;
}) {
  const [target, setTarget] = useState(selected);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(() => accountPlan(store.account.workoutPlan)
    .map((day, index) => ({ ...day, id: day.id ?? day.day, exercises: [...day.exercises.map(exercise => ({
      id: crypto.randomUUID(), group: exercise.group, options: exercise.options.join('\n'),
      sets: String(exercise.sets), target: exercise.target ?? '', timed: exercise.timedOption ?? '', weightStep: String(exercise.weightStepKg ?? 2.5),
      rest: exercise.restSeconds === undefined ? '' : String(exercise.restSeconds / 60),
    })), ...(index === selected && initialExercise === 'new' ? [blankExercise()] : [])] })));
  const current = draft[target];
  const scrollTarget = React.useCallback((element: HTMLFieldSetElement | null) => {
    if (!element) return;
    const frame = requestAnimationFrame(() => element.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, []);

  function edit(patch: Partial<typeof current>) {
    setDraft(previous => previous.map((day, index) => index === target ? { ...day, ...patch } : day));
  }

  function updateExercise(id: string, patch: Partial<(typeof current.exercises)[number]>) {
    edit({ exercises: current.exercises.map(exercise => exercise.id === id ? { ...exercise, ...patch } : exercise) });
  }

  function moveExercise(index: number, offset: number) {
    const exercises = [...current.exercises];
    [exercises[index], exercises[index + offset]] = [exercises[index + offset], exercises[index]];
    edit({ exercises });
  }

  function swapDay(index: number) {
    const next = [...draft];
    next[target] = { ...next[index], day: weeklyPlan[target].day };
    next[index] = { ...current, day: weeklyPlan[index].day };
    setDraft(next);
    setTarget(index);
  }

  return <FormDialog open title="Haftalık programı düzenle" onClose={onClose} saving={store.saving} submitDisabled={store.status !== 'ready'}
    onSave={async () => {
      const plan: PlanDay[] = [];
      for (const day of draft) {
        const names = new Set<string>();
        const exercises = [];
        for (const exercise of day.exercises) {
          const options = [...new Set(exercise.options.split('\n').map(option => option.trim()).filter(Boolean))];
          const group = exercise.group.trim();
          const sets = Number(exercise.sets);
          const timed = exercise.timed.trim();
          const restSeconds = Math.round(Number(exercise.rest) * 60);
          if (exercise.rest.trim() && (!Number.isFinite(restSeconds) || restSeconds < 0 || restSeconds > 3600)) {
            setError(`${day.day} için dinlenmeyi 0–60 dakika arasında gir.`);
            setTarget(plan.length);
            return false;
          }
          const weightStepKg = Number(exercise.weightStep);
          if (!exercise.weightStep.trim() || !validWeightStep(weightStepKg)) {
            setError(`${day.day} için ağırlık artışını 0–100 kg arasında gir.`);
            setTarget(plan.length);
            return false;
          }
          if (!options.length || !group || !Number.isInteger(sets) || sets < 1 || sets > 20 ||
              (timed && !options.includes(timed))) {
            setError(`${day.day} için hareketi, kas grubunu, 1–20 seti ve varsa süreli hareketin tam adını kontrol et.`);
            setTarget(plan.length);
            return false;
          }
          for (const option of options) {
            const key = JSON.stringify([group, option]);
            if (names.has(key)) {
              setError(`${day.day} programında ${option} birden fazla kez yer alıyor.`);
              setTarget(plan.length);
              return false;
            }
            names.add(key);
          }
          exercises.push({ group, options, sets, weightStepKg, ...(exercise.rest.trim() ? { restSeconds } : {}), ...(exercise.target.trim() ? { target: exercise.target.trim() } : {}),
            ...(timed ? { timedOption: timed } : {}) });
        }
        plan.push({
          day: day.day, id: day.id, name: day.name.trim() || (exercises.length ? 'Antrenman' : 'Dinlenme'),
          exercises, ...(exercises.length === 0 ? { restDay: true } : {}),
        });
      }
      setError('');
      return store.updateAccount(() => ({ workoutPlan: plan }));
    }}>
    <label>Düzenlenen gün<select value={target} onChange={event => setTarget(Number(event.target.value))}>
      {draft.map((day, index) => <option key={day.day} value={index}>{day.day}</option>)}
    </select></label>
    <label>Yer değiştir<select value="" onChange={event => swapDay(Number(event.target.value))}>
      <option value="" disabled>Hedef günü seç</option>
      {draft.map((day, index) => index !== target && <option key={day.day} value={index}>{day.day}</option>)}
    </select></label>
    <label>Program adı<input value={current.name} maxLength={80} onChange={event => edit({ name: event.target.value })} /></label>
    {current.exercises.map((exercise, index) => <fieldset key={exercise.id} className="feature-fields"
      ref={target === selected && (index === initialExercise || (initialExercise === 'new' && index === current.exercises.length - 1)) ? scrollTarget : undefined}>
      <legend>{index + 1}. hareket</legend>
      <label>Hareket adları (her satıra bir seçenek)<textarea rows={2} maxLength={400} value={exercise.options}
        onChange={event => updateExercise(exercise.id, { options: event.target.value })} /></label>
      <label>Kas grubu<input value={exercise.group} maxLength={80}
        onChange={event => updateExercise(exercise.id, { group: event.target.value })} /></label>
      <div className="filter-grid">
        <label>Set<input type="number" min={1} max={20} value={exercise.sets}
          onChange={event => updateExercise(exercise.id, { sets: event.target.value })} /></label>
        <label>Tekrar hedefi<input value={exercise.target} maxLength={30} placeholder="8–12"
          onChange={event => updateExercise(exercise.id, { target: event.target.value })} /></label>
      </div>
      <label>Dinlenme (dk)<input type="number" min={0} max={60} step="any" value={exercise.rest}
        placeholder="Genel dinlenme süresi" onChange={event => updateExercise(exercise.id, { rest: event.target.value })} /></label>
      <label>Ağırlık artışı (kg, kapatmak için 0)
        <input type="number" min={0} max={100} step={0.01} required value={exercise.weightStep}
          onChange={event => updateExercise(exercise.id, { weightStep: event.target.value })} />
      </label>
      <label>Süreyle kaydedilen seçenek<input value={exercise.timed} maxLength={100}
        onChange={event => updateExercise(exercise.id, { timed: event.target.value })} /></label>
      <div className="feature-actions">
        <button type="button" className="secondary" disabled={index === 0} onClick={() => moveExercise(index, -1)}>Yukarı</button>
        <button type="button" className="secondary" disabled={index === current.exercises.length - 1} onClick={() => moveExercise(index, 1)}>Aşağı</button>
        <button type="button" className="secondary" onClick={() => edit({ exercises: current.exercises.filter(item => item.id !== exercise.id) })}>Kaldır</button>
      </div>
    </fieldset>)}
    <button type="button" className="secondary" onClick={() => edit({ exercises: [...current.exercises, blankExercise()] })}>Hareket ekle</button>
    <Feedback message={error || store.error} />
  </FormDialog>;
}
