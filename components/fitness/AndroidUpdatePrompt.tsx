import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import ReactMarkdown from 'react-markdown';
import { ArrowLeft, Download, ShieldCheck, RefreshCw } from 'lucide-react';
import { checkAndroidVersion } from '../../services/androidRelease';
import { DismissibleDialog } from './ui';
import './updateCenter.css';

type Release = NonNullable<Awaited<ReturnType<typeof checkAndroidVersion>>['release']>;
type Updater = {
  permission(): Promise<{allowed: boolean}>;
  openSettings(): Promise<void>;
  cancel(): Promise<void>;
  downloadAndInstall(release: {version: string; size: number; sha256: string}): Promise<void>;
  addListener(event: 'progress', callback: (progress: {received: number; total: number}) => void): Promise<PluginListenerHandle>;
};
const updater = registerPlugin<Updater>('RyvenUpdater');
const mb = (size: number) => (size / 1048576).toLocaleString('tr-TR', {maximumFractionDigits: 1}) + ' MB';
const eventName = 'ryven:open-update-center';
export function openUpdateCenter() { window.dispatchEvent(new Event(eventName)); }

export function AndroidUpdatePrompt({ ready }: { ready: boolean }) {
  const [release, setRelease] = useState<Release>();
  const [installed, setInstalled] = useState('');
  const [screen, setScreen] = useState<'closed'|'prompt'|'center'>('closed');
  const [phase, setPhase] = useState<'idle'|'checking'|'permission'|'download'|'installer'>('idle');
  const [received, setReceived] = useState(0);
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<Release | undefined>(undefined);
  const busy = useRef(false);
  const cancelled = useRef(false);
  const dismissed = useRef('');
  const alive = useRef(true);

  async function check(manual = false) {
    if (manual) { setScreen('center'); setPhase('checking'); setMessage(''); }
    try {
      const result = await checkAndroidVersion();
      if (!alive.current) return;
      setInstalled(result.installed);
      if (result.update && result.release) {
        setRelease(result.release);
        if (!manual && dismissed.current !== result.update) setScreen(current => current === 'closed' ? 'prompt' : current);
      } else {
        setRelease(undefined);
        if (manual) setMessage(result.available ? 'Ryven güncel.' : 'Henüz indirilebilir sürüm yok.');
      }
    } catch { if (manual && alive.current) setMessage('Sürüm bilgisi alınamadı. Tekrar dene.'); }
    finally { if (manual && alive.current) setPhase('idle'); }
  }

  async function begin(next: Release) {
    if (busy.current) return;
    busy.current = true;
    cancelled.current = false;
    setReceived(0); setMessage('');
    let listener: PluginListenerHandle | undefined;
    try {
      if (!(await updater.permission()).allowed) {
        pending.current = next;
        setPhase('permission');
        busy.current = false;
        await updater.openSettings();
        return;
      }
      pending.current = undefined;
      setPhase('download');
      listener = await updater.addListener('progress', p => { if (alive.current) setReceived(p.received); });
      if (cancelled.current) return;
      await updater.downloadAndInstall({version: next.version, size: next.size, sha256: next.sha256});
      if (alive.current) { setPhase('installer'); setMessage('Android kurulum ekranında Güncelle seçeneğine bas. Kurulumdan sonra Ryven’i aç.'); }
    } catch (e) {
      pending.current = undefined;
      if (alive.current) { setPhase('idle'); setMessage(cancelled.current ? 'İndirme iptal edildi.' : (e instanceof Error ? e.message : 'Güncelleme başarısız. Tekrar dene.')); }
    } finally {
      await listener?.remove().catch(() => {});
      busy.current = false;
      if (cancelled.current && alive.current) setPhase('idle');
    }
  }

  useEffect(() => {
    alive.current = true;
    void check();
    const open = () => { if (!busy.current && !pending.current) void check(true); else setScreen('center'); };
    window.addEventListener(eventName, open);
    const resume = App.addListener('resume', () => {
      const next = pending.current;
      if (next) {
        pending.current = undefined;
        void updater.permission().then(({allowed}) => {
          if (allowed) void begin(next);
          else { setPhase('idle'); setMessage('Yükleme izni verilmedi. Tekrar deneyebilirsin.'); }
        }).catch(() => { setPhase('idle'); setMessage('İzin kontrol edilemedi.'); });
      } else if (!busy.current) void check();
    });
    return () => { alive.current = false; window.removeEventListener(eventName, open); void resume.then(x => x.remove()).catch(() => {}); };
  }, []);

  useLayoutEffect(() => {
    const el = dialog.current;
    if (ready && screen !== 'closed' && el && !el.open) el.showModal();
    return () => el?.close();
  }, [screen, ready]);

  function close() {
    if (phase === 'download' || phase === 'permission') return;
    dismissed.current = release?.version ?? '';
    setScreen('closed');
  }
  async function cancel() {
    pending.current = undefined;
    cancelled.current = true;
    if (phase === 'download') {
      setMessage('İndirme durduruluyor…');
      await updater.cancel().catch(() => {});
    } else { setPhase('idle'); setMessage('Güncelleme iptal edildi.'); }
  }
  if (!ready || screen === 'closed') return null;
  const percent = release ? Math.min(100, Math.round(received / release.size * 100)) : 0;
  return <DismissibleDialog ref={dialog} className={screen === 'prompt' ? 'android-update-dialog' : 'ryven-update-center'}
    aria-label="Ryven güncelleme merkezi" onDismiss={close} onCancel={e => { e.preventDefault(); close(); }}>
    {screen === 'prompt' && release ? <>
      <h2>Yeni bir Ryven sürümü var</h2>
      <p>Ryven {release.version} indirilebilir.</p>
      <div className="apk-actions"><button className="primary" onClick={() => setScreen('center')}>Güncellemeyi incele</button><button className="secondary" onClick={close}>Daha sonra</button></div>
    </> : <>
      <header className="ru-header"><button type="button" aria-label="Geri" disabled={phase === 'download' || phase === 'permission'} onClick={close}><ArrowLeft/></button><span>RYVEN · GÜNCELLEME MERKEZİ</span></header>
      <h1>{phase === 'download' ? 'Güncelleme indiriliyor' : phase === 'installer' ? 'Kurulum onayı' : release ? 'Yeni güncelleme mevcut' : 'Güncellemeler'}</h1>
      <div className="ru-grid"><div><small>Mevcut sürüm</small><strong>{installed || '—'}</strong></div><div><small>Yeni sürüm</small><strong>{release?.version || '—'}</strong></div><div><small>Güncelleme boyutu</small><strong>{release ? mb(release.size) : '—'}</strong></div><div><small>Yayın tarihi</small><strong>{release?.date ? new Date(release.date).toLocaleDateString('tr-TR') : '—'}</strong></div></div>
      {phase === 'download' && <div className="ru-progress"><progress max={100} value={percent}/><div><span>{mb(received)} / {release && mb(release.size)}</span><strong>%{percent}</strong></div></div>}
      {release && <section className="ru-notes"><h2>Değişiklik günlüğü</h2><ReactMarkdown skipHtml components={{a: ({children}) => <span>{children}</span>, img: () => null}}>{release.notes || 'Bu sürüm için değişiklik günlüğü bulunmuyor.'}</ReactMarkdown></section>}
      {message && <p role="status">{message}</p>}
      {phase === 'permission' && <p role="status">Android ayarlarından bu kaynaktan uygulama yüklemeye izin ver ve Ryven’e dön.</p>}
      <footer><small><ShieldCheck size={17}/> İmzalı APK · Mevcut kayıtların korunur.</small>
      {phase === 'download' || phase === 'permission' ? <button className="secondary" onClick={() => void cancel()}>İptal</button> :
        release ? <button className="primary" disabled={phase === 'checking'} onClick={() => void begin(release)}><Download size={20}/>{phase === 'installer' ? 'Kurulumu tekrar başlat' : 'Güncelle ve yükle'}</button> :
        <button className="secondary" disabled={phase === 'checking'} onClick={() => void check(true)}><RefreshCw size={18}/>{phase === 'checking' ? 'Kontrol ediliyor…' : 'Tekrar kontrol et'}</button>}</footer>
    </>}
  </DismissibleDialog>;
}
