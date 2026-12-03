import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const version = process.env.RYVEN_ANDROID_VERSION ?? '0.1.0';
const match = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(version);
if (!match) throw new Error('RYVEN_ANDROID_VERSION must be major.minor.patch (each 0–999).');
const [, major, minor, patch] = match.map(Number);
const code = major * 1_000_000 + minor * 1_000 + patch;
if (code < 1) throw new Error('Android version code must be positive.');

if (!existsSync('android/app/build.gradle')) {
  execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'add', 'android'], { stdio: 'inherit' });
}

const variablesPath = 'android/variables.gradle';
const variables = readFileSync(variablesPath, 'utf8');
if (!variables.includes('rgcfaIncludeGoogle')) {
  writeFileSync(variablesPath, variables.replace('ext {', 'ext {\n    rgcfaIncludeGoogle = true'));
}

const buildPath = 'android/app/build.gradle';
const build = readFileSync(buildPath, 'utf8');
const workManager = '    implementation "androidx.work:work-runtime:2.11.2"';
writeFileSync(buildPath, build
  .replace(/^        versionCode \d+$/m, `        versionCode ${code}`)
  .replace(/^        versionName "[^"]+"$/m, `        versionName "${version}"`)
  .replace(/^dependencies \{\n(?:    implementation "androidx\.work:work-runtime:[^"]+"\n)?/m,
    `dependencies {\n${workManager}\n`));

for (const source of ['AnnouncementNotificationsPlugin.java', 'AnnouncementWorker.java']) {
  copyFileSync(`native/android/${source}`, `android/app/src/main/java/xyz/wupard/ryven/${source}`);
}

for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  for (const icon of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground']) {
    const iconSize = icon.endsWith('_foreground') ? Math.round(size * 2.25) : size;
    // Adaptive icons are masked by the launcher. Enlarge the centered artwork
    // without stretching it or changing the legacy icon resources.
    const artworkSize = icon.endsWith('_foreground') ? Math.round(size * 1.48) : iconSize;
    await sharp('public/ryven-icon-512.png')
      .resize(artworkSize, artworkSize)
      .extend({
        top: Math.floor((iconSize - artworkSize) / 2), bottom: Math.ceil((iconSize - artworkSize) / 2),
        left: Math.floor((iconSize - artworkSize) / 2), right: Math.ceil((iconSize - artworkSize) / 2),
        background: '#14110f',
      })
      .png().toFile(`android/app/src/main/res/mipmap-${density}/${icon}.png`);
  }
}

const firebaseConfigPath = 'android/app/google-services.json';
const firebaseConfig = process.env.RYVEN_GOOGLE_SERVICES_JSON;
if (firebaseConfig) {
  const config = JSON.parse(firebaseConfig);
  const client = config.client?.find(
    entry => entry.client_info?.android_client_info?.package_name === 'xyz.wupard.ryven',
  );
  if (config.project_info?.project_id !== 'wfit-9de7b' ||
      !client?.oauth_client?.some(entry => entry.client_type === 3)) {
    throw new Error('Firebase configuration must contain the Ryven Android app and Google OAuth web client.');
  }
  writeFileSync(firebaseConfigPath, firebaseConfig);
}

execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', 'sync', 'android'], { stdio: 'inherit' });

const pluginPath = 'android/app/src/main/assets/capacitor.plugins.json';
const plugins = JSON.parse(readFileSync(pluginPath, 'utf8'));
// Firebase Auth initializes at launch and needs a registered Android client.
const availablePlugins = existsSync(firebaseConfigPath) ? plugins
  : plugins.filter(plugin => plugin.pkg !== '@capacitor-firebase/authentication');
availablePlugins.push({ pkg: 'ryven', classpath: 'xyz.wupard.ryven.AnnouncementNotificationsPlugin' });
writeFileSync(pluginPath, JSON.stringify(availablePlugins, null, 2));
