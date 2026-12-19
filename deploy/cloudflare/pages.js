function json(value, status = 200, setCookie) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (setCookie) headers.set("Set-Cookie", setCookie);
  return Response.json(value, { status, headers });
}

function originAllowed(origin, site, edgeOrigin) {
  return origin === site || (edgeOrigin && origin === edgeOrigin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      if (request.method === "GET" && url.pathname === "/api/account" &&
          !/(?:^|;\s*)mp_session=[A-Za-z0-9_-]{43}(?:;|$)/.test(request.headers.get("cookie") ?? "")) {
        const hasHint = /(?:^|;\s*)mp_signed_in=1(?:;|$)/.test(request.headers.get("cookie") ?? "");
        const secure = url.protocol === "https:" ? "; Secure" : "";
        return json({ account: null }, 200, hasHint ? `mp_signed_in=; Path=/; SameSite=Lax; Max-Age=0${secure}` : undefined);
      }
      const origin = request.headers.get("origin");
      if (request.method !== "GET" && origin && !originAllowed(origin, url.origin, env.EDGE_ORIGIN)) {
        return json({ error: "请求来源无效。" }, 403);
      }
      if (env.API_READ_ONLY === "1" && request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "正在维护账号和分享服务，请稍后再试。" }, 503);
      }
      try {
        const address = request.headers.get("CF-Connecting-IP") ?? "local";
        const name = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(address));
        const digest = new Uint8Array(name);
        const key = Array.from(digest, (value) => value.toString(16).padStart(2, "0")).join("");
        const headers = new Headers(request.headers);
        headers.set("X-MaiPick-Rate-Key", key);
        return await env.API.getByName(`traffic-${digest[0] % 64}`).fetch(new Request(request, { headers }));
      } catch (error) {
        console.error("MaiPick edge binding failed", error?.name);
        return json({ error: "暂时无法连接清单服务。" }, 502);
      }
    }
    if (/^\/s\/[A-Za-z0-9_-]{43}\/?$/.test(url.pathname)) {
      const response = await env.ASSETS.fetch(new Request(new URL("/share", url), request));
      const headers = new Headers(response.headers);
      headers.set("X-Robots-Tag", "noindex");
      headers.set("Referrer-Policy", "no-referrer");
      // Cloudflare's automatic Web Analytics injection respects no-transform.
      headers.set("Cache-Control", "public, max-age=0, no-transform");
      return new Response(response.body, { status: response.status, headers });
    }
    return env.ASSETS.fetch(request);
  },
};
