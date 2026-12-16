import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import Markdown from 'react-markdown';
import { checkAndroidVersion } from '../../services/androidRelease';
import { DismissibleDialog } from './ui';

type Release = Awaited<ReturnType<typeof checkAndroidVersion>>;
const labels = {
  checking: 'Kontrol ediliyor…', current: 'Ryven güncel', available: 'Yeni sürüm var',
  permission: 'Ryven için uygulama yükleme izni gerekli.', downloading: 'İndiriliyor…',
  verifying: 'APK doğrulanıyor…', ready: 'Yüklemeye hazır', installing: 'Android onayı bekleniyor…',
  completed: 'Güncelleme tamamlandı', failed: 'Güncelleme başarısız.', cancelled: 'İndirme iptal edildi.',
};
type Status = { state: keyof typeof labels | 'idle'; version: string; bytes: number; speed: number; size: number; error?: string };
const native = registerPlugin<{
  status(): Promise<Status>;
  download(input: {version: string; size: number}): Promise<void>;
  cancel(): Promise<void>;
  install(): Promise<void>;
}>('RyvenUpdate');
const mb = (n: number) => (n / 1048576).toFixed(1) + ' MB';

export function AndroidUpdatePrompt({ ready }: { ready: boolean }) {
  const [open, show] = useState(false);
  const [release, setRelease] = useState<Release>();
  const [job, setJob] = useState<Status>();
  const [problem, fail] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const sequence = useRef(0);
  const busy = useRef(false);

  async function check(manual = false) {
    const id = ++sequence.current;
    if (manual) { show(true); setRelease(undefined); }
    fail('');
    try {
      const status = await native.status();
      if (id !== sequence.current) return;
      setJob(status);
      if (status.state !== 'idle' && status.state !== 'cancelled') show(true);
      const latest = await checkAndroidVersion();
      if (id !== sequence.current) return;
      setRelease(latest);
      if (latest.update && (status.state !== 'cancelled' || latest.update !== status.version)) show(true);
    } catch {
      if (id === sequence.current) fail('Sürüm kontrolü yapılamadı. Bağlantını kontrol et.');
    }
  }

  useEffect(() => {
    const request = () => void check(true);
    window.addEventListener('ryven-update', request);
    void check();
    const resume = App.addListener('resume', () => void check());
    return () => {
      sequence.current++;
      window.removeEventListener('ryven-update', request);
      void resume.then(handle => handle.remove());
    };
  }, []);

  const active = job && ['downloading','verifying','installing'].includes(job.state);
  useEffect(() => {
    if (!active || !open) return;
    let stopped = false;
    const interval = setInterval(() => {
      void native.status().then(status => { if (!stopped) setJob(status); })
        .catch(() => fail('Güncelleme durumu okunamadı.'));
    }, 400);
    return () => { stopped = true; clearInterval(interval); };
  }, [active, open]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, [open, ready]);

  if (!open || !ready) return null;
  const state = job && job.state !== 'idle' && (active || job.state === 'completed' || job.version === release?.version)
    ? job.state : problem ? 'failed' : !release ? 'checking' : release.update ? 'available' : 'current';
  const dismiss = () => show(false);
  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    try {
      fail('');
      await action();
      setJob(await native.status());
    } catch { fail('İşlem başlatılamadı. Tekrar dene.'); }
    finally { busy.current = false; }
  }

  return <DismissibleDialog ref={dialog} className="android-update-dialog" aria-labelledby="android-update-title"
    onDismiss={dismiss} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <h2 id="android-update-title">Güncelleme merkezi</h2>
    {release && <>
      <p>Yüklü · {release.installed}　 Son sürüm · {release.version}<br/>
        {new Date(release.date).toLocaleDateString('tr-TR', {dateStyle:'long'})} · {mb(release.size)}</p>
      <section className="release-notes">
        <Markdown allowedElements={['p','h1','h2','h3','h4','ul','ol','li','strong','em','br','code']} unwrapDisallowed>
          {release.notes}
        </Markdown>
      </section>
    </>}
    <p role="status">{problem || (state === 'failed' && job?.error) || labels[state]}</p>
    {state === 'downloading' && job && <div>
      <progress value={job.bytes} max={job.size}/>
      {Math.floor(job.bytes * 100 / job.size)}% · {Math.round(job.speed / 1024)} KB/sn
      {job.speed > 0 && ' · ' + Math.ceil((job.size-job.bytes)/job.speed) + ' sn kaldı'}
    </div>}
    {['checking','verifying','installing'].includes(state) && <progress/>}
    <div className="apk-actions">
      {problem && <button className="primary" onClick={() => void check(true)}>Tekrar dene</button>}
      {!problem && release?.update && ['available','failed','cancelled'].includes(state) &&
        <button className="primary" onClick={() => void run(() => native.download({version:release.version,size:release.size}))}>
          {state === 'available' ? 'Güncellemeyi indir' : 'Tekrar dene'}</button>}
      {['permission','ready'].includes(state) && <button className="primary" onClick={() => void run(() => native.install())}>
        {state === 'permission' ? 'İzin ver' : 'Yükle'}</button>}
      {['downloading','verifying','permission','ready'].includes(state) &&
        <button onClick={() => void run(() => native.cancel())}>İptal et</button>}
      <button className="secondary" onClick={dismiss}>Kapat</button>
    </div>
  </DismissibleDialog>;
}
