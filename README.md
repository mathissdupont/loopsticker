# LoopSticker

Herkese açık X gönderilerindeki GIF/videoyu alır; hareketini koruyarak kısa MP4, GIF veya animasyonlu WebP üretir. Önerilen yol, hazırlanan videoyu **WhatsApp’ın kendi Çıkartmalar → Oluştur** bölümünde kullanmaktır. Medya dosyası sunucuda kalıcı olarak saklanmaz; FFmpeg ile tarayıcıda/cihazda işlenir.

**Bu site tarayıcıdan tek tuşla WhatsApp sticker paketi kurmaz.** Dosyayı paylaşmak ve sticker olarak eklemek farklı işlemlerdir. Android, iPhone ve bilgisayar için çıktı ekranında ayrı adımlar bulunur. Bilgisayarda hazırlanan videonun son sticker oluşturma adımı telefonda yapılır.

## Ek uygulama yayımlamadan kullanma

1. X bağlantısını yapıştırın veya kendi hareketli GIF/video dosyanızı seçin.
2. **WhatsApp’ta oluştur (video · önerilen)** yöntemini seçin. Başlangıç ve en fazla 5 saniyelik bölümü belirleyin.
3. **Videoyu hazırla → Videoyu indir** ile kısa, sessiz, kare MP4 alın. iPhone’da Dosyayı paylaş → Videoyu Kaydet ile Fotoğraflar’a kaydetme seçeneği de kullanılabilir.
4. Telefonda WhatsApp’ta bir sohbet açın; **Çıkartmalar → Oluştur** bölümünde videoyu seçin, hareketli önizlemeyi kontrol edin ve gönderin.

WhatsApp video seçeneğinin görünmesi cihaz/sürüme bağlıdır. Bu seçenek görünmüyorsa WhatsApp’ı güncelleyin; hâlâ yoksa aşağıdaki GIF yöntemi denenebilir. WhatsApp Web’in GIF dosyasını tek kareye çevirebildiği için bilgisayar adımları telefondaki oluşturucuyla devam eder. Desteklenmeyen bir tarayıcı protokolüyle otomatik aktarım yapıldığı iddia edilmez.

### iPhone GIF yöntemi

**iPhone GIF kopyalama yöntemi** seçeneği en fazla 5 saniyelik gerçek, hareketli GIF üretir. GIF’i WhatsApp’ta kendinize GIF olarak gönderin; gönderilen GIF’e basılı tutup **Kopyala** deyin, mesaj alanına yapıştırıp tekrar gönderin. Sticker olarak geldiyse favorilere ekleyin. Bu davranış bir iPhone testinde raporlanmıştır; bütün cihaz/sürümlerde garanti edilmez. Tarayıcıdan PNG kopyalamaya dönüştürme yapılmaz; bu animasyonu kaybettirir.

### WebP dosyası

**Sticker uygulamasına aktar (WebP)** eski dosya çıktısını korur: 512×512, en fazla 10 saniye, en fazla 500 KB. Bu dosyanın varlığı WhatsApp’a paket kurulmuş olduğu anlamına gelmez. Paket içe aktarması için uyumlu bir telefon uygulaması gerekebilir; ek uygulama istemeyenler MP4 yöntemini kullanmalıdır.

## Araştırma ve doğrulama

6 Aralık 2026 tarihinde incelenen kaynaklar:

- [WhatsApp’ın resmî duyurusu](https://blog.whatsapp.com/new-feature-roundup-updates-to-stickers-calls-channels-status-and-more): 12 Haziran 2025’te videolardan hareketli sticker oluşturucusunu duyurdu.
- [TECHBOOK’un iPhone testi](https://www.techbook-magazine.com/mobile-lifestyle/whatsapp-trick-turns-gifs-into-animated-stickers-heres-how-it-works): 13 Kasım 2026 tarihli testte, WhatsApp’ta gönderilen GIF’i kopyalayıp yeniden yapıştırmak animasyonlu sticker üretti; yalnızca X’teki video bağlantısını yapıştırmak çalışmadı.
- [StickerFreedom](https://stickerfreedom.com/): WebP/.wastickers üretir; paket kurmak için telefon üzerindeki bir içe aktarma uygulamasını tarif eder.
- [ttstickers](https://ttstickers.app/): üretim tarayıcıdadır; “Add to WhatsApp” adımları bir sticker importer kullanmayı söyler.
- [StickerGot](https://stickergot.com/whatsapp-sticker-maker/): kopyalama davranışının cihaza/tarayıcıya göre değiştiğini ve kendi yönteminde WhatsApp Web’in desteklenmediğini belirtir.
- [Clipboard API](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API): zorunlu görsel panosu biçimi PNG’dir; GIF/WebP animasyonunu tüm tarayıcılarda koruyan bir JavaScript kopyalama yolu varsayılmaz.

Otomatik testler gerçek FFmpeg/WASM ile üretilen MP4, GIF ve WebP dosyalarının **çözümlenen karelerindeki renk değişimini** doğrular; tek karelik GIF kaynakları reddedilir. Testler WhatsApp hesabından mesaj göndermez. Telefonda WhatsApp’ın oluşturucusuna aktarım ve iPhone yapıştırma davranışı, kullanıcının gerçek cihazında ayrıca denenmelidir.

## Ücretsiz mimari

- Ön yüz: GitHub Pages (public repository).
- Medya aktarma: Cloudflare Workers Free. Ücretli plan, R2, AI, veritabanı veya kalıcı medya depolaması yoktur.
- Cloudflare Workers Free günlük 100.000 istek sınırını aşınca platform isteği hata ile durdurur. Hesabı ücretli plana yükseltmeyin ve ödeme yöntemi eklemeyin.
- `worker/index.js` yalnızca X/Twitter durum bağlantısını kabul eder ve FxTwitter yanıtındaki `video.twimg.com` / `pbs.twimg.com` medya adreslerinden aktarım yapar. Kullanıcı girişi, özel gönderi erişimi veya saklama yoktur.
- Dönüştürme cihazda yapılır: 512×512 MP4/GIF (en fazla 5 sn), animasyonlu WebP (en fazla 10 sn / 500 KB). MP4/GIF için WebP’ye ait 500 KB sınırı uygulanmaz.

## Cloudflare Worker kurulumu (ücretsiz)

1. Cloudflare hesabında ücretsiz Workers kullanımıyla `loopsticker-media` Worker oluşturun; ücretli ürüne geçmeyin ve ödeme yöntemi eklemeyin.
2. `worker/index.js` içeriğini Worker’a yükleyin. `worker/wrangler.toml` Wrangler ayarlarını içerir.
3. Cloudflare’ın verdiği `workers.dev` adresini `config.js` içindeki `LOOPSTICKER_PROXY_URL` değerine yazın.
4. Güncellenen dosyaları GitHub `main` dalına gönderin. Pages otomatik yayımlandığında Android Chrome’da LoopSticker’ı ana ekrana ekleyin.
5. İstek sınırı dolarsa Worker yeni istekleri reddeder; tekrar ücretsiz çalışacağı günlük sıfırlamayı bekleyin. Bu uygulama hiçbir ücretli yükseltme yapmaz.

## Kullanım

Android Chrome’da siteyi ana ekrana eklerseniz X uygulamasının **Paylaş → LoopSticker** akışı kullanılabilir. Her cihazda bağlantıyı doğrudan yapıştırabilir veya dosya seçebilirsiniz. **Dosyayı paylaş** yalnızca tarayıcının dosya paylaşım menüsünü açar; MP4/GIF/WebP türünü korur, sticker kurulduğunu söylemez. Paylaşım desteklenmiyorsa indirme ve önizleme bağlantıları kullanılabilir.

## Geliştirme

`index.html`, `app.js`, `media.js`, `config.js`, manifest ve service worker statik siteyi oluşturur. Yerel önizleme için `python -m http.server 8080` gibi bir HTTP sunucusu kullanın; `file://` ile modüller/PWA paylaşımı çalışmaz. Worker endpoint’i ayarlanmadan X URL’si akışı çalışmaz; dosya dönüştürme kullanılabilir. Dönüştürücünün ilk yüklemesi internetten FFmpeg çekirdeğini indirir.

Kontroller: `node tools/check.mjs` ve `node tools/check_browser.mjs`. Tarayıcı testi güncel Chrome/Chromium ve internet bağlantısı gerektirir; gerekirse çalıştırılacak tarayıcıyı `LOOP_CHROME` ortam değişkeniyle belirtin. Ek npm paketi gerekmez. Test medyası programatik üretilir; üçüncü taraf videoları ve WhatsApp hesabı kullanılmaz.
