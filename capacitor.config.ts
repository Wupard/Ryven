import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'xyz.wupard.ryven',
  appName: 'Ryven',
  webDir: 'dist/android',
  plugins: {
    SystemBars: { hidden: true, initialViewportFitValueHint: 'cover' },
    FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] },
  },
};

export default config;
