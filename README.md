# LoopSticker

Android’de X’in Paylaş menüsünden LoopSticker’ı seçerek herkese açık gönderilerdeki GIF/video bağlantısını aktarır ve animasyonlu WhatsApp çıkartmasına dönüştürür. Medya dosyası kalıcı olarak saklanmaz; FFmpeg ile tarayıcıda/cihazda işlenir.

## Ücretsiz mimari

- Ön yüz: GitHub Pages (public repository).
- Medya aktarma: Cloudflare Workers Free. Ücretli plan, R2, AI, veritabanı veya kalıcı medya depolaması yoktur.
- Cloudflare Workers Free günlük 100.000 istek sınırını aşınca platform isteği hata ile durdurur. Hesabı ücretli plana yükseltmeyin ve ödeme yöntemi eklemeyin.
- `worker/index.js` yalnızca X/Twitter durum bağlantısını kabul eder ve FxTwitter yanıtındaki `video.twimg.com` / `pbs.twimg.com` medya adreslerinden aktarım yapar. Kullanıcı girişi, özel gönderi erişimi veya saklama yoktur.
- Dönüştürme 512×512, 10 saniyeye kadar, en fazla 500 KB animasyonlu WebP üretir.

## Cloudflare Worker kurulumu (ücretsiz)

1. Cloudflare hesabında ücretsiz Workers kullanımıyla `loopsticker-media` Worker oluşturun; ücretli ürüne geçmeyin ve ödeme yöntemi eklemeyin.
2. `worker/index.js` içeriğini Worker’a yükleyin. `worker/wrangler.toml` Wrangler ayarlarını içerir.
3. Cloudflare’ın verdiği `https://loopsticker-media.<hesap-alt-alan-adı>.workers.dev` adresini `config.js` içindeki `YOUR-SUBDOMAIN` yerine yazın.
4. Güncellenen dosyaları GitHub `main` dalına gönderin. Pages otomatik yayımlandığında Android Chrome’da LoopSticker’ı ana ekrana ekleyin.
5. İstek sınırı dolarsa Worker yeni istekleri reddeder; tekrar ücretsiz çalışacağı günlük sıfırlamayı bekleyin. Bu uygulama hiçbir ücretli yükseltme yapmaz.

## Kullanım

Android Chrome’da siteyi ana ekrana ekleyin. X uygulamasında gönderinin **Paylaş** menüsünü açıp LoopSticker’ı seçin. Video telefona ayrı dosya olarak indirilmeden aktarılır. Çıktı ekranında **WhatsApp’a paylaş** dosyayı paylaşım menüsüne gönderir; WhatsApp’ın çıkartma paketine ekleme adımı gerekebilir. Tarayıcı paylaşımı desteklemiyorsa WebP’yi kaydetme seçeneği vardır.

## Geliştirme

`index.html`, manifest ve service worker statik siteyi oluşturur. Yerel önizleme için bir statik HTTP sunucusu kullanın; `file://` ile PWA paylaşımı çalışmaz. Worker endpoint’i ayarlanmadan X URL’si akışı çalışmaz; yerel dosya dönüştürme yine kullanılabilir.
