import bundledNotes from '../../releases/android-v1.0.0.md?raw';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { ChevronDown, Download, Sparkles } from 'lucide-react';
import { ReleaseNotes } from './ReleaseNotes';
import { checkAndroidVersion } from '../../services/androidRelease';
import { downloadMetrics } from '../../services/updatePolicy';
import { DismissibleDialog, Icon } from './ui';
import './update.css';

type Release = Awaited<ReturnType<typeof checkAndroidVersion>>;
const labels = {
  checking: 'Kontrol ediliyor…', current: 'Ryven güncel', available: 'Yeni sürüm var',
  permission: 'Yükleme izni gerekli', downloading: 'Yeni sürüm indiriliyor',
  downloaded: 'İndirme tamamlandı', verifying: 'APK doğrulanıyor…', ready: 'Güncelleme hazır',
  installing: 'Kurulum hazırlanıyor…', pending: 'Android onayı bekleniyor…',
  completed: 'Güncelleme tamamlandı', failed: 'Güncelleme başarısız', cancelled: 'İndirme iptal edildi',
};
type Status = Pick<Release,'version'|'installed'|'notes'|'size'|'date'> & {
  state: keyof typeof labels | 'idle'; bytes: number; speed: number; previous: string; postponed: boolean; error?: string;
};
const native = registerPlugin<{
  status(): Promise<Status>;
  download(input: Release): Promise<void>;
  cancel(): Promise<void>;
  acknowledge(): Promise<void>;
  install(): Promise<void>;
}>('RyvenUpdate');
const mb = (n: number) => (n / 1048576).toLocaleString('tr-TR',{maximumFractionDigits:2}) + ' MB';
const running = (state?: string) => ['downloading','downloaded','verifying','installing','pending'].includes(state ?? '');
const readyState = (state?:string) => state === 'ready' || state === 'permission';

export function AndroidUpdatePrompt({ ready }: { ready: boolean }) {
  const [open, show] = useState(false);
  const [release, setRelease] = useState<Release>();
  const [job, setJob] = useState<Status>();
  const [problem, fail] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const sequence = useRef(0);
  const busy = useRef(false);
  const inbox = useRef(false);
  const latestState = useRef<Status['state']>('idle');
  const deferred = useRef('');

  async function check(manual = false, poll = false) {
    const id = ++sequence.current;
    if (manual) { inbox.current = false; show(true); setRelease(undefined); }
    try {
      const status = await native.status();
      if (id !== sequence.current) return;
      fail('');
      setJob(status);
      latestState.current = status.state;
      if (status.state === 'completed' || (readyState(status.state) && !status.postponed && !document.hidden)) show(true);
      if ((poll && !['failed','cancelled'].includes(status.state)) || !['idle','failed','cancelled'].includes(status.state)) return;
      const latest = await checkAndroidVersion();
      if (id !== sequence.current) return;
      setRelease(latest);
      if (latest.update && !inbox.current && latest.version !== deferred.current &&
          (status.state === 'idle' || latest.version !== status.version)) show(true);
    } catch {
      if (id === sequence.current) fail('Güncelleme bilgisi alınamadı. Bağlantını kontrol et.');
    }
  }

  useEffect(() => {
    if (!ready) return;
    const request = () => void check(true);
    const route = () => {
      inbox.current = true;
      if (!readyState(latestState.current) && latestState.current !== 'completed') show(false);
    };
    window.addEventListener('ryven-inbox', route);
    window.addEventListener('ryven-update', request);
    void check();
    const resume = App.addListener('resume', () => void check());
    return () => {
      sequence.current++;
      window.removeEventListener('ryven-inbox', route);
      window.removeEventListener('ryven-update', request);
      void resume.then(handle => handle.remove());
    };
  }, [ready]);

  const active = running(job?.state);
  useEffect(() => {
    if (!ready || !active) return;
    const interval = setInterval(() => {
      if (!busy.current && !document.hidden) void check(false,true);
    }, 500);
    return () => clearInterval(interval);
  }, [active,ready]);

  const state = job && job.state !== 'idle' &&
    (active || readyState(job.state) || job.state === 'completed' || job.version === release?.version)
    ? job.state : problem ? 'failed' : !release ? 'checking' : release.update ? 'available' : 'current';
  useEffect(() => {
    const text = job && job.state !== 'idle' && job.state !== 'completed'
      ? labels[job.state] + (job.state === 'downloading' ? ' · %' + downloadMetrics(job).percent : '') : '';
    const emit = () => window.dispatchEvent(new CustomEvent('ryven-job',{detail:text}));
    emit();
    window.addEventListener('ryven-job-request',emit);
    return () => window.removeEventListener('ryven-job-request',emit);
  },[job]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      element.showModal();
      element.querySelector('h2')?.focus({ preventScroll: true });
    }
    if (element && state === 'completed') void native.acknowledge();
    return () => element?.close();
  }, [open, ready, state === 'completed']);

  if (!open || !ready) return null;
  const success = state === 'completed';
  const info = active || readyState(state) || success ? job : release;
  const notes = info?.notes || (success && job?.version === '1.0.0' ? bundledNotes : '');
  const dismiss = () => {
    if (readyState(state)) void native.acknowledge();
    if (release) deferred.current = release.version;
    show(false);
  };
  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    sequence.current++;
    try {
      fail('');
      await action();
      await check(false,true);
    } catch { fail('İşlem başlatılamadı. Tekrar dene.'); }
    finally { busy.current = false; }
  }

  return <DismissibleDialog ref={dialog} className="ryven-update" aria-labelledby="android-update-title"
    onDismiss={dismiss} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <header key={state} data-state={state}>
      <span>{state === 'available' || state === 'current'
        ? <img alt="" width="60" height="60" src={import.meta.env.BASE_URL+'ryven-icon-192.png'}/>
        : <Icon size={36} name={success?'check':readyState(state)?'packageReady':state==='failed'?'info':'download'}/>}</span>
      <h2 id="android-update-title" tabIndex={-1} role="status">{labels[state]}</h2>
      {success && <p>Ryven güncel. Yeni sürüm başarıyla yüklendi.</p>}
      {state === 'ready' && <p>APK indirildi ve doğrulandı. Kurulumu Android’de onaylayabilirsin.</p>}
      {state === 'permission' && <p>Android ayarlarında Ryven için bu kaynaktan yüklemeye izin ver. Ardından Şimdi güncelle’ye dokun.</p>}
      {info && <p>{success ? 'Önceki sürüm ' + (job?.previous || '—') : 'Yüklü ' + info.installed}
        {state !== 'current' && <strong> → Ryven {info.version}</strong>}</p>}
      {info?.date && state === 'available' && <p>{new Date(info.date).toLocaleDateString('tr-TR',{dateStyle:'long'})} · {mb(info.size)}</p>}
    </header>
    {state === 'downloading' && job && <Transfer job={job}/>}
    {(problem || job?.error) && <p role="alert">{problem || job?.error}</p>}
    {notes && <details key={`notes-${state}`} open={state === 'available'}>
      <summary><Sparkles size={19} aria-hidden/>Yenilikler<ChevronDown size={20} aria-hidden/></summary>
      <ReleaseNotes version={info?.version} notes={notes}/>
    </details>}
    <footer>
      {problem && <button onClick={() => void check(true)}>Tekrar dene</button>}
      {!problem && release?.update && ['available','failed','cancelled'].includes(state) &&
        <button className="update-download" onClick={() => void run(() => native.download(release))}>
          <Download size={22} aria-hidden/>{state === 'available' ? 'Güncellemeyi indir' : 'Tekrar dene'}
        </button>}
      {readyState(state) && <button onClick={() => void run(() => native.install())}>
        {state === 'permission' ? 'İzin ver' : 'Şimdi güncelle'}</button>}
      {['downloading','downloaded','verifying'].includes(state) &&
        <button onClick={() => void run(() => native.cancel())}>İptal et</button>}
      <button onClick={dismiss}>{success ? "Ryven'e devam et" : active ? 'Gizle' :
        readyState(state) || state === 'available' ? 'Daha sonra' : 'Kapat'}</button>
    </footer>
  </DismissibleDialog>;
}

function Transfer({job}:{job:Status}) {
  const {done,percent,seconds} = downloadMetrics(job);
  return <section>
    <strong>%{percent}</strong>
    <div role="progressbar" aria-label="APK indirme" aria-valuenow={percent}><i style={{width:percent+'%'}}/></div>
    <p>{mb(done)} / {mb(job.size)}</p>
    <p>{job.speed > 0 ? Math.round(job.speed/1024)+' KB/sn · '+seconds+' sn kaldı' : 'Hız ve kalan süre hesaplanıyor…'}</p>
  </section>;
}
