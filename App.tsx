import React, { useEffect, useState } from 'react';
import { postureAlarm, updateRestNotification } from './components/fitness/restNotification';
import { cancelPostureReminders } from './components/fitness/postureReminders';
import { observeStartup } from './components/fitness/lifecycle';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { auth } from './services/firebase';
import { Login } from './components/Login';
import { LoadingSkeleton } from './components/fitness/LoadingSkeleton';
import './components/fitness/expressiveFinal.css';
import { RyvenMark } from './components/RyvenMark';
import { FitnessWorkspace } from './components/fitness/FitnessWorkspace';
import { AndroidUpdatePrompt } from './components/fitness/AndroidUpdatePrompt';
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

export const App = () => {
  const android = Capacitor.getPlatform() === 'android';
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showIntro, setShowIntro] = useState(() =>
    android && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [permissionChecked, setPermissionChecked] = useState(false);

  useEffect(() => {
    if (!showIntro) return;
    // Keep startup bounded even if the WebView skips CSS animation events.
    const timeout = window.setTimeout(() => setShowIntro(false), 800);
    return () => window.clearTimeout(timeout);
  }, [showIntro]);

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
    if (!current) {cancelPostureReminders(); void postureAlarm.updateRestNotification(undefined,true); void updateRestNotification(undefined,true);}
    setUser(current ? {
      id: current.uid,
      name: current.displayName || 'Ryven',
      email: current.email ?? '',
      emailVerified: current.emailVerified,
      photoUrl: current.photoURL ?? undefined,
    } : null);
    setLoading(false);
  }, () => setFailed(true)), [retry]);

  return <>
    {android && <AndroidUpdatePrompt ready={!showIntro && permissionChecked} />}
    <div inert={showIntro || undefined}>
      {failed ? <main className="wfit-design eb-startup"><section className="card stack" role="alert">
        Oturum bilgileri alınamadı. Bağlantını kontrol et.
        <button className="primary" onClick={() => { setFailed(false); setLoading(true); setRetry(n => n + 1); }}>Tekrar dene</button>
      </section></main> : loading ? <main className="wfit-design eb-startup"><LoadingSkeleton screen="dashboard" /></main>
        : user ? <WorkspaceBoundary key={user.id}><FitnessWorkspace user={user} /></WorkspaceBoundary> : <Login onLogin={profile => {
          const current = auth.currentUser;
          // A completed login callback can arrive after sign-out or an account switch.
          if (current?.uid === profile.id) {
            setUser({ ...profile, emailVerified: current.emailVerified });
          }
        }} />}
    </div>
    {showIntro && <div className="android-intro" aria-hidden="true" onAnimationEnd={event => {
      if (event.target === event.currentTarget) setShowIntro(false);
    }}>
      <div className="ef-splash-center"><span className="ef-splash-mark"><RyvenMark size={90}/></span><strong>RYVEN</strong><small>FITNESS &amp; PERSONAL DEVELOPMENT</small><div className="eb-sk-loader"/></div><footer>Designed &amp; Developed by Wupard</footer>
    </div>}
  </>;
};

export default App;
