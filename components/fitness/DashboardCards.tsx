import React, { useState } from 'react';
import { labels, layout, periodReport, type CardId } from './dashboardModel';
import type { FitnessStore } from './data';
import { metric } from './trainingMetrics';
import { ArrowUp, ArrowDown, Eye, EyeOff, Pin, RotateCcw } from 'lucide-react';
import { accountPlan } from './workoutPlan';
import { FormDialog, Feedback, Icon } from './ui';

const icons = {
  workout: 'dumbbell', posture: 'person', nutrition: 'food', progress: 'chart', record: 'flame', strength: 'muscle',
} as const;

export function Personalize({ store, close }: { store: FitnessStore; close: () => void }) {
  const [draft, set] = useState(() => layout(store.account.dashboard));
  function move(i: number, d: number) {
    const order = [...draft.order];
    order.splice(i + d, 0, ...order.splice(i, 1));
    set(layout({ ...draft, order }));
  }
  function toggle(key: 'pinned' | 'hidden', id: CardId) {
    const items = draft[key];
    set(layout({ ...draft, [key]: items.includes(id) ? items.filter((x) => x !== id) : [...items, id] }));
  }
  return (
    <FormDialog
      className="home-editor"
      open
      title="Ana sayfayı düzenle"
      onClose={close}
      saving={store.saving}
      onSave={() => store.updateAccount((prev) => ({ dashboard: { ...prev.dashboard, ...draft } }))}
    >
      <small>Kartları sırala, üste sabitle veya gizle.</small>
      <div className="editor-list">
        {draft.order.map((id, i) => {
          const pinned = draft.pinned.includes(id);
          const hidden = draft.hidden.includes(id);
          return (
            <div className="editor-item" key={id} data-hidden={hidden}>
              <strong><Icon name={icons[id]} size={19} />{labels[id]}</strong>
              <div className="editor-tools">
                {[-1, 1].map((d) => (
                  <button type="button" key={d}
                    disabled={!draft.order[i + d] || draft.pinned.includes(draft.order[i + d]) !== pinned}
                    aria-label={labels[id] + (d < 0 ? ' yukarı' : ' aşağı')}
                    onClick={() => move(i, d)}>
                    {d < 0 ? <ArrowUp size={18} /> : <ArrowDown size={18} />}
                  </button>
                ))}
                <button type="button" aria-pressed={pinned} aria-label={labels[id] + ' kartını sabitle'}
                  onClick={() => toggle('pinned', id)}>
                  <Pin size={18} />
                </button>
                <button type="button" disabled={pinned || id === 'workout'}
                  aria-label={labels[id] + (hidden ? ' kartını göster' : ' kartını gizle')}
                  onClick={() => toggle('hidden', id)}>
                  {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button className="secondary" type="button" onClick={() => set(layout())}>
        <RotateCcw size={16} /> Varsayılan düzene dön
      </button>
      <Feedback message={store.error} />
    </FormDialog>
  );
}

const shortDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });

export function PeriodSummary({ store, date, onOpen }: { store: FitnessStore; date: string; onOpen: () => void }) {
  const [range, select] = useState(30);
  const report = periodReport(store.data.days ?? {}, date, range, accountPlan(store.account.workoutPlan));
  return (
    <article className="card stack home-period">
      <h2>
        <button type="button" onClick={onOpen}>
          Gelişim <Icon name="chevron" size={22} />
        </button>
      </h2>
      <div className="period-options" role="group" aria-label="Gelişim dönemi">
        {[7, 30, 90].map((n) => (
          <button type="button" key={n} aria-pressed={range === n} onClick={() => select(n)}>
            {n} gün
          </button>
        ))}
      </div>
      <div className="stack" aria-live="polite" aria-atomic="true">
        <small>{shortDate.formatRange(new Date(report.from + 'T12:00:00'), new Date(date + 'T12:00:00'))}</small>
        <div className="period-stats">
          <div><strong>{report.count}</strong><small>Antrenman</small></div>
          <div><strong>{report.frequency}</strong><small>Aktif gün</small></div>
          <div><strong>{report.weight === undefined ? '—' :
            (report.weight > 0 ? '+' : '') + metric(report.weight) + ' kg'}</strong><small>Kilo farkı</small></div>
        </div>
        {!report.count && <small>Bu dönemde tamamlanan antrenman yok.</small>}
        {report.weight === undefined && <small>Kilo farkı için bu dönemde iki ölçüm gerekli.</small>}
        {report.waist !== undefined && <small>Son bel çevresi {metric(report.waist)} cm</small>}
      </div>
      <button type="button" className="home-link" onClick={onOpen}>
        Gelişimi incele <Icon name="chevron" size={16} />
      </button>
    </article>
  );
}
