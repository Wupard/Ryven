import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './services/firebase';
import { Login } from './components/Login';
import { FitnessWorkspace } from './components/fitness/FitnessWorkspace';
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

  if (loading) return <main className="wfit-design" role="status">Yükleniyor…</main>;
  if (!user) return <Login onLogin={setUser} />;
  return <FitnessWorkspace key={user.id} user={user} />;
};

export default App;
