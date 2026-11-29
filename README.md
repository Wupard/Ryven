# Ryven

Ryven, WFIT uygulamasının bağımsız Vite/React projesidir. Kaynak sürüm [WFIT 45a1ebe](https://github.com/Wupard/WFIT/tree/45a1ebe) ve geri dönüş dalı [codex/wfit-pre-ryven](https://github.com/Wupard/WFIT/tree/codex/wfit-pre-ryven).

## Yerel geliştirme

```sh
npm ci
npm run dev
npm run check
npm run build
npm run preview
```

Geliştirme ve derleme ön izlemesinde `/Ryven/` yolunu kullan. Üretim dosyaları `dist/Ryven/` altında oluşturulur. Antrenman, beslenme, postür, gelişim, hesaplayıcılar ve diğer mevcut görünümler kendi URL yollarını kullanır. Vercel bu sayfalara doğrudan istekleri uygulamaya iletir. Eksik statik dosyalar için 404 döner.

## Vercel

Bu repoyu bağımsız bir Vercel projesine bağla. Proje kökü `./`, Framework Preset `Other`, derleme komutu `npm run build`, çıktı dizini `dist`. `vercel.json` bu ayarları ve `/Ryven/` yönlendirmelerini içerir. Hub, bu projenin doğrulanmış HTTPS origin'ine aynı yol üzerinden istek iletir. Production origin'inin Hub üzerinden erişilebilir olduğunu doğrula.

Korumalı bir ön izleme kullanıyorsan Hub rewrite isteği de korumaya tabi olur. Vercel'deki doğrulanmış production origin'ini veya test için erişilebilir bir alan adını kullan.

## Firebase ve entegrasyonlar

- Firebase projesi `wfit-9de7b`, Auth sağlayıcıları, Firebase uygulama kimliği ve Firestore `users/{uid}` belgeleri mevcut uygulamadan kullanılır. Veri taşıma komutu veya şema güncellemesi gerekmez.
- `wupard.xyz` Firebase Authentication **Authorized domains** listesinde kalmalı. Test hesabıyla mevcut kayıtları, kaydetmeyi, yeniden yüklemeyi, Google ve e-posta girişini ve parola sıfırlamayı Hub alan adı devredilmeden doğrula. Geçici origin üzerinden Google girişi denenecekse o origin'i de Authorized domains listesine ekle. Mevcut `authDomain` ve Firebase OAuth geri dönüş adresi korunmuştur.
- Firebase oturum anahtarları origin'e bağlıdır. Üretimde aynı origin ve Firebase kimliği mevcut oturum ve tarayıcı verisini koruyacak şekilde kullanılır. Standalone Vercel origin'i ayrı bir tarayıcı oturumu açar. Eski LocalStorage kayıtlarına erişim için veri temizleme adımı gerekmez.
- Eski Gemini entegrasyonunu etkinleştirmek için Vercel'de sunucu ortam değişkenleri `GEMINI_API_KEY` ve aynı Firebase projesindeki Identity Toolkit API'sine yetkili `FIREBASE_WEB_API_KEY` değerlerini tanımla. İsteğe bağlı `GEMINI_MODEL` varsayılanı `gemini-3.5-flash-lite`. Gemini anahtarını `VITE_` önekiyle tanımlama. İstemci `/Ryven/api/assistant` adresine Firebase ID token'ı ile gider.

## PWA

Servis çalışanı, manifest başlangıç yolu ve kapsamı `/Ryven/`. Manifest `id: "/"` değerini mevcut WFIT PWA kimliğini korumak için kullanır. Wupard Hub eski manifest adresini bu manifeste iletir ve kök WFIT servis çalışanını devreden çıkarır. Yüklü PWA güncellemesinin zamanlaması tarayıcıya bağlıdır. Üretime geçmeden önce temiz profil ve eski WFIT kurulumu olan profil ile açılışı ve çevrimdışı yenilemeyi ayrı ayrı kontrol et.
