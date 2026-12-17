import { validDate, setRecord, type PostureStore } from './postureSync';
import { armRestSound, playWorkoutChime, prepareRestSound, postureAlarm } from './restNotification';
import { TutorialButton } from './TutorialButton';
import { timerCue } from './postureHelp';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useCountdown, clock } from './SessionTimer';
import { dayKey, type RoutinePeriod } from './data';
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
  cued?: boolean;
  resume?: Cursor;
  duration?: number;
  seconds?: number;
  deadline?: number;
};
type Draft = { baseline?: Record<number,number>; elapsedMs?: number; ids: number[]; index: number; positions: Record<string, Cursor> };
export const initial: Cursor = { set: 1, side: 0, rep: 1 };
export function advance(x: Step, c: Cursor, hold = false): Cursor | undefined {
  if (c.rest) return c.resume ?? { ...initial, set: c.set };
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
  const [summary, finish] = useWorkoutDraft<{completed: number; seconds: number; completedAt: number; baseline: Record<number,number>}>(scope + ':summary:' + date + ':' + period);
  const [effective, selectDate] = useState('');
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
  const [baseline] = useState(() => draft?.baseline ?? Object.fromEntries(steps.map(s=>[s.exercise,completedSets(day,period,s)])));
  const progress = postureProgress(store.account, day, date).find(r => r.period === period)!;
  const sets = completedSets(day, period, x);
  const owner = [date, period, x.exercise].join(':');
  const saved = positions[x.exercise];
  const c = saved && saved.set === sets + 1 ? saved : { ...initial, set: Math.min(sets + 1, x.sets) };
  const leftNow = useCountdown(c.deadline);
  const time = c.rest ? c.duration ?? x.rest : x.seconds || x.hold;
  const left = leftNow ?? c.seconds ?? time;
  const locked = useRef(0);
  // Invalidate handlers from an earlier render, including a timer racing a tap.
  const token = Symbol();
  const current = useRef<symbol | undefined>(undefined);
  useLayoutEffect(() => {
    current.current = token;
    return () => { current.current = undefined; };
  });
  function update(next: Cursor, { target = index, position = target, expired = false } = {}) {
    const destination = steps[target];
    if (next.rest && next.deadline) {
      const deadline = next.deadline;
      armRestSound();
      store.setRest(() => ({ owner: [date, period, destination.exercise].join(':'), deadline }));
    } else if (store.rest?.owner === owner && !expired) {
      void postureAlarm.updateRestNotification();
      store.setRest(() => undefined);
    }
    save(previous => ({ baseline, elapsedMs: elapsed(), index: target, ids, positions: {
      ...(valid ? previous?.positions : positions), [steps[position].exercise]: next,
    } }));
  }
  function go(i: number) {
    update(pauseTimer(c), { target: i, position: index });
  }
  function finishRest(skipped: boolean) {
    if (!c.rest || current.current !== token) return;
    current.current = undefined;
    locked.current = Date.now() + 400;
    // Leave an elapsed alarm to RestAlert for delivery. Skips cancel it immediately.
    update(advance(x, c)!, { expired: !skipped });
  }
  useLayoutEffect(() => {
    if (!summary && c.rest && c.deadline && (!left || store.rest?.owner !== owner)) finishRest(false);
  });
  const cue = useRef(timerCue(() => { void playWorkoutChime(); }));
  useLayoutEffect(() => {
    const finalPhase = (!x.sides || !!c.side) && (!x.hold || c.rep === x.reps);
    const deadline = summary || c.rest || c.cued || !finalPhase ? undefined : c.deadline;
    if (cue.current(deadline, left)) update({ ...c, cued: true });
  }, [summary, c.deadline, c.rest, c.cued, left]);
  function progressAction(action: 'hold' | 'set' | 'skip') {
    if (current.current !== token || Date.now() < locked.current) return;
    if (c.rest) return finishRest(true);
    if (action !== 'skip' && x.seconds && left > 0) return;
    current.current = undefined;
    locked.current = Date.now() + 400;
    if (action === 'skip') {
      if (index + 1 === steps.length) {
        update(pauseTimer(c));
        exit();
      } else go(index + 1);
      return;
    }
    const next = advance(x, c, action === 'hold');
    if (next && next.set === c.set) return update(next);
    if (sets < x.sets) {
      if (next || steps.some((s,i) => i !== index && completedSets(day, period, s) < s.sets))
        store.recordSet(setRecord(date, period, x, c.set));
      if (!c.cued) void playWorkoutChime();
    }
    if (next) return update(next);

    const pending = (s: Step, i: number) => i !== index && completedSets(day, period, s) < s.sets;
    let target = steps.findIndex((s, i) => i > index && pending(s, i));
    if (target < 0) target = steps.findIndex(pending);
    if (target < 0) return showSummary(steps.length);
    const destination = steps[target];
    const set = completedSets(day, period, destination) + 1;
    const savedTarget = positions[destination.exercise];
    const resume = savedTarget?.rest ? savedTarget.resume : savedTarget;
    const position = resume?.set === set ? resume : { ...initial, set };
    update(x.rest && sets < x.sets
      ? { ...initial, set, rest: true, resume: position, duration: x.rest, deadline: Date.now() + x.rest * 1000 }
      : position, { target });
  }
  const count = steps.filter((item) => done.includes(item.exercise)).length;
  function showSummary(completed: number) {
    if (store.rest?.owner === owner) store.setRest(() => undefined);
    finish(() => ({completed, completedAt: Date.now(), baseline, seconds: Math.floor(elapsed() / 1000)}));
    save(() => undefined);
  }
  const today = dayKey();
  const selected = effective || today;
  const duplicate = selected !== date && postureProgress(store.account, store.data.days?.[selected] ?? {}, selected)
    .some(r => r.period === period && r.complete);
  if (summary) return (
    <article ref={panel} className="routine-card routine-result" role="status">
      <Ring fraction={summary.completed / steps.length}><CircleCheck size={44}/></Ring>
      <h2>{periods[period]} rutini {summary.completed === steps.length ? 'tamamlandı' : 'sona erdi'}</h2>
      <p>{summary.completed} / {steps.length} hareket · Oturum süresi {clock(summary.seconds)}</p>
      {summary.completed === steps.length ? <>
        <h3>Postür Tamamlandı</h3>
        <label>Tarihi Değiştir · {selected === today ? 'Bugün' : selected}
          <input type="date" min="2000-01-01" max={today} value={selected} onInput={e=>selectDate(e.currentTarget.value)}/>
        </label>
        {duplicate && <p>Bu tarihte bu rutin zaten tamamlanmış.</p>}
        <button className="primary" disabled={duplicate || !validDate(selected,today)} onClick={()=>{
          const target = effective || dayKey();
          if (!validDate(target,dayKey())) return;
          store.recordSet({...setRecord(target, period, x, x.sets), session: {
            source: date, steps, completedAt: summary.completedAt, createdAt: Date.now(), baseline: summary.baseline,
          }});
          finish(()=>undefined);
          exit();
        }}>Kaydet</button>
      </> : <button className="primary" onClick={()=>{finish(()=>undefined);exit();}}>Postüre dön</button>}
    </article>
  );
  const running = !!c.deadline && left > 0;
  const TimerIcon = !left ? RotateCcw : running ? Pause : Play;
  const hold = !c.rest && x.hold > 0 && c.rep < x.reps;
  const action = c.rest ? (left ? 'Dinlenmeyi Atla' : 'Sete başla')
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
            <button className="routine-toggle" onClickCapture={prepareRestSound} onClick={() => update(running ? pauseTimer(c) :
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
