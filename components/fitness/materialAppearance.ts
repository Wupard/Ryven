import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { useEffect, useState, type CSSProperties } from 'react';
import type { AppSettings } from '../../types';

export const defaultSettings: AppSettings = { language: 'tr', theme: 'system', palette: 'system' };

const roles = [
  'surface', 'surface-container', 'on-surface', 'on-surface-variant', 'outline',
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
] as const;
type Role = typeof roles[number];
type NativeAppearance = {
  dark: boolean;
  light?: Partial<Record<Role, string>>;
  night?: Partial<Record<Role, string>>;
};

const DynamicColor = registerPlugin<{
  getAppearance(): Promise<NativeAppearance>;
  addListener(event: 'appearanceChange', listener: (appearance: NativeAppearance) => void): Promise<PluginListenerHandle>;
}>('RyvenDynamicColor');

export function materialColors(appearance: NativeAppearance | undefined, theme: 'light' | 'dark') {
  const palette = theme === 'dark' ? appearance?.night : appearance?.light;
  if (!palette || !roles.every(role => typeof palette[role] === 'string' && /^#[\da-f]{6}$/i.test(palette[role]))) {
    return undefined;
  }
  return Object.fromEntries(roles.map(role => [`--md-${role}`, palette[role]])) as CSSProperties;
}

export function useMaterialAppearance(settings: AppSettings) {
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [native, setNative] = useState<NativeAppearance>();
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('RyvenDynamicColor')) return;
    let mounted = true;
    const update = (appearance: NativeAppearance) => { if (mounted) setNative(appearance); };
    const listener = DynamicColor.addListener('appearanceChange', update);
    void listener.catch(() => {});
    void DynamicColor.getAppearance().then(update).catch(() => {});
    return () => {
      mounted = false;
      void listener.then(handle => handle.remove()).catch(() => {});
    };
  }, []);

  const theme = settings.theme === 'light' || settings.theme === 'dark'
    ? settings.theme : (native?.dark ?? systemDark) ? 'dark' : 'light';
  const palette = settings.palette ?? 'system';
  const device = materialColors(native, theme);
  const colors = palette === 'system' ? device : undefined;
  // Keep the system swatch accurate even while a custom palette is active.
  const preview = device && {
    '--device-primary': device['--md-primary'],
    '--device-secondary': device['--md-secondary-container'],
    '--device-tertiary': device['--md-tertiary'],
  };
  return { theme, palette, colors, preview };
}
