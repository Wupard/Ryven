import React, { useRef } from 'react';
import { useCountdown, clock } from './SessionTimer';
import { type FitnessStore, type RoutinePeriod } from './data';
import { completedPosture, periods, postureRoutine, type Step } from './postureModel';
import { description } from './PosturePlanner';
import { useWorkoutDraft } from './workoutDraft';
import { Meter } from './ui';
import { remainingSeconds } from './lifecycle';

export type Cursor = {
  set: number;
  side: number;
  rep: number;
  rest?: boolean;
  seconds?: number;
  deadline?: number;
};
type Draft = { ids: number[]; index: number; positions: Record<string, Cursor> };
export const initial: Cursor = { set: 1, side: 0, rep: 1 };
export function advance(x: Step, c: Cursor, hold = false): Cursor | undefined {
  if (c.rest) return { ...initial, set: c.set };
  if (hold && c.rep < x.reps) return { ...c, rep: c.rep + 1, deadline: undefined, seconds: undefined };
  if (x.sides && !c.side) return { set: c.set, side: 1, rep: 1 };
  if (c.set < x.sets)
    return {
      ...initial,
      set: c.set + 1,
      rest: !!x.rest,
      deadline: x.rest ? Date.now() + x.rest * 1000 : undefined,
    };
}
export function GuidedPosture({
  store,
  date,
  scope,
  period,
  steps,
  exit,
}: {
  store: FitnessStore;
  date: string;
  scope: string;
  period: RoutinePeriod;
  steps: Step[];
  exit: () => void;
}) {
  const [draft, save] = useWorkoutDraft<Draft>(scope + ':posture:' + date + ':' + period);
  const done = completedPosture(store.data.days?.[date] ?? {}, period);
  const ids = steps.map((x) => x.exercise);
  const valid = draft && JSON.stringify(draft.ids) === JSON.stringify(ids) && steps[draft.index];
  const index = valid
    ? draft.index
    : Math.max(
        0,
        steps.findIndex((x) => !done.includes(x.exercise)),
      );
  const positions = valid ? (draft.positions ?? {}) : {};
  const x = steps[index],
    c = positions[x.exercise] ?? initial;
  const time = c.rest ? x.rest : x.seconds || x.hold;
  const left = useCountdown(c.deadline) ?? c.seconds ?? time;
  const locked = useRef(0);
  const update = (cursor: Cursor, target = index) =>
    save(() => ({ index: target, ids, positions: { ...positions, [x.exercise]: cursor } }));
  function pause() {
    return c.deadline ? { ...c, deadline: undefined, seconds: remainingSeconds(c.deadline) } : c;
  }
  function go(i: number) {
    update(pause(), i);
  }
  async function progress(action: 'hold' | 'set' | 'exercise' | 'skip') {
    if (Date.now() < locked.current || store.saving) return;
    locked.current = Date.now() + 500;
    if (action === 'skip') {
      if (index + 1 === steps.length) {
        update(pause());
        exit();
      } else go(index + 1);
      return;
    }
    const next = action === 'exercise' ? undefined : advance(x, c, action === 'hold');
    if (next) {
      update(next);
      return;
    }
    if (!done.includes(x.exercise)) {
      const ok = await store.updateAccount((prev) => {
        const fitness = prev.fitness ?? {},
          day = fitness.days?.[date] ?? {};
        if (JSON.stringify(postureRoutine(prev, period, date)) !== JSON.stringify(steps))
          throw Error('Routine changed');
        const updated = [...new Set([...completedPosture(day, period), x.exercise])];
        return {
          postureSince: prev.postureSince ?? date,
          fitness: {
            ...fitness,
            days: {
              ...fitness.days,
              [date]: { ...day, postureRoutines: { ...day.postureRoutines, [period]: updated } },
            },
          },
        };
      });
      if (!ok) return;
    }
    const target = steps.findIndex((s, i) => i > index && !done.includes(s.exercise));
    if (target >= 0) update(initial, target);
    else {
      const unfinished = steps.findIndex((s, i) => i !== index && !done.includes(s.exercise));
      if (unfinished >= 0) update(initial, unfinished);
      else save(() => undefined);
      exit();
    }
  }
  const count = steps.filter((item) => done.includes(item.exercise)).length;
  return (
    <article className="card stack">
      <p>
        {periods[period]} · Hareket {index + 1}/{steps.length} · Tamamlanan {count}/{steps.length}
      </p>
      <Meter percent={(count / steps.length) * 100} />
      <h2>{x.name}</h2>
      <p>
        {x.region} · {description(x)}
      </p>
      <p>{x.instructions}</p>
      {x.note && <p>Notum · {x.note}</p>}
      <strong>
        {c.rest ? 'Dinlenme · ' : ''}Set {c.set}/{x.sets} {x.sides ? (c.side ? '· Sağ' : '· Sol') : ''}{' '}
        {x.hold > 0 && !c.rest ? '· Tekrar ' + c.rep + '/' + x.reps : ''}
      </strong>
      {time > 0 && (
        <>
          <strong role="timer">{clock(left)}</strong>
          <button
            className="secondary"
            onClick={() =>
              update(c.deadline && left ? pause() : { ...c, deadline: Date.now() + (left || time) * 1000 })
            }
          >
            {!left ? 'Yeniden başlat' : c.deadline ? 'Duraklat' : c.seconds ? 'Sürdür' : 'Başlat'}
          </button>
        </>
      )}
      <div className="feature-actions">
        {c.rest ? (
          <button className="primary" onClick={() => progress('set')}>
            {left ? 'Arayı geç' : 'Sete başla'}
          </button>
        ) : (
          <>
            {!!x.hold && (
              <button className="secondary" onClick={() => progress('hold')}>
                Tekrarı tamamla
              </button>
            )}
            <button className="primary" disabled={store.saving} onClick={() => progress('set')}>
              {x.sides && !c.side ? 'Sol tarafı tamamla' : 'Seti tamamla'}
            </button>
            <button className="secondary" disabled={store.saving} onClick={() => progress('exercise')}>
              Hareketi tamamla
            </button>
          </>
        )}
        <button className="secondary" onClick={() => progress('skip')}>
          Atla
        </button>
        <button className="secondary" disabled={!index} onClick={() => go(index - 1)}>
          Önceki
        </button>
        <button className="secondary" disabled={index === steps.length - 1} onClick={() => go(index + 1)}>
          Sonraki
        </button>
        <button
          className="secondary"
          onClick={() => {
            update(pause());
            exit();
          }}
        >
          Kaydet ve çık
        </button>
        <button
          className="secondary"
          onClick={() => {
            if (confirm('Tamamlanan hareketler korunacak. Yarım setleri bırakıp rutini bitir?')) {
              save(() => undefined);
              exit();
            }
          }}
        >
          Rutini bitir
        </button>
      </div>
    </article>
  );
}
