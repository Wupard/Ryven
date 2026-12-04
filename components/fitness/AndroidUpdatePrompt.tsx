import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { checkAndroidVersion, latestApkUrl } from '../../services/androidRelease';
import { DismissibleDialog, Icon } from './ui';

export function AndroidUpdatePrompt({ ready }: { ready: boolean }) {
  const [version, setVersion] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const { update } = await checkAndroidVersion();
        if (active) setVersion(update);
      } catch {
        // Unavailable release information shouldn't interrupt app startup.
      }
    }
    void check();
    const resume = App.addListener('resume', () => { void check(); });
    return () => {
      active = false;
      void resume.then(listener => listener.remove()).catch(() => {});
    };
  }, []);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, [version, ready]);

  if (!version || !ready) return null;

  function dismiss() {
    dialog.current?.close();
    setVersion(null);
  }

  return <DismissibleDialog ref={dialog} className="android-update-dialog" aria-labelledby="android-update-title"
    aria-describedby="android-update-description" onDismiss={dismiss} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <h2 id="android-update-title">Yeni bir Ryven sürümü var</h2>
    <p id="android-update-description">Ryven {version} indirilebilir. Güncellemek için APK’yı indirip aç.</p>
    <div className="apk-actions">
      <a className="primary" href={latestApkUrl}><Icon name="download" size={19} /> Şimdi indir</a>
      <button type="button" className="secondary" onClick={dismiss} autoFocus>Daha sonra</button>
    </div>
  </DismissibleDialog>;
}
