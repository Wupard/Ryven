import React, { useEffect, useId, useRef, useState } from 'react';
import { clearedWorkoutHistory, FitnessStore, WorkoutEntry } from './data';
import { MovementStats } from './TrainingInsights';
import { MotionList } from './MotionList';
import { Feedback, Field, FormDialog, Icon, Tabs, Title } from './ui';
import { LiftHistory, WorkoutProgram } from './WorkoutProgram';
import { accountPlan, planDayIndex } from './workoutPlan';
import { recordedLifts, recordedNumber, recordedSets, recordedWorkouts, setCountLabel } from './trainingMetrics';
import { clock, useCountdown } from './SessionTimer';

class WorkoutContent extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null } as { error: Error | null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error('Antrenman içeriği yüklenemedi.') };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return <article className="card stack">
      <p role="alert">{this.props.fallback ? 'Kayıt ekranı yüklenemedi. Programı aşağıdan inceleyebilirsin.' : 'Bu antrenman bölümü yüklenemedi.'}</p>
      {this.props.fallback}
      <button type="button" className="secondary" onClick={() => this.setState({ error: null })}>Tekrar dene</button>
      <details>
        <summary>Hata ayrıntısı</summary>
        <code style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
          {(error.stack || error.message).split('\n').slice(0, 4).join('\n')}
        </code>
      </details>
    </article>;
  }
}

function ProgramPreview({ plan, selected }: { plan: FitnessStore['account']['workoutPlan']; selected: number }) {
  const [index, setIndex] = useState(selected);
  const days = accountPlan(plan);
  const day = days[index] ?? days[0];
  return <>
    <label>Program günü<select value={index} onChange={event => setIndex(Number(event.target.value))}>
      {days.map(({ day }, index) => <option key={day} value={index}>{day}</option>)}
    </select></label>
    <h2>{day.name}</h2>
    {day.exercises.length ? <ul className="insight-list">
      {day.exercises.map((exercise, index) => <li key={index} className="logrow">
        <span>{exercise.options.join(' veya ')}</span><b>{exercise.sets} set</b>
      </li>)}
    </ul> : <p className="empty">Bu gün için antrenman planlanmadı.</p>}
  </>;
}

function RestTimer({ deadline, onExtend, onClose }: {
  deadline: number; onExtend: () => void; onClose: () => void;
}) {
  const remaining = useCountdown(deadline) ?? 0;
  return <aside className="card feature-timer" aria-label="Set arası dinlenme">
    <div className="rest-timer-reading">
      <strong role="status">{remaining ? 'Dinlenme' : 'Dinlenme tamamlandı'}</strong>
      <span role="timer" aria-label="Kalan süre">{clock(remaining)}</span>
    </div>
    <div className="rest-timer-actions">
      <button type="button" className="secondary" onClick={onExtend} aria-label="30 saniye ekle">+30 sn</button>
      <button type="button" className="secondary" onClick={onClose}>{remaining ? 'Durdur' : 'Kapat'}</button>
    </div>
  </aside>;
}

export function Workout({ store, date, onBack }: {
  store: FitnessStore; date: string; onBack: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [restDeadline, setRestDeadline] = useState<number>();
  const [editing, setEditing] = useState(false);
  const [planDay, setPlanDay] = useState(() => planDayIndex(date));
  const ready = store.status === 'ready';
  const statusMessage = {
    loading: 'Antrenman kayıtların yükleniyor…',
    offline: 'Çevrimdışısın. Programı inceleyebilirsin. Kayıt eklemek için bağlantını kontrol et.',
    error: 'Antrenman kayıtları alınamadı. Tekrar denemek için sayfayı yenile.',
  };
  return <section className="page workout-page">
    <div className="sectionhead">
      <button className="round mobileonly" aria-label="Ana Sayfa" onClick={onBack}><Icon name="back" /></button>
      <h1>Antrenman</h1>
      <button className="round" aria-label="Antrenman ekle" disabled={!ready} onClick={() => setEditing(true)}><Icon name="plus" /></button>
    </div>
    {!ready && <p className="fitness-status" role="status">{statusMessage[store.status]}</p>}
    <div className="work-tabs"><Tabs labels={['Program', 'Geçmiş', 'İstatistik']} selected={tab} onSelect={setTab} /></div>
    {restDeadline !== undefined && <RestTimer deadline={restDeadline}
      onExtend={() => setRestDeadline(current => Math.max(current ?? 0, Date.now()) + 30_000)}
      onClose={() => setRestDeadline(undefined)} />}
    <WorkoutContent key={tab} fallback={tab === 0 && <ProgramPreview plan={store.account.workoutPlan} selected={planDay} />}>
      {tab === 0 && <WorkoutProgram selected={planDay} onSelect={setPlanDay} date={date} store={store}
        onStartRest={seconds => setRestDeadline(seconds ? Date.now() + seconds * 1000 : undefined)} />}
      {tab === 1 && <WorkoutHistory store={store} date={date} />}
      {tab === 2 && <div className="stack"><article className="card">
        <Title icon="dumbbell">1RM</Title><div className="value">{store.account.lastPr?.oneRepMax ?? '—'} <span className="unit">kg</span></div>
      </article><MovementStats store={store} date={date} /></div>}
    </WorkoutContent>
    <FormDialog open={editing} title="Antrenman ekle" saving={store.saving} submitDisabled={!ready} onClose={() => setEditing(false)} onSave={async form => {
      const name = String(form.get('name')).trim();
      if (!name) return false;
      const minutes = Number(form.get('minutes'));
      const id = crypto.randomUUID();
      const saved = await store.updateDay(String(form.get('date')), previous => ({
        ...previous, workouts: [...previous.workouts ?? [], { id, name, ...(minutes ? { minutes } : {}) }],
      }));
      if (saved) setTab(1);
      return saved;
    }}>
      <Field label="Antrenman adı" name="name" text />
      <label>Tarih<input name="date" type="date" defaultValue={date} max={date} required /></label>
      <Field label="Süre (dakika)" name="minutes" optional max={1440} />
      <Feedback message={store.error} />
    </FormDialog>
  </section>;
}

type HistoryEvent = { id: string; title: string; date: string; details?: string; workout?: WorkoutEntry };

function WorkoutLogDetails({ event, onClose }: { event: HistoryEvent; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const lifts = recordedLifts(event.workout);
  return <dialog ref={dialog} className="dialog workout-log-dialog" aria-labelledby={titleId} onClose={onClose}>
    <div className="row between">
      <h2 id={titleId}>{event.title}</h2>
      <button type="button" aria-label="Kapat" onClick={() => dialog.current?.close()}>×</button>
    </div>
    <p className="muted"><time dateTime={event.date}>{event.date}</time>{event.details && ` · ${event.details}`}</p>
    <div className="stack">
      {!lifts.length && <p className="empty">Bu antrenmanda hareket veya set kaydı yok.</p>}
      {lifts.map((lift, index) => {
        const sets = recordedSets(lift);
        return <section className="lift-record" key={index}>
          <div className="row between"><div><h3>{lift.name}</h3><p className="muted">{lift.group}</p></div></div>
          {sets.length ? <ul>{sets.map((set, setIndex) => {
            const kg = recordedNumber(set.kg);
            return <li key={setIndex}>
              <span>{recordedNumber(set.number) ?? setIndex + 1}. set</span>
              <b>{kg === undefined ? '—' : `${kg.toLocaleString('tr-TR')} kg`}</b>
              <span>{setCountLabel(set)}</span>
            </li>;
          })}</ul> : <p className="muted">Set kaydı yok.</p>}
        </section>;
      })}
    </div>
  </dialog>;
}

function WorkoutHistory({ store, date }: { store: FitnessStore; date: string }) {
  const [clearing, setClearing] = useState(false);
  const [selected, setSelected] = useState<HistoryEvent>();
  const ready = store.status === 'ready';
  const completed: HistoryEvent[] = Object.entries(store.data.days ?? {}).flatMap(([day, entry]) => [
    ...recordedWorkouts(entry).map(workout => ({
      id: workout.id, workout, title: typeof workout.name === 'string' ? workout.name : 'Antrenman', date: day,
      details: typeof workout.minutes === 'number' && workout.minutes ? `${workout.minutes} dk` : '',
    })),
    ...(entry.workout?.completed ? [{ id: day, title: 'Antrenman', date: day, details: '' }] : []),
  ]);
  const history = [...completed, ...(store.account.historyLog ?? []).filter(event => typeof event?.date === 'string')].sort((a, b) => b.date.localeCompare(a.date));
  return <div className="stack"><LiftHistory days={store.data.days} date={date} plan={accountPlan(store.account.workoutPlan)} /><article className="card">
      <div className="row between workout-history-head">
        <Title icon="clock">Antrenman geçmişi</Title>
        {history.length > 0 && <button type="button" className="secondary danger-action" disabled={!ready || store.saving}
          onClick={() => setClearing(true)}>Geçmişi temizle</button>}
      </div>
      <MotionList rows={history.map((event, index) => <button type="button" className="logrow workout-log-button"
        key={JSON.stringify([event.date, event.id, index])} aria-haspopup="dialog" onClick={() => setSelected(event)}
        data-motion-version={`${event.title}|${event.date}|${event.details ?? ''}`}>
        <span>{event.title} · {event.date}</span>{event.details && <b>{event.details}</b>}<Icon name="chevron" size={16} />
      </button>)} empty={<p className="empty">Henüz antrenman kaydı yok.</p>} />
    </article>
    {selected && <WorkoutLogDetails event={selected} onClose={() => setSelected(undefined)} />}
    <FormDialog open={clearing} title="Antrenman geçmişi temizlensin mi?" submitLabel="Geçmişi sil"
      onClose={() => setClearing(false)} saving={store.saving} submitDisabled={!ready} onSave={() => store.updateAccount(clearedWorkoutHistory)}>
      <p>Antrenman ve kaldırış kayıtları hesabından kalıcı olarak silinecek.</p>
      <Feedback message={store.error} />
    </FormDialog>
  </div>;
}
