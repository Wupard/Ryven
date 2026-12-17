import {dayKey} from './data';
import {FormDialog} from './ui';
import {postureProgress,periods} from './postureModel';
import {validDate,setRecord,type PostureStore} from './postureSync';
import { TutorialButton } from './TutorialButton';
import React from 'react';
import { ChevronDown, Circle, CircleCheck, Moon, Sun } from 'lucide-react';
import { type FitnessStore, type RoutinePeriod } from './data';
import { completedSets, completedPosture, setExercise, type Step } from './postureModel';
import { description } from './PosturePlanner';
import './posture.css';

export function PeriodIcon({period}: {period: RoutinePeriod}) {
  const Icon = period === 'morning' ? Sun : Moon;
  return <span className="routine-symbol" data-period={period}><Icon aria-hidden size={22}/></span>;
}

export function Ring({fraction, children}: {fraction: number; children: React.ReactNode}) {
  return <div className="routine-ring">
    <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" strokeWidth="5">
      <circle cx="50" cy="50" r="46" stroke="currentColor" opacity=".14"/>
      <circle cx="50" cy="50" r="46" pathLength="100" stroke="currentColor" strokeLinecap="round"
        strokeDasharray="100" strokeDashoffset={100 - 100 * Math.max(0, Math.min(1, fraction))}/>
    </svg>
    <div>{children}</div>
  </div>;
}

export function RoutineList({store, date, period, steps}: {
  store: FitnessStore; date: string; period: RoutinePeriod; steps: Step[];
}) {
  const [completedAt,finish] = React.useState<number>();
  const [effective,select] = React.useState('');
  const selected = effective || dayKey();
  const duplicate = !!completedAt && selected !== date && postureProgress(store.account,store.data.days?.[selected] ?? {},selected)
    .some(r=>r.period===period && r.complete);
  const checked = completedPosture(store.data.days?.[date] ?? {}, period);
  return <>
    {completedAt && <FormDialog open title="Postür Tamamlandı" saving={store.saving}
      onClose={()=>finish(undefined)} submitDisabled={duplicate || !validDate(selected,dayKey())}
      onSave={async ()=>{
        if (!validDate(selected,dayKey()) || duplicate) return false;
        (store as PostureStore).recordSet({...setRecord(selected,period,steps[0],steps[0].sets),
          session:{steps,source:date,baseline:{},completedAt,createdAt:Date.now()}});
        return true;
      }}>
      <p>{periods[period]} · {steps.length} hareket</p>
      <label>Tarihi Değiştir · {selected===dayKey()?'Bugün':selected}
        <input type="date" min="2000-01-01" max={dayKey()} value={selected} onChange={e=>select(e.target.value)}/>
      </label>
      {duplicate && <p>Bu tarihte bu rutin zaten tamamlanmış.</p>}
    </FormDialog>}
    <ul className="routine-list">{steps.map(x => {
    const done = checked.includes(x.exercise);
    const Mark = done ? CircleCheck : Circle;
    const count = completedSets(store.data.days?.[date] ?? {}, period, x);
    const content = <span><b>{x.name}</b><small>{description(x)}{count > 0 && ' · ' + count + '/' + x.sets + ' set tamamlandı'}</small></span>;
    return <li key={x.exercise}>
      <button type="button" aria-label={x.name + ' tamamlandı'} aria-pressed={done}
        disabled={(!done && !!x.seconds && x.sides) || store.saving || store.status !== 'ready'}
        onClick={() => {
          if (!done && 'recordSet' in store && steps.every(s=>s===x || checked.includes(s.exercise))) {
            select('');
            finish(Date.now());
            return;
          }
          if (done || x.sets === 1 || confirm(x.name + ' · Tüm setleri tamamladın mı?'))
            void setExercise(store, date, period, x.exercise, !done);
        }}>
        <Mark size={23} aria-hidden/>
      </button>
      {x.instructions || x.note ? <details>
        <summary>{content}<ChevronDown size={18} aria-hidden/></summary>
        {x.instructions && <p>{x.instructions}</p>}
        {x.note && <p>Notum · {x.note}</p>}
      </details> : content}
      <TutorialButton step={x}/>
    </li>;
  })}</ul></>;
}
