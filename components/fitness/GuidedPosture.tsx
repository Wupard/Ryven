import { setRecord, type PostureStore } from './postureSync';
import { armRestSound } from './restNotification';
import { TutorialButton } from './TutorialButton';
import { timerCue, unlockCue, playCue } from './postureHelp';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useCountdown, clock } from './SessionTimer';
import { type RoutinePeriod } from './data';
import { completedPosture, periods, completedSets, postureProgress, type Step } from './postureModel';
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
  duration?: number;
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
export function pauseTimer(c: Cursor, now = Date.now()) {
  return c.deadline ? { ...c, deadline: undefined, seconds: remainingSeconds(c.deadline, now) } : c;
}
export function extendRest(c: Cursor, base: number): Cursor {
  return { ...c, duration: (c.duration ?? base) + 15,
    ...(c.deadline ? { deadline: c.deadline + 15000 } : { seconds: (c.seconds ?? base) + 15 }) };
}
export function GuidedPosture({
  store,
  date,
  scope,
  period,
  steps,
  exit,
}: {
  store: PostureStore;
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
  const x = steps[index];
  const day = store.data.days?.[date] ?? {};
  const progress = postureProgress(store.account, day, date).find(r => r.period === period)!;
  const sets = completedSets(day, period, x);
  const owner = [date, period, x.exercise].join(':');
  const saved = positions[x.exercise];
  const cursor = saved && saved.set === sets + 1 ? saved : { ...initial, set: Math.min(sets + 1, x.sets) };
  const leftNow = useCountdown(cursor.deadline);
  const expired = cursor.rest && cursor.deadline && (!leftNow || store.rest?.owner !== owner);
  const c = expired ? { ...initial, set: cursor.set } : cursor;
  const time = c.rest ? c.duration ?? x.rest : x.seconds || x.hold;
  const left = expired ? time : leftNow ?? c.seconds ?? time;
  const cue = useRef(timerCue(playCue));
  useLayoutEffect(() => {
    cue.current(summary || c.rest ? undefined : c.deadline, left);
  }, [summary, c.deadline, c.rest, left]);
  const locked = useRef(0);
  function update(next: Cursor, target = index) {
    if (next.rest && next.deadline) {
      const deadline = next.deadline;
      armRestSound();
      store.setRest(() => ({ owner, deadline }));
    } else if (store.rest?.owner === owner && store.rest.deadline > Date.now()) {
      store.setRest(() => undefined);
    }
    save(() => ({ elapsedMs: elapsed(), index: target, ids, positions: { ...positions, [x.exercise]: next } }));
  }
  function go(i: number) {
    update(pauseTimer(c), i);
  }
  function progressAction(action: 'hold' | 'set' | 'skip') {
    unlockCue();
    if (Date.now() < locked.current) return;
    locked.current = Date.now() + 400;
    if (action === 'skip') {
      if (index + 1 === steps.length) {
        update(pauseTimer(c));
        exit();
      } else go(index + 1);
      return;
    }
    if (!c.rest && x.seconds && left > 0) return;
    const next = advance(x, c, action === 'hold');
    if (!c.rest && (!next || next.set > c.set) && sets < x.sets)
      store.recordSet(setRecord(date, period, x, c.set));
    if (next) {
      update(next);
      return;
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
    }
  }
  const count = steps.filter((item) => done.includes(item.exercise)).length;
  function showSummary(completed: number) {
    if (store.rest?.owner === owner) store.setRest(() => undefined);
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
          <small>Hareket {index + 1}/{steps.length} · {progress.sets}/{progress.target} set · {steps.length - count} hareket kaldı</small>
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
        {!c.rest && <TutorialButton step={x}/>}
        {c.rest && <p>{description(x)}</p>}
        {!c.rest && x.instructions && <p>{x.instructions}</p>}
        {!c.rest && x.note && <p>Notum · {x.note}</p>}
        <Ring fraction={time ? left / time : c.set / x.sets}>
          {time > 0 ? <>
            <strong role="timer">{clock(left)}</strong>
            <button className="routine-toggle" onClickCapture={unlockCue} onClick={() => update(running ? pauseTimer(c) :
                { ...c, deadline: Date.now() + (left || time) * 1000 })}>
              <TimerIcon size={16}/>{!left ? 'Yeniden başlat' : running ? 'Duraklat' : c.seconds ? 'Sürdür' : 'Başlat'}
            </button>
          </> : <><strong>{x.reps}</strong><b>tekrar</b></>}
        </Ring>
        {c.rest && <button className="routine-toggle" onClick={() => update(extendRest(c, x.rest))}>+15 sn</button>}
        <b>Set {c.set}/{x.sets}{!c.rest && x.sides && (c.side ? ' · Sağ' : ' · Sol')}
          {!c.rest && x.hold > 0 && ' · Tekrar ' + c.rep + '/' + x.reps}</b>
      </div>
      <button className="primary" disabled={!!(!c.rest && x.seconds && left > 0)} onClick={() => progressAction(hold ? 'hold' : 'set')}>
        <Check size={19}/>{action}
      </button>
      <div className="routine-controls">
        <button disabled={!index} onClick={() => go(index - 1)}><ChevronLeft size={17}/>Önceki</button>
        <button onClick={() => progressAction('skip')}>Atla</button>
        <button disabled={index === steps.length - 1} onClick={() => go(index + 1)}>Sonraki<ChevronRight size={17}/></button>
      </div>
      <DismissibleDialog ref={menu} className="dialog routine-menu" aria-label="Rutin seçenekleri">
        <div className="row between"><h2>Rutin seçenekleri</h2><DialogClose onClick={() => menu.current?.close()}/></div>
        <button onClick={() => { update(pauseTimer(c)); exit(); }}><LogOut/>Kaydet ve çık</button>
        <button onClick={() => {
          if (confirm('Tamamlanan setler korunacak. Yarım setleri bırakıp rutini bitir?')) showSummary(count);
        }}><Square/>Rutini bitir</button>
      </DismissibleDialog>
    </article>
  );
}
