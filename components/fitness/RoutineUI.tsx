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
  const checked = completedPosture(store.data.days?.[date] ?? {}, period);
  return <ul className="routine-list">{steps.map(x => {
    const done = checked.includes(x.exercise);
    const Mark = done ? CircleCheck : Circle;
    const count = completedSets(store.data.days?.[date] ?? {}, period, x);
    const content = <span><b>{x.name}</b><small>{description(x)}{count > 0 && ' · ' + count + '/' + x.sets + ' set tamamlandı'}</small></span>;
    return <li key={x.exercise}>
      <button type="button" aria-label={x.name + ' tamamlandı'} aria-pressed={done}
        disabled={(!done && !!x.seconds && x.sides) || store.saving || store.status !== 'ready'}
        onClick={() => {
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
  })}</ul>;
}
