import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { auth } from './services/firebase';
import { Login } from './components/Login';
import { RyvenMark } from './components/RyvenMark';
import { FitnessWorkspace } from './components/fitness/FitnessWorkspace';
import { AndroidUpdatePrompt } from './components/fitness/AndroidUpdatePrompt';
import { User } from './types';

export const App = () => {
  const android = Capacitor.getPlatform() === 'android';
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showIntro, setShowIntro] = useState(() =>
    android && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (!showIntro) return;
    // Keep startup bounded even if the WebView skips CSS animation events.
    const timeout = window.setTimeout(() => setShowIntro(false), 800);
    return () => window.clearTimeout(timeout);
  }, [showIntro]);

  useEffect(() => onAuthStateChanged(auth, current => {
    setUser(current ? {
      id: current.uid,
      name: current.displayName || 'Ryven',
      email: current.email ?? '',
      photoUrl: current.photoURL ?? undefined,
    } : null);
    setLoading(false);
  }), []);

  return <>
    {android && <AndroidUpdatePrompt ready={!showIntro} />}
    <div inert={showIntro || undefined}>
      {loading ? <main className="wfit-design" role="status">Yükleniyor…</main>
        : user ? <FitnessWorkspace key={user.id} user={user} /> : <Login onLogin={setUser} />}
    </div>
    {showIntro && <div className="android-intro" aria-hidden="true" onAnimationEnd={event => {
      if (event.target === event.currentTarget) setShowIntro(false);
    }}>
      <RyvenMark size={104} />
    </div>}
  </>;
};

export default App;
