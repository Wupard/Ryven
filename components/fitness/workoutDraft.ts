import { useCallback, useRef, useState } from 'react';

export type WorkoutFormDraft = { id?: string; fields?: Record<string, string> };

export function workoutDraftScope(accountId: string, resetId?: string) {
  return `ryven:workout-draft:v1:${JSON.stringify([accountId, resetId])}`;
}

export function readWorkoutDraft<T>(key: string): T | undefined {
  try {
    const value = localStorage.getItem(key);
    return value === null ? undefined : JSON.parse(value) as T;
  } catch {
    return undefined;
  }
}

export function clearWorkoutDrafts(scope: string) {
  for (let index = localStorage.length - 1; index >= 0; index--) {
    const key = localStorage.key(index);
    if (key?.startsWith(`${scope}:`)) localStorage.removeItem(key);
  }
}

// Write during the input event so a suspended or closed app keeps the last edit.
export function useWorkoutDraft<T>(key: string) {
  const read = useCallback(() => {
    const value = localStorage.getItem(key);
    return value === null ? undefined : JSON.parse(value) as T;
  }, [key]);

  const [draft, setDraft] = useState<T | undefined>(() => {
    try {
      return read();
    } catch {
      return undefined;
    }
  });
  const current = useRef(draft);
  const storageFailed = useRef(false);

  const update = useCallback((change: (previous: T | undefined) => T | undefined) => {
    let previous = current.current;
    try {
      if (!storageFailed.current) previous = read();
    } catch {
      // Keep editing in memory if storage is unavailable.
    }
    const next = change(previous);
    try {
      if (next === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch {
      storageFailed.current = true;
    }
    current.current = next;
    setDraft(next);
  }, [key, read]);

  return [draft, update] as const;
}
