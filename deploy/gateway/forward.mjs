export async function forwardApi(request, origin) {
  const incoming = new URL(request.url);
  const cookies = (request.headers.get("cookie") ?? "").split(";").map((cookie) => cookie.trim())
    .filter((cookie) => /^mp_(?:session|guest)=[A-Za-z0-9_-]{43}$/.test(cookie));
  const jsonHeaders = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (request.method === "GET" && incoming.pathname === "/api/account"
    && !cookies.some((cookie) => cookie.startsWith("mp_session="))) {
    return new Response(JSON.stringify({ account: null }), { headers: jsonHeaders });
  }

  const unavailable = () => new Response(JSON.stringify({ error: "暂时无法连接清单服务。" }), {
    status: 502, headers: jsonHeaders,
  });
  if (!origin) return unavailable();
  const target = new URL(origin);
  target.pathname = target.pathname.replace(/\/$/, "") + incoming.pathname;
  target.search = incoming.search;
  const headers = {};
  for (const name of ["accept", "content-type", "origin"]) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  if (cookies.length) headers.cookie = cookies.join("; ");
  const maximum = ["/api/collection", "/api/shares"].includes(incoming.pathname) ? 6 * 1024 * 1024 : 16 * 1024;
  const tooLarge = () => new Response(JSON.stringify({ error: "清单太大。" }), { status: 413, headers: jsonHeaders });
  if (Number(request.headers.get("content-length")) > maximum) return tooLarge();
  // Forward on demand so the origin can reject a request without buffering it here.
  let total = 0;
  const body = request.body?.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maximum) controller.error(new RangeError("Body too large"));
      else controller.enqueue(chunk);
    },
  }));
  try {
    return await fetch(target.href, { method: request.method, headers, body, duplex: "half", redirect: "manual" });
  } catch (error) {
    if (total > maximum) return tooLarge();
    console.error("MaiPick origin request failed", error?.name ?? "Error");
    return unavailable();
  }
}
