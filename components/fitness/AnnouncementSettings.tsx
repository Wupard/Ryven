import React, { useEffect, useState } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { AnnouncementNotifications } from '../../services/announcements';
import { Bell } from 'lucide-react';
import { SettingsPanel } from './SettingsPanel';

export function AnnouncementSettings() {
  const [enabled, setEnabled] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    function refresh() {
      if (document.hidden) return;
      void AnnouncementNotifications.getStatus().then(status => {
        if (active) setEnabled(status.enabled);
      }).catch(() => { if (active) setMessage('Bildirim ayarı bu derlemede kullanılamıyor.'); });
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  async function change(next: boolean) {
    setSaving(true);
    setMessage('');
    try {
      if (next) {
        let permission = await LocalNotifications.checkPermissions();
        if (permission.display.startsWith('prompt')) permission = await LocalNotifications.requestPermissions();
        if (permission.display !== 'granted') {
          setMessage('Android ayarlarından Ryven için bildirim iznini aç.');
          return;
        }
      }
      const status = await AnnouncementNotifications.setEnabled({ enabled: next });
      setEnabled(status.enabled);
      setMessage(next && !status.enabled ? 'Android ayarlarından Ryven Duyurular kanalını aç.'
        : status.enabled ? 'Duyuru bildirimleri açıldı.' : 'Duyuru bildirimleri kapatıldı.');
    } catch {
      setMessage('Bildirim ayarı değiştirilemedi. Tekrar dene.');
    } finally {
      setSaving(false);
    }
  }

  async function testNotification() {
    setMessage('');
    try {
      const { shown } = await AnnouncementNotifications.sendTest();
      setMessage(shown ? 'Telefonuna test bildirimi gönderildi.' : 'Android ayarlarından Ryven Duyurular kanalını aç.');
    } catch {
      setMessage('Test bildirimi gönderilemedi.');
    }
  }

  return <SettingsPanel icon={Bell} title="Duyuru bildirimleri"
    value={enabled === undefined ? undefined : enabled ? 'Açık' : 'Kapalı'}>
    <p className="muted">Yeni Android sürümleri ve Ryven duyuruları telefonunun bildirim tepsisinde görünür.</p>
    <div className="tool-actions"><button type="button" className="secondary" aria-pressed={enabled}
      disabled={enabled === undefined || saving} onClick={() => void change(!enabled)}>
      {enabled ? 'Duyuru bildirimlerini kapat' : 'Duyuru bildirimlerini aç'}
    </button><button type="button" className="secondary" onClick={() => void testNotification()}>Test bildirimi gönder</button></div>
    {message && <p className="muted" role="status">{message}</p>}
  </SettingsPanel>;
}
