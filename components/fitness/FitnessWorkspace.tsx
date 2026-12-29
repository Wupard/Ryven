import { weekOrder } from './FlexWeek';
import { ExerciseCatalogDialog } from './ExerciseCatalogDialog';
import { SessionTools } from './sessionTools';
import { editMovement, insertMovements, type SessionSelection } from './sessionMovements';
import { movementKey } from './trainingMetrics';
import { MovementActions } from './MovementActions';
import { Menu } from 'lucide-react';
import { AndroidUpdatePrompt } from './AndroidUpdatePrompt';
import { AnnouncementNotifications } from '../../services/announcements';
import { postureAlarm } from './restNotification';
import { usePostureSync } from './postureSync';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { User, ViewState } from '../../types';
import { RyvenMark } from '../RyvenMark';
import { About, aboutTitle } from '../About';
import { dayKey, FitnessStore, useFitness } from './data';
import { Workout } from './Training';
import { AccountProfile, AccountSettings, AppearanceOptions, defaultSettings, Notes, updateAccountSettings } from './AccountTools';
import { Toast } from '../ui/Toast';
import { Calculators } from '../Calculators';
import { getTranslation } from '../../translations';
import { DismissibleDialog, DialogClose, Feedback, Icon } from './ui';
import { progressOptions, Progress } from './Progress';
import { usePostureReminders } from './postureReminders';
import { Posture } from './PostureRoutines';
import { Nutrition } from './Nutrition';
import { Home } from './MaterialHome';
import { workoutDraftScope } from './workoutDraft';
import { useActiveWorkoutSession } from './useActiveWorkoutSession';
import { RestAlert } from './RestAlert';
import { planDayIndex } from './workoutPlan';
import { MobileNavigation, type Destination } from './MobileNavigation';
import { AndroidDownload } from './AndroidDownload';
import { NotificationBell } from './NotificationBell';
import { AnnouncementComposer } from './AnnouncementComposer';
import { isAnnouncementAdmin, refreshAnnouncements } from '../../services/announcements';
import { PullToRefresh } from './PullToRefresh';
import { useAccountAppearance } from './materialAppearance';
import './design.css';
import './material.css';
import './workspaceHeader.css';
import { QuickActions } from './QuickActions';
import { LoadingSkeleton } from './LoadingSkeleton';
import { useNavigationPreferences, visiblePins } from './navigationPreferences';

const navigation = [
  ['dashboard', 'home', 'Ana sayfa', 'Günlük genel bakış'],
  ['workout', 'dumbbell', 'Program', 'Antrenman programın'],
  ['nutrition', 'food', 'Diyet', 'Öğünlerin ve makro hedeflerin'],
  ['posture', 'person', 'Postür', 'Sabah ve akşam rutinlerin'],
  ['progress', 'chart', 'Gelişim', 'Güç ve hareket istatistikleri'],
] as const;

const commonTools = [
  ['calculator', 'dumbbell', 'Hesaplayıcılar', '1RM, BMI, BMR ve TDEE'],
  ['notes', 'layers', 'Notlar', 'Kişisel notların'],
  ['notifications', 'bell', 'Bildirimler', 'Duyurular ve güncellemeler'],
  ['profile', 'user', 'Profil ve ayarlar', 'Kişisel bilgiler ve görünüm'],
  ['app', 'download', 'Uygulama merkezi', 'Sürümler ve APK'],
  ['about', 'info', 'Hakkında', 'Ryven ve Wupard'],
  ['settings', 'settings', 'Hesap ayarları', 'Görünüm ve güvenlik'],
  ['catalog', 'dumbbell', 'Antrenman veri tabanı', 'Hareketleri ve kas gruplarını keşfet'],
] as const;

const announcementTool = ['duyuru', 'bell', 'Duyuru Gönder', 'Duyuru yönetimi'] as const;
const destinations = [...navigation, ...commonTools];
const adminDestinations = [...destinations, announcementTool];
const destinationIds = destinations.map(([id]) => id);
const adminDestinationIds = adminDestinations.map(([id]) => id);
const sidebarTools = [
  ['profile', 'user', 'Profil'], commonTools[6], ...commonTools.filter(([id]) => id !== 'profile' && id !== 'settings'),
] as const;
const adminSidebarTools = [...sidebarTools, announcementTool];

type Props = {
  backwards?: boolean; initialized?: boolean; user: User; view: ViewState; onNavigate: (view: ViewState) => void;
};

function NavItems({ items, view, onNavigate }: { items: readonly Destination[]; view: ViewState; onNavigate: Props['onNavigate'] }) {
  return <>{items.map(([key, icon, label]) => <button key={label} className={view === key ? 'active' : ''}
    aria-current={view === key ? 'page' : undefined} onClick={() => onNavigate(key)}><Icon name={icon} /><span>{label}</span></button>)}</>;
}

function viewFromLocation(): ViewState {
  const slug = Capacitor.isNativePlatform() ? window.location.hash.slice(1)
    : window.location.pathname.slice(import.meta.env.BASE_URL.length).replace(/\/$/, '');
  return adminDestinations.find(([destination]) => destination === slug)?.[0] ?? 'dashboard';
}

export function FitnessWorkspace({ user, initialized, onStartup }: {
  user: User; initialized: boolean; onStartup?: (ready: boolean) => void;
}) {
  const store = useFitness(user.id);
  useEffect(() => {
    if (store.status !== 'loading') onStartup?.(store.status === 'ready');
  }, [store.status, onStartup]);
  const [view, setView] = useState(viewFromLocation);
  const [backwards, setBackwards] = useState(false);
  const depth = useRef(window.history.state?.ryvenDepth ?? 0);
  useEffect(() => {
    const handlePopState = () => {
      const next = window.history.state?.ryvenDepth ?? 0;
      if (next !== depth.current) setBackwards(next < depth.current);
      depth.current = next;
      setView(viewFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  function onNavigate(destination: ViewState) {
    setBackwards(false);
    const path = import.meta.env.BASE_URL + (destination === 'dashboard' ? '' : destination);
    if (Capacitor.isNativePlatform()) {
      if (destination !== view) window.history.pushState({ryvenDepth: ++depth.current}, '', `#${destination}`);
    } else if (window.location.pathname !== path) window.history.pushState({ryvenDepth: ++depth.current}, '', path);
    setView(destination);
  }

  return <FitnessShell backwards={backwards} initialized={initialized} key={workoutDraftScope(user.id, store.account.resetId)} user={user} view={view} onNavigate={onNavigate} store={store} />;
}

export function FitnessShell({ backwards, initialized, user, view: requestedView, onNavigate, store }: Props & { store: FitnessStore }) {
  const admin = isAnnouncementAdmin(user);
  const view = requestedView === 'duyuru' && !admin ? 'dashboard' : requestedView;
  const tools = admin ? adminSidebarTools : sidebarTools;
  const mobileDestinations = admin ? adminDestinations : destinations;
  const preferences = useNavigationPreferences(user.id, store.account.navigationPins, store.status,
    admin ? adminDestinationIds : destinationIds);
  const profileAppearance = useRef<HTMLDialogElement>(null);
  const [movementRequest, setMovementRequest] = useState<{ key: string }>();
  const [startDay, setStartDay] = useState<number>();
  const consumeStart = useCallback(() => setStartDay(undefined), []);
  const [expanded, setExpanded] = useState(false);
  const [{ value: search, query }, setSearch] = useState({ value: '', query: '' });
  const [dismissedSave, setDismissedSave] = useState(0);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [mobileTools, setMobileTools] = useState(false);
  const closeMobileTools = useCallback(() => setMobileTools(false), []);

  function changeSearch(value: string) {
    setSearch(previous => ({ value, query: value.trim() || previous.query }));
  }

  function openMobileTools(trigger: HTMLButtonElement) {
    // Touch does not always focus the trigger before the native dialog opens.
    trigger.focus({ preventScroll: true });
    setMobileTools(true);
  }

  const [,setHour] = useState(()=>new Date().getHours());
  const [keyDate, setDate] = useState(() => dayKey());
  useEffect(() => {
    const sync = () => {setDate(dayKey());setHour(new Date().getHours());};
    const timer = window.setInterval(sync, 15000);
    document.addEventListener('visibilitychange', sync);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', sync); };
  }, []);
  const draftScope = workoutDraftScope(user.id, store.account.resetId);
  const posture = usePostureSync(store, draftScope, keyDate);
  const reminderError = usePostureReminders(posture,keyDate);
  const [routine,setRoutine] = useState<'morning'|'evening'>();
  useEffect(() => {
    if (view === 'posture' && store.status === 'ready') setRoutine(undefined);
  }, [view, store.status]);
  function navigate(destination: ViewState) {
    setRoutine(undefined);
    setStartDay(undefined);
    setMovementRequest(undefined);
    onNavigate(destination);
    changeSearch('');
    setTarget(undefined);
    setMobileTools(false);
    document.querySelector('.wfit-design > main.main')?.scrollTo(0, 0);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  const matches = [...navigation, ...tools].filter(([, , name]) => name.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));
  const ready = store.status === 'ready';
  const [target, setTarget] = useState<{id:string}>();
  const android = Capacitor.getPlatform() === 'android';
  const route = useRef(navigate);
  route.current = navigate;
  useEffect(() => {
    if (!android || !initialized || store.status === 'loading') return;
    let active = true;
    const consume = async () => {
      if (!active) return;
      const {id} = await AnnouncementNotifications.takeRoute();
      if (!active || !id) return;
      window.dispatchEvent(new Event('ryven-inbox'));
      route.current('notifications');
      setTarget({id});
    };
    const listener = AnnouncementNotifications.addListener('inbox', consume);
    void listener.then(consume);
    return () => { active = false; void listener.then(handle => handle.remove()); };
  }, [android, initialized, store.status === 'loading']);
  const settings = { ...defaultSettings, ...store.account.settings };
  useEffect(() => {
    const days = store.data.days;
    if (view !== 'dashboard' || store.status === 'loading' || !window.requestIdleCallback) return;
    const id = window.requestIdleCallback(() => progressOptions(days, keyDate, store.account));
    return () => window.cancelIdleCallback(id);
  }, [view, store.status, store.data.days, store.account.workoutPlan, store.account.exerciseCatalog, keyDate]);
  const appearance = useAccountAppearance(user.id, store.account.settings, ready);
  const workspace = useRef<HTMLDivElement>(null);
  const previousView = useRef(view);
  React.useLayoutEffect(() => {
    if (previousView.current === view) return;
    const from = previousView.current;
    previousView.current = view;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const screen = workspace.current?.querySelector<HTMLElement>('.main > .page, .main > .expressive-workout, .main > [aria-labelledby="about-heading"]');
    const order: readonly ViewState[] = matchMedia('(max-width: 760px)').matches
      ? visiblePins(preferences.pins, from) : navigation.map(([id]) => id);
    const start = order.indexOf(from);
    const end = order.indexOf(view);
    const offset = start >= 0 && end >= 0
      ? 'translateX(' + (end < start ? -22 : 22) + 'px)'
      : 'translateY(' + (backwards ? -14 : 14) + 'px)';
    const animation = screen?.animate?.([
      { opacity: .45, transform: offset },
      { opacity: 1, transform: 'translate(0, 0)' },
    ], { duration: backwards ? 200 : 220, easing: 'cubic-bezier(.2,0,0,1)' });
    return () => animation?.cancel();
  }, [view, backwards]);
  React.useLayoutEffect(() => {
    if (!ready || !workspace.current) return;
    const background = getComputedStyle(workspace.current).backgroundColor;
    document.body.style.backgroundColor = background;
    try { localStorage.setItem('ryven:background', background); } catch { /* Optional first-paint hint. */ }
  }, [ready, appearance.theme, appearance.palette, appearance.colors?.['--md-surface']]);
  const workout = useActiveWorkoutSession(draftScope, store);
  const activeSession = workout.session;
  const [action, setAction] = useState<{sessionId: string; id: string; replacing?: boolean}>();
  const movement = activeSession?.id === action?.sessionId ? activeSession?.exercises.find(e => e.id === action?.id) : undefined;
  function applyMovements(id: string, choices: SessionSelection[], replaceId?: string) {
    let applied = false;
    workout.updateSession(previous => {
      if (!previous || previous.id !== id || previous.finish) return previous;
      const next = insertMovements(previous, choices, replaceId);
      applied = next !== previous;
      return next;
    });
    if (applied) {
      navigate('workout');
      setStartDay(activeSession!.planIndex);
    }
    return applied;
  }
  const profile = { ...user, photoUrl: store.account.photoUrl ?? user.photoUrl };
  const pageTitle = view === 'about' ? aboutTitle(settings.language)
    : view === 'calculator' ? getTranslation(settings.language, 'calculators')
    : mobileDestinations.find(([id]) => id === view)?.[2];
  return <div ref={workspace} className="wfit-design" data-theme={appearance.theme} data-palette={appearance.palette}
    data-dynamic={appearance.colors ? true : undefined} data-wallpaper={appearance.preview ? true : undefined}
    style={{ ...appearance.colors, ...appearance.preview }} data-page={view === 'dashboard' ? 'home' : view}>
    <SessionTools.Provider value={{ session: activeSession, apply: applyMovements,
      showRecorded: (name,group) => {navigate('progress');setMovementRequest({key:movementKey({name,group})});},
      menu: id => { if (activeSession && !activeSession.finish) setAction({sessionId: activeSession.id, id}); } }}>
    {android && <AndroidUpdatePrompt ready={!!initialized && store.status !== 'loading'} />}
    <aside className="sidebar">
      <div className="brand"><RyvenMark size={40} />Ryven</div><nav className="nav" aria-label="Ana navigasyon">
        <NavItems items={navigation} view={view} onNavigate={navigate} />
      </nav><div className="rule" />
      <button className="tools" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>Diğer / Araçlar <span>{expanded ? '⌃' : '⌄'}</span></button>
      <nav className="nav sidebar-tools" aria-label="Diğer araçlar"><NavItems items={expanded ? tools : tools.slice(0, 2)} view={view} onNavigate={navigate} /></nav>
    </aside>
    <main className="main">
      <header className="top workspace-header">
        <button ref={menuButton} className="round section-menu" type="button" aria-label="Diğer bölümler"
          aria-haspopup="dialog" aria-expanded={mobileTools} onClick={e=>openMobileTools(e.currentTarget)}><Menu size={22}/></button>
        {view === 'dashboard'
        ? <h1 className="workspace-title">Ryven<span>.</span></h1>
        : <h1 className="workspace-title" id={view === 'about' ? 'about-heading' : undefined}>{pageTitle}</h1>}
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
        <QuickActions store={store} date={keyDate} draftScope={draftScope} destinations={mobileDestinations}
          onNavigate={navigate} onMovement={key => { navigate('progress'); setMovementRequest({ key }); }}
          onStart={() => { navigate('workout'); setStartDay(planDayIndex(keyDate)); }} hasActiveSession={Boolean(activeSession)} />
        <NotificationBell store={store} key={user.id} accountId={user.id} open={false} onToggle={() => {
          navigate('notifications');
        }} />
        <button className="profile-button" aria-label="Profil" onClick={() => navigate('profile')}>
          <img className="avatar" src={profile.photoUrl || `${import.meta.env.BASE_URL}fitness/avatar.webp`} alt="" />
        </button>
      </header>
      <PullToRefresh view={view} refresh={async () => {
        const results = await Promise.allSettled([store.refreshAccount(), refreshAnnouncements()]);
        if (results.some(result => result.status === 'rejected')) throw new Error('Yenileme başarısız');
      }} />
      {view === 'dashboard' && store.status !== 'loading' && <Home activeDate={activeSession?.date} onMovement={key=>{navigate('progress');setMovementRequest({key});}} onRoutine={period=>{ navigate('posture');setRoutine(period); }} store={posture} date={keyDate} name={profile.name} hasActiveSession={Boolean(activeSession)} onNavigate={navigate} onStart={() => {
        navigate('workout');
        setStartDay(planDayIndex(keyDate));
      }} />}
      {view === 'profile' && <DismissibleDialog className="dialog profile-appearance-dialog" ref={profileAppearance} aria-labelledby="profile-appearance-title">
        <div className="row between"><h2 id="profile-appearance-title">Görünüm</h2>
          <DialogClose onClick={() => profileAppearance.current?.close()} /></div>
        <AppearanceOptions settings={settings} disabled={!ready || store.saving}
          updateSettings={patch => updateAccountSettings(store, patch)} />
        <Feedback message={store.error} />
        <button type="button" className="primary" onClick={() => profileAppearance.current?.close()}>Tamam</button>
      </DismissibleDialog>}
      {store.status === 'loading' && ['dashboard','workout','progress','nutrition','posture','notes'].includes(view) && <LoadingSkeleton screen={view} />}
      {!ready && store.status !== 'loading' && view !== 'workout' && view !== 'app' && view !== 'notifications' && <p className="fitness-status" role="status">{store.status === 'offline' ? view === 'posture' ? 'Çevrimdışısın. Setler bağlantı gelince eşitlenecek.' : 'Çevrimdışısın. Kayıt eklemek için bağlantını kontrol et.' : 'Kayıtlar alınamadı.'}</p>}
      {store.status === 'error' && <button className="secondary" onClick={store.reloadAccount}>Kayıtları yeniden yükle</button>}
      <Feedback className="fitness-status" message={store.error} />
      <RestAlert deadline={activeSession?.restUntil} />
      {store.status !== 'loading' && <RestAlert deadline={posture.rest?.deadline} alarm={postureAlarm} />}
      {workout.failed && view !== 'workout' && ready && <button type="button" className="secondary" disabled={store.saving}
        onClick={workout.retrySave}>Setleri eşitlemeyi yeniden dene</button>}
      {ready && view === 'nutrition' && <Nutrition store={store} />}
      {view === 'workout' && store.status !== 'loading' && <Workout key={JSON.stringify([profile.id, store.account.resetId, keyDate])}
        accountId={profile.id} store={store} workout={workout} date={keyDate} startDay={startDay} onStarted={consumeStart} />}
      {(ready || store.status === 'offline') && view === 'posture' && <Posture key={keyDate} scope={draftScope} reminderError={reminderError} initial={routine} store={posture} date={keyDate} />}
      {view === 'progress' && (ready || (store.status !== 'loading' && Boolean(activeSession || store.data.days))) && <Progress store={store} session={activeSession} date={keyDate} movementRequest={movementRequest} />}
      {view === 'catalog' && <ExerciseCatalogDialog page key={activeSession?.id ?? 'plan'} store={store}
        selected={weekOrder(store.data,keyDate)[planDayIndex(keyDate)]} onClose={()=>navigate('workout')}/>}
      {view === 'profile' && <AccountProfile user={profile} store={store} onAppearance={()=>profileAppearance.current?.showModal()} onSettings={()=>navigate('settings')} onAbout={()=>navigate('about')} />}
      {view === 'settings' && <AccountSettings user={profile} settings={settings} store={store} />}
      {view === 'notes' && store.status !== 'loading' && <Notes store={store} />}
      {view === 'about' && <About language={settings.language} />}
      {view === 'app' && <AndroidDownload />}
      {view === 'notifications' && <NotificationBell store={store} accountId={user.id} open page target={target} />}
      {view === 'duyuru' && <AnnouncementComposer accountId={user.id} />}
      {view === 'calculator' && <Calculators key={store.account.resetId} language={settings.language}
        onSavePr={pr => {
          const event = { id: crypto.randomUUID(), date: dayKey(), type: 'workout' as const, title: '1RM kaydı', details: `${pr.oneRepMax} kg` };
          return store.updateAccount(previous => ({ lastPr: pr, historyLog: [event, ...previous.historyLog ?? []] }));
        }} />}
    </main>
    <Toast appearance="fitness" message="Değişiklikler kaydedildi." revision={store.saveRevision}
      isVisible={store.saveRevision > dismissedSave} onClose={() => setDismissedSave(store.saveRevision)} />
    <MobileNavigation menuButton={menuButton} autoHide={settings.autoHideNavigation !== false} key={user.id} pins={preferences.pins} onPinsChange={preferences.update}
      syncError={preferences.error} onRetry={() => {
        if (store.status === 'error') store.reloadAccount();
        else preferences.retry();
      }} open={mobileTools} onOpen={openMobileTools} onClose={closeMobileTools}
      view={view} onNavigate={navigate} destinations={mobileDestinations} />
    {movement && action && (action.replacing ? <ExerciseCatalogDialog store={store} selected={activeSession!.planIndex}
      replaceId={action.id} onClose={()=>setAction(undefined)}/> : <MovementActions key={action.id} exercise={movement}
      close={()=>setAction(undefined)} replace={()=>setAction({...action,replacing:true})} edit={op=>{
        workout.updateSession(previous => previous?.id === action.sessionId ? editMovement(previous, action.id, op) : previous);
        setAction(undefined);
      }}/>)}
    </SessionTools.Provider>
  </div>;
}
