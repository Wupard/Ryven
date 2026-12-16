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
- **Yönetici duyurusu** göndermek için doğrulanmış yönetici hesabıyla **Diğer → Duyuru Gönder** ekranını aç. **Mevcut duyurular** bölümünde, `Wupard/Ryven` deposuyla ve **Issues → Read and write** izniyle sınırlandırılmış bir [GitHub erişim anahtarı](https://github.com/settings/personal-access-tokens/new) kullanarak bağlan. Bu bağlantıyla duyuru oluşturabilir, düzenleyebilir veya silebilirsin. Anahtar sayfa kapanınca bellekten silinir. GitHub’da yayımlama seçeneği de kullanılabilir.
- Android’de duyurular telefonun bildirim tepsisinde gösterilir. **Ayarlar → Test bildirimi gönder** bu telefonun izin ve kanal ayarlarını kontrol eder. Cihaz yeniden ön plana geldiğinde son duyurular denetlenir. Android arka plan yedeğini ağ ve pil durumuna göre zamanlar.

#### Firebase Cloud Messaging kurulumu

1. `wfit-9de7b` projesinde **Firebase Cloud Messaging API (HTTP v1)** etkin olmalı. Yalnızca bu projede FCM gönderme izni olan servis hesabının JSON anahtarını Vercel `ryven` projesine Production için **Sensitive** `RYVEN_FCM_SERVICE_ACCOUNT_JSON` değişkeni olarak ekle. Android’in mevcut Firebase uygulama yapılandırması kullanılmaya devam eder.
2. Rastgele ve güçlü bir webhook sırrını aynı Vercel projesine Production için **Sensitive** `RYVEN_GITHUB_WEBHOOK_SECRET` olarak ekle ve üretim dağıtımını yeniden oluştur.
3. `Wupard/Ryven` deposunda **Settings → Webhooks** altında `https://www.wupard.xyz/Ryven/api/announcement-events` adresine `application/json` tipinde, aynı sırrı kullanan bir webhook ekle. **Issues** ve **Releases** olaylarını seç. İzin veren Android cihazlar, yeni `duyuru` etiketli yönetici mesajlarını ve yayımlanan APK sürümlerini alır.

Düzenlemek veya silmek, daha önce cihazlara ulaşmış Android bildirimlerini geri çekmez. Duyuru listesi önbellek yenilendiğinde güncellenir.

### Android yayın standardı

- Önceki kararlı sürümden büyük bir X.Y.Z seç. Her bileşen 0–999 aralığındadır. Sürüm kodu X × 1000000 + Y × 1000 + Z, etiket android-vX.Y.Z ve versionName X.Y.Z olmalıdır.
- Her yayın için önce son kararlı etiket ile hedef kayıt arasındaki Git farkını ve test sonuçlarını incele. `releases/android-vX.Y.Z.md` dosyasında kullanıcıya dönük Türkçe yaz. Her anlamlı değişikliği ayrı bir maddede açıkla. Düzeltmelerde önceki sorunu ve yeni davranışı belirt. Belirsiz genellemeler, doğrulanmamış sonuçlar ve ölçülmemiş hız iddiaları kullanma.
- İlgili başlıkları kullan ve boş olanları at. **Yeni özellikler**, **Tasarım ve kullanıcı deneyimi**, **Hata düzeltmeleri**, **Performans ve kararlılık**, **Bildirimler**, **Güncelleme sistemi**.
- GitHub sürüm açıklaması için aynı dosyayı kullan. Uygulama bu açıklamayı gösterir. Yayından önce taslak ile dosyayı karşılaştır. Tarih ve boyut GitHub Releases üzerinden alınır.
- Uygulama kimliğini (xyz.wupard.ryven), mevcut ryven imza anahtarını, Firebase yapılandırmasını ve güncelleme protokolünü koru. Etiketi doğrulanmış main kaydına gönder.
- İmzalı Ryven.apk ve sha256sum biçiminde Ryven.apk.sha256 zorunludur. İmzayı, sürümü, temiz kurulumu ve önceki APK üzerinden veri kaybetmeden yükseltmeyi doğrula. İzin reddi, onay, iptal ve ağ hatasını cihazda dene.
- Taslağı ancak tüm kontroller geçtikten sonra kararlı son sürüm olarak yayımla. Her iki dosyayı tekrar indir, `sha256sum -c Ryven.apk.sha256` çalıştır ve releases/latest yanıtını kontrol et. İlk kurulumu mevcut uygulamayı kaldırmadan yap.
