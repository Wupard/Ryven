import { App } from '@capacitor/app';
import { CapacitorHttp } from '@capacitor/core';

export const latestAndroidReleaseUrl = 'https://github.com/Wupard/Ryven/releases/latest';
export const latestApkUrl = `${latestAndroidReleaseUrl}/download/Ryven.apk`;

const releaseApi = 'https://api.github.com/repos/Wupard/Ryven/releases/latest';
import { androidRelease } from "./updatePolicy";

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
  if (latest.status !== 200) throw Error("Release unavailable");
  return { installed: installed.version, ...androidRelease(latest.data, Number(installed.build)) };
}

let pendingCheck: ReturnType<typeof fetchAndroidVersion> | undefined;

export function checkAndroidVersion() {
  pendingCheck ??= fetchAndroidVersion().finally(() => { pendingCheck = undefined; });
  return pendingCheck;
}
