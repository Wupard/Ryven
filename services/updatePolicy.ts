export function androidRelease(data: any, build: number) {
  const match = /^android-v(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(data?.tag_name);
  if (!match || data.draft || data.prerelease || !Array.isArray(data.assets)) throw Error('Invalid release');
  const [, major, minor, patch] = match.map(Number);
  const code = major * 1_000_000 + minor * 1000 + patch;
  const apk = data.assets.find((asset: any) => asset.name === 'Ryven.apk');
  if (!Number.isSafeInteger(build) || build < 1 || !Number.isSafeInteger(apk?.size) || apk.size < 1 ||
      !data.assets.some((asset: any) => asset.name === 'Ryven.apk.sha256') ||
      !Number.isFinite(Date.parse(data.published_at))) throw Error('Incomplete release');
  const version = match.slice(1).join('.');
  return { version, code, size: Number(apk.size), date: String(data.published_at),
    notes: String(data.body ?? ''), update: code > build ? version : null };
}

export function downloadMetrics({bytes, size, speed}: {bytes:number; size:number; speed:number}) {
  const done = Math.max(0, Math.min(bytes, size));
  return {
    done,
    percent: size > 0 ? Math.floor(done * 100 / size) : 0,
    seconds: speed > 0 ? Math.ceil((size - done) / speed) : undefined,
  };
}
