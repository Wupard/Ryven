import React, { useState } from 'react';
import { clearedWorkoutHistory, FitnessStore } from './data';
import { MovementStats } from './TrainingInsights';
import { MotionList } from './MotionList';
import { Feedback, Field, FormDialog, Icon, Tabs, Title } from './ui';
import { LiftHistory, WorkoutProgram } from './WorkoutProgram';
import { accountPlan, planDayIndex } from './workoutPlan';

class WorkoutContent extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <article className="card stack">
      <p role="alert">Bu antrenman bölümü yüklenemedi.</p>
      <button type="button" className="secondary" onClick={() => this.setState({ failed: false })}>Tekrar dene</button>
    </article>;
  }
}

export function Workout({ store, date, onBack }: {
  store: FitnessStore; date: string; onBack: () => void;
}) {
  const [tab, setTab] = useState(0);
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
    <WorkoutContent key={tab}>
      {tab === 0 && <WorkoutProgram selected={planDay} onSelect={setPlanDay} date={date} store={store} />}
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

function WorkoutHistory({ store, date }: { store: FitnessStore; date: string }) {
  const [clearing, setClearing] = useState(false);
  const ready = store.status === 'ready';
  const completed = Object.entries(store.data.days ?? {}).flatMap(([day, entry]) => [
    ...(entry.workouts ?? []).map(workout => ({
      id: workout.id, title: workout.name, date: day, details: workout.minutes ? `${workout.minutes} dk` : '',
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
      <MotionList rows={history.map(event => <div className="logrow" key={event.id}
        data-motion-version={`${event.title}|${event.date}|${event.details ?? ''}`}>
        <span>{event.title} · {event.date}</span>{event.details && <b>{event.details}</b>}
      </div>)} empty={<p className="empty">Henüz antrenman kaydı yok.</p>} />
    </article>
    <FormDialog open={clearing} title="Antrenman geçmişi temizlensin mi?" submitLabel="Geçmişi sil"
      onClose={() => setClearing(false)} saving={store.saving} submitDisabled={!ready} onSave={() => store.updateAccount(clearedWorkoutHistory)}>
      <p>Antrenman ve kaldırış kayıtları hesabından kalıcı olarak silinecek.</p>
      <Feedback message={store.error} />
    </FormDialog>
  </div>;
}
