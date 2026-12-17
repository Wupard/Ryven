import { doc, runTransaction, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from '../../services/firebase';
import type { ViewState } from '../../types';

export const maxPinned = 5;
export const defaultPins = ['workout', 'progress', 'nutrition'] as const;

export function normalizePins(value: unknown, allowed: readonly ViewState[]) {
  if (!Array.isArray(value)) return undefined;
  return [...new Set(value.filter((id): id is ViewState => allowed.includes(id)))].slice(0, maxPinned);
}

type Cache = { pins?: ViewState[]; pending?: ViewState[]; migrating?: boolean };

function readCache(key: string): Cache {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(value) ? { pins: value } : value ?? {};
  } catch {
    return {};
  }
}

export function useNavigationPreferences(
  uid: string, remote: unknown, status: 'loading' | 'ready' | 'offline' | 'error', allowed: readonly ViewState[],
) {
  const key = `ryven:mobile-tabs:${uid}`;
  const [cache, setCache] = useState(() => readCache(key));
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const ready = status === 'ready';
  const { pending, migrating } = cache;
  const pins = normalizePins(pending ?? (ready ? remote : undefined) ?? cache.pins, allowed) ?? [...defaultPins];

  useEffect(() => {
    if (!ready) return;
    const serverPins = normalizePins(remote, allowed);
    if (serverPins) setCache(previous => ({ ...previous, pins: serverPins }));
    else setCache(previous => {
      const legacy = normalizePins(previous.pins, allowed);
      return legacy && !previous.pending ? { ...previous, pending: legacy, migrating: true } : previous;
    });
  }, [remote, ready, allowed]);

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(cache)); } catch { /* Session state remains available. */ }
  }, [cache, key]);

  useEffect(() => {
    if (!ready || !pending || auth.currentUser?.uid !== uid) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (auth.currentUser?.uid !== uid) return;
      setError(false);
      const ref = doc(db, 'users', uid);
      const next = normalizePins(pending, allowed) ?? [];
      const patch = { navigationPins: next };
      const options = { mergeFields: ['navigationPins'] };
      const write = migrating ? runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        if (auth.currentUser?.uid !== uid) throw new Error('Account changed before saving');
        const existing = normalizePins(snapshot.data()?.navigationPins, allowed);
        if (existing) return existing;
        transaction.set(ref, patch, options);
        return next;
      }) : setDoc(ref, patch, options).then(() => next);
      void write.then(saved => {
        if (active) setCache(previous => previous.pending === pending ? { pins: saved } : previous);
      }).catch(() => { if (active) setError(true); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [uid, ready, pending, migrating, allowed, retry]);

  return {
    pins, error: error || (!!pending && status === 'error'),
    update(next: ViewState[]) { setCache(previous => ({ ...previous, pending: next, migrating: false })); },
    retry() { setRetry(value => value + 1); },
  };
}

export function visiblePins(pins: readonly ViewState[], view: ViewState) {
  return pins.includes(view) ? pins : [...pins.slice(0,maxPinned-1),view];
}
