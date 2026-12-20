import { DurableObject } from "cloudflare:workers";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";
import { RequestError, cleanCollection, cleanEntries, textField, requireAccountOwner } from "../../server/validation.mjs";

const derivePassword = promisify(scrypt);
const dummyVerifier = Buffer.alloc(64);
const month = 30 * 24 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const accountPattern = /^[a-z0-9][a-z0-9_-]{2,31}$/;
const newSecret = () => randomBytes(32).toString("base64url");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const stamp = () => new Date().toISOString();
const clock = () => Math.floor(Date.now() / 1000);
const emptyCollection = { revision: 0, collection: null, updatedAt: null };

function cookie(request, name) {
  return (request.headers.get("cookie") ?? "").split(";").map((value) => value.trim())
    .find((value) => value.startsWith(name + "=") && tokenPattern.test(value.slice(name.length + 1)))
    ?.slice(name.length + 1);
}

function sessionCookie(request, name, secret, maxAge = month) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return [name, "=", secret, "; Path=/; HttpOnly; SameSite=Lax; Max-Age=", maxAge, secure].join("");
}

function hintCookie(request, value = "1", maxAge = month) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `mp_signed_in=${value}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function json(value, status = 200, setCookie) {
  const headers = new Headers({
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  });
  if (Array.isArray(setCookie)) {
    for (const cookieHeader of setCookie) headers.append("Set-Cookie", cookieHeader);
  } else if (setCookie) {
    headers.set("Set-Cookie", setCookie);
  }
  return Response.json(value, { status, headers });
}

async function body(request, maximum) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    throw new RequestError(415, "请提交 JSON。");
  }
  if (Number(request.headers.get("content-length")) > maximum) throw new RequestError(413, "清单太大。");
  const reader = request.body?.getReader();
  const chunks = [];
  let total = 0;
  try {
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > maximum) {
          await reader.cancel();
          throw new RequestError(413, "清单太大。");
        }
        chunks.push(value);
      }
    }
    const value = JSON.parse(Buffer.concat(chunks, total).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, "JSON 内容无效。");
  } finally {
    reader?.releaseLock();
  }
}

// Cutting by UTF-16 code units bounds each D1 value even for UTF-8 input.
function splitPayload(content) {
  if (content.length >= 4096) {
    const compressed = "~" + gzipSync(content, { level: 4 }).toString("base64");
    if (compressed.length < content.length) content = compressed;
  }
  const partLength = 400_000;
  if (content.length <= partLength) return { inline: content, parts: [] };
  const parts = [];
  let start = 0;
  while (start < content.length) {
    let end = Math.min(content.length, start + partLength);
    const last = content.charCodeAt(end - 1);
    if (last >= 0xd800 && last <= 0xdbff) end -= 1;
    parts.push(content.slice(start, end));
    start = end;
  }
  return { inline: "@" + newSecret(), parts };
}

function payload(rows) {
  const stored = rows.length === 1 ? rows[0].segment ?? rows[0].content : rows.map((row) => row.segment).join("");
  const text = stored.startsWith("~") ? gunzipSync(Buffer.from(stored.slice(1), "base64")).toString("utf8") : stored;
  return JSON.parse(text);
}

async function loadCollection(db, id) {
  const { results } = await db.prepare(
    "SELECT c.revision, c.updated_at, CASE WHEN p.part IS NULL THEN c.content END AS content, p.content AS segment " +
    "FROM collections AS c LEFT JOIN collection_parts AS p ON p.owner_id = c.account_id " +
    "WHERE c.account_id = ? ORDER BY p.part"
  ).bind(id).all();
  if (!results.length) return emptyCollection;
  return { revision: results[0].revision, collection: payload(results), updatedAt: results[0].updated_at };
}

async function saveCollection(db, accountId, request) {
  const input = await body(request, 6 * 1024 * 1024);
  requireAccountOwner(input, accountId);
  const collection = cleanCollection(input.collection);
  const expected = input.revision;
  if (!Number.isSafeInteger(expected) || expected < 0 || expected === Number.MAX_SAFE_INTEGER) {
    throw new RequestError(400, "清单修订号无效。");
  }
  const revision = expected + 1;
  const updatedAt = stamp();
  const { inline, parts } = splitPayload(JSON.stringify(collection));
  const remove = db.prepare(
    "DELETE FROM collection_parts WHERE owner_id = ? AND (SELECT revision FROM collections WHERE account_id = ?) = ?"
  ).bind(accountId, accountId, expected);
  const save = db.prepare(
    "INSERT INTO collections (account_id, revision, content, updated_at) SELECT ?, ?, ?, ? " +
    "WHERE ? = 0 OR EXISTS (SELECT 1 FROM collections WHERE account_id = ? AND revision = ?) " +
    "ON CONFLICT(account_id) DO UPDATE SET revision=excluded.revision, content=excluded.content, updated_at=excluded.updated_at " +
    "WHERE collections.revision = ?"
  ).bind(accountId, revision, inline, updatedAt, expected, accountId, expected, expected);
  const insert = db.prepare(
    "INSERT INTO collection_parts (owner_id, part, content) SELECT ?, ?, ? " +
    "WHERE EXISTS (SELECT 1 FROM collections WHERE account_id = ? AND revision = ? AND content = ?)"
  );
  const [, result] = await db.batch([remove, save, ...parts.map((part, index) =>
    insert.bind(accountId, index, part, accountId, revision, inline))]);
  if (!result.meta.changes) return json(await loadCollection(db, accountId), 409);
  return json({ revision, updatedAt });
}

function guestHash(request) {
  const guest = cookie(request, "mp_guest");
  return guest ? hash(guest) : null;
}

async function readShare(db, token) {
  const { results } = await db.prepare(
    "SELECT s.created_at, CASE WHEN p.part IS NULL THEN s.content END AS content, p.content AS segment " +
    "FROM shares AS s LEFT JOIN share_parts AS p ON p.owner_id = s.id WHERE s.token_hash = ? ORDER BY p.part"
  ).bind(hash(token)).all();
  if (results.length) return json({ entries: payload(results), createdAt: results[0].created_at });
  throw new RequestError(404, "页面或分享不存在。");
}

async function publishShare(db, request, accountId, shareOrigin, input) {
  const entries = cleanEntries(input.entries);
  if (entries.length === 0) throw new RequestError(400, "请先选谱。");
  let owner = accountId ? null : guestHash(request);
  let header;
  if (!accountId && !owner) {
    const guest = newSecret();
    owner = hash(guest);
    header = sessionCookie(request, "mp_guest", guest, month * 12);
  }
  const id = newSecret();
  const token = newSecret();
  const createdAt = stamp();
  const { inline, parts } = splitPayload(JSON.stringify(entries));
  const insert = db.prepare("INSERT INTO share_parts (owner_id, part, content) VALUES (?, ?, ?)");
  await db.batch([
    db.prepare("INSERT INTO shares (id, token_hash, account_id, guest_hash, content, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, hash(token), accountId, owner, inline, createdAt),
    ...parts.map((part, index) => insert.bind(id, index, part)),
  ]);
  return json({ id, token, createdAt, shareOrigin }, 201, header);
}

function getAccount(db, token) {
  if (!token) return null;
  return db.prepare("SELECT a.id, a.name FROM accounts a JOIN sessions s ON s.account_id = a.id " +
    "WHERE s.token_hash = ? AND s.expires > ?").bind(hash(token), clock()).first();
}

async function authenticate(db, request, registration, input) {
  const name = textField(input.name, 32).trim().toLowerCase();
  const password = textField(input.password, 256);
  if (!accountPattern.test(name) || password.length < 10) {
    throw new RequestError(400, "账号需 3–32 个英文字母、数字或短横线、下划线，密码至少 10 个字符。");
  }
  const user = registration ? null : await db.prepare("SELECT id, name, salt, verifier FROM accounts WHERE name = ?").bind(name).first();
  const salt = user?.salt ?? randomBytes(16).toString("hex");
  const verifier = await derivePassword(password, salt, 64);
  const previous = cookie(request, "mp_session");
  const session = newSecret();
  const expiry = clock() + month;
  const id = user?.id ?? newSecret();
  const insertSession = db.prepare("INSERT INTO sessions (token_hash, account_id, expires) VALUES (?, ?, ?)").bind(hash(session), id, expiry);
  if (registration) {
    // The unique username protects concurrent registration. The batch rolls back if the session insert fails.
    const [created] = await db.batch([
      db.prepare("INSERT INTO accounts (id, name, salt, verifier) VALUES (?, ?, ?, ?) ON CONFLICT(name) DO NOTHING")
        .bind(id, name, salt, verifier.toString("hex")),
      db.prepare("INSERT INTO sessions (token_hash, account_id, expires) SELECT ?, id, ? FROM accounts WHERE id = ?")
        .bind(hash(session), expiry, id),
    ]);
    if (!created.meta.changes) throw new RequestError(409, "这个账号已被使用。");
  } else {
    const expected = user ? Buffer.from(user.verifier, "hex") : dummyVerifier;
    if (!timingSafeEqual(verifier, expected) || !user) throw new RequestError(401, "账号或密码有误。");
    await insertSession.run();
  }
  if (previous) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash(previous)).run();
  if (session.startsWith("A")) {
    await db.prepare("DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires <= ? LIMIT 64)")
      .bind(clock()).run();
  }
  const collection = registration ? emptyCollection : await loadCollection(db, id);
  return json({ account: { id, name }, ...collection }, registration ? 201 : 200, [
    sessionCookie(request, "mp_session", session),
    hintCookie(request, "1"),
  ]);
}

// Requests for the same address reach the same shard. Store counters across hibernation.
export class MaiPickApi extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL)");
  }

  rateLimit(request, group, maximum) {
    const now = clock();
    const address = request.headers.get("X-MaiPick-Rate-Key");
    const sql = this.ctx.storage.sql;
    if (Math.random() < 1 / 64) sql.exec("DELETE FROM attempts WHERE expires <= ?", now);
    const result = sql.exec("INSERT INTO attempts (key, count, expires) VALUES (?, 1, ?) " +
      "ON CONFLICT(key) DO UPDATE SET count = CASE WHEN expires <= ? THEN 1 ELSE count + 1 END, " +
      "expires = CASE WHEN expires <= ? THEN excluded.expires ELSE expires END " +
      "WHERE expires <= ? OR count < ? RETURNING count", `${group}:${address}`, now + 60, now, now, now, maximum);
    if (!result.toArray().length) throw new RequestError(429, "请求过于频繁，请稍后再试。");
  }

  async fetch(request) {
    try {
      return await this.handle(request);
    } catch (error) {
      if (request.body && !request.bodyUsed) await request.body.cancel().catch(() => {});
      if (!(error instanceof RequestError)) console.error("MaiPick API error", error?.name);
      return json({ error: error instanceof RequestError ? error.message : "服务暂时不可用。" },
        error instanceof RequestError ? error.status : 500);
    }
  }

  async handle(request) {
    const { pathname: path } = new URL(request.url);
    const { method } = request;
    const db = this.env.DB.withSession("first-primary");
    const session = cookie(request, "mp_session");

    if (method === "POST" && (path === "/api/register" || path === "/api/login")) {
      this.rateLimit(request, "account", 12);
      const input = await body(request, 16 * 1024);
      return authenticate(db, request, path === "/api/register", input);
    }
    if (method === "POST" && path === "/api/logout") {
      if (session) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hash(session)).run();
      return json({}, 200, [
        sessionCookie(request, "mp_session", "", 0),
        hintCookie(request, "", 0),
      ]);
    }
    const share = path.match(/^\/api\/(share|shares)\/([A-Za-z0-9_-]{43})$/);
    if (method === "GET" && share?.[1] === "share") return readShare(db, share[2]);

    const account = await getAccount(db, session);
    const accountId = account?.id ?? null;
    if (method === "GET" && path === "/api/account") {
      const hasHint = /(?:^|;\s*)mp_signed_in=1(?:;|$)/.test(request.headers.get("cookie") ?? "");
      if (account) {
        return json({ account, ...await loadCollection(db, accountId) }, 200, hasHint ? undefined : hintCookie(request, "1"));
      }
      return json({ account: null }, 200, hasHint ? hintCookie(request, "", 0) : undefined);
    }
    if (method === "DELETE" && path === "/api/account") {
      if (!accountId) throw new RequestError(401, "请先登录。");
      this.rateLimit(request, "account", 12);
      const input = await body(request, 16 * 1024);
      requireAccountOwner(input, accountId);
      const record = await db.prepare("SELECT salt, verifier FROM accounts WHERE id = ?").bind(accountId).first();
      if (!record) throw new RequestError(401, "请先登录。");
      const verifier = await derivePassword(textField(input.password, 256), record.salt, 64);
      if (!timingSafeEqual(verifier, Buffer.from(record.verifier, "hex"))) throw new RequestError(401, "密码有误。");
      await db.prepare("DELETE FROM accounts WHERE id = ?").bind(accountId).run();
      return json({}, 200, [
        sessionCookie(request, "mp_session", "", 0),
        hintCookie(request, "", 0),
      ]);
    }
    if (method === "PUT" && path === "/api/collection") {
      if (!accountId) throw new RequestError(401, "请先登录。");
      this.rateLimit(request, "collection", 30);
      return saveCollection(db, accountId, request);
    }
    if (method === "POST" && path === "/api/shares") {
      this.rateLimit(request, "share", 30);
      const input = await body(request, 6 * 1024 * 1024);
      return publishShare(db, request, accountId, this.env.SHARE_ORIGIN, input);
    }
    if (method === "GET" && path === "/api/shares") {
      const guest = guestHash(request);
      const { results } = await db.prepare("SELECT id, created_at AS createdAt FROM shares " +
        "WHERE account_id = ? OR guest_hash = ? ORDER BY created_at DESC").bind(accountId, guest).all();
      return json({ shares: results });
    }
    if (method === "DELETE" && share?.[1] === "shares") {
      const deleted = await db.prepare("DELETE FROM shares WHERE id = ? AND (account_id = ? OR guest_hash = ?)")
        .bind(share[2], accountId, guestHash(request)).run();
      if (deleted.meta.changes) return json({});
    }
    throw new RequestError(404, "页面或分享不存在。");
  }
}

export default {
  fetch() { return new Response(null, { status: 404 }); },
};
