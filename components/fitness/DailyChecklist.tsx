import { useState } from 'react';
import type { ViewState } from '../../types';
import { DailyTask, DailyTaskSettings, FitnessStore } from './data';
import { postureProgress } from './PostureRoutines';
import { Check, Feedback, FormDialog, Icon, Title } from './ui';

const defaultTasks = [
  { id: 'workout', label: 'Antrenman kaydı yap' },
  { id: 'nutrition', label: 'Beslenme kaydı yap' },
  { id: 'posture', label: 'Postür rutinini uygula' },
  { id: 'water', label: 'Su hedefini tamamla' },
] as const;
const defaultSettings: DailyTaskSettings = { enabledDefaults: defaultTasks.map(task => task.id), custom: [] };

export function DailyChecklist({ store, date, onNavigate }: {
  store: FitnessStore; date: string; onNavigate: (view: ViewState) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState<DailyTask[]>([]);
  const settings = store.account.dailyTasks ?? defaultSettings;
  const day = store.data.days?.[date] ?? {};
  const canWrite = store.status === 'ready' && !store.saving;
  const done = {
    workout: !!(day.workout?.completed || day.workouts?.length),
    nutrition: !!day.meals?.length,
    posture: postureProgress(store.account, day, date).some(routine => routine.total > 0 && routine.done === routine.total),
    water: !!day.water,
  };
  const defaults = defaultTasks.filter(task => settings.enabledDefaults.includes(task.id));

  return <article className="card daily">
    <div className="row between daily-heading">
      <Title icon="calendar">Bugün</Title>
      <button type="button" className="round card-control" aria-label="Günlük görevleri düzenle"
        title="Günlük görevleri düzenle" aria-haspopup="dialog" disabled={!canWrite} onClick={() => {
          setCustom(settings.custom);
          setEditing(true);
        }}><Icon name="settings" size={18} /></button>
    </div>
    <div className="checklist">
      {defaults.map(({ id, label }) => <button type="button" key={id} className={done[id] ? 'done' : ''}
        aria-pressed={id === 'water' ? done[id] : undefined} disabled={id === 'water' && !canWrite} onClick={() => {
          if (id === 'water') void store.updateDay(date, previous => ({ ...previous, water: !previous.water }));
          else onNavigate(id);
        }}><Check done={done[id]} />{label}</button>)}
      {settings.custom.map(task => {
        const checked = day.completedTasks?.includes(task.id) ?? false;
        return <button type="button" key={task.id} className={checked ? 'done' : ''} aria-pressed={checked}
          disabled={!canWrite} onClick={() => store.updateDay(date, previous => {
            const completed = previous.completedTasks ?? [];
            return { ...previous, completedTasks: completed.includes(task.id)
              ? completed.filter(id => id !== task.id) : [...completed, task.id] };
          })}><Check done={checked} />{task.label}</button>;
      })}
      {!defaults.length && !settings.custom.length && <p className="muted">Henüz görev seçmedin.</p>}
    </div>
    {editing && <FormDialog open title="Günlük görevleri düzenle" saving={store.saving}
      submitDisabled={store.status !== 'ready'} onClose={() => setEditing(false)} onSave={form => {
        const cleaned = custom.map(task => ({ ...task, label: task.label.trim() }));
        if (cleaned.some(task => !task.label)) return Promise.resolve(false);
        return store.updateAccount(() => ({
          dailyTasks: { enabledDefaults: form.getAll('defaultTask').map(String), custom: cleaned },
        }));
      }}>
      <fieldset className="daily-task-options">
        <legend>Hazır görevler</legend>
        {defaultTasks.map(task => <label key={task.id}>
          <input type="checkbox" name="defaultTask" value={task.id} defaultChecked={settings.enabledDefaults.includes(task.id)} />
          {task.label}
        </label>)}
      </fieldset>
      <fieldset className="daily-task-options">
        <legend>Kendi görevlerim</legend>
        {custom.map((task, index) => <div className="daily-task-editor" key={task.id}>
          <label>Görev {index + 1}<input type="text" value={task.label} maxLength={100} required pattern=".*\S.*"
            onChange={event => {
              const label = event.currentTarget.value;
              setCustom(previous => previous.map(item => item.id === task.id ? { ...item, label } : item));
            }} /></label>
          <button type="button" className="round card-control" aria-label={`${index + 1}. görevi kaldır`}
            onClick={() => setCustom(previous => previous.filter(item => item.id !== task.id))}>×</button>
        </div>)}
        <button className="secondary" type="button" onClick={() => {
          const id = crypto.randomUUID();
          setCustom(previous => [...previous, { id, label: '' }]);
        }}><Icon name="plus" size={16} /> Görev ekle</button>
      </fieldset>
      <Feedback message={store.error} />
    </FormDialog>}
  </article>;
}
