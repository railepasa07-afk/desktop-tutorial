# Rafiz | Mobil depo ve stok takibi

CENG 409 Sistem Analizi ve Tasarımı dönem projesi. Rafiz, marketteki bir ürünün depoda ve satış rafında kaç adet bulunduğunu izler. Bir satış seçili konumdaki miktarı azaltır. Transfer ise iki konum arasındaki toplamı korur.

[Canlı uygulama](https://rafiz-market-409.sunsetpond514.chatgpt.site) · [12 örnek barkod](https://rafiz-market-409.sunsetpond514.chatgpt.site/etiketler.html)

Proje bu deponun `rafiz-ceng409` dalındadır. Kodu almak için bu dalı seçin.

## Test hesapları

| Rol | Kullanıcı adı | Yetkiler |
| --- | --- | --- |
| Depo personeli | `personel1`, `personel2`, `personel3` | Ana Depo ve Satış Rafı için sorgu, giriş, çıkış ve transfer. Depo sorumlusuna özel mesaj. |
| Depo sorumlusu | `sorumlu` | Personel işlemlerine ek olarak ürün ekleme ve kaldırma, İade Alanı, gerekçeli sayım ve üç ayrı personel görüşmesi. |

Canlı test parolaları öğretim elemanına özel kanaldan iletilir. Ortak deneme verilerine gerçek kişi veya işletme bilgisi yazmayın.

## Kısa deneme

1. Satış Rafı’nı seçin. Başka bir ekrandaki süt etiketini kamerayla okutun veya aramaya `MK-101` ya da `2900000000018` yazın.
2. Ürün kartında konumu ve miktarı kontrol edin. Rafta 8 kutu varsa 3 adet çıkış onaylayın. Kalan 5 kutu kritik eşiktedir. Taramak tek başına stoğu değiştirmez.
3. Ana Depo’dan Satış Rafı’na 3 adet transfer edin. Açıklamaya “Raf takviyesi” yazın. Hareketler ekranında her iki konumdan aynı işlem numarasını kontrol edin.
4. Sorumlu hesabıyla müşteri iadesi girin. Ürün İade Alanı’na eklenir. Transfer ve iade açıklaması zorunludur. Sayımda fiziksel toplam ve en az üç karakterlik bir gerekçe girilir.
5. Ayrı cihaz veya tarayıcı profillerinde personel ve sorumlu hesaplarını açın. Mesajlar bölümünden görüşmeyi deneyin. Diğer açık ekranlar değişiklikleri 2 saniyede bir kontrol eder.

Stok kritik seviyeye indiğinde veya tükendiğinde zil simgesinde uyarı görünür. İzin verilen tarayıcılarda site açıkken sistem bildirimi de alınabilir. Paylaşılan demodaki miktarlar daha önceki işlemlerle değişebilir.

## Yeni ürün ve barkod

1. Sorumlu hesabında **Stoklar → Ürün ekle** seçeneğini açın. Ürün adını, isteğe bağlı kategoriyi, Ana Depo açılış stoğunu ve kritik eşiği girin. Satış Rafı ve İade Alanı sıfır adetle başlar.
2. Kaydedince sunucu yeni bir ürün kodu ve market içinde kullanılan, 290 ile başlayan EAN-13 oluşturur. Etiketi SVG olarak indirebilir veya yazdırabilirsiniz. Bu kodlar kurum içi kullanım içindir. Ticari GS1 kaydı yapılmaz.
3. Ürün kartının altındaki **Barkod** düğmesi etiketi tekrar açar. Oturum açıkken **Barkod etiketleri** sayfasında güncel ürünler, giriş öncesinde ise yalnızca 12 örnek etiket gösterilir.
4. Sorumlu, ürün kartında **Ürünü kaldır** düğmesiyle konum bakiyelerini kontrol eder. Üçü de sıfırsa onay vererek ürünü arşivler. Hareketler ve uyarılar saklanır. Kod ve barkod başka ürüne atanmaz.

## Yerel çalıştırma

Node.js 24 ile test edildi. En düşük sürüm 22.13’tür. Harici paket kurulumu gerekmez. Özel depoya erişimi olanlar şu komutları kullanabilir.

```sh
git clone --branch rafiz-ceng409 --single-branch https://github.com/railepasa07-afk/desktop-tutorial.git rafiz
cd rafiz
npm test
npm start
```

[Yerel uygulamayı açın](http://localhost:3000) ve terminalde üretilen geçici parolalarla giriş yapın. Her başlangıçta yeni parola üretilir. İstenirse PERSONEL1_PASSWORD, PERSONEL2_PASSWORD, PERSONEL3_PASSWORD ve SORUMLU_PASSWORD ortam değişkenleri kullanılabilir. Stok ve mesajlar yerel rafiz.sqlite dosyasında kalır. Telefon kamerası için HTTPS üzerinden canlı adresi kullanın.

## Tasarım, güvenlik ve doğrulama

- Tarayıcı tarafında HTML, CSS ve JavaScript kullanılır. Arayüz web/ dizinindedir. Sunucu Cloudflare Workers üzerinde çalışır. Cloudflare D1 kalıcı veriyi saklar. Yerel eşdeğeri SQLite’tır.
- src/auth.js kimlik doğrulama ve oturumları, src/stock.js stok kurallarını, src/products.js ürün yönetimini, src/communication.js özel görüşmeleri ve okundu bilgisini yönetir. SQL şemaları drizzle/ dizinindedir.
- Stok, açılış miktarı ve hareketlerden hesaplanır. Benzersiz işlem numarası tekrarı, sürüm kontrolü eski veriye dayalı satışı engeller. Kayıt yanıtı kaybolursa aynı sekmedeki “Tekrar dene” düğmesini kullanın.
- npm test ayrı veritabanlarında 27 senaryoyu sınar. Bunlara eşzamanlı satış, hatalı barkod, transfer, iade, mesaj gizliliği, bildirimler eski kayıtların korunması, otomatik etiket üretimi ve ürün arşivleme dahildir.
- npm run build, dist/server/index.js dosyasını üretir. Canlı yayın ChatGPT Sites üzerinden yapılır. GitHub’a kod göndermek otomatik dağıtım başlatmaz.
- Sunucuda DB adlı D1 bağlantısı ve PERSONEL1_HASH, PERSONEL2_HASH, PERSONEL3_HASH, SORUMLU_HASH sırları kullanılır. Bunlar src/auth.js içindeki verifier işlevinin ürettiği tuzlu PBKDF2-SHA-256 doğrulama değerleridir. Parolaları, doğrulama değerlerini veya veritabanını depoya eklemeyin.

Katalog 12 örnek ürünle başlar. Miktarlar tam paket adedidir. Konum başına üst sınır 9.999 adettir. Arayüz son 250 yetkili hareketi ve görüşme başına son 150 mesajı gösterir. Ödeme ve çevrimdışı satış kapsam dışındadır.
