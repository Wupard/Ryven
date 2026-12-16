import { readWorkoutDraft } from './workoutDraft';
import React, { useState } from 'react';
import type { FitnessStore, RoutinePeriod } from './data';
import { planDayIndex } from './workoutPlan';
import { shiftDate } from './trainingMetrics';
import { FormDialog, Feedback } from './ui';
import {
  completedPosture,
  copyStep,
  estimate,
  periods,
  postureRoutine,
  routineKey,
  slots,
  step,
  templates,
  weekdays,
  type Step,
} from './postureModel';

export function Planner({
  scope,
  store,
  date,
  period,
  index,
  onClose,
}: {
  scope: string;
  store: FitnessStore;
  date: string;
  period: RoutinePeriod;
  index: number;
  onClose: () => void;
}) {
  const key = routineKey(index, period);
  const started =
    index === planDayIndex(date) &&
    (!!Object.values(store.data.days?.[date]?.postureSets?.[period] ?? {}).some(Boolean) ||
      !!completedPosture(store.data.days?.[date] ?? {}, period).length ||
      !!readWorkoutDraft(scope + ':posture:' + date + ':' + period));
  const effective = started ? shiftDate(date, 1) : date;
  const [original] = useState(() => postureRoutine(store.account, period, effective, index));
  const [items, set] = useState(original);
  const [newItem,setNewItem]=useState<number>();
  const [source, choose] = useState(key);
  const sources = weekdays.flatMap((day, i) =>
    slots.map((p) => ({
      label: day + ' · ' + periods[p],
      id: routineKey(i, p),
      items: postureRoutine(store.account, p, shiftDate(date, 7), i),
    })),
  );
  const from = sources.find((s) => s.id === source)!;
  const [message, error] = useState('');
  const patch = (i: number, fields: Partial<Step>) =>
    set(items.map((x, j) => (i === j ? { ...x, ...fields } : x)));
  function move(i: number, d: number) {
    const next = [...items];
    next.splice(i + d, 0, ...next.splice(i, 1));
    set(next);
  }
  return (
    <FormDialog
      className="routine-editor"
      open
      title={weekdays[index] + ' · ' + periods[period]}
      saving={store.saving}
      onClose={onClose}
      onSave={async () => {
        if (
          items.some(
            (x) =>
              !x.name.trim() || (!x.seconds && !x.reps) || (x.seconds && x.reps) || (x.seconds && x.hold),
          )
        ) {
          error('Süre veya tekrar gir. Beklemeyi yalnızca tekrarla kullan.');
          return false;
        }
        if (!items.length && !confirm('Bu zaman dilimi dinlenme olarak kaydedilsin mi?')) return false;
        return store.updateAccount((prev) => {
          if (
            JSON.stringify(postureRoutine(prev, period, effective, index)) !== JSON.stringify(original) ||
            (!started &&
              index === planDayIndex(date) &&
              (Object.values(prev.fitness?.days?.[date]?.postureSets?.[period] ?? {}).some(Boolean) ||
                completedPosture(prev.fitness?.days?.[date] ?? {}, period).length))
          )
            throw Error('Plan changed');
          const current = prev.postureSchedule ?? {};
          return {
            postureSince: prev.postureSince ?? date,
            postureSchedule: { ...current, [key]: { ...current[key], [effective]: { steps: items } } },
          };
        });
      }}
    >
      <p>
        {started
          ? 'Bugünkü kayıt korunur. Düzenleme gelecek haftadan itibaren geçerli.'
          : 'Bu gün ve sonraki haftalar için düzenle.'}
      </p>
      <details>
        <summary>Başka bir rutinden kopyala</summary>
        <select aria-label="Kaynak rutin" value={source} onChange={(e) => choose(e.target.value)}>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="secondary"
          disabled={!from.items.length}
          onClick={() => set([...items, ...from.items.map(copyStep)])}
        >
          Tümünü ekle
        </button>
        {from.items.map((x) => (
          <button
            key={x.exercise}
            type="button"
            className="secondary"
            onClick={() => set([...items, copyStep(x)])}
          >
            + {x.name}
          </button>
        ))}
      </details>
      <details>
        <summary>Hareketlilik ve güç şablonunu incele</summary>
        <p>Ağrı, uyuşma veya baş dönmesinde dur. Gerekirse bir uzmana danış.</p>
        {templates[period].map((x) => (
          <p key={x.name}>
            <b>{x.name}</b> · {description(x)} · {x.instructions}
          </p>
        ))}
        <button
          type="button"
          className="secondary"
          disabled={items.some((x) => x.template)}
          onClick={() =>
            set([...items, ...templates[period].map((x) => ({ ...copyStep(x), template: true }))])
          }
        >
          Şablonu ekle
        </button>
        <button type="button" className="secondary" onClick={() => set(items.filter((x) => !x.template))}>
          Şablonu kaldır
        </button>
      </details>
      <p>
        {items.length
          ? items.length +
            ' hareket · yaklaşık ' +
            Math.ceil(items.reduce((n, x) => n + estimate(x), 0) / 60) +
            ' dk'
          : 'Dinlenme'}
      </p>
      {items.map((x, i) => (
        <details key={x.exercise} open={newItem===x.exercise||undefined}>
          <summary>
            {i + 1}. {x.name || 'Yeni hareket'} · {description(x)}
          </summary>
          {(
            [
              ['name', 'Hareket'],
              ['region', 'Bölge'],
              ['instructions', 'Uygulama'],
              ['note', 'Kişisel not'],
            ] as const
          ).map(([field, label]) => (
            <label key={field}>
              {label}
              <input
                maxLength={field === 'name' ? 80 : 500}
                value={x[field]}
                onChange={(e) => patch(i, { [field]: e.target.value })}
              />
            </label>
          ))}
          <div className="routine-fields">
            {(
              [
                ['sets', 'Set'],
                ['reps', 'Tekrar'],
                ['seconds', 'Süre (sn)'],
                ['hold', 'Bekleme (sn)'],
                ['rest', 'Dinlenme (sn)'],
              ] as const
            ).map(([field, label]) => (
              <label key={field}>
                {label}
                <input
                  type="number"
                  min={field === 'sets' ? 1 : 0}
                  max={field === 'sets' ? 50 : 3600}
                  value={x[field] || ''}
                  placeholder="0"
                  required={field === 'sets'}
                  onChange={(e) => patch(i, { [field]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={x.sides}
              onChange={(e) => patch(i, { sides: e.target.checked })}
            />{' '}
            Her iki taraf ayrı
          </label>
          <div className="feature-actions">
            <button type="button" className="secondary" disabled={!i} onClick={() => move(i, -1)}>
              Yukarı
            </button>
            <button
              type="button"
              className="secondary"
              disabled={i === items.length - 1}
              onClick={() => move(i, 1)}
            >
              Aşağı
            </button>
            <button type="button" className="secondary" onClick={() => set(items.filter((y) => y !== x))}>
              Çıkar
            </button>
          </div>
        </details>
      ))}
      <button type="button" className="secondary" onClick={() => {const item=step('', '', 1, 10, '');setNewItem(item.exercise);set([...items,item])}}>
        Hareket ekle
      </button>
      <button type="button" className="secondary" onClick={() => set([])}>
        Dinlenme olarak ayarla
      </button>
      <Feedback message={message || store.error} />
    </FormDialog>
  );
}
export function description(x: Step) {
  return [
    x.sets + ' × ' + (x.seconds ? x.seconds + ' sn' : x.reps + ' tekrar'),
    x.sides ? 'her taraf' : '',
    x.hold ? x.hold + ' sn bekle' : '',
    x.rest && x.sets > 1 ? x.rest + ' sn ara' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
