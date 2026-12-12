import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

let browser, server, origin, temp;

before(async () => {
  temp = await mkdtemp(join(tmpdir(), "maieat-test-"));
  server = spawn(process.execPath, ["--experimental-sqlite", "server/main.mjs"], {
    env: { ...process.env, MAIPICK_DB: join(temp, "test.sqlite"), PORT: "0", MAIPICK_HOST: "127.0.0.1",
      NODE_ENV: "test", MAIPICK_SHARE_ORIGIN: "" }, windowsHide: true, stdio: ["ignore", "pipe", "inherit"],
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
