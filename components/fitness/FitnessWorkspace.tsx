import React, { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { User, ViewState } from '../../types';
import { RyvenMark } from '../RyvenMark';
import { About } from '../About';
import { dayKey, dateLabel, FitnessStore, offsetDate, totals, useFitness } from './data';
import { MeasurementDialog, measurements, MetricKey, Metrics, Progress, ProgressChart } from './Progress';
import { DailyChecklist } from './DailyChecklist';
import { Nutrition, NutritionSummary } from './Nutrition';
import { Workout } from './Training';
import { Posture, PostureSummary, postureProgress } from './PostureRoutines';
import { WeeklySummary } from './TrainingInsights';
import { AccountProfile, AccountSettings, defaultSettings, Notes } from './AccountTools';
import { Toast } from '../ui/Toast';
import { Calculators } from '../Calculators';
import { Feedback, Icon, Title } from './ui';
import { accountPlan, planDayIndex } from './workoutPlan';
import { recordedWorkouts } from './trainingMetrics';
import { MobileNavigation, type Destination } from './MobileNavigation';
import { AndroidDownload } from './AndroidDownload';
import { NotificationBell } from './NotificationBell';
import { AnnouncementComposer } from './AnnouncementComposer';
import { isAnnouncementAdmin } from '../../services/announcements';
import './design.css';

const navigation = [
  ['dashboard', 'home', 'Ana Sayfa'],
  ['workout', 'dumbbell', 'Antrenman'],
  ['nutrition', 'food', 'Beslenme'],
  ['posture', 'person', 'Postür'],
  ['progress', 'chart', 'Gelişim'],
] as const;

const commonTools = [
  ['profile', 'user', 'Profil'],
  ['settings', 'settings', 'Ayarlar'],
  ['app', 'download', 'Uygulama'],
  ['calculator', 'dumbbell', 'Hesaplayıcılar'],
  ['notes', 'layers', 'Notlar'],
  ['about', 'info', 'Hakkında'],
] as const;

const announcementTool = ['duyuru', 'bell', 'Duyuru Gönder'] as const;
const mobileShortcuts = [navigation[0], navigation[1], navigation[2], navigation[4], navigation[3]] as const;

type Props = {
  user: User; view: ViewState; onNavigate: (view: ViewState) => void;
};

function NavItems({ items, view, onNavigate }: { items: readonly Destination[]; view: ViewState; onNavigate: Props['onNavigate'] }) {
  return <>{items.map(([key, icon, label]) => <button key={label} className={view === key ? 'active' : ''}
    aria-current={view === key ? 'page' : undefined} onClick={() => onNavigate(key)}><Icon name={icon} /><span>{label}</span></button>)}</>;
}

function Home({ store, onNavigate, keyDate }: { store: FitnessStore; onNavigate: Props['onNavigate']; keyDate: string }) {
  const [editing, setEditing] = useState<MetricKey>();
  const days = store.data.days ?? {};
  const today = days[keyDate] ?? {};
  const workouts = recordedWorkouts(today);
  const lastWorkoutName = workouts[workouts.length - 1]?.name;
  const plan = accountPlan(store.account.workoutPlan)[planDayIndex(keyDate)];
  const recent = Array.from({ length: 30 }, (_, index) => dayKey(offsetDate(index - 29)));
  const active = new Set(recent.filter(key => {
    const day = days[key];
    return day && (day.workout?.completed || day.workouts?.length || day.meals?.length
      || postureProgress(store.account, day).some(routine => routine.done) || day.water || day.measurement || day.completedTasks?.length);
  }));
  const entries = measurements(days);
  return <section className="page" id="home">
    <div className="welcome"><div className="date">{dateLabel(new Date())}</div><h1>Tekrar hoş geldin.</h1>
      <p>Hedeflerine bir adım daha yaklaşalım.</p></div>
    <div className="homegrid">
      <div className="grid-top">
        <article className="card hero workout-home">
          <Title icon="dumbbell">Antrenman</Title>
          <h2>{typeof lastWorkoutName === 'string' ? lastWorkoutName : plan.name}</h2>
          <p className="muted">{workouts.length ? `${workouts.length} antrenman kaydı` : plan.exercises.length ? `${plan.exercises.length} hareket · Haftalık program` : 'Haftalık programda dinlenme günü.'}</p>
          <button type="button" className="workout-launch" onClick={() => onNavigate('workout')}>
            <span className="workout-launch-icon"><Icon name="play" size={17} /></span>
            Antrenmanı aç <Icon name="chevron" size={20} />
          </button>
        </article>
        <article className="card consistency">
          <div className="row between"><div><Title icon="calendar">Devamlılık</Title><div className="muted period">Son 30 gün</div></div>
            <span className="mint percent">%{Math.round(active.size / 30 * 100)}</span></div>
          <div className="heat" aria-label="Son 30 günün etkinliği">{recent.map(key => <span
            title={`${key}: ${active.has(key) ? 'etkin' : 'kayıt yok'}`} key={key} className={active.has(key) ? 'on' : ''} />)}</div>
          <span className="muted day-count">{active.size} / 30 gün</span>
        </article>
        <DailyChecklist store={store} date={keyDate} onNavigate={onNavigate} />
      </div>
      <div className="lower"><div className="leftstack">
        <Metrics entries={entries} onOpen={() => onNavigate('progress')} />
        <ProgressChart entries={entries} onEdit={setEditing} editDisabled={store.status !== 'ready' || store.saving} />
      </div><div className="rightstack">
        <NutritionSummary intake={totals(today.meals)} goals={store.data.goals} />
        <WeeklySummary store={store} date={keyDate} />
        <PostureSummary day={today} account={store.account} open={() => onNavigate('posture')} />
      </div></div>
    </div>
    {editing && <MeasurementDialog store={store} date={keyDate} selection={editing} onClose={() => setEditing(undefined)} />}
  </section>;
}

function viewFromLocation(): ViewState {
  const slug = Capacitor.isNativePlatform() ? window.location.hash.slice(1)
    : window.location.pathname.slice(import.meta.env.BASE_URL.length).replace(/\/$/, '');
  return [...navigation, ...commonTools, announcementTool].find(([destination]) => destination === slug)?.[0] ?? 'dashboard';
}

export function FitnessWorkspace({ user }: { user: User }) {
  const store = useFitness(user.id);
  const [view, setView] = useState(viewFromLocation);
  useEffect(() => {
    const handlePopState = () => setView(viewFromLocation());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  function onNavigate(destination: ViewState) {
    const path = import.meta.env.BASE_URL + (destination === 'dashboard' ? '' : destination);
    if (Capacitor.isNativePlatform()) {
      if (destination !== view) window.history.pushState(null, '', `/#${destination}`);
    } else if (window.location.pathname !== path) window.history.pushState(null, '', path);
    setView(destination);
  }

  return <FitnessShell user={user} view={view} onNavigate={onNavigate} store={store} />;
}

export function FitnessShell({ user, view: requestedView, onNavigate, store }: Props & { store: FitnessStore }) {
  const admin = isAnnouncementAdmin(user);
  const view = requestedView === 'duyuru' && !admin ? 'dashboard' : requestedView;
  const tools = admin ? [...commonTools, announcementTool] : commonTools;
  const mobileDestinations = [...mobileShortcuts, ...tools];
  const [expanded, setExpanded] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [{ value: search, query }, setSearch] = useState({ value: '', query: '' });
  const [dismissedSave, setDismissedSave] = useState(0);
  const [mobileTools, setMobileTools] = useState(false);
  const closeMobileTools = useCallback(() => setMobileTools(false), []);

  function changeSearch(value: string) {
    setSearch(previous => ({ value, query: value.trim() || previous.query }));
    if (value.trim()) setNotifications(false);
  }

  function openMobileTools(trigger: HTMLButtonElement) {
    // Touch does not always focus the trigger before the native dialog opens.
    trigger.focus({ preventScroll: true });
    setMobileTools(true);
  }

  const keyDate = dayKey();
  function navigate(destination: ViewState) {
    onNavigate(destination);
    changeSearch('');
    setNotifications(false);
    setMobileTools(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  const matches = [...navigation, ...tools].filter(([, , name]) => name.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));
  const ready = store.status === 'ready';
  const settings = { ...defaultSettings, ...store.account.settings };
  const profile = { ...user, photoUrl: store.account.photoUrl ?? user.photoUrl };
  return <div className="wfit-design" data-theme={settings.theme} data-page={view === 'dashboard' ? 'home' : view}>
    <div className="wall" />
    <aside className="sidebar">
      <div className="brand"><RyvenMark size={40} />Ryven</div><nav className="nav" aria-label="Ana navigasyon">
        <NavItems items={navigation} view={view} onNavigate={navigate} />
      </nav><div className="rule" />
      <button className="tools" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Diğer / Araçlar <span>{expanded ? '⌃' : '⌄'}</span></button>
      <nav className="nav sidebar-tools" aria-label="Diğer araçlar"><NavItems items={expanded ? tools : tools.slice(0, 2)} view={view} onNavigate={navigate} /></nav>
      <div className="quote">“Daha güçlü,<br />daha sağlıklı,<br />daha disiplinli.”<small>Ryven</small></div>
    </aside>
    <main className="main">
      <header className="top"><div className="mobilebrand"><RyvenMark size={31} />Ryven</div>
        <div className="search-wrap"><label className="search"><Icon name="search" size={20} /><input value={search}
          onChange={event => changeSearch(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && search.trim() && matches[0]) navigate(matches[0][0]);
            if (event.key === 'Escape') changeSearch('');
          }} placeholder="Ara..." aria-label="Sayfa ara" /></label>
          <nav className="card nav search-results" hidden={!search.trim()} inert={!search.trim()}>
            <NavItems items={query ? matches : []} view={view} onNavigate={navigate} />
            {!!query && !matches.length && <span>Sonuç bulunamadı.</span>}
          </nav>
        </div>
        <NotificationBell key={user.id} accountId={user.id} open={notifications} onToggle={() => {
          if (!notifications) changeSearch('');
          setNotifications(!notifications);
        }} />
        <button className="profile-button" aria-label="Profil" onClick={() => navigate('profile')}>
          <img className="avatar" src={profile.photoUrl || `${import.meta.env.BASE_URL}fitness/avatar.webp`} alt="" />
        </button>
      </header>
      {view === 'dashboard' && <Home store={store} keyDate={keyDate} onNavigate={navigate} />}
      {!ready && view !== 'workout' && view !== 'app' && <p className="fitness-status" role="status">{store.status === 'loading' ? 'Kayıtlar yükleniyor…' : store.status === 'offline' ? 'Çevrimdışısın. Kayıt eklemek için bağlantını kontrol et.' : 'Kayıtlar alınamadı.'}</p>}
      <Feedback className="fitness-status" message={store.error} />
      {ready && view === 'nutrition' && <Nutrition store={store} onBack={() => navigate('dashboard')} />}
      {view === 'workout' && <Workout key={JSON.stringify([profile.id, store.account.resetId, keyDate])}
        accountId={profile.id} store={store} date={keyDate} onBack={() => navigate('dashboard')} />}
      {ready && view === 'posture' && <Posture store={store} date={keyDate} />}
      {ready && view === 'progress' && <Progress store={store} date={keyDate} />}
      {view === 'profile' && <AccountProfile user={profile} store={store} />}
      {view === 'settings' && <AccountSettings user={profile} settings={settings} store={store} />}
      {view === 'notes' && <Notes store={store} />}
      {view === 'about' && <About language={settings.language} />}
      {view === 'app' && <AndroidDownload />}
      {view === 'duyuru' && <AnnouncementComposer accountId={user.id} />}
      {view === 'calculator' && <Calculators key={store.account.resetId} language={settings.language}
        onSavePr={pr => {
          const event = { id: crypto.randomUUID(), date: dayKey(), type: 'workout' as const, title: '1RM kaydı', details: `${pr.oneRepMax} kg` };
          return store.updateAccount(previous => ({ lastPr: pr, historyLog: [event, ...previous.historyLog ?? []] }));
        }} />}
    </main>
    <Toast appearance="fitness" message="Değişiklikler kaydedildi." revision={store.saveRevision}
      isVisible={store.saveRevision > dismissedSave} onClose={() => setDismissedSave(store.saveRevision)} />
    <MobileNavigation key={user.id} accountId={user.id} open={mobileTools} onOpen={openMobileTools} onClose={closeMobileTools}
      view={view} onNavigate={navigate} defaults={mobileShortcuts} destinations={mobileDestinations} />
  </div>;
}
