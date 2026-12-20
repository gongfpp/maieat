import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { createReadStream, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { RequestError, cleanCollection, cleanEntries, textField, requireAccountOwner } from "./validation.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicDir = resolve(root, "dist");
const databaseFile = resolve(process.env.MAIPICK_DB ?? resolve(root, ".local/maipick.sqlite"));
const host = process.env.MAIPICK_HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8787);
const secureCookies = process.env.NODE_ENV === "production";
const origins = new Set((process.env.MAIPICK_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean));
const shareOrigin = process.env.MAIPICK_SHARE_ORIGIN ? new URL(process.env.MAIPICK_SHARE_ORIGIN).origin : null;
const month = 30 * 24 * 60 * 60;
const derivePassword = promisify(scrypt);
const placeholderVerifier = randomBytes(64);
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
};

mkdirSync(dirname(databaseFile), { recursive: true });
const db = new DatabaseSync(databaseFile);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS collections (
    account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL, content TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS shares (
    id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    guest_hash TEXT, content TEXT NOT NULL, created_at TEXT NOT NULL,
    CHECK ((account_id IS NULL) <> (guest_hash IS NULL))
  );
  CREATE INDEX IF NOT EXISTS shares_owner ON shares(account_id, guest_hash);
  CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);
`);

const newSecret = () => randomBytes(32).toString("base64url");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const clock = () => Math.floor(Date.now() / 1000);
const stamp = () => new Date().toISOString();
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const accountPattern = /^[a-z0-9][a-z0-9_-]{2,31}$/;
const attempts = new Map();

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": mime[".json"], "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function cookie(req, name) {
  return (req.headers.cookie ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([A-Za-z0-9_-]{43})(?:;|$)`))?.[1];
}

function setCookie(res, name, secret, maxAge = month) {
  res.appendHeader("Set-Cookie", `${name}=${secret}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookies ? "; Secure" : ""}`);
}

function setHintCookie(res, value = "1", maxAge = month) {
  res.appendHeader("Set-Cookie", `mp_signed_in=${value}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secureCookies ? "; Secure" : ""}`);
}

function accountFor(req) {
  const session = cookie(req, "mp_session");
  if (!session) return null;
  return db.prepare(`SELECT accounts.id, accounts.name FROM accounts JOIN sessions
    ON sessions.account_id = accounts.id WHERE sessions.token_hash = ? AND sessions.expires > ?`)
    .get(hash(session), clock()) ?? null;
}

function rateLimit(req, group, max) {
  const now = clock();
  const forwarded = process.env.MAIPICK_TRUST_PROXY === "1" ? req.headers["x-forwarded-for"]?.split(",").at(-1)?.trim() : null;
  const address = forwarded ?? req.socket.remoteAddress;
  const key = `${group}:${address}`;
  for (const [bucket, entry] of attempts) if (entry.until <= now) attempts.delete(bucket);
  const entry = attempts.get(key) ?? { count: 0, until: now + 60 };
  if (++entry.count > max) throw new RequestError(429, "请求过于频繁，请稍后再试。");
  attempts.set(key, entry);
}

async function body(req, maximum) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
    throw new RequestError(415, "请提交 JSON。");
  }
  if (Number(req.headers["content-length"]) > maximum) throw new RequestError(413, "清单太大。");
  const parts = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > maximum) throw new RequestError(413, "清单太大。");
    parts.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new RequestError(400, "JSON 内容无效。");
  }
}

function loadCollection(account) {
  const row = db.prepare("SELECT revision, content, updated_at FROM collections WHERE account_id = ?").get(account.id);
  return row ? { revision: row.revision, collection: JSON.parse(row.content), updatedAt: row.updated_at } : { revision: 0, collection: null, updatedAt: null };
}

async function authenticate(req, res, registration) {
  rateLimit(req, "account", 12);
  const input = await body(req, 16 * 1024);
  const name = textField(input.name, 32).trim().toLowerCase();
  const password = textField(input.password, 256);
  if (!accountPattern.test(name) || password.length < 10) throw new RequestError(400, "账号需 3–32 个英文字母、数字或短横线、下划线，密码至少 10 个字符。");
  let user = db.prepare("SELECT * FROM accounts WHERE name = ?").get(name);
  if (registration && user) throw new RequestError(409, "这个账号已被使用。");
  const salt = user?.salt ?? randomBytes(16).toString("hex");
  const verifier = await derivePassword(password, salt, 64);
  if (registration) {
    user = { id: newSecret(), name };
    const created = db.prepare("INSERT OR IGNORE INTO accounts VALUES (?, ?, ?, ?)").run(user.id, name, salt, verifier.toString("hex"));
    if (!created.changes) throw new RequestError(409, "这个账号已被使用。");
  } else {
    const expected = user ? Buffer.from(user.verifier, "hex") : placeholderVerifier;
    if (!timingSafeEqual(verifier, expected) || !user) throw new RequestError(401, "账号或密码有误。");
  }
  const previous = cookie(req, "mp_session");
  if (previous) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash(previous));
  db.prepare("DELETE FROM sessions WHERE expires <= ?").run(clock());
  const session = newSecret();
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hash(session), user.id, clock() + month);
  setCookie(res, "mp_session", session);
  setHintCookie(res, "1");
  json(res, registration ? 201 : 200, { account: { id: user.id, name: user.name }, ...loadCollection(user) });
}

function owner(req, account) {
  const guest = cookie(req, "mp_guest");
  return [account?.id ?? null, guest ? hash(guest) : null];
}

async function api(req, res, path) {
  const { method, headers } = req;
  if (method !== "GET" && headers.origin) {
    const local = !secureCookies && headers.origin === `http://${headers.host}`;
    if (!local && !origins.has(headers.origin)) throw new RequestError(403, "请求来源无效。");
  }
  if (method === "POST" && path === "/api/register") return authenticate(req, res, true);
  if (method === "POST" && path === "/api/login") return authenticate(req, res, false);
  const account = accountFor(req);
  if (method === "GET" && path === "/api/account") {
    const hasHint = /(?:^|;\s*)mp_signed_in=1(?:;|$)/.test(headers.cookie ?? "");
    if (account) {
      if (!hasHint) setHintCookie(res, "1");
      return json(res, 200, { account, ...loadCollection(account) });
    }
    if (hasHint) setHintCookie(res, "", 0);
    return json(res, 200, { account: null });
  }
  if (method === "POST" && path === "/api/logout") {
    const session = cookie(req, "mp_session");
    if (session) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash(session));
    setCookie(res, "mp_session", "", 0);
    setHintCookie(res, "", 0);
    return json(res, 200, {});
  }
  if (method === "DELETE" && path === "/api/account") {
    if (!account) throw new RequestError(401, "请先登录。");
    rateLimit(req, "account", 12);
    const input = await body(req, 16 * 1024);
    requireAccountOwner(input, account.id);
    const password = textField(input.password, 256);
    const record = db.prepare("SELECT salt, verifier FROM accounts WHERE id = ?").get(account.id);
    if (!record) throw new RequestError(401, "请先登录。");
    const verifier = await derivePassword(password, record.salt, 64);
    if (!timingSafeEqual(verifier, Buffer.from(record.verifier, "hex"))) throw new RequestError(401, "密码有误。");
    db.prepare("DELETE FROM accounts WHERE id = ?").run(account.id);
    setCookie(res, "mp_session", "", 0);
    setHintCookie(res, "", 0);
    return json(res, 200, {});
  }
  if (method === "PUT" && path === "/api/collection") {
    if (!account) throw new RequestError(401, "请先登录。");
    rateLimit(req, "collection", 30);
    const input = await body(req, 6 * 1024 * 1024);
    requireAccountOwner(input, account.id);
    const collection = cleanCollection(input.collection);
    const current = loadCollection(account);
    if (input.revision !== current.revision) return json(res, 409, current);
    const revision = current.revision + 1;
    const updatedAt = stamp();
    db.prepare(`INSERT INTO collections VALUES (?, ?, ?, ?) ON CONFLICT(account_id)
      DO UPDATE SET revision=excluded.revision, content=excluded.content, updated_at=excluded.updated_at`)
      .run(account.id, revision, JSON.stringify(collection), updatedAt);
    return json(res, 200, { revision, updatedAt });
  }
  if (path === "/api/shares" && method === "GET") {
    const [accountId, guestHash] = owner(req, account);
    const shares = db.prepare("SELECT id, created_at AS createdAt FROM shares WHERE account_id = ? OR guest_hash = ? ORDER BY created_at DESC")
      .all(accountId, guestHash);
    return json(res, 200, { shares });
  }
  if (path === "/api/shares" && method === "POST") {
    rateLimit(req, "share", 30);
    const entries = cleanEntries((await body(req, 6 * 1024 * 1024)).entries);
    if (entries.length === 0) throw new RequestError(400, "请先选谱。");
    let [accountId, guestHash] = owner(req, account);
    if (!accountId && !guestHash) {
      const guest = newSecret();
      guestHash = hash(guest);
      setCookie(res, "mp_guest", guest, month * 12);
    }
    const id = newSecret();
    const token = newSecret();
    const createdAt = stamp();
    db.prepare("INSERT INTO shares VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, hash(token), accountId, accountId ? null : guestHash, JSON.stringify(entries), createdAt);
    return json(res, 201, { id, token, createdAt, shareOrigin });
  }
  const share = path.match(/^\/api\/(share|shares)\/([A-Za-z0-9_-]+)$/);
  if (share && tokenPattern.test(share[2])) {
    const [, kind, id] = share;
    if (kind === "share" && method === "GET") {
      const record = db.prepare("SELECT content, created_at FROM shares WHERE token_hash = ?").get(hash(id));
      if (record) return json(res, 200, { entries: JSON.parse(record.content), createdAt: record.created_at });
    }
    if (kind === "shares" && method === "DELETE") {
      const [accountId, guestHash] = owner(req, account);
      const result = db.prepare("DELETE FROM shares WHERE id = ? AND (account_id = ? OR guest_hash = ?)").run(id, accountId, guestHash);
      if (result.changes) return json(res, 200, {});
    }
  }
  throw new RequestError(404, "页面或分享不存在。");
}

const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path.startsWith("/api/")) return await api(req, res, path);
    if (req.method !== "GET" && req.method !== "HEAD") throw new RequestError(405, "不支持此请求。");
    const isShare = /^\/s\/[A-Za-z0-9_-]+\/?$/.test(path);
    if (isShare) res.setHeader("X-Robots-Tag", "noindex");
    const localPath = isShare ? "/share.html" : path.endsWith("/") ? `${path}index.html` : path;
    const file = resolve(publicDir, `.${localPath}`);
    if (!file.startsWith(publicDir + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new RequestError(404, "页面不存在。");
    }
    const cache = localPath.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache";
    res.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream", "Cache-Control": cache });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  } catch (error) {
    if (res.headersSent || res.destroyed) return res.destroy();
    if (!(error instanceof RequestError)) console.error("MaiPick request failed", error?.code ?? error?.name);
    json(res, error instanceof RequestError ? error.status : 500, { error: error instanceof RequestError ? error.message : "服务暂时不可用。" });
  }
});
server.listen(port, host, () => console.log(`MaiPick http://${host}:${server.address().port}`));
