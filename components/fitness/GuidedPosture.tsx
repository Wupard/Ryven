import { tutorial, timerCue, unlockCue, playCue } from './postureHelp';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useCountdown, clock } from './SessionTimer';
import { type FitnessStore, type RoutinePeriod } from './data';
import { completedPosture, periods, postureRoutine, type Step } from './postureModel';
import { description } from './PosturePlanner';
import { useWorkoutDraft } from './workoutDraft';
import { DialogClose, DismissibleDialog } from './ui';
import { Ring, PeriodIcon } from './RoutineUI';
import { Check, ChevronLeft, ChevronRight, CircleCheck, Ellipsis, LogOut, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { remainingSeconds } from './lifecycle';

export type Cursor = {
  set: number;
  side: number;
  rep: number;
  rest?: boolean;
  seconds?: number;
  deadline?: number;
};
type Draft = { elapsedMs?: number; ids: number[]; index: number; positions: Record<string, Cursor> };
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
  const menu = useRef<HTMLDialogElement>(null);
  const [started] = useState(() => Date.now() - (valid ? draft.elapsedMs ?? 0 : 0));
  const [summary, finish] = useState<{completed: number; seconds: number}>();
  const elapsed = () => Math.max(0, Date.now() - started);
  const index = valid
    ? draft.index
    : Math.max(
        0,
        steps.findIndex((x) => !done.includes(x.exercise)),
      );
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (panel.current && panel.current.getBoundingClientRect().top < 0)
      panel.current.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [index, summary]);
  const positions = valid ? (draft.positions ?? {}) : {};
  const x = steps[index],
    c = positions[x.exercise] ?? initial;
  const time = c.rest ? x.rest : x.seconds || x.hold;
  const left = useCountdown(c.deadline) ?? c.seconds ?? time;
  const cue = useRef(timerCue(playCue));
  useLayoutEffect(() => { cue.current(summary ? undefined : c.deadline, left); }, [summary, c.deadline, left]);
  const locked = useRef(0);
  const update = (cursor: Cursor, target = index) =>
    save(() => ({ elapsedMs: elapsed(), index: target, ids, positions: { ...positions, [x.exercise]: cursor } }));
  function pause() {
    return c.deadline ? { ...c, deadline: undefined, seconds: remainingSeconds(c.deadline) } : c;
  }
  function go(i: number) {
    update(pause(), i);
  }
  async function progress(action: 'hold' | 'set' | 'exercise' | 'skip') {
    unlockCue();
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
      else {
        showSummary(steps.length);
        return;
      }
      exit();
    }
  }
  const count = steps.filter((item) => done.includes(item.exercise)).length;
  function showSummary(completed: number) {
    finish({completed, seconds: Math.floor(elapsed() / 1000)});
    save(() => undefined);
  }
  if (summary) return (
    <article ref={panel} className="routine-card routine-result" role="status">
      <Ring fraction={summary.completed / steps.length}><CircleCheck size={44}/></Ring>
      <h2>{periods[period]} rutini {summary.completed === steps.length ? 'tamamlandı' : 'sona erdi'}</h2>
      <p>{summary.completed} / {steps.length} hareket · Oturum süresi {clock(summary.seconds)}</p>
      <button className="primary" onClick={exit}>Postüre dön</button>
    </article>
  );
  const running = !!c.deadline && left > 0;
  const TimerIcon = !left ? RotateCcw : running ? Pause : Play;
  const hold = !c.rest && x.hold > 0 && c.rep < x.reps;
  const action = c.rest ? (left ? 'Arayı geç' : 'Sete başla')
    : hold ? 'Tekrarı tamamla' : x.sides && !c.side ? 'Sol tarafı tamamla' : 'Seti tamamla';
  return (
    <article ref={panel} className="routine-card routine-session" data-rest={!!c.rest}>
      <div className="routine-heading">
        <PeriodIcon period={period}/>
        <div>
          <b>{periods[period]} rutini</b>
          <small>Hareket {index + 1}/{steps.length} · {count} tamamlandı</small>
        </div>
        <button className="routine-icon" aria-label="Rutin seçenekleri" aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}><Ellipsis/></button>
      </div>
      <div className="routine-track" aria-hidden>
        {steps.map((step, i) => <i key={step.exercise} data-active={i === index} data-done={done.includes(step.exercise)}/>)}
      </div>
      <div className="routine-focus" key={x.exercise + '-' + !!c.rest}>
        <small>{c.rest ? 'Sıradaki · ' + x.name : [x.region, description(x)].filter(Boolean).join(' · ')}</small>
        <h2>{c.rest ? 'Dinlenme' : x.name}</h2>
        <a className="posture-help" target="_blank" rel="noopener noreferrer" href={tutorial(x.name)}>Nasıl yapılır?</a>
        {!c.rest && x.instructions && <p>{x.instructions}</p>}
        {!c.rest && x.note && <p>Notum · {x.note}</p>}
        <Ring fraction={time ? left / time : c.set / x.sets}>
          {time > 0 ? <>
            <strong role="timer">{clock(left)}</strong>
            <button className="routine-toggle" onClickCapture={unlockCue} onClick={() => update(running ? pause() :
                { ...c, deadline: Date.now() + (left || time) * 1000 })}>
              <TimerIcon size={16}/>{!left ? 'Yeniden başlat' : running ? 'Duraklat' : c.seconds ? 'Sürdür' : 'Başlat'}
            </button>
          </> : <><strong>{x.reps}</strong><b>tekrar</b></>}
        </Ring>
        <b>Set {c.set}/{x.sets}{!c.rest && x.sides && (c.side ? ' · Sağ' : ' · Sol')}
          {!c.rest && x.hold > 0 && ' · Tekrar ' + c.rep + '/' + x.reps}</b>
      </div>
      <button className="primary" disabled={store.saving} onClick={() => progress(hold ? 'hold' : 'set')}>
        <Check size={19}/>{action}
      </button>
      <div className="routine-controls">
        <button disabled={store.saving || !index} onClick={() => go(index - 1)}><ChevronLeft size={17}/>Önceki</button>
        <button disabled={store.saving} onClick={() => progress('skip')}>Atla</button>
        <button disabled={store.saving || index === steps.length - 1} onClick={() => go(index + 1)}>Sonraki<ChevronRight size={17}/></button>
      </div>
      <DismissibleDialog ref={menu} className="dialog routine-menu" aria-label="Rutin seçenekleri">
        <div className="row between"><h2>Rutin seçenekleri</h2><DialogClose onClick={() => menu.current?.close()}/></div>
        <button disabled={store.saving} onClick={() => { update(pause()); exit(); }}><LogOut/>Kaydet ve çık</button>
        {hold && <button disabled={store.saving} onClick={() => {menu.current?.close(); void progress('set');}}>
          <Check/>{x.sides && !c.side ? 'Sol tarafı tamamla' : 'Seti tamamla'}
        </button>}
        {!c.rest && <button disabled={store.saving} onClick={() => {menu.current?.close(); void progress('exercise');}}>
          <CircleCheck/>Hareketi tamamla
        </button>}
        <button disabled={store.saving} onClick={() => {
          if (confirm('Tamamlanan hareketler korunacak. Yarım setleri bırakıp rutini bitir?')) showSummary(count);
        }}><Square/>Rutini bitir</button>
      </DismissibleDialog>
    </article>
  );
}
