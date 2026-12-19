import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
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

const appearanceKey = 'ryven:appearance';
const nativeKey = 'ryven:device-colors';

export function readAppearance(userId?: string): Pick<AppSettings, 'theme' | 'palette'> | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(userId ? appearanceKey + ':' + userId : appearanceKey) || 'null');
    if (['system', 'dark', 'light'].includes(saved?.theme) &&
        ['system', 'rose', 'ocean', 'forest', 'lavender', 'turquoise', 'amber', 'coral', 'slate'].includes(saved.palette)) {
      return { theme: saved.theme, palette: saved.palette };
    }
  } catch { /* Storage may be unavailable. */ }
}

function cachedDeviceColors(): NativeAppearance | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(nativeKey) || 'null');
    if (materialColors(saved, 'light') && materialColors(saved, 'dark')) {
      return { ...saved, dark: window.matchMedia('(prefers-color-scheme: dark)').matches };
    }
  } catch { /* Use the live bridge instead. */ }
}

export function useAccountAppearance(userId: string, settings: AppSettings | undefined, ready: boolean) {
  const [cached] = useState(() => readAppearance(userId));
  const resolved = settings ?? (ready ? defaultSettings : cached);
  const appearance = useMaterialAppearance(resolved);
  const { theme, palette } = { ...defaultSettings, ...resolved };
  useLayoutEffect(() => {
    if (!ready) return;
    try {
      // Only visual preferences are shared with the pre-authentication screen.
      const value = JSON.stringify({ theme, palette });
      localStorage.setItem(appearanceKey + ':' + userId, value);
      localStorage.setItem(appearanceKey, value);
    } catch { /* Preferences still sync through the account. */ }
  }, [userId, ready, theme, palette]);
  return appearance;
}

export function useMaterialAppearance(saved?: Pick<AppSettings, 'theme' | 'palette'>) {
  const settings = saved ?? defaultSettings;
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [native, setNative] = useState<NativeAppearance | undefined>(cachedDeviceColors);
  const [waitingForDevice, setWaitingForDevice] = useState(() =>
    !native && Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('RyvenDynamicColor'));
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
    const update = (appearance: NativeAppearance) => {
      if (!mounted) return;
      setNative(appearance);
      try {
        if (appearance.light && appearance.night) localStorage.setItem(nativeKey, JSON.stringify(appearance));
        else localStorage.removeItem(nativeKey);
      } catch { /* Dynamic colors are still available for this session. */ }
    };
    const listener = DynamicColor.addListener('appearanceChange', update);
    void listener.catch(() => {});
    void DynamicColor.getAppearance().then(update).catch(() => {}).finally(() => {
      if (mounted) setWaitingForDevice(false);
    });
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
  // Keep the placeholder neutral until the first account or wallpaper colors arrive.
  const pending = !saved || (palette === 'system' && waitingForDevice);
  return { theme, palette: pending && !colors ? 'startup' : palette, colors, preview };
}
