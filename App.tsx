import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { auth } from './services/firebase';
import { Login } from './components/Login';
import { FitnessWorkspace } from './components/fitness/FitnessWorkspace';
import { AndroidUpdatePrompt } from './components/fitness/AndroidUpdatePrompt';
import { User } from './types';

export const App = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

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
    {Capacitor.getPlatform() === 'android' && <AndroidUpdatePrompt />}
    {loading ? <main className="wfit-design" role="status">Yükleniyor…</main>
      : user ? <FitnessWorkspace key={user.id} user={user} /> : <Login onLogin={setUser} />}
  </>;
};

export default App;
