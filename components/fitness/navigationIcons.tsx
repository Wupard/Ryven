import { Sun, MoonStar } from 'lucide-react';
import { routineTime } from './insights';
import React from 'react';
import type { ViewState } from '../../types';

const artwork: Partial<Record<ViewState | 'other', React.ReactNode>> = {
  other: <><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" />
    <rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" /></>,
  workout: <path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12" />,
  progress: <path d="M3 3v18h18M7 15v-5m5 5V5m5 10V8" />,
  nutrition: <path d="M3 3v6a3 3 0 0 0 6 0V3M6 3v18M19 3c-5 3-5 10 0 10v8V3" />,
  dashboard: <path d="m3 10 9-7 9 7v11H3zM9 21v-8h6v8" />,
  posture: <><circle cx="12" cy="4" r="2" /><path d="M4 9h16M12 7v7m0 0-5 7m5-7 5 7" /></>,
  calculator: <><rect x="5" y="2" width="14" height="20" rx="3" /><path d="M8 6h8m-8 5h1m3 0h1m3 0h1m-9 5h1m3 0h1m3 0h1" /></>,
  notes: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 8h8m-8 4h8m-8 4h5" /></>,
  notifications: <path d="M6 9a6 6 0 0 1 12 0c0 6 2 6 2 9H4c0-3 2-3 2-9m4 12h4" />,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  settings: <><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" /></>,
  app: <><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M12 7v8m-3-3 3 3 3-3m-5 6h4" /></>,
  about: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10h.01" /></>,
  duyuru: <path d="M3 10v4h4l12 5V5L7 10H3zm4 4 2 6" />,
};

export function NavigationIcon({ id }: { id: ViewState | 'other' }) {
  if (id === 'posture') {
    const period = routineTime(new Date().getHours());
    const Symbol = period === 'morning' ? Sun : MoonStar;
    return <Symbol aria-hidden className="rv-posture-icon" data-sky={period}/>;
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true">{artwork[id]}</svg>;
}
