import { checkedOn, songs } from "../data/song-check.mjs";
import { escapeHtml, socialTags } from "./page-meta.mjs";
import { pvuvSnippet } from "./pvuv.mjs";

const regions = ["cn", "jp", "intl", "us"];
const ids = ["dsng_jxr5d242w7", "dsng_98byghp36b", "dsng_3tmyy4taxd", "dsng_djqvv6zwt2", "dsng_8694s3rf4n",
  "dsng_fg62mwngnw", "dsng_5x5s9mb8fn", "dsng_4b9smszbhe", "dsng_c7m3jy7qjk", "dsng_k6ztzsvrks"];

export const curatedSongs = Object.fromEntries(songs.map((song, i) => [ids[i], {
  slug: song.slug,
  aliases: song.aliases,
  names: { en: song.title, ja: song.original },
  regions: Object.fromEntries(song.availability.map(({ status, date, sources }, index) =>
    [regions[index], { status, date, sources: sources.map(([, url]) => url) }])),
}]));

const locale = {
  zh: {
    lang: "zh-CN", og: "zh_CN", prefix: "", label: "中文", lookup: "全服查曲", related: "查其他曲目",
    title: (name) => `舞萌 DX 还能打《${name}》吗？`, heading: "各区服状态", checked: "核对日期",
    regions: ["国服", "日服", "国际服", "美服"], statuses: ["可游玩", "已下架", "现行目录未列出", "来源冲突，未确认"],
    date: "下架日期", unknown: "日期未记录", source: "出处", report: "玩家原帖",
  },
  en: {
    lang: "en", og: "en_US", prefix: "/en", label: "English", lookup: "All-region song lookup", related: "Check another song",
    title: (name) => `Can you play ${name} in maimai DX?`, heading: "Availability by region", checked: "Checked on",
    regions: ["Mainland China", "Japan", "International", "United States"], statuses: ["Playable", "Removed", "Not listed", "Sources disagree"],
    date: "Removed on", unknown: "Date unrecorded", source: "Source", report: "Player report",
  },
  ja: {
    lang: "ja", og: "ja_JP", prefix: "/ja", label: "日本語", lookup: "全地域の楽曲検索", related: "別の曲を調べる",
    title: (name) => `maimai DXで「${name}」は遊べる？`, heading: "地域別の配信状況", checked: "確認日",
    regions: ["中国版", "日本版", "海外版", "米国版"], statuses: ["プレイ可能", "削除済み", "現行リストに掲載なし", "情報源が不一致"],
    date: "削除日", unknown: "日付の記録なし", source: "出典", report: "プレイヤーの投稿",
  },
};
const statusOrder = ["playable", "removed", "unavailable", "uncertain"];
const pathFor = (copy, song) => `${copy.prefix}/song-check/${song ? song.slug + "/" : ""}`;
const nameFor = (song, code) => code === "en" ? song.title : song.original || song.title;
const clamp = (value, max = 155) => {
  const chars = Array.from(String(value).replace(/\s+/g, " ").trim());
  if (chars.length <= max) return chars.join("");
  return chars.slice(0, max - 1).join("").replace(/[\s,，、;；:：/·-]+$/, "") + "…";
};
const tag = ({ property, name, content }) =>
  `<meta ${property ? 'property="' + property + '"' : 'name="' + name + '"'} content="${escapeHtml(content)}">`;

export function songDetailPages(home) {
  const pages = new Map();
  for (const [code, copy] of Object.entries(locale)) {
    const format = new Intl.DateTimeFormat(copy.lang, { dateStyle: "long", timeZone: "UTC" });
    const time = (date) => `<time datetime="${date}">${format.format(new Date(date))}</time>`;
    for (const song of songs) {
      const path = pathFor(copy, song);
      const address = new URL(path, home).href;
      const title = copy.title(nameFor(song, code));
      const statusText = ({ status }) => copy.statuses[statusOrder.indexOf(status)];
      const statusSummary = song.availability.map((record, index) =>
        `${copy.regions[index]} · ${statusText(record)}${record.date ? " (" + format.format(new Date(record.date)) + ")" : ""}`).join(" / ");
      const artist = song.artist ? ` · ${song.artist}` : "";
      const description = clamp(code === "en"
        ? song.answer
        : `${nameFor(song, code)}${artist}：${statusSummary}`, 155);
      const alternate = Object.values(locale).map((item) =>
        `<link rel="alternate" hreflang="${item.lang}" href="${new URL(pathFor(item, song), home).href}">`).join("\n");
      const navigation = Object.values(locale).map((item) =>
        `<a href="${pathFor(item, song)}" lang="${item.lang}" hreflang="${item.lang}"${item === copy ? ' aria-current="page"' : ""}>${item.label}</a>`).join(" ");
      const cards = song.availability.map((record, index) => `<article class="region-card">
        <h3>${copy.regions[index]}</h3><p class="status ${record.status}">${statusText(record)}</p>
        ${record.charts ? `<p>${record.charts.replace(" and ", " / ")}</p>` : ""}
        ${record.date ? `<p>${copy.date} · ${time(record.date)}</p>` : record.status === "removed" ? `<p>${copy.unknown}</p>` : ""}
        ${code === "en" && record.note ? `<p>${escapeHtml(record.note)}</p>` : ""}
        <ul class="sources" aria-label="${copy.source}">${record.sources.map(([label, href], i) =>
          `<li><a href="${escapeHtml(href)}">${escapeHtml(code === "en" ? label : copy.source + " " + (i + 1))}</a></li>`).join("")}</ul>
      </article>`).join("");
      const songName = nameFor(song, code);
      const faqRegionAnswer = song.availability.map((record, index) =>
        `${copy.regions[index]}: ${statusText(record)}${record.date ? ` (${copy.date} ${format.format(new Date(record.date))})` : ""}`).join("; ");
      const faqQ1 = code === "zh"
        ? `舞萌 DX 还能打《${songName}》吗？`
        : code === "ja"
          ? `maimai DXで「${songName}」は現在プレイできますか？`
          : `Can you still play ${songName} in maimai DX?`;
      const faqQ2 = code === "zh"
        ? `《${songName}》在国服、日服、国际服和美服的状态分别是什么？`
        : code === "ja"
          ? `「${songName}」の中国版・日本版・海外版・米国版の配信状況は？`
          : `What is ${songName}'s availability across Mainland China, Japan, International, and US servers?`;
      const faqA1 = code === "en" ? song.answer : `${songName}${artist}：${statusSummary}`;
      const schema = JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebPage",
            name: title,
            url: address,
            description,
            inLanguage: copy.lang,
            dateModified: checkedOn,
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "maieat", item: new URL("/", home).href },
              { "@type": "ListItem", position: 2, name: copy.lookup, item: new URL(pathFor(copy), home).href },
              { "@type": "ListItem", position: 3, name: songName, item: address },
            ],
          },
          {
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: faqQ1,
                acceptedAnswer: { "@type": "Answer", text: faqA1 },
              },
              {
                "@type": "Question",
                name: faqQ2,
                acceptedAnswer: { "@type": "Answer", text: `${faqRegionAnswer}. (${copy.checked}: ${checkedOn})` },
              },
            ],
          },
        ],
      }).replace(/</g, "\\u003c");
      pages.set(path, `<!doctype html>
<html lang="${copy.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="canonical" href="${address}">
  ${alternate}
  <link rel="alternate" hreflang="x-default" href="${new URL(pathFor(locale.zh, song), home).href}">
  ${pvuvSnippet}
  <link rel="icon" href="/icon.png" type="image/png">
  <link rel="stylesheet" href="/en/song-check/style.css">
  ${socialTags(address, title, description, "article", copy.og).map(tag).join("\n")}
  <script type="application/ld+json">${schema}</script>
  <title>${escapeHtml(title)} | maieat</title>
</head>
<body>
  <header class="site-header"><nav class="shell" aria-label="maieat">
    <a class="wordmark" href="${copy.prefix}/"><img src="/icon.png" width="30" height="30" alt="maieat"> maieat</a>
    <span class="nav-link">${navigation}</span>
  </nav></header>
  <main class="shell">
    <a class="back" href="${pathFor(copy)}">← ${copy.lookup}</a>
    <h1>${escapeHtml(title)}</h1>
    <p class="byline">${escapeHtml([...new Set([song.title, song.original, song.artist, ...song.aliases].filter(Boolean))].join(" · "))}</p>
    ${code === "en" ? `<p class="answer">${escapeHtml(description)}</p>` : ""}
    <h2>${copy.heading}</h2><p class="scope">${copy.checked} · ${time(checkedOn)}</p>
    <div class="region-grid">${cards}</div>
    <p class="context"><a href="${escapeHtml(song.report[1])}">${copy.report}</a></p>
    <h2>${copy.related}</h2><ul class="song-list">${songs.filter((item) => item !== song).map((item) =>
      `<li><a href="${pathFor(copy, item)}">${escapeHtml(nameFor(item, code))}</a></li>`).join("")}</ul>
  </main>
</body>
</html>
`);
    }
  }
  return pages;
}
