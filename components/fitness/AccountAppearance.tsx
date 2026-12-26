import { Check, Palette } from 'lucide-react';
import type { AppSettings } from '../../types';

const themes = [
  ['system', 'Sistem'], ['light', 'Aydınlık'], ['dark', 'Karanlık'],
] as const;

const palettes = [
  ['rose', 'Gül', '#ffabc9'], ['ocean', 'Okyanus', '#8abaff'],
  ['forest', 'Orman', '#9cd694'], ['lavender', 'Lavanta', '#c4acff'],
  ['turquoise', 'Turkuaz', '#67dcd2'], ['amber', 'Kehribar', '#ffce74'],
  ['coral', 'Mercan', '#ff9989'], ['slate', 'Arduvaz', '#acbacf'],
] as const;

export function AppearanceOptions({ settings, disabled, updateSettings }: {
  settings: AppSettings; disabled: boolean; updateSettings: (patch: Partial<AppSettings>) => Promise<boolean>;
}) {
  const palette = settings.palette ?? 'system';
  return <div className="pref-look">
    <h2><Palette size={21} aria-hidden /> Görünüm</h2>
    <label className="pref-row"><strong>Eski düzeni kullan</strong><input type="checkbox" role="switch" checked={!!settings.classicLayout} disabled={disabled} onChange={event=>void updateSettings({classicLayout:event.target.checked})}/></label>
    <div className="pref-themes" role="group" aria-label="Tema">
      {themes.map(([id, label]) => (
        <button type="button" key={id} disabled={disabled} aria-pressed={settings.theme === id}
          onClick={() => void updateSettings({ theme: id })}>
          <span className="pref-scene" data-mode={id} aria-hidden="true">
            <span className="pref-day" /><span className="pref-night" />
            {settings.theme === id && <i><Check size={13} strokeWidth={3} /></i>}
          </span>
          {label}
        </button>
      ))}
    </div>
    <div className="pref-color-label">Renk paleti <span>{palettes.find(([id]) => id === palette)?.[1]}</span></div>
    <button type="button" className="pref-material" aria-pressed={palette === 'system'} disabled={disabled}
      onClick={() => void updateSettings({ palette: 'system' })}>
      <span className="pref-material-sample" aria-hidden />
      <span>Material 3<small className="pref-device-label">Duvar kâğıdı renkleri</small>
        <small className="pref-default-label">Varsayılan renkler</small></span>
      {palette === 'system' && <Check size={19} strokeWidth={2.5} aria-hidden />}
    </button>
    <div role="group" className="pref-colors" aria-label="Renk paleti">
      {palettes.map(([id, label, color]) => (
        <button key={id} type="button" aria-label={label} title={label} aria-pressed={palette === id}
          disabled={disabled} onClick={() => void updateSettings({ palette: id })}>
          <span style={{ background: color }}>
            {palette === id && <Check size={16} strokeWidth={3} aria-hidden />}
          </span>
        </button>
      ))}
    </div>
  </div>;
}
