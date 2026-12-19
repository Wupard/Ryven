import { Capacitor } from '@capacitor/core';
import { useState } from 'react';
import type { FitnessStore } from './data';
import { enableRestNotifications, previewRestSound, restLabel, restSecondsSetting } from './restNotification';
import { Timer, Volume2 } from 'lucide-react';
import { SettingsPanel } from './SettingsPanel';

export function RestSettings({ store }: { store: FitnessStore }) {
  const saved = store.account.restSeconds;
  const [draft, setDraft] = useState<number>();
  const [feedback, setFeedback] = useState('');
  const [requesting, setRequesting] = useState(false);
  const duration = restSecondsSetting(saved);
  const value = draft ?? duration;
  const ready = store.status === 'ready' && !store.saving;
  const minutes = Math.floor(value / 60);
  function editDuration(next: number) {
    setDraft(next);
    setFeedback('');
  }

  return <SettingsPanel icon={Timer} title="Set arası dinlenme" value={restLabel(duration)}>
    <form className="stack" onSubmit={async event => {
      event.preventDefault();
      const seconds = value;
      if (!ready || !Number.isInteger(seconds) || seconds < 0 || seconds > 3600) return;
      const ok = await store.updateAccount(() => ({ restSeconds: seconds }));
      setFeedback(ok ? 'Dinlenme süresi kaydedildi.' : 'Dinlenme süresi kaydedilemedi. Tekrar dene.');
      if (ok) setDraft(undefined);
    }}>
      <div className="pref-duration">
        <label>Dakika<select value={minutes} disabled={!ready}
          onChange={e => editDuration(Math.min(3600, Number(e.target.value) * 60 + value % 60))}>
          {Array.from({ length: 61 }, (_, n) => <option key={n} value={n}>{n}</option>)}
        </select></label>
        <span aria-hidden="true">:</span>
        <label>Saniye<select value={value % 60} disabled={!ready || minutes === 60}
          onChange={e => editDuration(minutes * 60 + Number(e.target.value))}>
          {Array.from({ length: 60 }, (_, n) => <option key={n} value={n}>{String(n).padStart(2, '0')}</option>)}
        </select></label>
      </div>
      <div className="pref-presets">
        {[60, 90, 120, 180].map(seconds => <button type="button" key={seconds} disabled={!ready}
          aria-pressed={value === seconds} onClick={() => editDuration(seconds)}>{restLabel(seconds)}</button>)}
      </div>
      <p className="muted">Bu süre sonraki setlerde kullanılır. 0 dk 0 sn seçersen sayaç kapanır.</p>
      <div><button type="submit" className="primary" disabled={!ready || value === saved}>Kaydet</button></div>
    </form>
    <div className="tool-actions">
      <button type="button" className="secondary" onClick={async () => {
        const played = await previewRestSound();
        setFeedback(played ? 'Ryven dinlenme sesi çalındı.' : 'Ses çalınamadı. Tekrar dene.');
      }}><Volume2 size={18} />Ryven sesini dinle</button>
      {Capacitor.getPlatform() === 'android' && <button type="button" className="secondary" disabled={requesting}
        onClick={async () => {
          setRequesting(true);
          try {
            const enabled = await enableRestNotifications(true);
            setFeedback(enabled ? 'Zamanında dinlenme bildirimi açık.' : 'Android ayarlarında Ryven bildirimlerine ve alarmlarına izin ver.');
          } catch {
            setFeedback('Bildirim izni kontrol edilemedi. Tekrar dene.');
          } finally {
            setRequesting(false);
          }
        }}>Dinlenme bildirimlerini aç</button>}
    </div>
    {feedback && <p className="muted" role="status">{feedback}</p>}
  </SettingsPanel>;
}
