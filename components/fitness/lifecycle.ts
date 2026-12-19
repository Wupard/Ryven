export function remainingSeconds(deadline?: number, now = Date.now()) {
  return deadline && Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}

// An observer may still resolve after a slow IndexedDB initialization.
export function observeStartup<T>(subscribe: (next: (value: T) => void, fail: () => void) => () => void,
  next: (value: T) => void, fail: () => void, delay = 15000) {
  let active = true;
  const error = () => { if (active) fail(); };
  const timeout = setTimeout(error, delay);
  const stop = subscribe(value => {
    clearTimeout(timeout);
    if (active) next(value);
  }, () => { clearTimeout(timeout); error(); });
  return () => { active = false; clearTimeout(timeout); stop(); };
}

// The current load time is unknown until the account arrives. Estimate from the
// last successful launch, leaving the final 30% to the normal loading screens.
export function introDuration(previousMs: number) {
  const estimate = Number.isFinite(previousMs) && previousMs > 0 ? previousMs : 10000;
  return Math.max(1200, Math.min(7000, Math.round(estimate * .7)));
}
