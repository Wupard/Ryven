import React from 'react';
import type { FitnessStore } from './data';
import { Feedback, FormDialog } from './ui';

export function WeightEntryDialog({ store, date, onClose }: {
  store: FitnessStore;
  date: string;
  onClose: () => void;
}) {
  return (
    <FormDialog open title="Kilo kaydet" saving={store.saving} onClose={onClose} onSave={async form => {
      const weight = Number(String(form.get('weight') ?? '').replace(',', '.'));
      if (!Number.isFinite(weight) || weight < 1 || weight > 500) return false;
      return store.updateDay(date, previous => ({ ...previous, measurement: { ...previous.measurement, weight } }));
    }}><label>Bugünkü vücut ağırlığı (kg)<input name="weight" type="number" inputMode="decimal" min="1" max="500" step="0.1" required defaultValue={store.data.days?.[date]?.measurement?.weight}/></label>
      <small>Bugüne ait mevcut kilo kaydı varsa güncellenir.</small><Feedback message={store.error}/></FormDialog>
  );
}
