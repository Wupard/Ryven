import { App } from '@capacitor/app';
import { CapacitorHttp } from '@capacitor/core';

export const latestAndroidReleaseUrl = 'https://github.com/Wupard/Ryven/releases/latest';
export const latestApkUrl = `${latestAndroidReleaseUrl}/download/Ryven.apk`;

const releaseApi = 'https://api.github.com/repos/Wupard/Ryven/releases/latest';
const androidTag = /^android-v(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/;

async function fetchAndroidVersion() {
  const [installed, latest] = await Promise.all([
    App.getInfo(),
    CapacitorHttp.get({
      url: releaseApi,
      headers: { Accept: 'application/vnd.github+json' },
      readTimeout: 8000,
      connectTimeout: 8000,
    }),
  ]);
  if (latest.status === 404) return { installed: installed.version, update: null, available: false };
  const match = typeof latest.data?.tag_name === 'string' && androidTag.exec(latest.data.tag_name);
  const assets: unknown = latest.data?.assets;
  if (latest.status !== 200 || !match || latest.data?.draft || latest.data?.prerelease) {
    throw new Error('Invalid Android release');
  }
  if (!Array.isArray(assets) || !assets.some(asset => asset?.name === 'Ryven.apk')) {
    return { installed: installed.version, update: null, available: false };
  }
  const [, major, minor, patch] = match.map(Number);
  const installedBuild = Number(installed.build);
  if (!Number.isSafeInteger(installedBuild) || installedBuild <= 0) throw new Error('Invalid installed build');
  const releaseBuild = major * 1_000_000 + minor * 1_000 + patch;
  const update = releaseBuild > installedBuild ? `${major}.${minor}.${patch}` : null;
  const asset = assets.find(asset => asset?.name === 'Ryven.apk');
  if (!Number.isSafeInteger(asset.size) || asset.size <= 0) throw new Error('Invalid APK size');
  const release = { version: `${major}.${minor}.${patch}`, size: Number(asset.size),
    date: String(latest.data.published_at ?? ''), notes: String(latest.data.body ?? ''),
    sha256: typeof asset.digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(asset.digest) ? asset.digest.slice(7) : '' };
  return { installed: installed.version, update, available: true, release };
}

let pendingCheck: ReturnType<typeof fetchAndroidVersion> | undefined;

export function checkAndroidVersion() {
  pendingCheck ??= fetchAndroidVersion().finally(() => { pendingCheck = undefined; });
  return pendingCheck;
}
