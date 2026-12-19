import { Capacitor } from '@capacitor/core';
import { useState } from 'react';
import type { FitnessStore } from './data';
import { enableRestNotifications, previewRestSound, restSecondsSetting } from './restNotification';
import { Timer, Volume2 } from 'lucide-react';
import { SettingsPanel } from './SettingsPanel';

export function RestSettings({ store }: { store: FitnessStore }) {
  const saved = store.account.restSeconds;
  const [draft, setDraft] = useState<string>();
  const [feedback, setFeedback] = useState('');
  const [requesting, setRequesting] = useState(false);
  const duration = restSecondsSetting(saved);
  const value = draft ?? String(duration);
  const ready = store.status === 'ready' && !store.saving;
  function editDuration(next: string) {
    setDraft(next);
    setFeedback('');
  }

  return <SettingsPanel icon={Timer} title="Set arası dinlenme" value={duration ? duration + ' sn' : 'Kapalı'}>
    <form className="stack" onSubmit={async event => {
      event.preventDefault();
      const seconds = Number(value);
      if (!ready || !value.trim() || !Number.isInteger(seconds) || seconds < 0 || seconds > 3600) return;
      const ok = await store.updateAccount(() => ({ restSeconds: seconds }));
      setFeedback(ok ? 'Dinlenme süresi kaydedildi.' : 'Dinlenme süresi kaydedilemedi. Tekrar dene.');
      if (ok) setDraft(undefined);
    }}>
      <label>Dinlenme süresi (saniye)
        <input type="number" min={0} max={3600} step={1} required inputMode="numeric" value={value}
          disabled={!ready} onChange={event => editDuration(event.target.value)} />
      </label>
      <div className="pref-presets">
        {[60, 90, 120, 180].map(seconds => <button type="button" key={seconds} disabled={!ready}
          aria-pressed={Number(value) === seconds} onClick={() => editDuration(String(seconds))}>{seconds} sn</button>)}
      </div>
      <p className="muted">Bu süre sonraki setlerde kullanılır. 0 girersen sayaç kapanır.</p>
      <div><button type="submit" className="primary" disabled={!ready || !value.trim() || Number(value) === saved}>Kaydet</button></div>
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
