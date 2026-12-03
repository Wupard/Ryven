<p align="center">
  <img src="public/ryven-icon-192.png" width="88" height="88" alt="Ryven logosu">
</p>

<h1 align="center">Ryven</h1>

Ryven ile antrenman programını, beslenmeni ve postür rutinlerini tek yerden takip edebilirsin. Salonda bir sonraki setine karar verirken önceki kayıtlarına bakabilir, haftalar içinde gücünün ve ölçümlerinin nasıl değiştiğini görebilirsin.

**[Ryven’i aç](https://wupard.xyz/Ryven/)**

## Ryven ile neler yapabilirsin?

| Özellik | Nasıl kullanılır? |
| --- | --- |
| **Antrenman programı** | Antrenman günlerini, hareket sırasını ve set–tekrar hedeflerini kendi programına göre düzenle. |
| **Set kaydı ve dinlenme** | Önceki seansın ağırlık ve tekrarlarını gör. Yeni seti kaydedince ayarlanabilir dinlenme sayacını başlat. |
| **Hareket istatistikleri** | Son 8 seansındaki en iyi setleri, en yüksek ağırlığı ve tahmini tek tekrar maksimumunu (1RM) incele. |
| **Beslenme takibi** | Öğünlerini kaydet. Kalori, protein, karbonhidrat ve yağ alımını günlük hedeflerinle karşılaştır. |
| **Postür rutinleri** | Sabah ve akşam rutinlerini ayrı düzenle. Hareketleri kısa uygulama notları ve geri sayımla takip et. |
| **Gelişim özeti** | Kilo ve bel çevresi gibi ölçümlerini kaydet. Haftalık özetinde antrenman sıklığını, kilo ortalamanı ve kuvvet değişimini gör. |

## Telefonuna ekle

[Ryven’i](https://wupard.xyz/Ryven/) telefonunun tarayıcısında aç. Tarayıcı menüsünden **Ana ekrana ekle** veya **Uygulamayı yükle** seçeneğini kullan.
Eğer istersen uygulamayı daha iyi kullanmak için apk olarak indirebilirsin bunun için
https://github.com/Wupard/Ryven/releases
## Telif hakkı

© 2026 Wupard. Ryven kaynak kodu [Apache License 2.0](LICENSE) kapsamında lisanslanmıştır.

### Android uygulaması

Android sürümü Capacitor ile aynı arayüzü paketler. Android’de Google hesabınla giriş yaptığında web sürümüyle aynı Firebase hesabı ve antrenman kayıtları kullanılır. Android’e özel günlük hatırlatma ve güncelleme kontrolü Ayarlar ekranında bulunur.

Kurulabilir sürümler [GitHub Releases](https://github.com/Wupard/Ryven/releases) sayfasında `Ryven.apk` adıyla yayınlanır. Bir güncelleme kurarken eski APK’yı kaldırmadan yeni APK’yı aç.

#### Geliştirme ve yayın

- Node 22+, JDK 21 ve Android SDK 36 ile `npm ci` ve `npm run android:prepare` çalıştır. Üretilen `android/` klasörünü Android Studio’da açabilir veya `cd android && ./gradlew assembleDebug` ile test APK’sı üretebilirsin.
- Google girişini etkinleştirmek için Firebase `wfit-9de7b` projesine `xyz.wupard.ryven` Android uygulamasını kaydet. Kullanılacak imza sertifikasının SHA-1 ve SHA-256 değerlerini ekle, ardından yapılandırmayı yeniden indir. Yerel Google giriş testi için dosya `android/app/google-services.json` konumuna gelir. Debug ve dağıtım sertifikaları farklıysa her ikisini Firebase’e ekle.
- İmzalı sürüm için GitHub Actions’da `RYVEN_GOOGLE_SERVICES_JSON`, `RYVEN_ANDROID_KEYSTORE_BASE64`, `RYVEN_ANDROID_KEYSTORE_PASSWORD` ve `RYVEN_ANDROID_KEY_PASSWORD` secret’larını tanımla. Keystore içindeki anahtarın takma adı `ryven` olmalı. Sonraki APK’larda aynı anahtarı kullanmak için keystore’u güvenli biçimde yedekle.
- `android-v1.0.0` biçiminde artan bir sürüm etiketi gönder. Actions APK’yı üretir, imzayı doğrular ve APK ile SHA-256 özetini Releases bölümüne koyar.

### Ryven duyuruları

- **Yeni Android sürümü** yayımlandığında `Ryven.apk` içeren son sürüm, web ve Android’de zil menüsüne otomatik olarak eklenir.
- **Yönetici duyurusu** göndermek için doğrulanmış yönetici hesabınla giriş yapıp **Diğer → Duyuru Gönder** ekranını aç. Başlık ve mesajı yazıp **GitHub’da yayımla** düğmesine dokun. GitHub’da `Wupard` hesabınla yayımlamayı tamamladığında duyuru herkese açık olarak zil menüsüne gelir. Kaydı kapatmak onu zil menüsünden kaldırır.
- Android 13 ve üzerinde uygulama açılışta sistemden bildirim izni ister. İzin verirsen duyurular etkinleşir. Daha sonra **Ayarlar → Duyuru bildirimleri** bölümünden tercihini değiştirebilirsin. Android, ağ ve pil durumuna göre arka plan denetimlerini 15 dakika veya daha uzun aralıklarla zamanlayabilir.
