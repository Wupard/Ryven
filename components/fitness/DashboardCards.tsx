import React, { useState } from 'react';
import { labels, layout, periodReport, type Layout, type CardId } from './dashboardModel';
import type { FitnessStore } from './data';
import { metric } from './trainingMetrics';
import { FormDialog, Feedback } from './ui';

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
      open
      title="Ana sayfayı düzenle"
      onClose={close}
      saving={store.saving}
      onSave={() => store.updateAccount((prev) => ({ dashboard: { ...prev.dashboard, ...draft } }))}
    >
      {draft.order.map((id, i) => {
        const pinned = draft.pinned.includes(id);
        return (
          <div className="stack" key={id}>
            <strong>{labels[id]}</strong>
            <div className="dashboard-actions">
              {[-1, 1].map((d) => (
                <button
                  type="button"
                  className="secondary"
                  key={d}
                  disabled={!draft.order[i + d] || draft.pinned.includes(draft.order[i + d]) !== pinned}
                  aria-label={labels[id] + (d < 0 ? ' yukarı' : ' aşağı')}
                  onClick={() => move(i, d)}
                >
                  {d < 0 ? '↑' : '↓'}
                </button>
              ))}
              <button
                type="button"
                className="secondary"
                aria-pressed={pinned}
                onClick={() => toggle('pinned', id)}
              >
                {pinned ? 'Sabiti kaldır' : 'Sabitle'}
              </button>
              {!pinned && id !== 'workout' && id !== 'goals' && (
                <button type="button" className="secondary" onClick={() => toggle('hidden', id)}>
                  {draft.hidden.includes(id) ? 'Göster' : 'Gizle'}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <button className="secondary" type="button" onClick={() => set(layout())}>
        Varsayılan düzen
      </button>
      <Feedback message={store.error} />
    </FormDialog>
  );
}
export function PeriodSummary({ store, date }: { store: FitnessStore; date: string }) {
  const [range, select] = useState(30);
  const report = periodReport(store.data.days ?? {}, date, range);
  return (
    <article className="card stack">
      <h2>Gelişim</h2>
      <div className="dashboard-actions">
        {[7, 30, 90].map((n) => (
          <button key={n} className="secondary" aria-pressed={range === n} onClick={() => select(n)}>
            {n} gün
          </button>
        ))}
      </div>
      <p>
        {report.count} antrenman · {report.frequency} aktif gün
      </p>
      <small>
        {report.weight === undefined
          ? 'Kilo farkı için iki ölçüm gerekli.'
          : 'Kilo farkı ' + (report.weight > 0 ? '+' : '') + metric(report.weight) + ' kg'}
      </small>
      {report.waist !== undefined && <small>Son bel çevresi {metric(report.waist)} cm</small>}
    </article>
  );
}
