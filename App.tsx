import React, { useCallback, useEffect, useRef, useState } from 'react';
import { postureAlarm, updateRestNotification } from './components/fitness/restNotification';
import { cancelPostureReminders } from './components/fitness/postureReminders';
import { readAppearance, useMaterialAppearance } from './components/fitness/materialAppearance';
import { introDuration, observeStartup } from './components/fitness/lifecycle';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { auth } from './services/firebase';
import { Login } from './components/Login';
import { LoadingSkeleton } from './components/fitness/LoadingSkeleton';
import './components/fitness/expressiveFinal.css';
import { RyvenMark } from './components/RyvenMark';
import { FitnessWorkspace } from './components/fitness/FitnessWorkspace';
import { AnnouncementNotifications, requestInitialAnnouncementPermission } from './services/announcements';
import { User } from './types';

class WorkspaceBoundary extends React.Component<React.PropsWithChildren, {failed:boolean}> {
  state = {failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed ? <main className="wfit-design eb-startup"><section className="card stack" role="alert">
      Ekran yüklenemedi. Kayıtlarını yeniden almayı dene.
      <button className="primary" onClick={()=>this.setState({failed:false})}>Yeniden dene</button>
    </section></main> : this.props.children;
  }
}

const startupKey = 'ryven:startup-ms';

function StartupSurface({ logo }: { logo: boolean }) {
  const [settings] = useState(() => readAppearance());
  const appearance = useMaterialAppearance(settings);
  return <div className={logo ? 'wfit-design android-intro' : 'wfit-design eb-startup'}
    data-theme={appearance.theme} data-palette={appearance.palette} style={appearance.colors}>
    {logo ? <>
      <div className="ef-splash-center">
        <span className="ef-splash-mark"><RyvenMark size={90} /></span>
        <strong>RYVEN</strong>
        <small>FITNESS &amp; PERSONAL DEVELOPMENT</small>
        <div className="eb-sk-loader" />
      </div>
      <footer>Designed &amp; Developed by Wupard</footer>
    </> : <LoadingSkeleton screen="dashboard" />}
  </div>;
}

export const App = () => {
  const android = Capacitor.getPlatform() === 'android';
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showIntro, setShowIntro] = useState(() =>
    android && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [permissionChecked, setPermissionChecked] = useState(false);

  const [started] = useState(() => performance.now());
  const [budget] = useState(() => {
    try { return introDuration(Number(localStorage.getItem(startupKey))); }
    catch { return introDuration(0); }
  });
  const measured = useRef(false);
  const [settled, setSettled] = useState(false);
  const onStartup = useCallback((ready: boolean) => {
    if (measured.current || !android) return;
    measured.current = true;
    setSettled(true);
    if (ready && !document.hidden) {
      try { localStorage.setItem(startupKey, String(Math.round(performance.now() - started))); }
      catch { /* Use the default estimate on the next launch. */ }
    }
  }, [android, started]);

  useEffect(() => {
    if (!showIntro) return;
    // Loading runs behind the logo. Never delay a ready screen for the full estimate.
    const duration = failed ? 0 : settled ? 1200 : budget;
    const timeout = window.setTimeout(() => setShowIntro(false), Math.max(0, started + duration - performance.now()));
    return () => window.clearTimeout(timeout);
  }, [showIntro, failed, settled, started, budget]);

  useEffect(() => {
    if (!android || showIntro) return;
    let active = true;
    void requestInitialAnnouncementPermission().catch(() => {}).finally(() => {
      if (active) setPermissionChecked(true);
    });
    return () => { active = false; };
  }, [android, showIntro]);

  useEffect(() => {
    if (!android || !permissionChecked) return;
    const refresh = () => { void AnnouncementNotifications.refresh().catch(() => {}); };
    refresh();
    const resume = NativeApp.addListener('resume', refresh);
    return () => { void resume.then(listener => listener.remove()).catch(() => {}); };
  }, [android, permissionChecked]);

  useEffect(() => observeStartup<FirebaseUser | null>((next, error) => onAuthStateChanged(auth, next, error), current => {
    setFailed(false);
    if (!current) {
      onStartup(false);
      cancelPostureReminders();
      void postureAlarm.updateRestNotification(undefined, true);
      void updateRestNotification(undefined, true);
    }
    setUser(current ? {
      id: current.uid,
      name: current.displayName || 'Ryven',
      email: current.email ?? '',
      emailVerified: current.emailVerified,
      photoUrl: current.photoURL ?? undefined,
    } : null);
    setLoading(false);
  }, () => { onStartup(false); setFailed(true); }), [retry, onStartup]);

  return <>
    <div inert={showIntro || undefined}>
      {failed ? <main className="wfit-design eb-startup"><section className="card stack" role="alert">
        Oturum bilgileri alınamadı. Bağlantını kontrol et.
        <button className="primary" onClick={() => { setFailed(false); setLoading(true); setRetry(n => n + 1); }}>Tekrar dene</button>
      </section></main> : loading ? (showIntro ? null : <StartupSurface logo={false} />)
        : user ? <WorkspaceBoundary key={user.id}><FitnessWorkspace onStartup={onStartup} initialized={!showIntro && (!android || permissionChecked)} user={user} /></WorkspaceBoundary> : <Login onLogin={profile => {
          const current = auth.currentUser;
          // A completed login callback can arrive after sign-out or an account switch.
          if (current?.uid === profile.id) {
            setUser({ ...profile, emailVerified: current.emailVerified });
          }
        }} />}
    </div>
    {showIntro && <StartupSurface logo />}
  </>;
};

export default App;
