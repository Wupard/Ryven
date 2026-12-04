import React, { useEffect, useId, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { checkAndroidVersion, latestAndroidReleaseUrl, latestApkUrl } from '../../services/androidRelease';
import { Icon } from './ui';
import './expressiveAppCenter.css';

const releasesUrl = 'https://github.com/Wupard/Ryven/releases';
const api = 'https://api.github.com/repos/Wupard/Ryven/releases';
type Release = { tag_name: string; name?: string; published_at?: string; body?: string; html_url?: string; draft?: boolean; prerelease?: boolean; assets?: { name: string; size: number; browser_download_url: string }[] };
function safeUrl(value?: string) {
  try { const url = new URL(value ?? ''); if (url.protocol === 'https:' && url.hostname === 'github.com' && url.pathname.startsWith('/Wupard/Ryven/releases/')) return url.href; } catch { /* use repository releases */ }
  return releasesUrl;
}
function apk(release?: Release) { return release?.assets?.find(asset => asset.name === 'Ryven.apk'); }

const installSteps = [
  ['APK’yı indir', 'Yukarıdaki APK indir düğmesini kullan.'],
  ['Dosyayı aç', 'İndirilenler klasöründen Ryven.apk dosyasına dokun.'],
  ['Ryven’i yükle', 'Android izin isterse dosyayı açtığın uygulamaya bu kaynaktan yükleme izni ver ve Yükle’ye dokun.'],
] as const;

export function AndroidDownload({ onAppearance }: { onAppearance: () => void }) {
  const native = Capacitor.getPlatform() === 'android';
  const [installed, setInstalled] = useState<string>();
  const [list, setList] = useState<Release[]>([]);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [latest, setLatest] = useState<Release>();
  const [status, setStatus] = useState('Yayın bilgileri yükleniyor…');
  const inFlight = useRef(false);
  const historyId = useId();
  useEffect(() => { let active = true; if (native) void App.getInfo().then(info => { if (active) setInstalled(info.version); }).catch(() => {}); return () => { active = false; }; }, [native]);
  const asset = apk(latest);
  async function check() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setStatus('Kontrol ediliyor…');
    const request = (url: string) => CapacitorHttp.get({
      url, headers: { Accept: 'application/vnd.github+json' }, readTimeout: 12000, connectTimeout: 12000,
    });
    const isAndroid = (release?: Release) => !!release && !release.draft && !release.prerelease && /^android-v\d+\.\d+\.\d+$/.test(release.tag_name);
    const latestRequest = request(`${api}/latest`).then(response => {
      if (response.status !== 200 || !isAndroid(response.data)) return undefined;
      const release = response.data as Release;
      if (apk(release)) setLatest(release);
      return apk(release) ? release : undefined;
    }).catch(() => undefined);
    try {
      const releases: Release[] = [];
      for (let page = 1; ; page++) {
        const response = await request(`${api}?per_page=100&page=${page}`);
        if (response.status !== 200 || !Array.isArray(response.data)) throw new Error('Release response unavailable');
        releases.push(...(response.data as Release[]).filter(isAndroid));
        if (response.data.length < 100) break;
      }
      const newest = (await latestRequest) ?? releases.find(release => apk(release));
      setLatest(newest);
      setList(releases);
      setChecked(true);
      if (native) {
        const info = await checkAndroidVersion();
        setInstalled(info.installed);
        setStatus(info.update ? `Yeni sürüm var: ${info.update}` : info.available ? 'Uygulaman güncel' : 'Yayımlanmış APK bulunamadı');
      } else setStatus(newest ? `Son yayın: ${newest.tag_name.replace('android-v', 'v')}` : 'Yayımlanmış APK bulunamadı');
    } catch {
      await latestRequest;
      setStatus('Yayın bilgisi alınamadı. Tekrar dene.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  useEffect(() => { void check(); }, []);

  return <section className="page expressive-app-center">
    <header className="eac-row eac-heading"><div><small>RYVEN · GÜNCELLEMELER</small><h1>Uygulama merkezi</h1></div><button type="button" className="eac-round" aria-label="Görünüm" onClick={onAppearance}><Icon name="settings" size={23} /></button></header>
    <section className="eac-hero"><div className="eac-row"><div><small>Android uygulaması</small><h3>Ryven</h3></div><span className="eac-symbol"><Icon name="download" size={38} /></span></div>
      <div className="eac-version">{(native ? installed : latest?.tag_name.replace('android-v', '')) ?? (busy ? '…' : '—')}</div>
      <small>{native ? 'Yüklü sürüm' : 'Son Android sürümü'}</small>
      <div className="eac-status"><span role="status">{status}</span></div>
      <button type="button" className="eac-primary" disabled={busy} onClick={() => void check()}><span className={busy ? 'eac-spin' : undefined} aria-hidden="true">↻</span>{busy ? 'Kontrol ediliyor…' : 'Güncellemeleri kontrol et'}</button>
    </section>
    <h2>Android için indir</h2>
    <section className="eac-card eac-apk"><div className="eac-row"><span className="eac-tileicon"><Icon name="download" size={25} /></span><div className="eac-grow"><h3>Ryven APK</h3><small>{asset ? `${(asset.size / 1048576).toFixed(1)} MB · ${latest?.tag_name}` : 'GitHub Releases üzerinden'}</small></div></div>
      <p>En güncel yayımlanmış Android kurulum dosyasına eriş.</p>
      <a className="eac-primary" href={asset ? safeUrl(asset.browser_download_url) : latestApkUrl}><Icon name="download" size={20} />APK indir</a>
    </section>
    <section className="eac-grid"><div className="eac-card"><span className="eac-mini"><Icon name="layers" size={20} /></span><small>Platform</small><strong>Android</strong></div><div className="eac-card"><span className="eac-mini"><Icon name="download" size={20} /></span><small>Son yayın</small><strong>{latest?.tag_name.replace('android-v', 'v') ?? (busy ? 'Yükleniyor…' : 'Alınamadı')}</strong></div></section>
    <div className="eac-section"><h2>Sürüm geçmişi</h2><a href={releasesUrl} target="_blank" rel="noopener noreferrer">GitHub ↗</a></div>
    <section id={historyId}>{(showHistory ? list : list.slice(0, 5)).map(release => <details className="eac-release" key={release.tag_name}><summary className="eac-row"><div className="eac-grow"><h3>{release.name || release.tag_name}</h3><small>{release.published_at ? new Date(release.published_at).toLocaleDateString('tr-TR') : 'Tarih belirtilmedi'}</small></div><span className="eac-chevron">›</span></summary><p className="eac-notes">{release.body || 'Sürüm notu bulunmuyor.'}</p><a className="eac-secondary" href={safeUrl(release.html_url)} target="_blank" rel="noopener noreferrer">Sürümü GitHub’da aç ↗</a></details>)}
      {!list.length && <div className="eac-card"><p>{checked ? 'Yayımlanmış sürüm bulunamadı.' : busy ? 'Sürüm geçmişi yükleniyor…' : 'Sürüm geçmişi alınamadı.'}</p><a className="eac-secondary" href={latestAndroidReleaseUrl} target="_blank" rel="noopener noreferrer">GitHub Releases ↗</a></div>}
    </section>
    {list.length > 5 && <button type="button" className="ryven-list-toggle" aria-expanded={showHistory} aria-controls={historyId}
      onClick={() => setShowHistory(value => !value)}>
      {showHistory ? 'Daha az göster' : 'Tamamını gör'} <Icon name="chevron" size={18} />
    </button>}
    <details className="eac-card eac-install">
      <summary className="eac-row"><span className="eac-tileicon"><Icon name="info" /></span>
        <span className="eac-grow"><strong>Nasıl kurulur?</strong><small>Android için 3 adım</small></span>
        <span className="eac-chevron" aria-hidden="true">›</span>
      </summary>
      <ol>{installSteps.map(([title, instruction]) => <li key={title}><b>{title}</b><span>{instruction}</span></li>)}</ol>
      <p>Güncelleme için yeni APK’yı mevcut Ryven kurulumunun üzerine yükle.</p>
    </details>
    <footer>Ryven · Wupard</footer>
  </section>;
}
