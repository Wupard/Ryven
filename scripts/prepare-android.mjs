import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const version = process.env.RYVEN_ANDROID_VERSION ?? '2.4.5';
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
const notificationDependencies = [
  '    implementation "androidx.work:work-runtime:2.11.2"',
  '    implementation "com.google.firebase:firebase-messaging:25.0.2"',
].join('\n');
writeFileSync(buildPath, build
  .replace(/^        versionCode \d+$/m, `        versionCode ${code}`)
  .replace(/^        versionName "[^"]+"$/m, `        versionName "${version}"`)
  .replace(/^    implementation "(?:androidx\.work:work-runtime|com\.google\.firebase:firebase-messaging):[^"]+"\n/gm, '')
  .replace(/^dependencies \{\n/m, `dependencies {\n${notificationDependencies}\n`));

for (const source of ['PosturePlugin.java', 'WorkoutDeadlinePlugin.java', 'RestAlarmPlugin.java', 'UpdateWorker.java', 'UpdateTransfer.java', 'UpdatePlugin.java', 'MainActivity.java', 'DynamicColorPlugin.java', 'AnnouncementNotificationsPlugin.java', 'AnnouncementWorker.java', 'AnnouncementMessagingService.java']) {
  copyFileSync(`native/android/${source}`, `android/app/src/main/java/xyz/wupard/ryven/${source}`);
}

const drawableDir = 'android/app/src/main/res/drawable';
mkdirSync(drawableDir, { recursive: true });
for (const icon of ['ic_posture_morning.xml', 'ic_posture_evening.xml']) {
  copyFileSync(`native/android/${icon}`, `${drawableDir}/${icon}`);
}

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android.permission.FOREGROUND_SERVICE_DATA_SYNC')) {
  manifest = manifest.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ')
    .replace('    <application', `    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <application`)
    .replace('    </application>', `        <service android:name="androidx.work.impl.foreground.SystemForegroundService"
            android:foregroundServiceType="dataSync" tools:node="merge" />
    </application>`);
  writeFileSync(manifestPath, manifest);
}
const paths = 'android/app/src/main/res/xml/file_paths.xml';
const provider = readFileSync(paths, 'utf8');
if (!provider.includes('name="updates"')) {
  writeFileSync(paths, provider.replace('</paths>', '    <files-path name="updates" path="updates/" />\n</paths>'));
}
if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace('    <application', '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application');
  writeFileSync(manifestPath, manifest);
}
if (!manifest.includes('android.permission.SCHEDULE_EXACT_ALARM')) {
  manifest = manifest.replace('    <application', '    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />\n    <application');
  writeFileSync(manifestPath, manifest);
}
if (!manifest.includes('.RestAlarmPlugin$Receiver')) {
  manifest = manifest.replace('    </application>', '        <receiver android:name=".RestAlarmPlugin$Receiver" android:exported="false" />\n    </application>');
  writeFileSync(manifestPath, manifest);
}
if (!manifest.includes('.PosturePlugin$Receiver')) {
  manifest = manifest.replace('    </application>', `
        <receiver android:name=".PosturePlugin$Receiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" />
            </intent-filter>
        </receiver>
    </application>`);
  writeFileSync(manifestPath, manifest);
}
if (!manifest.includes('.AnnouncementMessagingService')) {
  writeFileSync(manifestPath, manifest.replace('    </application>', `
        <service android:name=".AnnouncementMessagingService" android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
    </application>`));
}

const resources = 'android/app/src/main/res';
mkdirSync(`${resources}/raw`, { recursive: true });
copyFileSync('public/fitness/ryven-rest.wav', `${resources}/raw/ryven_rest.wav`);
const launcherIcons = ['ic_launcher', 'ic_launcher_round'];

function centeredIcon(source, iconSize, artworkSize, background) {
  const padding = iconSize - artworkSize;
  const start = Math.floor(padding / 2);
  const end = padding - start;
  return sharp(source).resize(artworkSize, artworkSize).extend({
    top: start, bottom: end, left: start, right: end, background,
  });
}

for (const [density, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  const adaptiveIconSize = Math.round(size * 2.25);
  for (const icon of [...launcherIcons, 'ic_launcher_foreground']) {
    const iconSize = icon.endsWith('_foreground') ? adaptiveIconSize : size;
    // Adaptive icons are masked by the launcher. Enlarge the centered artwork
    // without stretching it or changing the legacy icon resources.
    const artworkSize = icon.endsWith('_foreground') ? Math.round(size * 1.48) : iconSize;
    await centeredIcon('public/ryven-icon-512.png', iconSize, artworkSize, '#080808')
      .png().toFile(`${resources}/mipmap-${density}/${icon}.png`);
  }

  // The launcher tints the alpha silhouette inside the 108 dp adaptive canvas.
  await centeredIcon('public/ryven-mark.png', adaptiveIconSize, Math.round(adaptiveIconSize / 2), 'transparent')
    .linear([0, 0, 0], [255, 255, 255])
    .png().toFile(`${resources}/mipmap-${density}/ic_launcher_monochrome.png`);
}

const launcherValues = `${resources}/values`;
mkdirSync(launcherValues, { recursive: true });
writeFileSync(`${launcherValues}/ryven_launcher_background.xml`, '<resources><color name="ryven_launcher_background">#080808</color></resources>');
// Some launchers skip themed icons. Tint the regular adaptive layers too.
for (const [qualifier, background, mark] of [['v31', 100, 800], ['night-v31', 800, 100]]) {
  const values = `${resources}/values-${qualifier}`;
  mkdirSync(values, { recursive: true });
  writeFileSync(`${values}/ryven_launcher_palette.xml`, `<resources>
    <color name="ryven_dynamic_background">@android:color/system_accent1_${background}</color>
    <color name="ryven_dynamic_mark">@android:color/system_accent1_${mark}</color>
</resources>`);
}
mkdirSync(`${resources}/drawable-v31`, { recursive: true });
writeFileSync(`${resources}/drawable-v31/ryven_dynamic_mark.xml`, `<bitmap
    xmlns:android="http://schemas.android.com/apk/res/android"
    android:src="@mipmap/ic_launcher_monochrome"
    android:tint="@color/ryven_dynamic_mark" android:gravity="fill" />`);

for (const icon of launcherIcons) {
  const adaptivePath = `${resources}/mipmap-anydpi-v26/${icon}.xml`;
  const adaptiveIcon = readFileSync(adaptivePath, 'utf8').replace(/(<background\b[^>]*android:drawable=")[^"]+("[^>]*>)/, '$1@color/ryven_launcher_background$2');
  writeFileSync(adaptivePath, adaptiveIcon);
  for (const api of [31, 33]) {
    const folder = `${resources}/mipmap-anydpi-v${api}`;
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${folder}/${icon}.xml`, `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ryven_dynamic_background"/>
    <foreground android:drawable="@drawable/ryven_dynamic_mark"/>
    ${api >= 33 ? '<monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>' : ''}
</adaptive-icon>`);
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
availablePlugins.push(
  { pkg: 'ryven', classpath: 'xyz.wupard.ryven.PosturePlugin' },
  { pkg: 'ryven', classpath: 'xyz.wupard.ryven.WorkoutDeadlinePlugin' },
  { pkg: 'ryven', classpath: 'xyz.wupard.ryven.RestAlarmPlugin' },
  { pkg: 'ryven', classpath: 'xyz.wupard.ryven.UpdatePlugin' },
  { pkg: 'ryven', classpath: 'xyz.wupard.ryven.AnnouncementNotificationsPlugin' },
  { pkg: 'ryven', classpath: 'xyz.wupard.ryven.DynamicColorPlugin' },
);
writeFileSync(pluginPath, JSON.stringify(availablePlugins, null, 2));
