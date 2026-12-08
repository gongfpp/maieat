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
  try {
    const body = ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer();
    return await fetch(target.href, { method: request.method, headers, body, redirect: "manual" });
  } catch (error) {
    console.error("MaiPick origin request failed", error?.name ?? "Error");
    return unavailable();
  }
}
