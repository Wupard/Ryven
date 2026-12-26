import React, { useState } from 'react';
import { FitnessStore, FavoriteMeal, Goals, Meal, dateLabel, dayKey, offsetDate, totals } from './data';
import { foods, searchFoods, portion, type Food } from './foodCatalog';
import './intelligence.css';
import { MotionList } from './MotionList';
import './expressiveBatch.css';
import { Feedback, Field, FormDialog, Icon, Meter } from './ui';

const format = new Intl.NumberFormat('tr-TR');
const targets = [
  ['protein', 'Protein', 'var(--md-primary)'],
  ['carbs', 'Karbonhidrat', 'var(--md-secondary)'],
  ['fat', 'Yağ', 'var(--md-tertiary)'],
] as const;
const mealGroups = ['Kahvaltı', 'Öğle', 'Akşam', 'Ara öğün', 'Diğer'];
const standardMeals = mealGroups.slice(0, 4);
const mealSeparator = ' · ';

function mealCategory(name: string) {
  if (name.startsWith('Diğer' + mealSeparator)) return 'Diğer';
  const normalized = name.toLocaleLowerCase('tr');
  return standardMeals.find(group => normalized.startsWith(group.toLocaleLowerCase('tr'))) ?? 'Diğer';
}


function readGoals(form: FormData): Goals {
  return { kcal: Number(form.get('kcal')), protein: Number(form.get('protein')), carbs: Number(form.get('carbs')), fat: Number(form.get('fat')) };
}

function GoalFields({ values, quick }: { values?: Goals; quick?: boolean }) {
  return <div className="nutrition-fields">
    <Field label="Kalori (kcal)" name="kcal" value={values?.kcal} />
    {targets.map(([name, label]) => <Field key={name} name={name} label={label + ' (g)'} step={0.1}
      value={quick ? 0 : values?.[name]} />)}
  </div>;
}

export function MealEntryDialog({ store, date, quick, onClose }: {
  store: FitnessStore; date: string; quick: boolean; onClose: () => void;
}) {
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState<Food>();
  const [grams,setGrams]=useState('100');
  const [manual,setManual]=useState(false);
  const calculated=selected?portion(selected,Number(grams)):undefined;
  return <FormDialog open title={quick ? 'Makro gir' : 'Besin ara'} onClose={onClose}
    saving={store.saving} submitDisabled={store.status !== 'ready' || (!!selected && !manual && !calculated)} onSave={form => {
      const food = String(form.get('name')??'').trim();
      if (!food) return Promise.resolve(false);
      const macros=readGoals(form);
      if(Object.values(macros).some(n=>!Number.isFinite(n)||n<0))return Promise.resolve(false);
      const meal = { ...macros, id: crypto.randomUUID(), name: `${form.get('category')} · ${food}` };
      return store.updateDay(date, previous => ({ ...previous, meals: [...previous.meals ?? [], meal] }));
    }}>
    <p className="muted nutrition-log-date">{dateLabel(new Date(date + 'T12:00:00'))}</p>
    <label>Öğün<select name="category">{standardMeals.map(group => <option key={group}>{group}</option>)}</select></label>
    {!quick && <div className="intel-food"><label>Besin veri tabanında ara<input autoFocus type="search" value={query} placeholder="Örn. tavuk, pilav, yumurta" onChange={e=>setQuery(e.target.value)}/></label>
      {!selected && query.trim() && !searchFoods(query).length && <p className="muted">Sonuç yok. Aşağıdan besini elle ekleyebilirsin.</p>}
      {!selected && <div className="intel-food-results">{(query.trim()?searchFoods(query):foods.slice(0,6)).slice(0,30).map(f=><button type="button" className="secondary" key={f.name} onClick={()=>{setSelected(f);setManual(false);}}><span>{f.name}</span><small>{f.kcal} kcal/100 g</small></button>)}</div>}
      {selected&&<><div className="intel-heading"><b>{selected.name}</b><button type="button" className="secondary" onClick={()=>{setSelected(undefined);setManual(false);}}>Değiştir</button></div><label>Gramaj (g)<input type="number" required min="1" max="5000" step="1" value={grams} onChange={e=>setGrams(e.target.value)}/></label><label><span><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/> Besin değerlerini elle düzenle</span></label></>}
      <small>Yaklaşık 100 g referans değerleri; yağ, tarif ve marka farklılık gösterebilir. Paketli üründe etiketi esas al.</small></div>}
    <div key={selected?selected.name+grams:'manual'}><Field label="Besin adı" name="name" value={selected?selected.name+' · '+grams+' g':undefined} text /></div>
    {selected&&!manual&&calculated?<><input type="hidden" name="kcal" value={calculated.kcal}/><input type="hidden" name="protein" value={calculated.protein}/><input type="hidden" name="carbs" value={calculated.carbs}/><input type="hidden" name="fat" value={calculated.fat}/><div className="intel-metrics">{[['Kalori',calculated.kcal,'kcal'],['Protein',calculated.protein,'g'],['Karbonhidrat',calculated.carbs,'g'],['Yağ',calculated.fat,'g']].map(([l,v,u])=><div key={l}><small>{l}</small><b>{v} {u}</b></div>)}</div></>:<GoalFields key={(selected?.name??'manual')+String(grams)} values={calculated} quick={!selected&&quick}/>} 
    <Feedback message={store.error} />
  </FormDialog>;
}

function EditMealDialog({ store, date, meal, onClose }: {
  store: FitnessStore; date: string; meal: Meal; onClose: () => void;
}) {
  const category = mealCategory(meal.name);
  const prefix = category + mealSeparator;
  const food = meal.name.toLocaleLowerCase('tr').startsWith(prefix.toLocaleLowerCase('tr'))
    ? meal.name.slice(prefix.length) : meal.name;
  const [error, setError] = useState('');
  return <FormDialog open title="Besin kaydını düzenle" onClose={onClose} saving={store.saving}
    submitDisabled={store.status !== 'ready'} onChange={() => setError('')} onSave={form => {
      const name = String(form.get('name') ?? '').trim();
      const group = String(form.get('category'));
      const macros = readGoals(form);
      if (!name || !mealGroups.includes(group) || Object.values(macros).some(value => !Number.isFinite(value) || value < 0)) {
        setError('Besin adını ve değerlerini kontrol et.');
        return Promise.resolve(false);
      }
      const updatedName = group === category && name === food ? meal.name : group + mealSeparator + name;
      return store.updateDay(date, previous => ({
        ...previous,
        meals: previous.meals?.map(entry => entry.id === meal.id ? { ...entry, ...macros, name: updatedName } : entry) ?? [],
      }));
    }}>
    <p className="muted nutrition-log-date">{dateLabel(new Date(date + 'T12:00:00'))}</p>
    <label>Öğün<select name="category" defaultValue={category}>
      {mealGroups.map(group => <option key={group}>{group}</option>)}
    </select></label>
    <label>Besin adı<input name="name" defaultValue={food} required /></label>
    <GoalFields values={meal} />
    <Feedback message={error || store.error} />
  </FormDialog>;
}

type MealCopy = { source: string; group: string; entries: Meal[] };

function CopyMealDialog({ store, source, group, entries, onClose }: MealCopy & {
  store: FitnessStore; onClose: () => void;
}) {
  const [copies] = useState(() => entries.map(meal => ({ ...meal, id: crypto.randomUUID() })));
  const today = dayKey(offsetDate());
  const [target, setTarget] = useState(source === today ? dayKey(offsetDate(1)) : today);
  const summary = totals(copies);
  return <FormDialog open title={group + ' öğününü kopyala'} submitLabel="Öğünü kopyala"
    onClose={onClose} saving={store.saving}
    submitDisabled={store.status !== 'ready' || !target || target === source}
    onSave={() => store.updateDay(target, previous => {
      const meals = previous.meals ?? [];
      const existing = new Set(meals.map(meal => meal.id));
      return { ...previous, meals: [...meals, ...copies.filter(meal => !existing.has(meal.id))] };
    })}>
    <p className="muted">{copies.length} besin · {format.format(summary.kcal)} kcal · {format.format(summary.protein)} g protein</p>
    <label>Hedef tarih<input type="date" required value={target} onChange={event => setTarget(event.target.value)} /></label>
    <Feedback message={target === source ? 'Kaynak günden farklı bir tarih seç.' : store.error} />
  </FormDialog>;
}

export function favoritePortion(meal: Meal, factor: number, id: string): Meal {
  const scale = (value: number) => Math.round(value * factor * 10) / 10;
  return { ...meal, id, name: factor === 1 ? meal.name : meal.name + ' (' + format.format(factor) + ' porsiyon)',
    kcal: scale(meal.kcal), protein: scale(meal.protein), carbs: scale(meal.carbs), fat: scale(meal.fat) };
}

export function Nutrition({ store }: { store: FitnessStore }) {
  const [offset, setOffset] = useState(0);
  const [dialog, setDialog] = useState<'meal' | 'quick' | 'goals' | 'date'>();
  const [editing, setEditing] = useState<{ date: string; meal: Meal }>();
  const [copying, setCopying] = useState<MealCopy>();
  const [removing, setRemoving] = useState<string>();
  const [savingFavorite, setSavingFavorite] = useState<MealCopy>();
  const [custom, setCustom] = useState<FavoriteMeal>();
  const [notice, setNotice] = useState('');
  const pending = React.useRef(false);
  const favorites = store.data.favoriteMeals ?? [];
  const selected = offsetDate(offset);
  const key = dayKey(selected);
  const meals = store.data.days?.[key]?.meals ?? [];
  const intake = totals(meals);
  const goals = store.data.goals;
  const percent = goals?.kcal ? Math.round(intake.kcal / goals.kcal * 100) : undefined;
  const remaining = goals?.kcal ? goals.kcal - intake.kcal : undefined;
  async function addFavorite(favorite: FavoriteMeal, form?: FormData) {
    if (pending.current || store.status !== 'ready') return false;
    const factors = favorite.entries.map((_, i) => form ? Number(form.get('portion' + i)) : 1);
    if (factors.some(value => !Number.isFinite(value) || value <= 0 || value > 100)) return false;
    const copies = favorite.entries.map((meal, i) => favoritePortion(meal, factors[i], crypto.randomUUID()));
    pending.current = true;
    try {
      const ok = await store.updateDay(key, day => ({ ...day, meals: [...day.meals ?? [], ...copies] }));
      setNotice(ok ? favorite.name + ' seçili güne eklendi.' : 'Öğün eklenemedi.');
      return ok;
    } finally { pending.current = false; }
  }
  return <section className="page eb-screen eb-diet" aria-label="Beslenme">
    <section className="nutrition-overview" aria-labelledby="nutrition-overview-title">
      <div className="nutrition-date">
        <button type="button" className="round" aria-label="Önceki gün" onClick={() => setOffset(value => value - 1)}><Icon name="back" size={19} /></button>
        <button type="button" className="nutrition-date-label" aria-haspopup="dialog" onClick={() => setDialog('date')}>
          <Icon name="calendar" size={19} /><span>{offset === 0 ? 'Bugün · ' : ''}{dateLabel(selected)}</span>
        </button>
        <button type="button" className="round" aria-label="Sonraki gün" onClick={() => setOffset(value => value + 1)}><Icon name="chevron" size={19} /></button>
      </div>
      <div className="nutrition-energy">
        <div>
          <h2 id="nutrition-overview-title">Alınan kalori</h2>
          <div className="nutrition-calories"><strong>{format.format(intake.kcal)}</strong> kcal</div>
          <p>{remaining === undefined ? 'Kalori hedefi belirlenmedi'
            : remaining >= 0 ? `${format.format(remaining)} kcal kaldı` : `Hedef ${format.format(-remaining)} kcal aşıldı`}</p>
          {goals?.kcal ? <small>Günlük hedef · {format.format(goals.kcal)} kcal</small> : null}
        </div>
        <div className="nutrition-gauge" role="img" aria-label={percent === undefined ? 'Kalori hedefi belirlenmedi' : `Kalori hedefinin yüzde ${percent} kadarı`}>
          <svg viewBox="0 0 112 112" aria-hidden="true">
            <circle className="nutrition-gauge-track" cx="56" cy="56" r="47" />
            {percent !== undefined && percent > 0 && <circle className="nutrition-gauge-fill" cx="56" cy="56" r="47" pathLength="100"
              strokeDasharray="100" strokeDashoffset={100 - Math.min(100, percent)} transform="rotate(-90 56 56)" />}
          </svg>
          <span aria-hidden="true">{percent === undefined ? '—' : `%${percent}`}</span>
        </div>
      </div>
      <div className="nutrition-macros" aria-label="Makro besinler">
        {targets.map(([id, label, color]) => <article key={id}>
          <small>{label}</small>
          <strong>{format.format(intake[id])} g</strong>
          <small>{goals?.[id] ? `Hedef ${format.format(goals[id])} g` : 'Hedef yok'}</small>
          {id === 'protein' && !!goals?.protein && <b>{intake.protein >= goals.protein ? 'Hedef tamamlandı' : format.format(goals.protein - intake.protein) + ' g kaldı'}</b>}
          <Meter percent={goals?.[id] ? intake[id] / goals[id] * 100 : 0} color={color} />
        </article>)}
      </div>
      <div className="nutrition-actions">
        <button type="button" className="primary" aria-haspopup="dialog" onClick={() => setDialog('quick')}><Icon name="plus" size={19} /> Makro gir</button>
        <button type="button" className="secondary" aria-haspopup="dialog" onClick={() => setDialog('goals')}><Icon name="chart" size={19} /> Hedefleri düzenle</button>
      </div>
    </section>
    {favorites.length > 0 && <section className="eb-panel"><h2>Favori öğünler</h2>
      {favorites.map(favorite => <div className="favorite-meal-row" key={favorite.id}>
        <strong>{favorite.name}</strong>
        <button className="secondary" disabled={store.status !== 'ready' || store.saving} onClick={() => void addFavorite(favorite)}>Güne ekle</button>
        <button className="secondary" onClick={() => setCustom(favorite)}>Porsiyonu ayarla</button>
      </div>)}<small role="status">{notice}</small>
    </section>}
    <div className="eb-section"><h2>Öğünler</h2><button type="button" className="eb-primary" onClick={() => setDialog('meal')}>＋ Besin ara</button></div>
    {mealGroups.map(group => {
      const entries = meals.filter(meal => mealCategory(meal.name) === group);
      if (group === 'Diğer' && !entries.length) return null;
      return <section className="eb-panel" key={group}>
        <div className="eb-row"><h3>{group}</h3><small>{format.format(totals(entries).kcal)} kcal</small></div>
        <MotionList rows={entries.map(meal => <div key={meal.id} className="eb-meal">
          <div><b>{meal.name}</b><small>{meal.kcal} kcal · P {meal.protein} g · K {meal.carbs} g · Y {meal.fat} g</small></div>
          <div className="nutrition-meal-actions">
            <button type="button" className="nutrition-meal-edit" aria-label={meal.name + ' düzenle'} aria-haspopup="dialog"
              disabled={store.status !== 'ready' || store.saving} onClick={() => setEditing({ date: key, meal })}><Icon name="edit" size={18} /></button>
            <button type="button" aria-label={meal.name + ' sil'} onClick={() => setRemoving(meal.id)}>×</button>
          </div>
        </div>)} empty={<p className="muted">Henüz besin eklenmedi.</p>} />
        {entries.length > 0 && <button className="secondary" disabled={store.status !== 'ready' || store.saving}
          onClick={() => setSavingFavorite({ source: key, group, entries })}>Favorilere kaydet</button>}
        {entries.length > 0 && <button type="button" className="secondary nutrition-copy-meal" aria-haspopup="dialog"
          disabled={store.status !== 'ready' || store.saving}
          aria-label={group + ' öğününü kopyala'} onClick={() => setCopying({ source: key, group, entries })}>
          Öğünü kopyala
        </button>}
      </section>;
    })}
    {savingFavorite && <FormDialog open title="Favori öğünü kaydet" saving={store.saving} onClose={() => setSavingFavorite(undefined)}
      onSave={form => {
        const name = String(form.get('name') ?? '').trim();
        if (!name) return Promise.resolve(false);
        const favorite = { id: crypto.randomUUID(), name, entries: savingFavorite.entries.map(meal => ({ ...meal })) };
        return store.write(data => ({ ...data, favoriteMeals: [...data.favoriteMeals ?? [], favorite] }));
      }}>
      <label>Favori adı<input required name="name" maxLength={80} defaultValue={savingFavorite.group}/></label>
      <Feedback message={store.error}/>
    </FormDialog>}
    {custom && <FormDialog open title={custom.name} saving={store.saving} submitLabel="Seçili güne ekle"
      onClose={() => setCustom(undefined)} onSave={form => addFavorite(custom, form)}>
      <p>1 porsiyon favoriye kaydettiğin miktardır.</p>
      {custom.entries.map((meal, i) => <label key={meal.id}>{meal.name} · porsiyon
        <input type="number" name={'portion' + i} required min="0.01" max="100" step="0.01" defaultValue="1"/></label>)}
      <Feedback message={store.error}/>
    </FormDialog>}
    {copying && <CopyMealDialog store={store} {...copying} onClose={() => setCopying(undefined)} />}
    {editing && <EditMealDialog store={store} {...editing} onClose={() => setEditing(undefined)} />}
    {(dialog === 'meal' || dialog === 'quick') && <MealEntryDialog store={store} date={key}
      quick={dialog === 'quick'} onClose={() => setDialog(undefined)} />}
    {dialog === 'goals' && <FormDialog open title="Günlük hedefler" onClose={() => setDialog(undefined)}
      saving={store.saving} onSave={form => store.write(previous => ({ ...previous, goals: readGoals(form) }))}>
      <GoalFields values={goals} />
      <Feedback message={store.error} />
    </FormDialog>}
    {dialog === 'date' && <FormDialog open title="Gün seç" submitLabel="Günü göster" onClose={() => setDialog(undefined)}
      saving={false} onSave={async form => {
        const [year, month, date] = String(form.get('date')).split('-').map(Number);
        const now = new Date();
        setOffset(Math.round((Date.UTC(year, month - 1, date) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000));
        return true;
      }}>
      <label>Tarih<input name="date" type="date" required defaultValue={key} /></label>
    </FormDialog>}
    <FormDialog open={!!removing} title="Öğünü sil" onClose={() => setRemoving(undefined)} saving={store.saving}
      onSave={() => store.updateDay(key, previous => ({ ...previous, meals: previous.meals?.filter(meal => meal.id !== removing) ?? [] }))}>
      <p>Bu öğün seçili günün kayıtlarından kaldırılacak.</p><Feedback message={store.error} />
    </FormDialog>
  </section>;
}
