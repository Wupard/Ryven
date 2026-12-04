import React, { useState } from 'react';
import './expressiveFinal.css';
import { Day, FitnessStore, posturePlan, RoutinePeriod, RoutineStep, toggleItem } from './data';
import { clock, useCountdown } from './SessionTimer';
import { Check, Feedback, FormDialog, Icon, Meter, Title } from './ui';

const periods: Record<RoutinePeriod, string> = { morning: 'Sabah', evening: 'Akşam' };
const defaultRoutines: Record<RoutinePeriod, RoutineStep[]> = {
  morning: posturePlan.map((_, exercise) => ({ exercise, seconds: 60 })),
  evening: [2, 3, 4].map(exercise => ({ exercise, seconds: 60 })),
};
const notes = [
  'Başını öne eğmeden çeneni hafifçe geriye çek.',
  'Kollarını duvar boyunca rahat ettiğin aralıkta kaldırıp indir.',
  'Üst sırtını yavaşça aç. Hareketi belinden zorlamadan yap.',
  'Ön kolunu kapı pervazına koy ve göğsünde hafif gerilme hissedene kadar öne ilerle.',
  'Pelvisini hafifçe geriye al ve gövden dik kalırken öne ilerle.',
  'Ayakların yerdeyken kalçanı kaldır ve kontrollü biçimde geri indir.',
];

export function completedPosture(day: Day, period: RoutinePeriod) {
  return day.postureRoutines?.[period] ?? (period === 'morning' ? day.posture ?? [] : []);
}

export function postureRoutine(account: FitnessStore['account'], period: RoutinePeriod) {
  return (account.routines ?? defaultRoutines)[period];
}

export function postureProgress(account: FitnessStore['account'], day: Day) {
  const counts = (Object.keys(periods) as RoutinePeriod[]).map(period => {
    const completed = completedPosture(day, period);
    const steps = postureRoutine(account, period);
    return { period, done: steps.filter(step => completed.includes(step.exercise)).length, total: steps.length };
  });
  return counts;
}

export function PostureSummary({ day, account, open }: {
  day: Day; account: FitnessStore['account']; open?: () => void;
}) {
  return <article className="card posture stack">
    <div className="row between"><Title icon="person">Postür</Title>
      {open && <button className="round" aria-label="Postür rutinini aç" onClick={open}><Icon name="chevron" size={20} /></button>}
    </div>
    {postureProgress(account, day).map(({ period, done, total }) => <div key={period}>
      <div className="row between"><strong>{periods[period]}</strong><span>{done}/{total}</span></div>
      <Meter percent={total ? Math.round(done / total * 100) : 0} />
    </div>)}
  </article>;
}

function RoutineEditor({ store, period, steps, onClose }: {
  store: FitnessStore; period: RoutinePeriod; steps: RoutineStep[]; onClose: () => void;
}) {
  const [order, setOrder] = useState(() => [...steps.map(step => step.exercise),
    ...posturePlan.flatMap((_, index) => steps.some(step => step.exercise === index) ? [] : [index])]);
  const [values, setValues] = useState(() => Object.fromEntries(steps.map(step => [step.exercise, String(step.seconds)])));
  const [error, setError] = useState('');
  function move(index: number, offset: number) {
    const next = [...order];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setOrder(next);
  }
  return <FormDialog open title={`${periods[period]} rutinini düzenle`} onClose={onClose} saving={store.saving}
    onSave={async () => {
      const updated = order.filter(exercise => exercise in values).map(exercise => ({ exercise, seconds: Number(values[exercise]) }));
      if (!updated.length || updated.some(step => !Number.isInteger(step.seconds) || step.seconds < 5 || step.seconds > 300)) {
        setError('En az bir hareket seç ve süreleri 5–300 saniye arasında gir.');
        return false;
      }
      setError('');
      return store.updateAccount(account => ({ routines: { ...(account.routines ?? defaultRoutines), [period]: updated } }));
    }}>
    {order.map((exercise, index) => <fieldset className="feature-fields" key={exercise}>
      <legend>{posturePlan[exercise][0]}</legend>
      <div className="feature-actions">
        <button type="button" className="secondary" aria-pressed={exercise in values} onClick={() => {
          setValues(previous => {
            const next = { ...previous };
            if (exercise in next) delete next[exercise];
            else next[exercise] = '60';
            return next;
          });
        }}>{exercise in values ? 'Rutinden çıkar' : 'Rutine ekle'}</button>
        <button type="button" className="secondary" disabled={index === 0} onClick={() => move(index, -1)}>Yukarı</button>
        <button type="button" className="secondary" disabled={index === order.length - 1} onClick={() => move(index, 1)}>Aşağı</button>
      </div>
      {exercise in values && <label>Süre (sn)<input type="number" min={5} max={300}
        value={values[exercise]} onChange={event => setValues({ ...values, [exercise]: event.target.value })} /></label>}
    </fieldset>)}
    <Feedback message={error || store.error} />
  </FormDialog>;
}

export function Posture({ store, date, onAppearance }: { store: FitnessStore; date: string; onAppearance: () => void }) {
  const [period, setPeriod] = useState<RoutinePeriod>('morning');
  const [editing, setEditing] = useState(false);
  const [session, setSession] = useState<{ steps: RoutineStep[]; index: number; deadline: number }>();
  const [finished, setFinished] = useState(false);
  const remaining = useCountdown(session?.deadline);
  const day = store.data.days?.[date] ?? {};
  const steps = postureRoutine(store.account, period);
  const complete = completedPosture(day, period);
  const current = session?.steps[session.index];
  const next = session?.steps[(session?.index ?? 0) + 1];
  const disabled = store.saving || store.status !== 'ready';

  function saveStep(exercise: number, toggle: boolean) {
    return store.updateDay(date, previous => {
      const saved = completedPosture(previous, period);
      const updated = toggle ? toggleItem(saved, exercise) : [...new Set([...saved, exercise])];
      return { ...previous, postureRoutines: { ...previous.postureRoutines, [period]: updated } };
    });
  }

  async function finishStep() {
    if (!session || !current || !await saveStep(current.exercise, false)) return;
    if (next) setSession({ ...session, index: session.index + 1, deadline: Date.now() + next.seconds * 1000 });
    else {
      setSession(undefined);
      setFinished(true);
    }
  }

  const counts=postureProgress(store.account,day);
  const done=counts.reduce((sum,c)=>sum+c.done,0),total=counts.reduce((sum,c)=>sum+c.total,0);
  const percent=total?Math.round(done/total*100):0;
  return <section className="page eb-screen ef-posture"><header className="eb-heading"><div><small>RYVEN · GÜNLÜK RUTİN</small><h1>Postür</h1><small>Sabah ve akşam rutinlerin</small></div><button type="button" className="eb-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings"/></button></header><section className="eb-hero"><small>Bugünkü ilerleme</small><div className="eb-row"><div><div className="eb-big">%{percent}</div><p>{done} / {total} hareket tamamlandı</p></div><span className="eb-symbol"><Icon name="person" size={34}/></span></div><Meter percent={percent} color="var(--nav-primary)"/></section><div className="eb-macros"><article><small>Sabah</small><strong>{counts[0].done}/{counts[0].total}</strong></article><article><small>Akşam</small><strong>{counts[1].done}/{counts[1].total}</strong></article><article><small>Toplam</small><strong>{done}</strong></article></div><div className="stack posturelist">
      <div className="ef-routine-tabs">
        {(Object.keys(periods) as RoutinePeriod[]).map(item => <button type="button" className="secondary" key={item}
          aria-pressed={period === item} disabled={!!session || store.saving}
          onClick={() => { setPeriod(item); setFinished(false); }}>{periods[item]}</button>)}
        <button type="button" className="secondary" disabled={disabled || !!session} onClick={() => setEditing(true)}>Rutini düzenle</button>
      </div>
      {current && session ? <article className="card stack">
        <p className="muted">{session.index + 1}/{session.steps.length} · {periods[period]} rutini</p>
        <h2>{posturePlan[current.exercise][0]}</h2>
        <p>{notes[current.exercise]}</p>
        <strong role="timer">{clock(Math.min(current.seconds, remaining ?? current.seconds))}</strong>
        {next && <p className="muted">Sıradaki hareket · {posturePlan[next.exercise][0]}</p>}
        <div className="feature-actions">
          <button type="button" className="secondary" disabled={disabled} onClick={() => void finishStep()}>
            {next ? 'Tamamla ve ilerle' : 'Rutini tamamla'}</button>
          <button type="button" className="secondary" disabled={store.saving} onClick={() => setSession(undefined)}>Seansı bitir</button>
        </div>
      </article> : <>
        {finished && <p role="status">Rutin tamamlandı.</p>}
        <button type="button" className="secondary" disabled={!steps.length || disabled} onClick={() => {
          setFinished(false);
          setSession({ steps, index: 0, deadline: Date.now() + steps[0].seconds * 1000 });
        }}>Rutini başlat</button>
        {steps.map(({ exercise, seconds }) => {
          const done = complete.includes(exercise);
          return <button type="button" key={exercise} className={`exercise${done ? ' done' : ''}`} aria-pressed={done}
            disabled={disabled} onClick={() => { void saveStep(exercise, true); }}>
            <Icon name="person" size={34} /><div className="grow"><h3>{posturePlan[exercise][0]}</h3>
              <small>{seconds} sn · {posturePlan[exercise][1]}</small></div><Check done={done} />
          </button>;
        })}
        <button type="button" className="secondary" disabled={disabled || !complete.length}
          onClick={() => { void store.updateDay(date, previous => ({
            ...previous, postureRoutines: { ...previous.postureRoutines, [period]: [] },
          })); }}>Rutini sıfırla</button>
      </>}
      <Feedback message={store.error} />
      {editing && <RoutineEditor store={store} period={period} steps={steps} onClose={() => setEditing(false)} />}
    </div>
  </section>;
}
