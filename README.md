# Rafiz

CENG 409 için mobil market stok uygulaması. [Canlı uygulamayı açın](https://rafiz-market-409.sunsetpond514.chatgpt.site) veya [12 örnek etiketi yazdırın](https://rafiz-market-409.sunsetpond514.chatgpt.site/etiketler.html).

## Demo

Canlı test hesapları `personel` ve `sorumlu`. Parolalar ekipten özel olarak alınır. Her iki hesap Ana Depo ve Satış Rafı için giriş, çıkış ve transfer yapar. İade Alanı ve gerekçeli sayım düzeltmesi sorumluya aittir. Paylaşılan örnek hesaplara gerçek kişi veya işletme verisi yazmayın.

1. Satış Rafı’nı seçin. Süt için `MK-101` veya `2900000000018` yazın. Barkod simgesiyle de tarayabilirsiniz.
2. Ürünü ve bakiyeyi kontrol edip Çıkış sekmesinde miktarı onaylayın. Tarama tek başına hareket oluşturmaz.
3. Hareketler ekranını kontrol edin. Satış toplamı düşürür, transfer toplamı korur.

## Yerel çalışma

Node.js 22.13 veya üstü gerekir. Doğrulama Node.js 24 ile yapıldı. Harici paket veya npm install gerekmez.

```sh
npm test
npm start
```

Terminalde görünen geçici yerel parolalarla http://localhost:3000 adresini açın. Uygulama kapanınca stoklar `rafiz.sqlite` içinde kalır. Yerel parolalar her başlangıçta değişir. Gerekirse `PERSONEL_PASSWORD` ve `SORUMLU_PASSWORD` değerlerini yerel ortamda ayarlayın. Canlı ve yerel veritabanları ayrıdır. Telefon kamerası için HTTPS kullanın. Yerel testler geçici bir veritabanı kullanır.

## Tasarım ve yayın

Vanilla JavaScript, HTML ve CSS. `web/` arayüzü, `src/worker.js` HTTP uçlarını, `src/auth.js` oturumları, `src/stock.js` iş kurallarını, `drizzle/` SQL şemasını içerir. Sunucuda Cloudflare Workers ve D1, yerelde Node.js ile SQLite kullanılır. Başlangıç verisi ilk başarılı girişte yüklenir.

`npm run build` tek Worker modülü üretir. Canlı sürüm ChatGPT Sites üzerinden dağıtıldı. GitHub’a kopyalama otomatik dağıtım yapmaz. Yeni kurulumda kendi Sites projenizi ve DB adlı D1 bağını kullanın. Şemayı ilk yayında uygulayın. Sunucu sırları PERSONEL_HASH ve SORUMLU_HASH, rastgele yüksek entropili demo parolalarının kullanıcı adı, iki nokta ve parolanın birleşiminden alınan SHA-256 özetleridir. Sırları, gerçek parolaları veya yerel veritabanını depoya eklemeyin.

## Tutarlılık

Bakiye açılış miktarından, kaynak hareketlerinin işaretli farklarından ve gelen transferlerden hesaplanır. Tek transfer kaydı iki konumu aynı anda etkiler. Sunucu oturumu, konum iznini, sürümü ve miktarı denetler. Benzersiz işlem numarası tekrarları önler. Yanıt kaybolduğunda aynı sekmedeki Tekrar dene düğmesini kullanın. Sekme kapandıysa önce geçmişi kontrol edin.

Katalog sabittir ve paket birimi adettir. Konum başına ürün sınırı 9.999 adettir. Arayüz son 250 yetkili hareketi listeler. Ödeme sistemi, üretim kullanıcı yönetimi ve çevrimdışı kayıt kapsam dışıdır.
