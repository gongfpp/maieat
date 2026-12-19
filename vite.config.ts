import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { defineConfig, loadEnv } from "vite";
import { homeCopy } from "./src/home-copy";
import { localeMeta, localeOrder } from "./src/locales";
import type { Locale } from "./src/locales";
import { guidePages } from "./scripts/guides.mjs";
import { buildLlmsFullTxt, buildLlmsTxt } from "./scripts/llms.mjs";
import { escapeHtml, socialTags } from "./scripts/page-meta.mjs";
import { removedSongsPages } from "./scripts/removed-songs.mjs";
import { songDetailPages } from "./scripts/song-details.mjs";
import { songLookupPages } from "./scripts/song-lookup.mjs";

const homeTitle = (locale: Locale) => `${homeCopy(locale).heading} | maieat`;
const homeSlogans = {
  zh: "maimai 吃分图制作，告诉朋友今天吃什么",
  en: "Make maimai score-farming posters for friends",
  ja: "maimai 稼ぎ譜面画像を作って友だちに共有",
};
const homeRegionLabels = {
  zh: "国服曲库",
  en: "Mainland China catalog",
  ja: "中国版 曲庫",
};
const homeLoadingLabels = {
  zh: "正在加载国服曲库…",
  en: "Loading Mainland China catalog…",
  ja: "中国版 曲庫を読み込み中…",
};

/**
 * [GeFei / 哥飞 On-Page SEO 保留说明]
 * 生成 WebApplication + FAQPage JSON-LD 结构化数据，供搜索引擎富媒体摘要抓取，请勿删除或精简。
 */
function homeSchema(home: string, code: Locale) {
  const copy = homeCopy(code);
  const pageUrl = new URL(localeMeta[code].homePath, home).href;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: homeTitle(code),
        url: pageUrl,
        inLanguage: localeMeta[code].htmlLang,
        description: copy.summary,
        applicationCategory: "GameApplication",
        operatingSystem: "Web",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        screenshot: new URL("/og-card.png", home).href,
        dateModified: new Date().toISOString().slice(0, 10),
        publisher: { "@type": "Organization", name: "maieat", url: home },
      },
      {
        "@type": "FAQPage",
        url: pageUrl,
        inLanguage: localeMeta[code].htmlLang,
        mainEntity: copy.faq.items.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: {
            "@type": "Answer",
            text: a,
          },
        })),
      },
    ],
  }).replace(/</g, "\\u003c");
}

/**
 * [GeFei / 哥飞 On-Page SEO 保留说明]
 * 在构建时把指南卡片与 FAQ 注入 zh / en / ja 静态 HTML，确保各语言首页 >= 600 词/汉字，请勿删减。
 */
function homeResources(code: Locale) {
  const { resources, faq } = homeCopy(code);
  const resourcesHtml = '<section class="home-resources" aria-labelledby="home-resources-title">' +
    '<h2 id="home-resources-title">' + escapeHtml(resources.heading) + "</h2>" +
    '<div class="home-resource-grid">' + resources.items.map(({ title, text, href, label, external }) =>
      '<section><h3>' + escapeHtml(title) + "</h3><p>" + escapeHtml(text) +
      '</p><a href="' + escapeHtml(href) + '"' + (external ? ' target="_blank" rel="noopener"' : "") + ">" + escapeHtml(label) + "</a></section>",
    ).join("") + "</div></section>";
  const faqHtml = '<section class="home-faq" aria-labelledby="home-faq-title">' +
    '<h2 id="home-faq-title">' + escapeHtml(faq.heading) + "</h2>" +
    '<div class="faq-list">' + faq.items.map(({ q, a }) =>
      '<details><summary>' + escapeHtml(q) + "</summary><p>" + escapeHtml(a) + "</p></details>",
    ).join("") + "</div></section>";
  return resourcesHtml + faqHtml;
}

function replaceMeta(html: string, field: string, value: string) {
  const pattern = new RegExp(`(<meta (?:property|name)="${field}" content=")[^"]*(")`);
  return html.replace(pattern, `$1${escapeHtml(value)}$2`);
}

function serveSharePage(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = (req.url ?? "/").split("?", 1)[0];
  if (/^\/s\/[A-Za-z0-9_-]+\/?$/.test(path)) {
    req.url = "/share.html";
    res.setHeader("X-Robots-Tag", "noindex");
  }
  next();
}

export default defineConfig(({ mode, command }) => {
  // A single ID → content hash table avoids thousands of eager JS asset imports.
  const jackets = new Map<string, string>();
  const jacketIndex = Object.fromEntries(["cn", "jp"].map(region => {
    const dir = join("src", "jacket-assets", region);
    const files = readdirSync(dir).filter(name => name.endsWith(".webp")).sort();
    return [region, Object.fromEntries(files.map(name => {
      const path = join(dir, name);
      const hash = createHash("sha256").update(readFileSync(path)).digest("base64url").slice(0, 16);
      jackets.set(hash, path);
      return [name.slice(0, -5), hash];
    }))];
  }));
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const url = new URL(env.VITE_PUBLIC_SITE_URL || "https://maieat.gongfpp.com");
  if (url.protocol !== "https:") throw new Error("VITE_PUBLIC_SITE_URL must use HTTPS");
  const home = `${url.origin}/`;
  const pages = new Map([
    ...songLookupPages(home),
    ...songDetailPages(home),
    ...guidePages(home),
    ...removedSongsPages(home),
  ]);
  const zh = homeCopy("zh");
  const zhDescription = zh.description ?? zh.summary;
  const homeLinks = [zh.lookup, ...zh.guides]
    .map(({ href, label }) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`).join(" ");

  function localize(index: string, code: Locale) {
    if (code === "zh") return index;
    const copy = homeCopy(code);
    let html = index
      .replace('<html lang="zh-CN">', `<html lang="${localeMeta[code].htmlLang}">`)
      .replace(`<title>${escapeHtml(homeTitle("zh"))}</title>`, `<title>${escapeHtml(homeTitle(code))}</title>`)
      .replace(`<meta name="description" content="${escapeHtml(zhDescription)}" />`,
        `<meta name="description" content="${escapeHtml(copy.description ?? copy.summary)}" />`)
      .replace(`<link rel="canonical" href="${home}">`,
        `<link rel="canonical" href="${new URL(localeMeta[code].homePath, home).href}">`)
      .replace(`<h1>${escapeHtml(zh.heading)}</h1>`, `<h1>${escapeHtml(copy.heading)}</h1>`)
      .replace(`<span class="fb-slogan">${homeSlogans.zh}</span>`,
        `<span class="fb-slogan">${homeSlogans[code]}</span>`)
      .replace(`<span class="region-label">${homeRegionLabels.zh}</span>`,
        `<span class="region-label">${homeRegionLabels[code]}</span>`)
      .replace(`<p class="fb-status" role="status">${homeLoadingLabels.zh}</p>`,
        `<p class="fb-status" role="status">${homeLoadingLabels[code]}</p>`)
      .replace(homeSchema(home, "zh"), () => homeSchema(home, code))
      .replace(`<p class="home-summary">${escapeHtml(zh.summary)}</p>`,
        `<p class="home-summary">${escapeHtml(copy.summary)}</p>`)
      .replace(/<nav class="home-links"[^>]*>.*?<\/nav>/s,
        `<nav class="home-links" aria-label="${escapeHtml(code === "en" ? "Catalog and guides" : "曲庫とガイド")}">` +
        [copy.lookup, ...copy.guides].map(({ href, label }) => `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`).join(" ") +
        "</nav>")
      .replace(homeResources("zh"), () => homeResources(code))
      .replace('<script type="module"', `<script>window.__APP_LOCALE__=${JSON.stringify(code)};</script>\n    <script type="module"`);
    for (const [field, value] of [
      ["og:locale", localeMeta[code].ogLocale],
      ["og:url", new URL(localeMeta[code].homePath, home).href],
      ["og:title", homeTitle(code)],
      ["og:description", copy.summary],
      ["twitter:title", homeTitle(code)],
      ["twitter:description", copy.summary],
    ] as const) html = replaceMeta(html, field, value);
    return html;
  }

  return {
    define: { __CN_JACKETS__: JSON.stringify(jacketIndex.cn), __JP_JACKETS__: JSON.stringify(jacketIndex.jp) },
    server: { proxy: { "/api": { target: "http://127.0.0.1:8787" } } },
    build: { rollupOptions: { input: ["index.html", "share.html"] } },
    plugins: [{
      name: "maieat-site-address",
      buildStart() {
        if (command !== "build") return;
        for (const [hash, path] of jackets) {
          this.emitFile({ type: "asset", fileName: `assets/jackets/${hash}.webp`, source: readFileSync(path) });
        }
      },
      transformIndexHtml(html, { path }) {
        if (path === "/share.html") {
          return {
            html,
            tags: socialTags(home, "推荐清单 | maieat", "查看 maieat 的只读谱面推荐清单。")
              .filter((attrs) => attrs.property !== "og:url").map((attrs) => ({ tag: "meta", attrs })),
          };
        }
        return {
          html: html.replaceAll("{{HOME_HEADING}}", escapeHtml(zh.heading))
            .replace("{{HOME_DESCRIPTION}}", escapeHtml(zhDescription))
            .replaceAll("{{HOME_SUMMARY}}", escapeHtml(zh.summary))
            .replace("{{HOME_LINKS}}", homeLinks)
            .replace("{{HOME_RESOURCES}}", homeResources("zh")),
          tags: [
            { tag: "link", attrs: { rel: "canonical", href: home } },
            { tag: "link", attrs: { rel: "alternate", hreflang: "x-default", href: home } },
            ...localeOrder.map((code) => ({
              tag: "link",
              attrs: {
                rel: "alternate", hreflang: localeMeta[code].hreflang,
                href: new URL(localeMeta[code].homePath, home).href,
              },
            })),
            ...socialTags(home, homeTitle("zh"), zh.summary).map((attrs) => ({ tag: "meta", attrs })),
            { tag: "script", attrs: { type: "application/ld+json" }, children: homeSchema(home, "zh") },
          ],
        };
      },
      configureServer(server) {
        server.middlewares.use(serveSharePage);
        server.middlewares.use((req, res, next) => {
          const path = new URL(req.url ?? "/", home).pathname;
          if (path === "/en/" || path === "/en" || path === "/ja/" || path === "/ja") {
            req.url = "/";
            return next();
          }
          const page = pages.get(path);
          if (!page) return next();
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(req.method === "HEAD" ? undefined : page);
        });
      },
      configurePreviewServer(server) {
        server.middlewares.use(serveSharePage);
      },
      generateBundle(_options, bundle) {
        for (const [path, source] of pages) {
          this.emitFile({ type: "asset", fileName: `${path.slice(1)}index.html`, source });
        }
        const paths = [...new Set(["/", ...localeOrder.map((code) => localeMeta[code].homePath), ...pages.keys()])];
        const lastmod = new Date().toISOString().slice(0, 10);
        const locations = paths.map((path) =>
          `<url><loc>${new URL(path, home).href}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n");
        this.emitFile({ type: "asset", fileName: "robots.txt",
          source: `User-agent: *\nDisallow: /api/\nSitemap: ${home}sitemap.xml\n# LLM context: ${home}llms.txt\n` });
        this.emitFile({ type: "asset", fileName: "llms.txt", source: buildLlmsTxt(home) });
        this.emitFile({ type: "asset", fileName: "llms-full.txt", source: buildLlmsFullTxt(home) });
        this.emitFile({ type: "asset", fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations}\n</urlset>\n` });
      },
      writeBundle(options) {
        const dir = options.dir ?? "dist";
        const source = readFileSync(join(dir, "index.html"), "utf8");
        for (const code of localeOrder) {
          if (code === "zh") continue;
          const target = join(dir, code);
          mkdirSync(target, { recursive: true });
          writeFileSync(join(target, "index.html"), localize(source, code));
        }
      },
    }],
  };
});
