const ALLOWED_ORIGIN = "https://mathissdupont.github.io";
const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
const ALLOWED_MEDIA_HOSTS = new Set(["video.twimg.com", "pbs.twimg.com"]);

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "vary": "Origin",
    },
  });
}

function extractStatusId(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const hosts = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);
  if (url.protocol !== "https:" || !hosts.has(url.hostname.toLowerCase())) return null;
  return url.pathname.match(/\/status\/(\d+)/)?.[1] ?? null;
}

function isAllowedMediaUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && ALLOWED_MEDIA_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    if (origin !== ALLOWED_ORIGIN) return new Response("Forbidden", { status: 403 });
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": ALLOWED_ORIGIN,
          "access-control-allow-methods": "POST, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
          "vary": "Origin",
        },
      });
    }
    if (request.method !== "POST") return json({ error: "Yalnızca POST kabul edilir." }, 405, ALLOWED_ORIGIN);

    let rawUrl;
    try {
      const body = await request.json();
      rawUrl = typeof body?.url === "string" ? body.url : "";
    } catch {
      return json({ error: "İstek okunamadı." }, 400, ALLOWED_ORIGIN);
    }
    const id = extractStatusId(rawUrl);
    if (!id) return json({ error: "Geçerli bir herkese açık X gönderi bağlantısı gir." }, 400, ALLOWED_ORIGIN);

    try {
      const postResponse = await fetch(`https://api.fxtwitter.com/2/status/${id}`, {
        headers: { "accept": "application/json", "user-agent": "LoopSticker/1.0" },
      });
      if (!postResponse.ok) return json({ error: "X gönderisi alınamadı; gönderi gizli, silinmiş veya erişilemez olabilir." }, 422, ALLOWED_ORIGIN);
      const post = await postResponse.json();
      if (post.code !== 200) return json({ error: "X gönderisi bulunamadı veya erişilemiyor." }, 422, ALLOWED_ORIGIN);

      const media = post.status?.media;
      const clip = [...(media?.videos || []), ...(media?.photos || [])]
        .find((item) => item.type === "video" || item.type === "gif" || item.transcode_url);
      const mediaUrl = clip?.transcode_url || clip?.url;
      if (!mediaUrl || !isAllowedMediaUrl(mediaUrl)) {
        return json({ error: "Gönderide desteklenen, herkese açık video/GIF bulunamadı." }, 422, ALLOWED_ORIGIN);
      }

      const upstream = await fetch(mediaUrl, {
        headers: { "user-agent": "Mozilla/5.0 LoopSticker/1.0", "accept": "video/*, image/gif, */*" },
      });
      const finalUrl = upstream.url;
      if (!upstream.ok || !isAllowedMediaUrl(finalUrl)) {
        return json({ error: "X medya sunucusu videoyu vermedi. Daha sonra tekrar dene." }, 502, ALLOWED_ORIGIN);
      }
      const length = Number(upstream.headers.get("content-length") || 0);
      if (length > MAX_MEDIA_BYTES) {
        return json({ error: "Video 100 MB sınırını aşıyor." }, 413, ALLOWED_ORIGIN);
      }
      const type = upstream.headers.get("content-type") || "video/mp4";
      if (!type.startsWith("video/") && type !== "image/gif" && type !== "application/octet-stream") {
        return json({ error: "X medya sunucusu desteklenmeyen bir dosya döndürdü." }, 415, ALLOWED_ORIGIN);
      }

      const headers = new Headers({
        "content-type": type,
        "cache-control": "no-store",
        "access-control-allow-origin": ALLOWED_ORIGIN,
        "access-control-allow-methods": "POST, OPTIONS",
        "access-control-allow-headers": "content-type",
        "vary": "Origin",
        "x-content-type-options": "nosniff",
      });
      if (length) headers.set("content-length", String(length));
      return new Response(upstream.body, { status: 200, headers });
    } catch {
      return json({ error: "Ücretsiz medya aktarımı şu an yanıt vermiyor. Biraz sonra tekrar dene." }, 502, ALLOWED_ORIGIN);
    }
  },
};
