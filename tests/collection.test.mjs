import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import pagesWorker from "../deploy/cloudflare/pages.js";

let browser, server, origin, temp;

before(async () => {
  temp = await mkdtemp(join(tmpdir(), "maieat-test-"));
  server = spawn(process.execPath, ["--experimental-sqlite", "server/main.mjs"], {
    env: { ...process.env, MAIPICK_DB: join(temp, "test.sqlite"), PORT: "0", MAIPICK_HOST: "127.0.0.1",
      NODE_ENV: "test", MAIPICK_TRUST_PROXY: "1", MAIPICK_SHARE_ORIGIN: "" }, windowsHide: true, stdio: ["ignore", "pipe", "inherit"],
  });
  const [line] = await once(server.stdout, "data", { signal: AbortSignal.timeout(10000) });
  origin = new URL(String(line).trim().split(" ")[1]).origin;
  browser = await chromium.launch({ channel: process.env.MAIEAT_BROWSER || (process.platform === "win32" ? "msedge" : undefined) });
});

after(async () => {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  if (temp) await rm(temp, { recursive: true, force: true, maxRetries: 3 });
});

async function setup(t) {
  const context = await browser.newContext({ locale: "zh-CN", reducedMotion: "reduce" });
  t.after(() => context.close());
  context.setDefaultTimeout(8000);
  await context.route("**/*", route => route.request().url().startsWith(origin + "/") ? route.continue() : route.abort());
  return context;
}

async function open(context, path = "") {
  const page = await context.newPage();
  await page.goto(origin + "/" + path);
  await page.waitForSelector(".chart-card");
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true }).first().click();
const pick = (page, index) => page.locator(".chart-card input").nth(index).check();
const count = (page, n) => page.waitForFunction(n => document.querySelector(".collection-summary strong")?.textContent === String(n), n);
// The UI updates optimistically. Queue the read behind pending guest writes, including other tabs.
async function savedEntries(page, expectedCount) {
  const entries = await page.evaluate(() => {
    const key = "maipick.collection.v2:guest";
    return navigator.locks.request(key, () => JSON.parse(localStorage.getItem(key)).entries);
  });
  assert.equal(entries.length, expectedCount);
  return entries;
}
const account = async context => (await context.request.get(origin + "/api/account")).json();
const password = "example-test-only";

async function signIn(page, name, register = true) {
  await button(page, "账号");
  if (register) await button(page, "注册账号");
  await page.fill("[name=username]", name);
  await page.fill("[name=password]", password);
  if (register) await page.fill("[name=password-confirmation]", password);
  await button(page, register ? "创建账号" : "登录");
  await page.getByText("已与云端同步。", { exact: true }).waitFor();
}

async function signOut(page) {
  await button(page, "退出登录");
  await page.waitForSelector("[name=username]");
  await button(page, "关闭");
}

test("two guest tabs preserve concurrent selections, notes and removals across reload", async t => {
  const ctx = await setup(t);
  const a = await open(ctx), b = await open(ctx);
  await Promise.all([pick(a, 0), pick(b, 1)]);
  await Promise.all([count(a, 2), count(b, 2)]);
  await button(a, "编辑清单");
  await a.locator("dialog textarea").first().fill("保留这条评价");
  await pick(b, 2);
  await count(b, 3);
  await b.reload();
  await b.waitForSelector(".chart-card");
  assert.equal(await b.locator(".collection-summary strong").innerText(), "3");
  await button(b, "编辑清单");
  assert.equal(await b.locator("dialog textarea").first().inputValue(), "保留这条评价");
  await button(b, "关闭");
  await b.locator(".chart-card input").nth(2).uncheck();
  await count(a, 2);
});

test("owner changes invalidate stale editors and reject same-revision writes, including old clients", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await signIn(p, "owner_a");
  const first = await account(ctx);
  assert.equal(first.revision, 1);
  const old = await open(ctx);
  await old.getByText("云端同步", { exact: true }).first().waitFor();
  await signOut(p);
  await count(p, 0);
  await old.getByRole("alert").waitFor();
  await pick(p, 1);
  await signIn(p, "owner_b");
  const second = await account(ctx);
  assert.equal(second.revision, first.revision);
  assert.equal(second.collection.entries.length, 1);
  assert.notEqual(second.collection.entries[0].key, first.collection.entries[0].key);
  const write = data => ctx.request.put(origin + "/api/collection", { data });
  for (const accountId of [first.account.id, undefined]) {
    assert.equal((await write({ accountId, revision: first.revision, collection: first.collection })).status(), 412);
  }
  assert.equal((await write({ accountId: second.account.id, revision: 0, collection: first.collection })).status(), 409);
  assert.deepEqual(await account(ctx), second);
  await signOut(p);
  await pick(p, 2);
  await signIn(p, "owner_a", false);
  await button(p, "合并游客清单");
  await p.getByText("已与云端同步。", { exact: true }).waitFor();
  const merged = await account(ctx);
  assert.equal(merged.collection.entries.length, 2);
  assert.equal(merged.collection.entries[0].key, first.collection.entries[0].key);
  assert.ok(!merged.collection.entries.some(e => e.key === second.collection.entries[0].key));
});

test("account deletion requires the displayed account and its correct password", async t => {
  const ctx = await setup(t);
  const other = await setup(t);
  const page = await open(ctx);
  await pick(page, 0);
  await signIn(page, "delete_first");
  const first = await account(ctx);
  const firstCookie = (await ctx.cookies()).map(({ name, value }) => `${name}=${value}`).join("; ");
  const registration = await other.request.post(origin + "/api/register", { data: { name: "delete_second", password } });
  assert.equal(registration.status(), 201);
  const { account: { id: secondId } } = await registration.json();
  assert.equal((await other.request.put(origin + "/api/collection", {
    data: { accountId: secondId, revision: 0, collection: first.collection },
  })).status(), 200);
  const second = await account(other);
  const sharePath = async context => {
    const response = await context.request.post(origin + "/api/shares", { data: { entries: first.collection.entries } });
    assert.equal(response.status(), 201);
    return origin + "/api/share/" + (await response.json()).token;
  };
  const firstShare = await sharePath(ctx);
  const secondShare = await sharePath(other);
  const readFirst = async () => (await fetch(origin + "/api/account", { headers: { cookie: firstCookie } })).json();
  const confirmDeletion = async (enteredPassword) => {
    await page.getByLabel("确认密码以删除账号、云端清单和账号发布的链接").fill(enteredPassword);
    const response = page.waitForResponse(result => result.url() === origin + "/api/account" && result.request().method() === "DELETE");
    await button(page, "确认删除");
    return response;
  };

  await button(page, "删除账号");
  // Change the cookie without a storage event, as when another tab has yet to announce its login.
  await ctx.addCookies(await other.cookies());
  const mismatch = await confirmDeletion(password);
  assert.equal(mismatch.request().postDataJSON().accountId, first.account.id);
  assert.equal(mismatch.status(), 412);
  await page.getByText("登录状态已改变，请刷新页面后再同步。", { exact: true }).waitFor();
  await page.getByRole("button", { name: "重新加载", exact: true }).waitFor();
  assert.equal((await other.request.delete(origin + "/api/account", { data: { password } })).status(), 412);
  assert.deepEqual(await readFirst(), first);
  assert.deepEqual(await account(other), second);
  assert.equal((await fetch(firstShare)).status, 200);
  assert.equal((await fetch(secondShare)).status, 200);

  await page.reload();
  await button(page, "云端同步");
  await page.getByText("delete_second", { exact: true }).waitFor();
  await button(page, "删除账号");
  assert.equal((await confirmDeletion("incorrect-test-password")).status(), 401);
  await page.getByText("密码有误。", { exact: true }).waitFor();
  assert.deepEqual(await account(other), second);
  assert.equal((await fetch(secondShare)).status, 200);

  assert.equal((await confirmDeletion(password)).status(), 200);
  await page.locator("[name=username]").waitFor();
  assert.deepEqual(await account(other), { account: null });
  assert.equal((await fetch(secondShare)).status, 404);
  assert.equal((await other.request.post(origin + "/api/login", { data: { name: "delete_second", password } })).status(), 401);
  assert.deepEqual(await readFirst(), first);
  assert.equal((await fetch(firstShare)).status, 200);
});

test("score feedback counts unique bests and preserves four decimals in the list and PNG", async t => {
  const ctx = await setup(t);
  const p = await open(ctx, "?q=Tell+Your+World&panel=import");
  await p.locator(".paste-scores summary").click();
  async function submit(values, message) {
    const rows = values.map(([difficulty, score]) => `100,sd,${difficulty},${score}`);
    await p.fill("dialog textarea", ["song_id,type,level_index,achievements", ...rows].join("\n"));
    await button(p, "预览匹配");
    await button(p, `确认导入 ${rows.length} 条`);
    await p.getByText(message, { exact: true }).waitFor();
  }
  await submit([[3, 100.4999], [3, 98], [2, 97]], "新增 2 张，刷新最高成绩 0 张，保留原成绩 0 张。");
  await submit([[3, 99], [2, 99.9999], [1, 100.5]], "新增 1 张，刷新最高成绩 1 张，保留原成绩 1 张。");
  await submit([[3, 100.4999]], "新增 0 张，刷新最高成绩 0 张，保留原成绩 1 张。");
  await button(p, "关闭");
  for (const score of ["100.4999%", "99.9999%", "100.5000%"]) {
    const card = p.locator(".chart-card").filter({ hasText: score });
    await card.locator("input").check();
  }
  await button(p, "编辑清单");
  await p.locator("dialog textarea").first().fill("这条推荐要保留");
  await p.evaluate(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    window.drawn = [];
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      window.drawn.push(args[0]);
      return draw.apply(this, args);
    };
  });
  await button(p.locator("dialog"), "生成推荐图");
  await p.waitForSelector(".viewer[aria-busy=false] .poster-preview");
  const text = await p.evaluate(() => window.drawn.join("\n"));
  assert.match(text, /100\.4999% \(SSS\)/);
  assert.match(text, /99\.9999% \(SS\+\)/);
  assert.match(text, /100\.5000% \(SSS\+\)/);
  await button(p, "返回清单");
  await button(p, "分享清单");
  await button(p, "生成只读链接");
  const link = await p.locator("dialog input[readonly]").inputValue();
  const api = link.replace("/s/", "/api/share/");
  const shared = await (await ctx.request.get(api)).json();
  assert.equal(shared.entries[0].comment, "这条推荐要保留");
  assert.doesNotMatch(JSON.stringify(shared), /achievement|scoreSnapshot|100\.4999/);
  const reader = await ctx.newPage();
  const readShare = reader.waitForRequest(api);
  await reader.goto(link + "?lang=en");
  assert.equal(await (await readShare).headerValue("referer"), null);
  await reader.getByText("这条推荐要保留", { exact: true }).waitFor();
  await button(p, "撤销");
  await button(p, "确认撤销");
  await p.getByText("分享已撤销。").waitFor();
  assert.equal((await ctx.request.get(api)).status(), 404);
});

test("public share HTML omits analytics and the share URL while home still loads analytics", async () => {
  const token = "T".repeat(43);
  const path = `/s/${token}/?lang=ja`;
  const env = { ASSETS: { fetch(request) {
    const { pathname } = new URL(request.url);
    // Pages uses the extensionless URL for the generated root HTML asset.
    assert.ok(["/", "/share"].includes(pathname));
    return fetch(origin + (pathname === "/share" ? "/share.html" : "/"));
  } } };
  const fromWorker = path => pagesWorker.fetch(new Request("https://maieat.test" + path), env);
  const cloudflareShare = await fromWorker(path);
  assert.match(cloudflareShare.headers.get("cache-control"), /\bno-transform\b/);
  assert.equal(cloudflareShare.headers.get("referrer-policy"), "no-referrer");
  for (const response of [cloudflareShare, await fetch(origin + path)]) {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex");
    const html = await response.text();
    assert.doesNotMatch(html, /pvuv\.ai|cloudflareinsights\.com|og:url/);
    assert.ok(!html.includes(token));
    assert.match(html, /name="referrer" content="no-referrer"/);
    assert.match(html, /<script type="module"[^>]*src="\/assets\//);
  }
  for (const response of [await fromWorker("/"), ...await Promise.all(["/", "/en/", "/ja/"].map(path => fetch(origin + path)))]) {
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<script[^>]*src="https:\/\/www\.pvuv\.ai\/f\.js"/);
  }
});

test("worldwide song lookup searches normalized titles and aliases with filters and paging", async t => {
  const ctx = await setup(t);
  const page = await ctx.newPage();
  await page.goto(origin + "/song-check/?q=" + encodeURIComponent("Ｈａｉ，Ｙｏｒｏｋｏｎｄｅ"));
  const titles = page.locator("#song-results .song-title");
  await titles.first().waitFor();
  assert.equal(await titles.first().innerText(), "乐意效劳");

  await page.locator("#song-query").fill("社畜歌");
  await page.waitForURL(url => url.searchParams.get("q") === "社畜歌");
  assert.equal(await titles.first().innerText(), "乐意效劳");
  await page.locator("#song-region").selectOption("jp");
  assert.equal(new URL(page.url()).searchParams.get("region"), "jp");
  assert.equal(await titles.first().innerText(), "乐意效劳");

  await page.locator("#song-query").fill("zzzzzz-no-maieat-match");
  await page.locator("#song-query").press("Enter");
  await page.locator("#song-empty").waitFor();
  assert.equal(await titles.count(), 0);

  await page.locator("#song-clear").click();
  await titles.first().waitFor();
  assert.equal(new URL(page.url()).search, "");
  assert.equal(await titles.count(), 24);
  await page.locator("#song-more").click();
  assert.equal(await titles.count(), 48);
});

test("scores for both full catalogs sync together and over-limit saves preserve the last revision", async t => {
  const ctx = await setup(t);
  const { account } = await (await ctx.request.post(origin + "/api/register", { data: { name: "all_scores", password } })).json();
  const scores = {};
  for (const region of ["cn", "jp"]) {
    const catalog = JSON.parse(await readFile(`public/catalog/${region}.json`, "utf8"));
    for (const song of catalog.songs) for (const chart of song.charts) {
      const key = JSON.stringify([region, song.id, chart.type, chart.difficultyIndex ?? chart.difficulty]);
      scores[key] = { source: "generic", achievement: 99.9999 };
    }
  }
  const save = revision => ctx.request.put(origin + "/api/collection", {
    data: { accountId: account.id, revision, collection: { scores, manualOrder: false, entries: [] } },
  });
  const total = Object.keys(scores).length;
  assert.ok(total > 12500);
  const payload = JSON.stringify({ accountId: account.id, revision: 0, collection: { scores, manualOrder: false, entries: [] } });
  const full = payload + " ".repeat(6 * 1024 * 1024 - Buffer.byteLength(payload));
  assert.equal((await ctx.request.put(origin + "/api/collection", {
    data: full, headers: { "content-type": "application/json" },
  })).status(), 200);
  for (let i = total; i < 50001; i++) scores[JSON.stringify(["cn", "test-" + i, "dx", 1])] = { source: "generic", achievement: 97 };
  const rejected = await save(1);
  assert.equal(rejected.status(), 413);
  assert.match((await rejected.json()).error, /50,000/);
  const current = await (await ctx.request.get(origin + "/api/account")).json();
  assert.equal(current.revision, 1);
  assert.equal(Object.keys(current.collection.scores).length, total);
});

test("the legacy guest list migrates once and a missing account snapshot cannot erase cloud data", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await p.waitForFunction(() => localStorage.getItem("maipick.collection.v2:guest"));
  await p.evaluate(() => {
    const key = "maipick.collection.v2:guest";
    const old = JSON.parse(localStorage.getItem(key));
    old.entries[0].comment = "迁移前的评价";
    localStorage.setItem("maipick.collection.v1", JSON.stringify(old));
    localStorage.removeItem(key);
  });
  await p.reload();
  await count(p, 1);
  await signIn(p, "legacy");
  const first = await account(ctx);
  assert.equal(first.collection.entries[0].comment, "迁移前的评价");
  await p.waitForFunction(id => localStorage.getItem("maipick.cloud.v2:" + id), first.account.id);
  await p.evaluate(id => localStorage.removeItem("maipick.collection.v2:" + id), first.account.id);
  await p.reload();
  await p.getByText("云端同步", { exact: true }).first().waitFor();
  await count(p, 1);
  await button(p, "编辑清单");
  assert.equal(await p.locator("dialog textarea").first().inputValue(), "迁移前的评价");
  assert.deepEqual(await account(ctx), first);
});

test("mobile layout, selection, filtering, undo and paging keep the catalog usable", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.setViewportSize({ width: 390, height: 844 });
  const visibleCharts = await p.evaluate(() => {
    const bottom = document.querySelector(".collection-bar").getBoundingClientRect().top;
    return Array.from(document.querySelectorAll(".chart-card")).filter(card => card.getBoundingClientRect().bottom <= bottom).length;
  });
  assert.ok(visibleCharts >= 2);
  const second = p.locator(".chart-card").nth(1);
  const before = (await second.boundingBox()).y;
  await pick(p, 0);
  assert.equal((await second.boundingBox()).y, before);
  await pick(p, 1);
  await button(p, "编辑清单");
  const rows = p.locator(".drawer-entries article");
  await rows.first().locator("textarea").fill("需要保留的手序");
  await rows.first().locator(".tag-editor button").first().click();
  await rows.nth(1).locator(".entry-toggle").click();
  assert.equal(await rows.locator("textarea").count(), 1);
  await rows.first().locator(".entry-more").click();
  await button(p, "移除");
  await count(p, 1);
  await button(p, "撤销移除");
  await count(p, 2);
  assert.equal(await rows.first().locator(".note-snippet").innerText(), "需要保留的手序");
  assert.equal(await rows.first().locator(".entry-tags span").count(), 1);
  await button(p, "关闭");
  await button(p, "筛选");
  await button(p, "10");
  await button(p, "收起");
  assert.ok(await p.getByRole("button", { name: "10", exact: true }).isVisible());
  await button(p, "清空筛选");
  await button(p, "下一页");
  await p.waitForFunction(() => {
    const top = document.querySelector(".results-bar").getBoundingClientRect().top;
    return top >= document.querySelector(".top-bar").getBoundingClientRect().bottom && top < 100;
  });
  await button(p, "更多工具");
  await button(p, "意见反馈");
  await p.waitForSelector(".feedback-dialog[open]");
});

test("mixed lists generate one PNG per active region or title change", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await p.locator(".region-tabs button").filter({ hasText: "日服" }).click();
  await p.locator(".region-label").filter({ hasText: "日服" }).waitFor();
  await pick(p, 0);
  await count(p, 2);
  await p.evaluate(() => {
    localStorage.setItem("maieat.poster.qr", "false");
    window.posters = [];
    window.File = class extends File {
      constructor(...args) {
        super(...args);
        if (this.type === "image/png") window.posters.push(this.name);
      }
    };
  });
  const ready = async () => {
    await p.locator(".viewer[aria-busy=false] .poster-preview").evaluate(img => img.decode());
    return p.evaluate(() => window.posters);
  };
  await button(p, "生成推荐图");
  assert.deepEqual(await ready(), ["maieat-jp.png"]);
  await p.fill("#poster-title-input", "今日选曲");
  assert.deepEqual(await ready(), ["maieat-jp.png", "maieat-jp.png"]);
  await button(p.locator(".poster-panel"), "国服");
  assert.deepEqual(await ready(), ["maieat-jp.png", "maieat-jp.png", "maieat-cn.png"]);
  await button(p.locator(".poster-panel"), "日服");
  assert.deepEqual(await ready(), ["maieat-jp.png", "maieat-jp.png", "maieat-cn.png", "maieat-jp.png"]);
});

test("poster review supports zoom, blocks stale PNGs and remembers the layout", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.setViewportSize({ width: 390, height: 844 });
  await pick(p, 0);
  await pick(p, 1);
  await button(p, "生成推荐图");
  const image = p.locator(".viewer > .zoom-frame img");
  const old = await image.getAttribute("src");
  await p.fill("#poster-title-input", "今日选曲");
  assert.equal(await p.getByRole("button", { name: "下载图片" }).isDisabled(), true);
  await p.waitForFunction(old => document.querySelector(".viewer > .zoom-frame img")?.src !== old, old);
  await button(p, "全屏");
  const full = p.locator(".full-preview[open]");
  await full.locator(".zoom-frame[data-zoomed=true]").waitFor();
  await button(full, "整图");
  await full.locator(".zoom-frame[data-zoomed=false]").waitFor();
  await button(full, "放大");
  assert.ok(await full.locator(".zoom-frame").evaluate(el => el.scrollWidth > el.clientWidth));
  await p.keyboard.press("Escape");
  await full.waitFor({ state: "hidden" });
  assert.ok(await p.locator(".collection-drawer[open]").isVisible());
  await p.getByLabel("按等级分组").check();
  await p.waitForSelector(".viewer[aria-busy=false]");
  await button(p, "关闭");
  await button(p, "生成推荐图");
  assert.ok(await p.getByLabel("按等级分组").isChecked());
});

test("invalid JSON backups are rejected without corrupting the list", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await button(p, "编辑清单");
  await p.locator("dialog textarea").first().fill("保留原有评价");
  const badBackup = JSON.stringify({
    entries: [{ key: "broken-key", region: "cn", songId: "100", title: "Bad Chart" }],
    scores: {},
  });
  await p.locator('dialog input[type="file"]').setInputFiles({
    name: "invalid-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(badBackup, "utf8"),
  });
  await p.locator(".drawer-backup-notice").filter({ hasText: "已拒绝导入" }).waitFor();
  await count(p, 1);
  assert.equal(await p.locator("dialog textarea").first().inputValue(), "保留原有评价");
});

test("removing a chart in the drawer can be restored by re-checking in the catalog", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await button(p, "编辑清单");
  const firstRow = p.locator(".drawer-entries article").first();
  await firstRow.locator("textarea").fill("跨面板保留的评语");
  await firstRow.locator(".tag-editor button").first().click();
  await firstRow.locator(".entry-more").click();
  await button(p, "移除");
  await count(p, 0);
  await button(p, "关闭");
  await pick(p, 0);
  await count(p, 1);
  await button(p, "编辑清单");
  assert.equal(await p.locator("dialog textarea").first().inputValue(), "跨面板保留的评语");
  assert.equal(await p.locator(".drawer-entries article").first().locator('.tag-editor button[aria-pressed="true"]').count(), 1);
});

test("undoing custom tag deletion enforces the 4-tag maximum", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await button(p, "编辑清单");
  await p.locator(".custom-tag-pool input").fill("测试标签");
  await button(p, "加入标签池");
  const tagButtons = p.locator(".drawer-entries article").first().locator(".tag-editor button");
  await p.locator(".drawer-entries article").first().getByRole("button", { name: "测试标签", exact: true }).click();
  await tagButtons.nth(0).click();
  await tagButtons.nth(1).click();
  await tagButtons.nth(2).click();
  assert.equal(await p.locator(".drawer-entries article").first().locator('.tag-editor button[aria-pressed="true"]').count(), 4);
  await p.locator(".custom-tag-item").filter({ hasText: "测试标签" }).locator(".tag-delete-btn").click();
  await tagButtons.nth(3).click();
  assert.equal(await p.locator(".drawer-entries article").first().locator('.tag-editor button[aria-pressed="true"]').count(), 4);
  await button(p, "撤销删除");
  await p.locator(".drawer-backup-notice").filter({ hasText: "4 个标签上限" }).waitFor();
  const storedTags = (await savedEntries(p, 1))[0].tags.length;
  assert.equal(storedTags, 4);
});

test("consecutive removals preserve original order on same-order re-pick and backup merge previews before applying", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await pick(p, 0);
  await pick(p, 1);
  await pick(p, 2);
  await count(p, 3);
  const originalKeys = (await savedEntries(p, 3)).map(e => e.key);
  await p.locator(".chart-card input").nth(0).uncheck();
  await p.locator(".chart-card input").nth(1).uncheck();
  await count(p, 1);
  assert.deepEqual((await savedEntries(p, 1)).map(e => e.key), originalKeys.slice(2));
  await pick(p, 0);
  await pick(p, 1);
  await count(p, 3);
  const restored = await savedEntries(p, 3);
  assert.deepEqual(restored.map(e => e.key), originalKeys);

  await button(p, "编辑清单");
  await p.locator("dialog textarea").first().fill("本地评语优先");
  const backup = JSON.stringify({
    items: [
      { ...restored[0], comment: "备份旧评语" },
      restored[1],
    ],
  });
  await p.locator('dialog input[type="file"]').setInputFiles({
    name: "merge-preview.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup, "utf8"),
  });
  await p.locator(".backup-preview").waitFor();
  await p.locator(".backup-preview").filter({ hasText: "保留本地评语/标签 1 张" }).waitFor();
  await button(p.locator(".backup-preview"), "确认合并");
  await p.locator(".drawer-backup-notice").filter({ hasText: "备份合并完成" }).waitFor();
  assert.equal(await p.locator("dialog textarea").first().inputValue(), "本地评语优先");
});

test("backup preview stays visible and tracks edits across tabs before confirmation", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.setViewportSize({ width: 320, height: 568 });
  for (let i = 0; i < 8; i++) await pick(p, i);
  await count(p, 8);
  const other = await open(ctx);
  await count(other, 8);
  const items = await savedEntries(other, 8);
  items[0].scoreSnapshot = { source: "generic", achievement: 99.99 };
  await button(p, "编辑清单");
  const last = p.locator(".drawer-entries article").last();
  await last.scrollIntoViewIfNeeded();
  const input = p.locator('dialog input[type="file"]');
  const file = { name: "backup".repeat(20) + ".json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ items })) };
  await input.setInputFiles(file);
  const preview = p.locator(".backup-preview");
  await preview.filter({ hasText: "新增 0 张" }).waitFor();
  assert.ok(await preview.evaluate(node => {
    const list = node.parentElement;
    const bounds = list.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    return node === document.activeElement && list.scrollWidth <= list.clientWidth &&
      rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
  }));
  await other.locator(".chart-card input").nth(1).uncheck();
  await preview.filter({ hasText: "新增 1 张" }).waitFor();
  await button(preview, "取消");
  await count(p, 7);
  await input.setInputFiles(file);
  await preview.filter({ hasText: "新增 1 张" }).waitFor();
  await pick(other, 1);
  await preview.filter({ hasText: "新增 0 张" }).waitFor();
  await button(preview, "确认合并");
  const result = await p.locator(".drawer-backup-notice").innerText();
  assert.match(result, /新增 0 张/);
  assert.match(result, /新增\/刷新成绩 1 条/);
  await count(p, 8);
});

test("short landscape keeps the first chart clear of the footer and levels accessible", async t => {
  const ctx = await setup(t);
  await ctx.addInitScript(() => localStorage.setItem("maieat.picked", "1"));
  for (const path of ["", "en/", "ja/"]) {
    const p = await open(ctx, path);
    await p.setViewportSize({ width: 568, height: 320 });
    await p.locator(".chart-card input").first().waitFor();
    assert.ok(await p.evaluate(() =>
      document.querySelector(".chart-card").getBoundingClientRect().bottom <=
        document.querySelector(".collection-bar").getBoundingClientRect().top &&
      document.documentElement.scrollWidth <= innerWidth
    ), path);
    await p.locator(".filter-toggle").click();
    await p.locator(".level-button").first().waitFor();
    await p.close();
  }
});

test("language switch preserves utage type and page number, and EN uses singular 1 chart", async t => {
  const ctx = await setup(t);
  const p = await open(ctx, "?type=utage");
  const enHrefUtage = await p.locator('.language-switch a[hreflang="en"]').first().getAttribute("href");
  assert.match(enHrefUtage ?? "", /type=utage/);
  await p.goto(origin + "/?page=2");
  await p.waitForSelector(".chart-card");
  await p.locator(".pagination").filter({ hasText: "2 /" }).waitFor();
  const enHrefPage = await p.locator('.language-switch a[hreflang="en"]').first().getAttribute("href");
  assert.match(enHrefPage ?? "", /page=2/);
  await p.goto(origin + "/en/");
  await p.waitForSelector(".chart-card");
  await pick(p, 0);
  await button(p, "Edit list");
  await p.locator(".drawer-header p").filter({ hasText: /^1 chart$/ }).waitFor();
});

test("returning mobile players get four cards and can still open the sample in each language", async t => {
  const ctx = await setup(t);
  await ctx.addInitScript(() => localStorage.setItem("maieat.picked", "1"));
  for (const path of ["", "en/", "ja/"]) {
    const p = await ctx.newPage();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(origin + "/" + path);
    await p.locator(".chart-card input").first().waitFor();
    const fourth = await p.locator(".chart-card").nth(3).boundingBox();
    assert.ok(fourth.y + fourth.height <= (await p.locator(".collection-bar").boundingBox()).y, path);
    assert.ok(await p.locator(".chart-card .jacket img").first().evaluate(img => img.src.includes("/assets/jackets/")));
    await p.locator(".example-trigger").click();
    await p.locator(".example-dialog .poster-preview").waitFor();
    await p.close();
  }
});

test("desktop level disclosures preserve active options and clear only the levels", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.locator(".difficulty-select").selectOption("MASTER");
  const first = p.locator(".chart-card").first();
  const top = (await first.boundingBox()).y;
  await button(p, "13+");
  assert.equal((await first.boundingBox()).y, top);
  await button(p, "更多等级");
  await button(p, "10");
  await button(p, "更多等级");
  await button(p, "暂定等级");
  const estimated = p.locator(".estimate-levels button").first();
  await estimated.click();
  await button(p, "暂定等级");
  assert.ok(await estimated.isVisible());
  assert.equal(await p.locator(".level-button[aria-pressed=true]").count(), 3);
  await button(p, "清空等级");
  assert.equal(await p.locator(".level-button[aria-pressed=true]").count(), 0);
  assert.equal(await p.locator(".difficulty-select").inputValue(), "MASTER");
  assert.equal(await estimated.isVisible(), false);
});

test("poster columns snap and preserve the reading position across fullscreen and double click", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.setViewportSize({ width: 390, height: 844 });
  for (let i = 0; i < 20; i++) await pick(p, i);
  await button(p, "生成推荐图");
  await button(p, "阅读");
  const frame = p.locator(".viewer > .zoom-frame");
  const pos = el => [el.scrollLeft, el.scrollTop / el.scrollHeight, el.clientWidth];
  const [left,, width] = await frame.evaluate(pos);
  await frame.evaluate(el => el.scrollTo(.76 * el.clientWidth, 245));
  await p.waitForFunction(target => Math.abs(document.querySelector(".viewer > .zoom-frame").scrollLeft - target) < 2, left + width);
  const [, top] = await frame.evaluate(pos);
  assert.ok(top > 0);
  await button(p, "全屏");
  const full = p.locator(".full-preview[open]");
  await full.getByText("第 2 列，共 2 列").waitFor();
  assert.ok(Math.abs((await full.locator(".zoom-frame").evaluate(pos))[1] - top) < .01);
  await button(full, "上一列");
  await p.keyboard.press("Escape");
  await full.waitFor({ state: "hidden" });
  await p.locator(".viewer > .zoom-controls").getByText("第 1 列，共 2 列").waitFor();
  const restored = await frame.evaluate(pos);
  assert.ok(Math.abs(restored[0] - left) < 2);
  assert.ok(Math.abs(restored[1] - top) < .01);
  await frame.dblclick({ position: { x: 85, y: 115 } });
  assert.equal(await frame.getAttribute("data-mode"), "free");
  await frame.dblclick({ position: { x: 85, y: 115 } });
  assert.equal(await frame.getAttribute("data-mode"), "read");
  assert.ok(Math.abs((await frame.evaluate(pos))[1] - top) < .01);
  const download = p.waitForEvent("download");
  await button(p.locator(".export-actions"), "下载图片");
  assert.equal((await download).suggestedFilename(), "maieat-cn.png");
  await p.getByText("已开始下载", { exact: true }).waitFor();
});

test("short posters keep both edges of the artwork in mobile reading view", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.setViewportSize({ width: 320, height: 568 });
  for (let i = 1; i <= 5; i++) {
    await pick(p, i - 1);
    if (i % 2 === 0) continue;
    await button(p, "生成推荐图");
    const image = p.locator(".viewer[aria-busy=false] .poster-preview");
    await image.evaluate(img => img.decode());
    const [w, h] = await image.evaluate(img => [img.naturalWidth, img.naturalHeight]);
    assert.ok(w >= 1080 && h > w);
    await button(p, "阅读");
    const visible = await image.evaluate(img => {
      const frame = img.closest(".zoom-frame");
      const x = img.getBoundingClientRect().left - frame.getBoundingClientRect().left;
      const margin = img.width * .05;
      return x + margin >= 0 && x + img.width - margin <= frame.clientWidth;
    });
    assert.ok(visible);
    await button(p, "关闭");
    await p.locator(".collection-drawer[open]").waitFor({ state: "hidden" });
  }
});

test("grouped short exports wrap long notes, retain tags and hide excluded scores", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  for (const i of [3, 0, 6]) await pick(p, i);
  await count(p, 3);
  const entries = await savedEntries(p, 3);
  await p.evaluate(entries => {
    entries[0].comment = "跟着节拍读谱 🎶 ".repeat(35) + "\n最后一段";
    entries[0].tags = ["双押", "交互", "纵连", "体力"];
    localStorage.setItem("maipick.collection.v2:guest", JSON.stringify({
      entries, manualOrder: true, scores: { [entries[0].key]: { source: "generic", achievement: 99.4567 } },
    }));
    localStorage.setItem("maieat.poster.group", "true");
    localStorage.setItem("maieat.poster.scores", "false");
  }, entries);
  await p.reload();
  await count(p, 3);
  await p.evaluate(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    window.prints = [];
    CanvasRenderingContext2D.prototype.fillText = function (value, x, y, ...args) {
      const pos = this.getTransform().transformPoint({ x, y });
      if (pos.y >= 0 && pos.y < this.canvas.height) window.prints.push(value);
      return draw.call(this, value, x, y, ...args);
    };
  });
  await button(p, "生成推荐图");
  await p.locator(".viewer[aria-busy=false] img").evaluate(img => img.decode());
  const text = await p.evaluate(() => window.prints.join("\n"));
  assert.match(text, /最后一段/);
  assert.match(text, /#双押.*#交互.*#纵连.*#体力/);
  assert.match(text, /Lv\. [^\n]+ +\/ +\d+ 张谱面/);
  assert.doesNotMatch(text, /99\.4567/);
  assert.match(text, /maieat\.gongfpp\.com/);
});

test("filter-bottom controls do not shift when toggled and poster QR opens shared list", async t => {
  const ctx = await setup(t);
  const p = await open(ctx);
  await p.setViewportSize({ width: 1280, height: 800 });

  // Clicking "显示历史、下架、停用与未配信谱面" must not shift its own position
  const inactiveLabel = p.locator(".status-filter").filter({ hasText: "显示历史、下架、停用与未配信谱面" });
  const beforeBox = await inactiveLabel.boundingBox();
  await inactiveLabel.locator("input").check();
  await p.locator(".clear-filters").waitFor();
  const afterBox = await inactiveLabel.boundingBox();
  assert.ok(Math.abs(afterBox.x - beforeBox.x) < 1, `status-filter shifted horizontally: ${beforeBox.x} -> ${afterBox.x}`);
  assert.ok(Math.abs(afterBox.y - beforeBox.y) < 1, `status-filter shifted vertically: ${beforeBox.y} -> ${afterBox.y}`);

  // Clicking "仅看 B15 新歌" must not shift either itself or the inactive checkbox
  const b15Btn = p.locator(".b15-toggle").first();
  const b15Before = await b15Btn.boundingBox();
  await b15Btn.click();
  const b15After = await b15Btn.boundingBox();
  const afterB15Box = await inactiveLabel.boundingBox();
  assert.ok(Math.abs(b15After.x - b15Before.x) < 1, `b15-toggle shifted: ${b15Before.x} -> ${b15After.x}`);
  assert.ok(Math.abs(afterB15Box.x - beforeBox.x) < 1, `status-filter shifted on b15 toggle: ${beforeBox.x} -> ${afterB15Box.x}`);

  // Clear filters, pick 2 charts, generate poster with QR code, and verify the cached /s/<token> opens the list
  await button(p, "清空筛选");
  await pick(p, 0);
  await pick(p, 1);
  await button(p, "生成推荐图");
  await p.waitForSelector(".viewer[aria-busy=false] .poster-preview");
  const qrUrls = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem("maipick.poster-qr.v1") || "{}")));
  assert.equal(qrUrls.length, 1);
  assert.match(qrUrls[0], /\/s\/[A-Za-z0-9_-]{43}/);

  const sharePage = await ctx.newPage();
  await sharePage.goto(qrUrls[0]);
  await sharePage.locator(".shared-card").first().waitFor();
  assert.equal(await sharePage.locator(".shared-card").count(), 2);
});

test("Node rejects oversized and throttled writes with only headers on the wire", async () => {
  const headers = { "content-type": "application/json", "x-forwarded-for": "192.0.2.1" };
  async function headersOnly(path, size) {
    const req = request(origin + "/api/" + path, {
      method: "POST", headers: { ...headers, "content-length": size },
      signal: AbortSignal.timeout(3000),
    });
    try {
      req.flushHeaders();
      const [response] = await once(req, "response");
      let body = "";
      for await (const chunk of response) body += chunk;
      return [response.statusCode, JSON.parse(body).error];
    } finally { req.destroy(); }
  }
  assert.deepEqual(await headersOnly("login", 16385), [413, "清单太大。"]);
  assert.deepEqual(await headersOnly("shares", 6 * 1024 * 1024 + 1), [413, "清单太大。"]);
  for (let i = 0; i < 29; i++) {
    const response = await fetch(origin + "/api/shares", { method: "POST", headers, body: "{}" });
    assert.equal(response.status, 400);
  }
  assert.deepEqual(await headersOnly("shares", 2), [429, "请求过于频繁，请稍后再试。"]);
});

test("timed-out saves retain later edits and retry with the last confirmed revision", async t => {
  const ctx = await setup(t);
  const registration = await ctx.request.post(origin + "/api/register", {
    headers: { "x-forwarded-for": "192.0.2.2" }, data: { name: "timeout_test", password },
  });
  const { account: owner } = await registration.json();
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto(origin);
  const synced = page.locator(".save-status").getByText("已同步至云端", { exact: false });
  await synced.waitFor();
  const writes = [];
  let held;
  await page.route("**/api/collection", async route => {
    const input = route.request().postDataJSON();
    writes.push([input.revision, input.collection.entries.length]);
    if ([1, 3, 6].includes(writes.length)) {
      // Lose the first upload, then lose only the response to a committed upload.
      if (writes.length !== 1) assert.equal((await route.fetch()).status(), 200);
      held = route;
      return;
    }
    await route.continue();
  });
  for (const start of [0, 2]) {
    await pick(page, start);
    await t.waitFor(() => assert.ok(held), { timeout: 5000 });
    await pick(page, start + 1);
    await page.clock.fastForward(16000);
    await button(page, "云端同步");
    await page.getByText("云端保存超时，当前编辑已保留，请重试同步。").waitFor();
    const local = await page.evaluate(id => JSON.parse(localStorage.getItem("maipick.collection.v2:" + id)), owner.id);
    assert.equal(local.entries.length, start + 2);
    assert.equal(writes.length, start + 1);
    await held.abort();
    held = undefined;
    await button(page, "重试同步");
    if (start === 2) await button(page, "保留本地清单");
    await page.getByText("已与云端同步。", { exact: true }).waitFor();
    await button(page, "关闭");
    const remote = await account(ctx);
    assert.equal(remote.revision, start + 1);
    assert.deepEqual(remote.collection.entries.map(e => e.key), local.entries.map(e => e.key));
  }
  assert.deepEqual(writes, [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4]]);

  // Undo while the fifth selection is in flight. Reload must not treat the undo as a clean copy.
  await pick(page, 4);
  await t.waitFor(() => assert.ok(held), { timeout: 5000 });
  await page.locator(".chart-card input").nth(4).uncheck();
  await page.clock.fastForward(16000);
  await page.getByText("同步失败，点击重试").waitFor();
  await held.abort();
  await page.reload();
  await page.getByText("云端冲突，点击处理").waitFor();
  await count(page, 4);
  assert.equal((await account(ctx)).collection.entries.length, 5);
});
