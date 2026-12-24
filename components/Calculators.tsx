// @ts-nocheck
import React, { useId, useState } from 'react';
import { extras, calculateExtra } from './fitness/calculations';
import { Dumbbell, TrendingUp, Flame, Scale, Activity, ArrowLeftRight, Percent, Salad, Disc3,
  Layers, Gauge, Thermometer, BicepsFlexed, Timer, PersonStanding, Ruler } from 'lucide-react';
import { PRCalcResult, Language } from '../types';
import { Feedback } from './fitness/ui';
import './fitness/expressiveBatch.css';
import { getTranslation } from '../translations';

interface CalculatorsProps {
  onSavePr?: (pr: PRCalcResult) => Promise<boolean>;
  language: Language;
}

const FloatingInput = ({ label, value, onChange, placeholder, type = "number", suffix, step = "any" }: any) => {
  const id = useId();
  return <div className="calc-field">
    <label htmlFor={id}>
      {label}
    </label>
    <div className="relative">
      <input
        id={id}
        type={type}
        step={step}
        min="0"
        max="999"
        value={value}
        onChange={(e) => {
          const val = e.target.value;
          if (val === '' || (parseFloat(val) <= 999 && parseFloat(val) >= 0)) {
            onChange(e);
          }
        }}
        placeholder={placeholder}
        className={suffix ? "has-unit" : undefined}
      />
      {suffix && (
        <span className="absolute right-5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] text-xs font-bold uppercase tracking-widest group-focus-within:text-[var(--accent-primary)] transition-colors">
          {suffix}
        </span>
      )}
    </div>
  </div>;
};

// 1. PR (1RM) CALCULATOR
const PRCalculator = ({ onSave, language }: any) => {
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [unit, setUnit] = useState<'kg' | 'lbs'>('kg');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const calculate = () => {
    const w = parseFloat(weight);
    const r = parseFloat(reps);
    if (w > 0 && r > 0) {
      const weightKg = unit === 'lbs' ? w * 0.453592 : w;
      const oneRepMax = Math.round(weightKg * (1 + r / 30));
      setResult({ oneRepMax, weight: weightKg, reps: r });
      setSaveError(false);
      setSaved(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <FloatingInput label={getTranslation(language, 'weight')} value={weight} onChange={e => setWeight(e.target.value)} placeholder="0" suffix={unit.toUpperCase()} />
        <FloatingInput label={getTranslation(language, 'repetitions')} value={reps} onChange={e => setReps(e.target.value)} placeholder="0" />
      </div>
      <button disabled={saving} onClick={calculate} className="btn-primary w-full py-4 text-lg">{getTranslation(language, 'calculate')}</button>
      {result && (
        <div className="calc-result text-center space-y-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none"><Dumbbell size={120} /></div>
          <p className="muted">{getTranslation(language, 'estimated_1rm')}</p>
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-6xl font-black text-[var(--text-main)]">{result.oneRepMax}</span>
            <span className="text-xl font-bold text-[var(--accent-primary)]">KG</span>
          </div>
          {onSave && <button className="secondary save-confirmation" data-saved={saved} disabled={saved || saving} onClick={async () => {
            setSaving(true);
            setSaveError(false);
            try {
              const success = await onSave(result);
              setSaved(success);
              setSaveError(!success);
            } finally {
              setSaving(false);
            }
          }}>{saved ? 'Kaydedildi' : saving ? 'Kaydediliyor…' : 'Hesabıma kaydet'}</button>}
          <Feedback message={saveError ? 'Kayıt yapılamadı. Bağlantını kontrol edip tekrar dene.' : ''} />
        </div>
      )}
    </div>
  );
};

// 2. UNIT CONVERTER
const UnitConverter = ({ language }: any) => {
  const [kg, setKg] = useState('');
  const [lbs, setLbs] = useState('');

  const handleKgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setKg(value);
    if (value === '' || isNaN(parseFloat(value))) {
      setLbs('');
    } else {
      setLbs((parseFloat(value) * 2.20462).toFixed(2));
    }
  };

  const handleLbsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLbs(value);
    if (value === '' || isNaN(parseFloat(value))) {
      setKg('');
    } else {
      setKg((parseFloat(value) * 0.453592).toFixed(2));
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <FloatingInput
            label="KILOGRAM (KG)"
            value={kg}
            onChange={handleKgChange}
            placeholder="0"
            suffix="KG"
          />
        </div>
        <div className="space-y-2">
          <FloatingInput
            label="POUNDS (LBS)"
            value={lbs}
            onChange={handleLbsChange}
            placeholder="0"
            suffix="LB"
          />
        </div>
      </div>

      <div className="p-8 bg-gradient-to-br from-[var(--bg-card)] to-[var(--bg-main)] border border-[var(--border-color)] rounded-2xl text-center relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity"><Scale size={100} /></div>
        <p className="text-xs font-bold text-[var(--accent-primary)] uppercase tracking-widest mb-1">{getTranslation(language, 'tab_lbs_kg')}</p>
        <p className="text-[var(--text-muted)] text-sm opacity-80">
          {language === 'tr' ? 'Her iki alandan da giriş yapabilirsiniz, değerler otomatik güncellenir.' : 'Enter value in either field to convert instantly.'}
        </p>
      </div>
    </div>
  );
};

// 3. BODY FAT (NAVY METHOD)
const BodyFatCalc = ({ language }: any) => {
  const [gender, setGender] = useState('male');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [waist, setWaist] = useState('');
  const [neck, setNeck] = useState('');
  const [hip, setHip] = useState('');
  const [bf, setBf] = useState(null);

  const [invalid,setInvalid]=useState(false);
  const calculate = () => {
    setInvalid(false);
    const h = parseFloat(height), w = parseFloat(waist), n = parseFloat(neck), hp = parseFloat(hip);
    if (!h || !w || !n || (gender==='female' && !hp)) {setBf(null);setInvalid(true);return;}
    let result;
    if (gender === 'male') {
      result = 495 / (1.0324 - 0.19077 * Math.log10(w - n) + 0.15456 * Math.log10(h)) - 450;
    } else {
      result = 495 / (1.29579 - 0.35004 * Math.log10(w + hp - n) + 0.221 * Math.log10(h)) - 450;
    }
    setInvalid(!(result>0 && result<100));
    setBf(Number.isFinite(result) && result>0 && result<100 ? result.toFixed(1) : null);
  };

  return (
    <div className="space-y-6 animate-fade-in" onChange={()=>{setBf(null);setInvalid(false);}}>
      <div className="flex p-1 bg-[var(--bg-main)] border border-[var(--border-color)] rounded-xl w-fit mx-auto mb-4">
        <button onClick={() => {setGender('male');setBf(null);}} className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${gender === 'male' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'}`}>{getTranslation(language, 'male')}</button>
        <button onClick={() => {setGender('female');setBf(null);}} className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${gender === 'female' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-muted)]'}`}>{getTranslation(language, 'female')}</button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FloatingInput label={getTranslation(language, 'height')} value={height} onChange={e => setHeight(e.target.value)} placeholder="cm" suffix="CM" />
        <FloatingInput label={getTranslation(language, 'waist')} value={waist} onChange={e => setWaist(e.target.value)} placeholder="cm" suffix="CM" />
        <FloatingInput label={getTranslation(language, 'neck')} value={neck} onChange={e => setNeck(e.target.value)} placeholder="cm" suffix="CM" />
        {gender === 'female' && <FloatingInput label={getTranslation(language, 'hip')} value={hip} onChange={e => setHip(e.target.value)} placeholder="cm" suffix="CM" />}
      </div>
      {invalid && <Feedback message="Değerleri ve ölçü birimlerini kontrol et."/>}
      <button onClick={calculate} className="btn-primary w-full py-4 text-lg">{getTranslation(language, 'calculate_bodyfat')}</button>
      {bf && (
        <div className="p-8 bg-gradient-to-br from-[var(--bg-card)] to-[var(--bg-main)] border border-[var(--border-color)] rounded-2xl text-center">
          <p className="text-xs font-bold text-[var(--accent-primary)] uppercase tracking-widest mb-2">{language==='tr'?'Yağ oranı':'Body fat'}</p>
          <p className="text-6xl font-black text-[var(--text-main)]">{bf}%</p>
        </div>
      )}
    </div>
  );
};

// 4. PROGRESS (STRENGTH COMPARISON)
const StrengthProgress = ({ language }: any) => {
  const [oldW, setOldW] = useState('');
  const [oldR, setOldR] = useState('');
  const [newW, setNewW] = useState('');
  const [newR, setNewR] = useState('');
  const [diff, setDiff] = useState(null);

  const [invalid,setInvalid]=useState(false);
  const calculate = () => {
    setInvalid(false);
    const old1RM = parseFloat(oldW) * (1 + parseFloat(oldR) / 30);
    const new1RM = parseFloat(newW) * (1 + parseFloat(newR) / 30);
    if (!old1RM || !new1RM || ![oldR,newR].every(v=>Number.isInteger(Number(v)) && Number(v)>0)) {setDiff(null);setInvalid(true);return;}
    setDiff(((new1RM - old1RM) / old1RM * 100).toFixed(1));
  };

  return (
    <div className="space-y-8 animate-fade-in" onChange={()=>{setDiff(null);setInvalid(false);}}>
      <div className="grid grid-cols-2 gap-6 pb-6 border-b border-[var(--border-color)]">
        <h4 className="col-span-2 text-xs font-black text-[var(--accent-primary)] uppercase tracking-widest">{getTranslation(language, 'past_lift')}</h4>
        <FloatingInput label={language==='tr'?'Ağırlık':'Weight'} value={oldW} onChange={e => setOldW(e.target.value)} placeholder="kg" />
        <FloatingInput label={language==='tr'?'Tekrar':'Reps'} value={oldR} onChange={e => setOldR(e.target.value)} placeholder="0" />
      </div>
      <div className="grid grid-cols-2 gap-6">
        <h4 className="col-span-2 text-xs font-black text-[var(--accent-secondary)] uppercase tracking-widest">{getTranslation(language, 'current_lift')}</h4>
        <FloatingInput label={language==='tr'?'Ağırlık':'Weight'} value={newW} onChange={e => setNewW(e.target.value)} placeholder="kg" />
        <FloatingInput label={language==='tr'?'Tekrar':'Reps'} value={newR} onChange={e => setNewR(e.target.value)} placeholder="0" />
      </div>
      {invalid && <Feedback message="Değerleri ve ölçü birimlerini kontrol et."/>}
      <button onClick={calculate} className="btn-primary w-full py-4 text-lg">{getTranslation(language, 'compare_strength')}</button>
      {diff !== null && (
        <div className="p-8 glass-card border-[3px] border-[var(--accent-primary)] text-center rounded-3xl">
          <TrendingUp className="mx-auto mb-4 text-[var(--accent-primary)]" size={40} />
          <p className="text-2xl font-black text-[var(--text-main)]">{getTranslation(language, 'comparison_result').replace('{diff}', diff)}</p>
          <div className="mt-4 h-2 bg-[var(--bg-main)] rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-[var(--accent-primary)] to-[var(--accent-secondary)] transition-all duration-1000" style={{ width: `${Math.min(100, Math.max(0, parseFloat(diff)))}%` }}></div>
          </div>
        </div>
      )}
    </div>
  );
};

// 5. MACROS & CALORIES (SURPLUS/MAINTAIN)
const MacroCalc = ({ language }: any) => {
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('male');
  const [activity, setActivity] = useState('1.2');
  const [macros, setMacros] = useState(null);

  const [invalid,setInvalid]=useState(false);
  const calculate = () => {
    setInvalid(false);
    const w = parseFloat(weight), h = parseFloat(height), a = parseFloat(age), act = parseFloat(activity);
    if (!w || !h || !a || a<18 || a>120) {setMacros(null);setInvalid(true);return;}

    // Mifflin-St Jeor
    let bmr = gender === 'male'
      ? (10 * w) + (6.25 * h) - (5 * a) + 5
      : (10 * w) + (6.25 * h) - (5 * a) - 161;

    const tdee = bmr * act;
    if (tdee <= w*15.2) {setMacros(null);setInvalid(true);return;}
    setMacros({
      kcal: Math.round(tdee),
      p: Math.round(w * 2), // 2g/kg
      f: Math.round(w * 0.8), // 0.8g/kg
      c: Math.round((tdee - (w * 2 * 4) - (w * 0.8 * 9)) / 4)
    });
  };

  return (
    <div className="space-y-6 animate-fade-in" onChange={()=>{setMacros(null);setInvalid(false);}}>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <FloatingInput label={getTranslation(language, 'weight')} value={weight} onChange={e => setWeight(e.target.value)} placeholder="kg" />
        <FloatingInput label={getTranslation(language, 'height')} value={height} onChange={e => setHeight(e.target.value)} placeholder="cm" />
        <FloatingInput label={getTranslation(language, 'age')} value={age} onChange={e => setAge(e.target.value)} placeholder="0" />
      </div>
      <label>Cinsiyet<select value={gender} onChange={e=>setGender(e.target.value)}><option value="male">Erkek</option><option value="female">Kadın</option></select></label>
      <div className="space-y-3">
        <label className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-widest">{getTranslation(language, 'activity_level')}</label>
        <select
          value={activity}
          onChange={e => setActivity(e.target.value)}
          className="w-full px-5 py-3.5 bg-[var(--bg-main)] border border-[var(--border-color)] rounded-xl outline-none text-[var(--text-main)]"
        >
          <option value="1.2">{getTranslation(language, 'sedentary')}</option>
          <option value="1.375">{getTranslation(language, 'light_active')}</option>
          <option value="1.55">{getTranslation(language, 'mod_active')}</option>
          <option value="1.725">{getTranslation(language, 'very_active')}</option>
          <option value="1.9">{getTranslation(language, 'extra_active')}</option>
        </select>
      </div>
      {invalid && <Feedback message="Değerleri ve ölçü birimlerini kontrol et."/>}
      <button onClick={calculate} className="btn-primary w-full py-4 text-lg">{getTranslation(language, 'calculate_macros')}</button>
      {macros && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4">
          <div className="p-4 bg-[var(--accent-glow)] border border-[var(--accent-primary)] rounded-2xl text-center">
            <Flame className="mx-auto mb-1 text-[var(--accent-primary)]" size={20} />
            <p className="text-[10px] uppercase font-black text-[var(--text-muted)]">{getTranslation(language, 'calories')}</p>
            <p className="text-2xl font-black text-[var(--text-main)]">{macros.kcal}</p>
          </div>
          <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl text-center">
            <p className="text-[10px] uppercase font-black text-[var(--text-muted)]">{getTranslation(language, 'protein')}</p>
            <p className="text-2xl font-black text-blue-400">{macros.p}g</p>
          </div>
          <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl text-center">
            <p className="text-[10px] uppercase font-black text-[var(--text-muted)]">{getTranslation(language, 'carbs')}</p>
            <p className="text-2xl font-black text-amber-500">{macros.c}g</p>
          </div>
          <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl text-center">
            <p className="text-[10px] uppercase font-black text-[var(--text-muted)]">{getTranslation(language, 'fats')}</p>
            <p className="text-2xl font-black text-rose-500">{macros.f}g</p>
          </div>
        </div>
      )}
    </div>
  );
}

const groups = [
  {name:'Antrenman',ids:[0,6,8,9,10,11,12,13]},
  {name:'Vücut',ids:[1,5,14,15]},
  {name:'Beslenme',ids:[2,3,7]},
  {name:'Dönüşüm',ids:[4]},
];
const icons = [Dumbbell,Scale,Flame,Activity,ArrowLeftRight,Percent,TrendingUp,Salad,
  Disc3,Layers,Gauge,Thermometer,BicepsFlexed,Timer,PersonStanding,Ruler];

function ExtraCalculator({index}:{index:number}){
  const [result,setResult]=useState<string[]>([]);
  const [error,setError]=useState('');
  const fields=extras[index].slice(2);
  return <form className="rv-calc" onChange={()=>{setResult([]);setError('');}} onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    try {
      setResult(calculateExtra(index,fields.map(key=>Number(data.get(key)))));
    } catch (failure) {
      setError(failure instanceof Error?failure.message:'Değerleri kontrol et.');
    }
  }}>
    <div className="eb-fields">{fields.map((field,i)=><label key={field}>{field}
      <input type="number" name={field} required min={index===5&&i>0?0:index===1&&i>0?1:0.01} max={index===5&&i===2?59:10000}
        step={(index===5 || index===1) && i>0?1:'any'} inputMode="decimal"
        defaultValue={index===0 && i===1 ? 20 : index===5 && i===2 ? 0 : undefined}/>
    </label>)}</div>
    {index===0 && <small>Her iki taraf için eşit sayıda 25, 20, 15, 10, 5, 2,5 ve 1,25 kg plaka kullanılır.</small>}
    <Feedback message={error}/>
    <button className="eb-primary eb-wide" type="submit">Hesapla →</button>
    <div aria-live="polite">{result.length>0&&<div className="rv-result rv-number">
      <small>{extras[index][1]}</small>
      {result.map(line=><strong key={line}>{line}</strong>)}
    </div>}</div>
  </form>;
}

export const Calculators: React.FC<CalculatorsProps> = ({ onSavePr, language }) => {
  const [activeTab, setActiveTab] = useState(0);
  const labels = ['1RM','BMI','BMR','TDEE','kg / lb',language === 'tr' ? 'Yağ oranı' : 'Body fat',language === 'tr' ? 'Güç değişimi' : 'Strength',language === 'tr' ? 'Makrolar' : 'Macros'];
  const desc = ['Tahmini maksimum ağırlık','Vücut kitle indeksi','Bazal metabolizma','Günlük enerji ihtiyacı','Birim dönüştürme','Navy yöntemi','Performans karşılaştırması','Kalori ve makro hedefleri'];
  labels.push(...extras.map(item=>item[0]));
  desc.push(...extras.map(item=>item[1]));
  const category=groups.find(item=>item.ids.includes(activeTab))!;
  const Artwork=icons[activeTab];
  function choose(index:number){
    setActiveTab(index);setResult(undefined);setPr(undefined);setError('');setSaved(false);
  }
  const [values,setValues] = useState({weight:'',height:'',age:'',sex:'male',activity:'1.2',reps:''});
  const [result,setResult] = useState<number>();
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  const [saved,setSaved] = useState(false);
  const [pr,setPr] = useState<PRCalcResult>();
  const field = (key: 'weight'|'height'|'age'|'reps',label:string,unit:string) => <FloatingInput label={label} value={values[key]} onChange={e=>{setValues(v=>({...v,[key]:e.target.value}));setResult(undefined);setPr(undefined);setSaved(false);}} placeholder="0" suffix={unit} />;
  function calculate(event: React.FormEvent) {
    event.preventDefault(); setError('');setResult(undefined);setPr(undefined);setSaved(false);
    const weight=Number(values.weight),height=Number(values.height),age=Number(values.age),reps=Number(values.reps);
    if(!(weight>0) || (activeTab===0 ? !Number.isInteger(reps)||reps<1||reps>30 : !(height>0)) || (activeTab>=2 && (!(age>=18)||age>120))) {setError('Geçerli değerler gir.');return;}
    const bmr=10*weight+6.25*height-5*age+(values.sex==='male'?5:-161);
    const value=activeTab===0?(reps===1?weight:weight*(1+reps/30)):activeTab===1?weight/(height/100)**2:activeTab===2?bmr:bmr*Number(values.activity);
    if(!Number.isFinite(value)||value<=0){setError('Geçerli değerler gir.');return;}
    setResult(value);
    if(activeTab===0)setPr({oneRepMax:Math.round(value),weight,reps});
  }
  return <section className="page eb-screen eb-calculators">
    <div className="rv-choices rv-categories" aria-label="Kategori" role="group">
      {groups.map(group=><button type="button" key={group.name} aria-pressed={category===group}
        onClick={()=>choose(group.ids[0])}>{group.name}</button>)}
    </div>
    <div className="eb-tools" role="group" aria-label="Hesaplayıcı seçimi">
      {category.ids.map(index=>{
        const Symbol=icons[index];
        return <button type="button" key={index} aria-pressed={activeTab===index} onClick={()=>choose(index)}>
          <span className="eb-symbol"><Symbol size={21}/></span><b>{labels[index]}</b>
        </button>;
      })}
    </div>
    <div className="rv-calc-heading"><Artwork size={26}/><div><h2>{labels[activeTab]}</h2><small>{desc[activeTab]}</small></div></div>
    {activeTab<4 && result!==undefined && <section className="rv-result rv-number" aria-live="polite" key={result}>
      <small>{activeTab===0?'Epley':activeTab===1?'Vücut kitle indeksi':'Mifflin–St Jeor'}</small>
      <strong>{result.toLocaleString('tr-TR',{maximumFractionDigits:1})} {activeTab===0?'kg':activeTab===1?'kg/m²':'kcal'}</strong>
    </section>}
    <section className="eb-panel" key={activeTab}>{activeTab>=8?<ExtraCalculator key={activeTab} index={activeTab-8}/>:activeTab<4?<form onSubmit={calculate}><div className="eb-fields">{field('weight','Ağırlık','kg')}{activeTab===0?field('reps','Tekrar',''):field('height','Boy','cm')}{activeTab>=2&&<>{field('age','Yaş','')}<label>Cinsiyet<select value={values.sex} onChange={e=>{setValues(v=>({...v,sex:e.target.value}));setResult(undefined);}}><option value="male">Erkek</option><option value="female">Kadın</option></select></label></>}{activeTab===3&&<label>Aktivite<select value={values.activity} onChange={e=>{setValues(v=>({...v,activity:e.target.value}));setResult(undefined);}}>{[['1.2','Hareketsiz'],['1.375','Az aktif'],['1.55','Orta aktif'],['1.725','Çok aktif'],['1.9','Ekstra aktif']].map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>}</div><Feedback message={error}/><button className="eb-primary eb-wide" type="submit">Hesapla →</button>{pr&&onSavePr&&<button type="button" className="secondary" disabled={saving||saved} onClick={async()=>{setSaving(true);try{setSaved(await onSavePr(pr));}catch{setError('Kayıt yapılamadı.');}finally{setSaving(false);}}}>{saved?'Kaydedildi':'Hesabıma kaydet'}</button>}</form>:activeTab===4?<UnitConverter language={language}/>:activeTab===5?<BodyFatCalc language={language}/>:activeTab===6?<StrengthProgress language={language}/>:<MacroCalc language={language}/>}</section>
  </section>;
};
