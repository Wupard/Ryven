import React, { useState } from 'react';
import { FitnessStore, Goals, dateLabel, dayKey, offsetDate, totals } from './data';
import { MotionList } from './MotionList';
import './expressiveBatch.css';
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

export function Nutrition({ store, onBack, onAppearance }: { store: FitnessStore; onBack: () => void; onAppearance: () => void }) {
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<{ kind: 'meal' | 'quick' | 'goals' | 'date'; open: boolean }>({ kind: 'meal', open: false });
  const dialog = form.kind;
  const setDialog = (kind: typeof dialog) => setForm({ kind, open: true });
  const [removing, setRemoving] = useState<string>();
  const selected = offsetDate(offset);
  const key = dayKey(selected);
  const meals = store.data.days?.[key]?.meals ?? [];
  const intake = totals(meals);
  const goals = store.data.goals;
  const percent = goals?.kcal ? Math.round(intake.kcal / goals.kcal * 100) : 0;
  const remaining = goals?.kcal ? goals.kcal - intake.kcal : undefined;
  const mealGroups = ['Kahvaltı','Öğle','Akşam','Ara öğün','Diğer'];
  const classify = (name: string) => mealGroups.slice(0,4).find(group => name.toLocaleLowerCase('tr').startsWith(group.toLocaleLowerCase('tr'))) ?? 'Diğer';
  return <section className="page eb-screen eb-diet" aria-label="Beslenme">
    <header className="eb-heading"><div><small>GÜNLÜK BESLENME</small><h1>Diyet</h1></div><button type="button" className="eb-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings" /></button></header>
    <div className="row datefilter"><button className="round" aria-label="Önceki gün" onClick={() => setOffset(offset - 1)}><Icon name="back" size={19} /></button><button type="button" className="secondary" onClick={() => setDialog('date')}>{offset === 0 ? 'Bugün, ' : ''}{dateLabel(selected)}</button><button className="round" aria-label="Sonraki gün" onClick={() => setOffset(offset + 1)}><Icon name="chevron" size={19} /></button></div>
    <section className="eb-hero"><small>Günlük kalori</small><div className="eb-row"><div><div className="eb-big">{format.format(intake.kcal)} <small>kcal</small></div><p>{remaining === undefined ? 'Günlük hedef belirle' : remaining >= 0 ? `${format.format(remaining)} kcal kaldı` : `${format.format(-remaining)} kcal hedef aşıldı`}</p></div><svg className="eb-ring" viewBox="0 0 110 110" role="img" aria-label={`Kalori hedefi yüzde ${percent}`}><circle cx="55" cy="55" r="46" fill="none" stroke="currentColor" opacity=".18" strokeWidth="10"/><circle cx="55" cy="55" r="46" pathLength="100" fill="none" stroke="var(--nav-primary)" strokeWidth="10" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100-Math.max(0,Math.min(100,percent))} transform="rotate(-90 55 55)"/><text x="55" y="60" textAnchor="middle" fill="currentColor" fontSize="18" fontWeight="700">{percent}%</text></svg></div><div className="eb-row eb-calfoot"><span>Günlük hedef<b>{goals?.kcal ?? '—'} kcal</b></span><span>{remaining !== undefined && remaining < 0 ? 'Aşım' : 'Kalan enerji'}<b>{remaining === undefined ? '—' : Math.abs(remaining)} kcal</b></span></div><Meter percent={Math.max(0,Math.min(100,percent))} color="var(--nav-primary)" /></section>
    <div className="eb-section"><h2>Makro besinler</h2><small>Günlük hedef</small></div><div className="eb-macros">{targets.map(([id,label]) => <article key={id}><small>{label}</small><strong>{format.format(intake[id])} g</strong><small>/ {goals?.[id] ?? '—'} g</small><Meter percent={goals?.[id] ? Math.min(100,intake[id]/goals[id]*100) : 0} color="var(--nav-primary)" /></article>)}</div>
    <div className="eb-section"><h2>Öğünler</h2><button type="button" className="eb-primary" onClick={() => setDialog('meal')}>＋ Besin ekle</button></div>
    {mealGroups.map(group => { const entries = meals.filter(meal => classify(meal.name) === group); if(group === 'Diğer' && !entries.length) return null; return <section className="eb-panel" key={group}><div className="eb-row"><h3>{group}</h3><small>{format.format(totals(entries).kcal)} kcal</small></div><MotionList rows={entries.map(meal => <div key={meal.id} className="eb-meal"><div><b>{meal.name}</b><small>{meal.kcal} kcal · P {meal.protein} g · K {meal.carbs} g · Y {meal.fat} g</small></div><button type="button" aria-label={meal.name + ' sil'} onClick={() => setRemoving(meal.id)}>×</button></div>)} empty={<p className="muted">Henüz besin eklenmedi.</p>} /></section>; })}
    <button type="button" className="eb-primary eb-wide" onClick={() => setDialog('goals')}>⚙ Hedefleri düzenle</button>
    <div className="eb-row"><button type="button" className="secondary" onClick={() => setDialog('quick')}>Hızlı ekle</button><button type="button" className="secondary" onClick={onBack}>Ana sayfa</button></div>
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
        const food = String(form.get('name')).trim();
        const category = String(form.get('category') ?? '');
        const name = category && food ? category + ' · ' + food : food;
        if (!name) return false;
        const meal = { ...values, id: crypto.randomUUID(), name };
        return store.updateDay(key, previous => ({ ...previous, meals: [...previous.meals ?? [], meal] }));
      }}>
      {dialog === 'date' ? <label key={dialog}>Tarih<input name="date" type="date" required defaultValue={key} /></label> : <React.Fragment key={dialog}>
        {dialog !== 'goals' && <><label>Öğün<select name="category">{mealGroups.slice(0,4).map(group => <option key={group}>{group}</option>)}</select></label><Field label="Besin adı" name="name" text /></>}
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
