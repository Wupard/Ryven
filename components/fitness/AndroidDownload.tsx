import React, { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { checkAndroidVersion, latestAndroidReleaseUrl, latestApkUrl } from '../../services/androidRelease';
import { Icon } from './ui';
import './expressiveAppCenter.css';

const releasesUrl = 'https://github.com/Wupard/Ryven/releases';
const api = 'https://api.github.com/repos/Wupard/Ryven/releases?per_page=20';
type Release = { tag_name: string; name?: string; published_at?: string; body?: string; html_url?: string; draft?: boolean; prerelease?: boolean; assets?: { name: string; size: number; browser_download_url: string }[] };
function safeUrl(value?: string) {
  try { const url = new URL(value ?? ''); if (url.protocol === 'https:' && url.hostname === 'github.com' && url.pathname.startsWith('/Wupard/Ryven/releases/')) return url.href; } catch { /* use repository releases */ }
  return releasesUrl;
}
function apk(release?: Release) { return release?.assets?.find(asset => asset.name === 'Ryven.apk'); }

export function AndroidDownload({ onAppearance }: { onAppearance: () => void }) {
  const native = Capacitor.getPlatform() === 'android';
  const [installed, setInstalled] = useState<string>();
  const [list, setList] = useState<Release[]>([]);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Güncelleme kontrolü yapılmadı');
  useEffect(() => { let active = true; if (native) void App.getInfo().then(info => { if (active) setInstalled(info.version); }).catch(() => {}); return () => { active = false; }; }, [native]);
  const latest = list.find(release => apk(release));
  const asset = apk(latest);
  async function check() {
    if (busy) return;
    setBusy(true); setStatus('Kontrol ediliyor…');
    try {
      const response = await CapacitorHttp.get({ url: api, headers: { Accept: 'application/vnd.github+json' }, readTimeout: 12000, connectTimeout: 12000 });
      if (response.status !== 200 || !Array.isArray(response.data)) throw new Error('Release response unavailable');
      const releases = (response.data as Release[]).filter(r => !r.draft && !r.prerelease && /^android-v\d+\.\d+\.\d+$/.test(r.tag_name));
      setList(releases); setChecked(true);
      const newest = releases.find(r => apk(r));
      if (native) {
        const info = await checkAndroidVersion();
        setInstalled(info.installed);
        setStatus(info.update ? `Yeni sürüm var: ${info.update}` : info.available ? 'Uygulaman güncel' : 'Yayımlanmış APK bulunamadı');
      } else setStatus(newest ? `Son yayın: ${newest.tag_name}` : 'Yayımlanmış APK bulunamadı');
    } catch { setStatus('Yayın bilgisi alınamadı. Tekrar dene.'); }
    finally { setBusy(false); }
  }
  return <section className="page expressive-app-center">
    <header className="eac-row eac-heading"><div><small>RYVEN · GÜNCELLEMELER</small><h1>Uygulama merkezi</h1></div><button type="button" className="eac-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings" size={23} /></button></header>
    <section className="eac-hero"><div className="eac-row"><div><small>Android uygulaması</small><h3>Ryven</h3></div><span className="eac-symbol"><Icon name="download" size={38} /></span></div>
      <div className="eac-version">{installed ?? '—'}</div><small>{native ? 'Yüklü sürüm' : 'Yüklü sürüm · Web tarayıcısı'}</small>
      <div className="eac-status"><span role="status">{status}</span></div>
      <button type="button" className="eac-primary" disabled={busy} onClick={() => void check()}><span className={busy ? 'eac-spin' : undefined} aria-hidden="true">↻</span>{busy ? 'Kontrol ediliyor…' : 'Güncellemeleri kontrol et'}</button>
    </section>
    <h2>Android için indir</h2>
    <section className="eac-card eac-apk"><div className="eac-row"><span className="eac-tileicon"><Icon name="download" size={25} /></span><div className="eac-grow"><h3>Ryven APK</h3><small>{asset ? `${(asset.size / 1048576).toFixed(1)} MB · ${latest?.tag_name}` : 'GitHub Releases üzerinden'}</small></div></div>
      <p>En güncel yayımlanmış Android kurulum dosyasına eriş.</p>
      <a className="eac-primary" href={asset ? safeUrl(asset.browser_download_url) : latestApkUrl}><Icon name="download" size={20} />APK indir</a>
    </section>
    <section className="eac-grid"><div className="eac-card"><span className="eac-mini"><Icon name="layers" size={20} /></span><small>Platform</small><strong>Android</strong></div><div className="eac-card"><span className="eac-mini"><Icon name="download" size={20} /></span><small>Son yayın</small><strong>{latest?.tag_name.replace('android-v', 'v') ?? '—'}</strong></div></section>
    <div className="eac-section"><h2>Sürüm geçmişi</h2><a href={releasesUrl} target="_blank" rel="noopener noreferrer">GitHub ↗</a></div>
    <section>{list.map(release => <details className="eac-release" key={release.tag_name}><summary className="eac-row"><div className="eac-grow"><h3>{release.name || release.tag_name}</h3><small>{release.published_at ? new Date(release.published_at).toLocaleDateString('tr-TR') : 'Tarih belirtilmedi'}</small></div><span className="eac-chevron">›</span></summary><p className="eac-notes">{release.body || 'Sürüm notu bulunmuyor.'}</p><a className="eac-secondary" href={safeUrl(release.html_url)} target="_blank" rel="noopener noreferrer">Sürümü GitHub’da aç ↗</a></details>)}
      {!list.length && <div className="eac-card"><p>{checked ? 'Yayımlanmış sürüm bulunamadı.' : 'Yayın geçmişini görüntülemek için güncelleme kontrolünü başlat.'}</p><a className="eac-secondary" href={latestAndroidReleaseUrl} target="_blank" rel="noopener noreferrer">GitHub Releases ↗</a></div>}
    </section>
    <details className="eac-card eac-install"><summary>Nasıl kurulur?</summary><ol><li>APK dosyasını indir.</li><li>İndirilenler klasöründen Ryven.apk dosyasını aç.</li><li>Android izin isterse yalnızca dosyayı açtığın uygulamaya bu kaynaktan yükleme izni ver ve Yükle’ye dokun.</li></ol><p>Güncelleme yaparken Ryven’i kaldırmadan yeni APK’yı aç.</p></details>
    <footer>Ryven · Wupard</footer>
  </section>;
}
