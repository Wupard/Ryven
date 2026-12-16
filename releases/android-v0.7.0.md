## Yeni özellikler

- Bildirimler ekranından devam eden indirmeyi takip edebilir ve güncelleme penceresine dönebilirsin.
- Doğrulanmış APK’yı daha sonra kurmak üzere cihazında tutabilirsin.

## Tasarım ve kullanıcı deneyimi

- Güncelleme penceresi açık ve koyu temada seçtiğin vurgu rengini kullanıyor.
- Yeni sürümün tarihini, APK boyutunu ve sürüm notlarını indirmeden önce görebilirsin.
- İndirme sırasında hareketli simge, büyük yüzde, aktarılan veri miktarı, hız ve tahmini kalan süre aynı ekranda gösteriliyor.
- İndirme ve kurulum sonrası ekranlarında Yenilikler bölümünü açıp kapatabilirsin.
- Kurulum doğrulandığında yeni sürüm kısa bir onay animasyonuyla gösteriliyor. Hareket azaltma tercihi açıksa animasyonlar oynatılmıyor.

## Hata düzeltmeleri

- Android yükleyicisinin yanıtı tek başına başarılı güncelleme sayılmıyor. Ryven yeniden açıldığında yüklü sürümü kontrol ediyor.
- Kurulumu iptal ettiğinde tekrar deneyebilmen için doğrulanmış dosya saklanıyor.

## Performans ve kararlılık

- Ağ kesildiğinde Ryven indirmeyi yeniden deniyor. Sunucu destekliyorsa daha önce indirilen bölümü tekrar indirmiyor.
- Uygulama yeniden açıldığında mevcut indirme kaydı kullanılıyor.

## Bildirimler

- Güncelleme ve yönetici duyurularına dokunduğunda GitHub yerine Bildirimler ekranı açılıyor. İlgili kayıt bulunursa vurgulanıyor.
- Oturum açman gerekiyorsa bildirim hedefi giriş tamamlanana kadar bekliyor. Ekranı açmak bildirimi okundu olarak işaretlemiyor.
- Güncelleme bildirimindeki **Güncellemeyi görüntüle** düğmesi Ryven’in güncelleme penceresini açıyor.
- Arka planda doğrulama bittiğinde Android bildirimlerine izin verdiysen **Güncelleme kuruluma hazır** bildirimi gösteriliyor.

## Güncelleme sistemi

- **Gizle** ile pencereyi kapatıp Ryven’i kullanmaya devam edebilirsin. Android’in arka plan kısıtlamaları izin verdiği sürece indirme uygulama küçültüldüğünde de sürüyor.
- **İptal et** indirme işlemini durduruyor ve yarım dosyayı siliyor.
- Dosya doğrulandığında kurulum ekranı açılıyor. Ryven arka plandaysa uygulamaya dönüşün bekleniyor.
- **Şimdi güncelle** ile Android’in kurulum onayına geçebilirsin. Yükleme iznini yeni verdiysen Ryven’e dönüp düğmeye tekrar dokun.
- **Daha sonra** seçeneğiyle kurulumu erteleyebilir ve aynı APK’yı Bildirimler ekranından yeniden açabilirsin.
