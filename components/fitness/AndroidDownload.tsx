import React from 'react';
import { RyvenMark } from '../RyvenMark';
import { latestAndroidReleaseUrl, latestApkUrl } from '../../services/androidRelease';
import { Icon } from './ui';

export function AndroidDownload() {
  return <section className="page stack">
    <div className="sectionhead"><h1>Uygulama</h1></div>
    <article className="card stack apk-guide">
      <div className="apk-guide-heading">
        <RyvenMark size={52} />
        <div><h2>Android için Ryven</h2><p className="muted">En son APK’yı GitHub’dan indir ve telefonuna kur.</p></div>
      </div>
      <div className="apk-actions">
        <a className="primary" href={latestApkUrl}><Icon name="download" size={19} /> APK’yı indir</a>
        <a href={latestAndroidReleaseUrl}>GitHub’da son sürümü gör</a>
      </div>
      <h3>Nasıl kurulur?</h3>
      <ol className="apk-steps">
        <li><Icon name="download" size={20} /><div><strong>APK’yı indir.</strong> Yukarıdaki düğmeye dokun. GitHub sürüm sayfasını açtıysan <strong>Assets</strong> bölümünden <strong>Ryven.apk</strong> dosyasını seç.</div></li>
        <li><Icon name="layers" size={20} /><div><strong>Dosyayı aç.</strong> İndirme bildirimine dokun veya <strong>İndirilenler</strong> klasöründe <strong>Ryven.apk</strong> dosyasını aç.</div></li>
        <li><Icon name="check" size={20} /><div><strong>Ryven’i yükle.</strong> Android izin isterse dosyayı açtığın tarayıcı veya dosya yöneticisi için <strong>Bu kaynaktan izin ver</strong> seçeneğini aç, geri dön ve <strong>Yükle</strong>’ye dokun.</div></li>
      </ol>
      <p className="muted">Güncelleme yapıyorsan Ryven’i kaldırmadan yeni APK’yı aç ve <strong>Güncelle</strong>’ye dokun.</p>
    </article>
  </section>;
}
