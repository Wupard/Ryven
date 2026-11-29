import React, { useState } from 'react';
import { FitnessStore, Goals, dateLabel, dayKey, offsetDate, totals } from './data';
import { MotionList } from './MotionList';
import { Feedback, Field, FormDialog, Icon, Meter, Title } from './ui';

const format = new Intl.NumberFormat('en-US');
const targets = [
  ['protein', 'Protein', '#99dec2'],
  ['carbs', 'Karbonhidrat', '#b9cee9'],
  ['fat', 'Yağ', '#d8c6ad'],
] as const;

export function NutritionSummary({ intake, goals, large }: { intake: Goals; goals?: Goals; large?: boolean }) {
  const percent = goals?.kcal ? Math.round(intake.kcal / goals.kcal * 100) : undefined;
  const ring = <svg className="nutrition-ring" viewBox="0 0 120 120" role="img" aria-label={percent === undefined ? 'Kalori hedefi yok' : `Kalori hedefinin yüzde ${percent} kadarı`}>
    <circle cx="60" cy="60" r="49" fill="none" stroke="#393c47" strokeWidth="12" />
    <circle className="nutrition-ring-value" data-empty={!percent} cx="60" cy="60" r="49" pathLength="100" fill="none" stroke="#98e0c5"
      strokeWidth="12" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100 - Math.min(100, Math.max(0, percent ?? 0))}
      transform="rotate(-90 60 60)" />
    {large && <>
      <text x="60" y="53" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="700">{format.format(intake.kcal)}</text>
      <text x="60" y="70" textAnchor="middle" fill="#b9bdc9" fontSize="10">/ {goals?.kcal ? format.format(goals.kcal) : '—'} kcal</text>
    </>}
    <text x="60" y={large ? 87 : 65} textAnchor="middle" fill={large ? '#a4e3cb' : '#fff'} fontSize={large ? 12 : 20} fontWeight="600">
      {percent === undefined ? '—' : `%${percent}`}
    </text>
  </svg>;
  const macros = targets.map(([key, label, color]) => <React.Fragment key={key}>
    <div className="row between macroline">
      <span>{large && <span className="macro-dot" style={{ background: color }} />}{label}</span>
      <span>{intake[key]} / {goals?.[key] ?? '—'} g</span>
    </div>
    {!large && <Meter percent={goals?.[key] ? intake[key] / goals[key] * 100 : 0} color={color} />}
  </React.Fragment>);
  return large
    ? <article className="card nutritionhero">{ring}<div className="grow">{macros}</div></article>
    : <article className="card macro">
      <div className="macrohead"><div><Title icon="flame">Makrolar</Title>
        <div className="value">{format.format(intake.kcal)} <span className="unit">/ {goals?.kcal ? format.format(goals.kcal) : '—'} kcal</span></div>
      </div>{ring}</div>{macros}
    </article>;
}

function mealIllustration(name: string) {
  const label = name.toLocaleLowerCase('tr').trim();
  if (label.startsWith('kahvaltı')) return `${import.meta.env.BASE_URL}fitness/meal-0.webp`;
  if (label.startsWith('öğle')) return `${import.meta.env.BASE_URL}fitness/meal-1.webp`;
  if (label.startsWith('akşam')) return `${import.meta.env.BASE_URL}fitness/meal-2.webp`;
  return undefined;
}

function readGoals(form: FormData): Goals {
  return { kcal: Number(form.get('kcal')), protein: Number(form.get('protein')), carbs: Number(form.get('carbs')), fat: Number(form.get('fat')) };
}

export function Nutrition({ store, onBack }: { store: FitnessStore; onBack: () => void }) {
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<{ kind: 'meal' | 'quick' | 'goals' | 'date'; open: boolean }>({ kind: 'meal', open: false });
  const dialog = form.kind;
  const setDialog = (kind: typeof dialog) => setForm({ kind, open: true });
  const [removing, setRemoving] = useState<string>();
  const selected = offsetDate(offset);
  const key = dayKey(selected);
  const meals = store.data.days?.[key]?.meals ?? [];
  const intake = totals(meals);
  return <section className="page" aria-label="Beslenme">
    <div className="sectionhead">
      <button className="round mobileonly" aria-label="Ana Sayfa" onClick={onBack}><Icon name="back" /></button>
      <h1>Beslenme</h1>
      <button className="round" aria-label="Gün seç" onClick={() => setDialog('date')}><Icon name="calendar" /></button>
    </div>
    <div className="row datefilter">
      <button className="round" aria-label="Önceki gün" onClick={() => setOffset(offset - 1)}><Icon name="back" size={19} /></button>
      <span>{offset === 0 ? 'Bugün, ' : ''}{dateLabel(selected).split(' ').slice(0, 2).join(' ')}</span>
      <button className="round" aria-label="Sonraki gün" onClick={() => setOffset(offset + 1)}><Icon name="chevron" size={19} /></button>
    </div>
    <div className="pagegrid">
      <div className="stack">
        <NutritionSummary intake={intake} goals={store.data.goals} large />
        <div className="actions">
          <button onClick={() => setDialog('meal')}><Icon name="plus" />Öğün Ekle</button>
          <button onClick={() => setDialog('quick')}><Icon name="barcode" />Hızlı Ekle</button>
          <button disabled title="Barkod taraması bağlı değil"><Icon name="scan" />Tarama</button>
          <button onClick={() => setDialog('goals')}><Icon name="calendar" />Plan</button>
        </div>
        <article className="card meals"><div className="row between">
          <h2>{offset === 0 ? 'Bugünkü Öğünler' : 'Öğünler'}</h2><span className="muted">{format.format(intake.kcal)} kcal</span>
        </div>
          <MotionList className="stack" rows={meals.map(meal => {
            const image = mealIllustration(meal.name);
            return <div key={meal.id} className="meal">
            {image ? <img src={image} alt="" /> : <div className="meal-symbol"><Icon name="food" /></div>}<div className="grow">
              <div className="row between"><h3>{meal.name}</h3><small>{meal.kcal} kcal</small></div>
              <small>P: {meal.protein} g　K: {meal.carbs} g　Y: {meal.fat} g</small>
            </div>
            <button aria-label={`${meal.name} öğününü sil`} onClick={() => setRemoving(meal.id)}>×</button>
          </div>; })} empty={<p className="empty">Bu gün için öğün kaydı yok.</p>} />
        </article>
      </div>
      <aside className="stack nutrition-aside"><NutritionSummary intake={intake} goals={store.data.goals} />
        <article className="card"><Title icon="calendar">Beslenme planı</Title><button className="secondary" onClick={() => setDialog('goals')}>Hedefleri düzenle</button></article>
      </aside>
    </div>
    <FormDialog open={form.open} title={{ meal: 'Öğün Ekle', quick: 'Hızlı Ekle', goals: 'Günlük hedefler', date: 'Gün seç' }[dialog]}
      onClose={() => setForm(current => ({ ...current, open: false }))} saving={store.saving} onSave={async form => {
        if (dialog === 'date') {
          const [year, month, date] = String(form.get('date')).split('-').map(Number);
          const now = new Date();
          setOffset(Math.round((Date.UTC(year, month - 1, date) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000));
          return true;
        }
        const values = readGoals(form);
        if (dialog === 'goals') return store.write(previous => ({ ...previous, goals: values }));
        const name = String(form.get('name')).trim();
        if (!name) return false;
        const meal = { ...values, id: crypto.randomUUID(), name };
        return store.updateDay(key, previous => ({ ...previous, meals: [...previous.meals ?? [], meal] }));
      }}>
      {dialog === 'date' ? <label key={dialog}>Tarih<input name="date" type="date" required defaultValue={key} /></label> : <React.Fragment key={dialog}>
        {dialog !== 'goals' && <Field label="Öğün adı" name="name" text />}
        <Field label="Kalori (kcal)" name="kcal" value={dialog === 'goals' ? store.data.goals?.kcal : undefined} />
        {targets.map(([name, label]) => <Field key={name} name={name} label={label + ' (g)'}
          value={dialog === 'goals' ? store.data.goals?.[name] : dialog === 'quick' ? 0 : undefined} />)}
        <Feedback message={store.error} />
      </React.Fragment>}
    </FormDialog>
    <FormDialog open={!!removing} title="Öğünü sil" onClose={() => setRemoving(undefined)} saving={store.saving}
      onSave={() => store.updateDay(key, previous => ({ ...previous, meals: previous.meals?.filter(meal => meal.id !== removing) ?? [] }))}>
      <p>Bu öğün seçili günün kayıtlarından kaldırılacak.</p><Feedback message={store.error} />
    </FormDialog>
  </section>;
}
