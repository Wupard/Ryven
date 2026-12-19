import { ChevronDown, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function SettingsPanel({ icon: Icon, title, value, children }: {
  icon: LucideIcon;
  title: string;
  value?: string;
  children: ReactNode;
}) {
  return <details className="pref-panel">
    <summary>
      <span className="pref-icon"><Icon size={20} aria-hidden /></span>
      <strong>{title}</strong>
      {value && <small>{value}</small>}
      <ChevronDown className="pref-arrow" size={18} aria-hidden />
    </summary>
    <div className="pref-content">{children}</div>
  </details>;
}
