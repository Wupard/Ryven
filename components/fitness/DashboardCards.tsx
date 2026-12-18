import React, { useState } from 'react';
import { labels, layout, type CardId } from './dashboardModel';
import type { FitnessStore } from './data';
import { ArrowUp, ArrowDown, Eye, EyeOff, Pin, RotateCcw } from 'lucide-react';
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

export {PeriodSummary} from './ProgressCard';
