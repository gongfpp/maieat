import { readFileSync } from "node:fs";
import { escapeHtml, socialTags } from "./page-meta.mjs";
import { pvuvSnippet } from "./pvuv.mjs";
import { curatedSongs } from "./song-details.mjs";

const catalog = JSON.parse(readFileSync(new URL("../public/catalog/global.json", import.meta.url), "utf8"));
const songs = catalog.songs.filter((song) => typeof song.title === "string"
  && song.title.replace(/[\s\u3000]/g, "").length > 0);
const songCount = songs.length;
const checkedOn = catalog.checkedOn;
const REGION_ORDER = ["cn", "jp", "intl", "us"];
const ALIAS_EXAMPLES = ["社畜歌", "拔大蒜", "Bad Ass", "扒大蒜", "乐意效劳", "Hai Yorokonde"];

export const songLookupPaths = {
  zh: "/song-check/",
  en: "/en/song-check/",
  ja: "/ja/song-check/",
};

const LOCALES = {
  zh: {
    path: songLookupPaths.zh,
    hreflang: "zh-CN",
    ogLocale: "zh_CN",
    label: "中文",
    shortLabel: "中文",
    title: "全服查曲｜舞萌 DX 全球曲目、下架时间与社区别名",
    description: "搜索舞萌 DX 国服、日服、国际服与美服的曲目，支持中文、英文、日文歌名和社区别名，查看谱面、定数与下架时间。",
    keywords: "全服查曲,舞萌查曲,舞萌DX查曲,maimai查歌,maimai歌曲查询,舞萌下架曲,maimai别名,社畜歌,拔大蒜,maimai DX song lookup",
    eyebrow: "maimai DX · 国服 / 日服 / 国际服 / 美服",
    h1: "全服查曲",
    lead: "输入中文、英文、日文歌名，或「社畜歌」「拔大蒜」这类社区别名，查看国服、日服、国际服和美服的谱面、定数与下架记录。",
    updated: "曲库整理于 {date} · 共 {count} 首",
    searchHeading: "搜索全服曲目",
    features: [
      ["四个区服，一份结果", "国服、日服、国际服、美服分开标注，未收录、可游玩、已下架一眼看清。"],
      ["别名也能搜", "中文社区叫法、英文缩写、日文原名一起参与匹配，不用先知道官方译名。"],
      ["下架时间有出处", "日服下架日期来自 SEGA 公告；国服没有记录日期的条目会明确标注，不猜日期。"],
    ],
    latestTitle: "最近下架的曲目",
    latestNote: "日服公告中带明确下架日期的曲目。点一首直接查看它的全服状态。",
    removedArchiveHref: "/removed-songs/",
    removedArchiveLabel: "查看完整下架曲目对照表（含国服与日服公告）→",
    aliasTitle: "试试这些别名",
    aliasNote: "这些是玩家社区常用的叫法，不是官方曲名。",
    faqTitle: "常见问题",
    faqs: [
      ["为什么有的曲目没有国服数据？", "国服曲库来自落雪咖啡屋快照，只覆盖已上架或有历史记录的曲目。没有记录不代表从未上架，可能是数据尚未收录。"],
      ["下架日期为什么显示“未记录”？", "国服快照只保留了谱面状态，没有逐谱下架日期；日服日期来自 SEGA 官方公告。未知值不会编造。"],
      ["为什么同一标题会出现多张卡？", "宴会场、不同版本可能共用标题，但谱面和曲目 ID 不同，所以分开列出，避免把不同谱面误合并。"],
      ["数据多久更新一次？", "当前页面读取的是静态快照，整理日期显示在页面顶部。上游更新后需要重新生成曲库。"],
    ],
    footer: "maieat 是非官方舞萌 DX 玩家工具，与 SEGA、国服运营方无关联。曲目数据来自 DXRating、SaltMeta、落雪咖啡屋与 SEGA 公告。",
    footerSourceTitle: "数据来源",
    skip: "跳到搜索结果",
    navLabel: "主导航",
    homeLabel: "曲库",
    lookupLabel: "全服查曲",
    languageLabel: "语言",
    ui: {
      searchLabel: "搜索歌名、曲师或别名",
      searchButton: "搜索",
      searchPlaceholder: "例如：乐意效劳、社畜歌、はいよろこんで、Bad Ass",
      searchHint: "支持中文、英文、日文歌名、曲师和社区别名；多个关键词用空格分隔。",
      region: "区服",
      regionAll: "全部区服",
      status: "状态",
      statusAll: "全部状态",
      statusPlayable: "可游玩",
      statusRemoved: "已下架",
      statusHistory: "仅历史",
      clear: "清空",
      loading: "正在加载全球曲库…",
      loadError: "曲库加载失败，请刷新页面重试。",
      empty: "没有找到匹配的曲目。试试更短的歌名、曲师或别名。",
      resultCount: "找到 {count} 首",
      totalCount: "共 {count} 首",
      loadMore: "加载更多",
      aliases: "别名",
      moreAliases: "更多别名",
      charts: "谱面与下架记录",
      regions: { cn: "国服", jp: "日服", intl: "国际服", us: "美服" },
      chartStatus: { active: "可游玩", removed: "已下架", upcoming: "待配信", disabled: "已停用", archived: "历史" },
      table: { server: "区服", type: "类型", difficulty: "难度", level: "等级", constant: "定数", version: "版本", status: "状态" },
      removedOn: "{date} 下架",
      removalUnknown: "下架日期未记录",
      notListed: "未收录",
      upcoming: "待配信",
      historyOnly: "历史曲目",
      source: "来源",
      languageNames: { zh: "中文", ja: "日语", en: "英语" },
      noTitle: "未命名",
    },
  },
  en: {
    path: songLookupPaths.en,
    hreflang: "en",
    ogLocale: "en_US",
    label: "English",
    shortLabel: "EN",
    title: "maimai DX Song Lookup — All Servers & Removal Dates",
    description: "Search 1,800+ maimai DX songs across CN, JP, International & US servers by EN/JA/ZH title or community alias, with chart constants and removal dates.",
    keywords: "maimai DX song lookup,maimai song search,maimai removed songs,maimai aliases,maimai DX 楽曲検索,全服查曲,舞萌查曲",
    eyebrow: "maimai DX · Mainland China / Japan / International / United States",
    h1: "maimai DX song lookup",
    lead: "Find any maimai DX song across every regional server. Search by Chinese, English or Japanese title, or by community aliases such as “社畜歌” and “拔大蒜”, and see charts, constants and removal dates side by side.",
    updated: "Catalog compiled {date} · {count} songs",
    searchHeading: "Search the worldwide catalog",
    features: [
      ["Four servers, one result", "Mainland China, Japan, International and the United States are labelled separately, so you can see what is playable, removed or never released."],
      ["Aliases are searchable", "Community nicknames, romanised titles and the original Japanese title all match, so you do not need the official translation first."],
      ["Removal dates with sources", "Japanese removal dates come from SEGA notices. Chinese entries without a recorded date are marked as unknown instead of guessed."],
    ],
    latestTitle: "Recently removed",
    latestNote: "Songs with an explicit removal date in SEGA notices. Open one to see its status on every server.",
    removedArchiveHref: "/en/removed-songs/",
    removedArchiveLabel: "View full removed songs archive (Japan SEGA dates & Mainland China) →",
    aliasTitle: "Try a community alias",
    aliasNote: "These are player nicknames, not official titles.",
    faqTitle: "Frequently asked questions",
    faqs: [
      ["Why is Chinese server data missing for some songs?", "The Chinese catalog is a snapshot from LXNS. It covers songs that are or were available there; a missing entry does not prove the song never appeared."],
      ["Why does a removal date say “not recorded”?", "The Chinese snapshot keeps chart status but not per-chart removal dates. Japanese dates come from SEGA notices. Unknown values are not invented."],
      ["Why do several cards share the same title?", "Different utage or regional versions can share a title. Their charts and catalog IDs differ, so they are listed separately instead of being merged."],
      ["Why is a song removed in Japan still playable in Mainland China (or vice versa)?", "Music licenses in maimai DX are cleared separately by region and operator. Because Mainland China runs on a different version schedule and local licensing cycle from Japan, International, and US cabinets, a track removed in Japan can remain playable in Mainland China for months—and conversely, some tracks are pulled earlier in Mainland China while staying active overseas."],
      ["How can I check chart constants and build a score-farming list?", "Click any song card to inspect its BASIC through Re:MASTER chart levels, constants, and regional versions. To organize charts you want to grind for DX Rating, open the main maieat catalog to tick charts, import LXNS scores, add personal play notes, and export a shareable poster."],
      ["How often is the data updated?", "This page reads a static snapshot compiled from DXRating, SaltMeta, LXNS, and SEGA official notices; the generation date is shown near the top. Regenerate the catalog whenever upstream data or removal announcements change."],
    ],
    footer: "maieat is an unofficial maimai DX player tool, not affiliated with SEGA or regional operators. Catalog data comes from DXRating, SaltMeta, LXNS and SEGA notices.",
    footerSourceTitle: "Data sources",
    skip: "Skip to results",
    navLabel: "Main navigation",
    homeLabel: "Catalog",
    lookupLabel: "Song lookup",
    languageLabel: "Language",
    ui: {
      searchLabel: "Search title, artist or alias",
      searchButton: "Search",
      searchPlaceholder: "e.g. 乐意效劳, 社畜歌, はいよろこんで, Bad Ass",
      searchHint: "Chinese, English and Japanese titles, artists and community aliases are all searchable. Separate multiple terms with spaces.",
      region: "Server",
      regionAll: "All servers",
      status: "Status",
      statusAll: "All statuses",
      statusPlayable: "Playable",
      statusRemoved: "Removed",
      statusHistory: "History only",
      clear: "Clear",
      loading: "Loading the worldwide catalog…",
      loadError: "The catalog could not be loaded. Refresh the page and try again.",
      empty: "No matching songs. Try a shorter title, artist or alias.",
      resultCount: "{count} songs",
      totalCount: "{count} songs",
      loadMore: "Load more",
      aliases: "Aliases",
      moreAliases: "More aliases",
      charts: "Charts & removal records",
      regions: { cn: "Mainland China", jp: "Japan", intl: "International", us: "United States" },
      chartStatus: { active: "Playable", removed: "Removed", upcoming: "Upcoming", disabled: "Disabled", archived: "Archived" },
      table: { server: "Server", type: "Type", difficulty: "Difficulty", level: "Level", constant: "Constant", version: "Version", status: "Status" },
      removedOn: "Removed {date}",
      removalUnknown: "Removal date not recorded",
      notListed: "Not listed",
      upcoming: "Upcoming",
      historyOnly: "History only",
      source: "Source",
      languageNames: { zh: "Chinese", ja: "Japanese", en: "English" },
      noTitle: "Untitled",
    },
  },
  ja: {
    path: songLookupPaths.ja,
    hreflang: "ja",
    ogLocale: "ja_JP",
    label: "日本語",
    shortLabel: "日本語",
    title: "maimai DX 全サーバー楽曲検索｜削除日・コミュニティ別名",
    description: "maimai DX の中国版・日本版・海外版・米国版の楽曲を横断検索。中国語・英語・日本語の曲名とコミュニティ別名に対応し、譜面・定数・削除日を確認できます。",
    keywords: "maimai DX 楽曲検索,maimai 曲検索,maimai 削除曲,maimai 別名,舞萌查曲,全服查曲,maimai DX song lookup",
    eyebrow: "maimai DX · 中国版 / 日本版 / 海外版 / 米国版",
    h1: "maimai DX 楽曲検索",
    lead: "中国版・日本版・海外版・米国版のすべての maimai DX 楽曲を検索できます。中国語・英語・日本語の曲名や「社畜歌」「抜大蒜」のようなコミュニティ別名で探し、譜面・定数・削除日をまとめて確認できます。",
    updated: "データ整理 {date} · {count} 曲",
    searchHeading: "全サーバーの楽曲を検索",
    features: [
      ["4サーバーを1画面で", "中国版・日本版・海外版・米国版を分けて表示。配信状況、削除済み、未配信がひと目で分かります。"],
      ["別名でも検索", "コミュニティでの呼び名、ローマ字、原題も検索対象。公式訳を知らなくても見つかります。"],
      ["削除日は出典つき", "日本版の削除日は SEGA のお知らせに基づきます。中国版で日付がない場合は「記録なし」と表示し、推測しません。"],
    ],
    latestTitle: "最近削除された楽曲",
    latestNote: "SEGA のお知らせに削除日が明記されている楽曲です。選ぶと全サーバーの状態を確認できます。",
    removedArchiveHref: "/ja/removed-songs/",
    removedArchiveLabel: "削除曲一覧（日本版公式お知らせ・中国版削除記録）をすべて見る →",
    aliasTitle: "別名で試す",
    aliasNote: "プレイヤー間の呼び名で、公式曲名ではありません。",
    faqTitle: "よくある質問",
    faqs: [
      ["中国版のデータがない曲があるのはなぜ？", "中国版は LXNS のスナップショットで、配信中の曲と履歴が残っている曲だけを収録しています。掲載がないからといって未配信とは限りません。"],
      ["削除日が「記録なし」なのはなぜ？", "中国版のスナップショットには譜面状態だけがあり、譜面ごとの削除日はありません。日本版の日付は SEGA のお知らせによるものです。不明な値は推測しません。"],
      ["同じタイトルのカードが複数あるのはなぜ？", "宴会场や地域版でタイトルが同じ曲があります。譜面と曲 ID が異なるため、まとめずに別々に表示しています。"],
      ["データはどのくらい更新される？", "このページは静的スナップショットを読み込みます。生成日はページ上部に表示されます。上流データが更新されたら再生成が必要です。"],
    ],
    footer: "maieat は非公式の maimai DX プレイヤーツールです。SEGA および各国の運営とは関係ありません。データは DXRating、SaltMeta、LXNS、SEGA のお知らせに基づきます。",
    footerSourceTitle: "データ出典",
    skip: "検索結果へ",
    navLabel: "メインナビゲーション",
    homeLabel: "曲庫",
    lookupLabel: "楽曲検索",
    languageLabel: "言語",
    ui: {
      searchLabel: "曲名・アーティスト・別名で検索",
      searchButton: "検索",
      searchPlaceholder: "例：乐意效劳、社畜歌、はいよろこんで、Bad Ass",
      searchHint: "中国語・英語・日本語の曲名、アーティスト、コミュニティ別名に対応。複数の語はスペースで区切ります。",
      region: "サーバー",
      regionAll: "すべてのサーバー",
      status: "状態",
      statusAll: "すべての状態",
      statusPlayable: "プレイ可能",
      statusRemoved: "削除済み",
      statusHistory: "履歴のみ",
      clear: "クリア",
      loading: "世界の楽曲データを読み込み中…",
      loadError: "楽曲データを読み込めませんでした。ページを再読み込みしてください。",
      empty: "一致する楽曲がありません。短い曲名・アーティスト名・別名で試してください。",
      resultCount: "{count} 曲",
      totalCount: "{count} 曲",
      loadMore: "もっと見る",
      aliases: "別名",
      moreAliases: "別名をすべて見る",
      charts: "譜面と削除記録",
      regions: { cn: "中国版", jp: "日本版", intl: "海外版", us: "米国版" },
      chartStatus: { active: "プレイ可能", removed: "削除済み", upcoming: "配信予定", disabled: "停止", archived: "履歴" },
      table: { server: "サーバー", type: "種類", difficulty: "難易度", level: "レベル", constant: "定数", version: "バージョン", status: "状態" },
      removedOn: "{date} 削除",
      removalUnknown: "削除日の記録なし",
      notListed: "未収録",
      upcoming: "配信予定",
      historyOnly: "履歴のみ",
      source: "出典",
      languageNames: { zh: "中国語", ja: "日本語", en: "英語" },
      noTitle: "無題",
    },
  },
};

const formatters = {
  zh: new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }),
  ja: new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeZone: "UTC" }),
};

function format(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
}

function dateLabel(value, locale) {
  return formatters[locale].format(new Date(`${value}T00:00:00Z`));
}

function normalize(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

function displayTitle(song, locale) {
  const key = locale === "zh" ? "zh" : locale === "ja" ? "ja" : "en";
  return song.names?.[key] || song.title || LOCALES[locale].ui.noTitle;
}

function removalDates(song, region) {
  return [...new Set((song.regions?.[region]?.removals || []).map(([date]) => date).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

const removedSongs = catalog.songs
  .filter((song) => removalDates(song, "jp").length > 0)
  .sort((a, b) => {
    const left = removalDates(a, "jp").at(-1) || "";
    const right = removalDates(b, "jp").at(-1) || "";
    return right.localeCompare(left);
  });

function aliasExamples() {
  const result = [];
  for (const expected of ALIAS_EXAMPLES) {
    const key = normalize(expected);
    const song = catalog.songs.find((item) => (item.aliases || []).some((alias) => normalize(alias) === key));
    const alias = song?.aliases.find((item) => normalize(item) === key);
    if (song && alias && !result.some((entry) => entry.alias === alias)) result.push({ alias, song });
  }
  return result;
}

const aliases = aliasExamples();

function sourceLinks(locale) {
  const labels = locale === "zh"
    ? ["DXRating 曲库", "SaltMeta 谱面", "落雪咖啡屋", "SEGA 公告"]
    : locale === "ja"
      ? ["DXRating 楽曲データ", "SaltMeta 譜面", "LXNS", "SEGA お知らせ"]
      : ["DXRating", "SaltMeta", "LXNS", "SEGA notices"];
  const hrefs = [
    "https://dxrating.net/",
    "https://github.com/realtvop/SaltMeta",
    "https://maimai.lxns.net/songs",
    "https://info-maimai.sega.jp/",
  ];
  return labels.map((label, index) => `<a href="${hrefs[index]}" rel="noopener noreferrer">${escapeHtml(label)}</a>`).join("");
}

function languageSwitch(locale) {
  return Object.entries(LOCALES)
    .map(([key, item]) => `<a href="${item.path}" hreflang="${item.hreflang}" lang="${item.hreflang}"${key === locale ? ' aria-current="true"' : ""}>${escapeHtml(item.shortLabel)}</a>`)
    .join("");
}

function headExtras(home, locale) {
  const meta = LOCALES[locale];
  const address = new URL(meta.path, home).href;
  const alternate = [
    ...Object.values(LOCALES)
      .map((item) => `<link rel="alternate" hreflang="${item.hreflang}" href="${escapeHtml(new URL(item.path, home).href)}">`),
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(new URL(LOCALES.zh.path, home).href)}">`,
  ].join("\n  ");
  const ogAlternate = Object.entries(LOCALES)
    .filter(([key]) => key !== locale)
    .map(([, item]) => `<meta property="og:locale:alternate" content="${item.ogLocale}">`)
    .join("\n  ");
  const social = socialTags(address, meta.title, meta.description, "website", meta.ogLocale)
    .map(({ property, name, content }) => `<meta ${property ? `property="${property}"` : `name="${name}"`} content="${escapeHtml(content)}">`)
    .join("\n  ");
  const json = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: meta.title,
      url: address,
      applicationCategory: "GameApplication",
      operatingSystem: "Web",
      inLanguage: meta.hreflang,
      description: meta.description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: meta.h1,
      description: meta.description,
      url: address,
      inLanguage: meta.hreflang,
      dateModified: checkedOn,
      creator: { "@type": "Organization", name: "maieat", url: home },
      isBasedOn: [
        "https://dxrating.net/",
        "https://github.com/realtvop/SaltMeta",
        "https://maimai.lxns.net/songs",
        "https://info-maimai.sega.jp/",
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: meta.faqs.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "maieat", item: home },
        { "@type": "ListItem", position: 2, name: meta.h1, item: address },
      ],
    },
  ];
  return `  ${alternate}
  <meta name="keywords" content="${escapeHtml(meta.keywords)}">
  <meta name="robots" content="index,follow">
  ${ogAlternate}
  ${social}
  <script type="application/ld+json">${json(structured)}</script>`;
}

function renderPage(home, locale) {
  const meta = LOCALES[locale];
  const ui = meta.ui;
  const latest = removedSongs.slice(0, 15);
  const address = new URL(meta.path, home).href;
  const regionOptions = [`<option value="all">${escapeHtml(ui.regionAll)}</option>`]
    .concat(REGION_ORDER.map((region) => `<option value="${region}">${escapeHtml(ui.regions[region])}</option>`))
    .join("");
  const statusOptions = [
    ["all", ui.statusAll],
    ["playable", ui.statusPlayable],
    ["removed", ui.statusRemoved],
    ["history", ui.statusHistory],
  ].map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`).join("");
  const latestItems = latest.map((song) => {
    const date = removalDates(song, "jp").at(-1);
    const title = displayTitle(song, locale);
    return `<li><a href="?q=${encodeURIComponent(title)}" rel="nofollow"><span>${escapeHtml(title)}</span><time datetime="${date}">${escapeHtml(dateLabel(date, locale))}</time></a></li>`;
  }).join("");
  const aliasItems = aliases.map(({ alias }) => `<a href="?q=${encodeURIComponent(alias)}" rel="nofollow">${escapeHtml(alias)}</a>`).join("");
  const featureCards = meta.features.map(([title, body]) => `<article class="feature-card"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(body)}</p></article>`).join("");
  const faqItems = meta.faqs.map(([question, answer]) => `<details><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join("");
  const config = {
    locale,
    catalog: "/catalog/global.json",
    strings: ui,
    curated: curatedSongs,
    lookupPath: meta.path,
    sources: {
      cn: "https://maimai.lxns.net/songs",
      jp: "https://maimai.sega.jp/song/",
      dx: "https://dxrating.net/",
      salt: "https://github.com/realtvop/SaltMeta",
    },
    evidence: locale === "zh" ? "出处" : locale === "ja" ? "出典" : "Source",
    unconfirmed: locale === "zh" ? "来源冲突，未确认" : locale === "ja" ? "情報源が一致せず未確認" : "Sources disagree",
    archive: locale === "zh" ? "历史收录" : locale === "ja" ? "収録履歴" : "Archived",
    details: locale === "zh" ? "查看单曲页" : locale === "ja" ? "楽曲の詳細" : "Song details",
  };
  const homePath = locale === "zh" ? "/" : "/" + locale + "/";

  return `<!doctype html>
<html lang="${meta.hreflang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#16443b">
  <meta name="description" content="${escapeHtml(meta.description)}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="canonical" href="${escapeHtml(address)}">
  ${pvuvSnippet}
  <link rel="icon" href="/icon.png" type="image/png">
  <link rel="stylesheet" href="/song-check/style.css">
${headExtras(home, locale)}
  <title>${escapeHtml(meta.title)}</title>
  <script>window.__SONG_CHECK__ = ${JSON.stringify(config).replace(/</g, "\\u003c")};</script>
  <script src="/song-check/app.js" defer></script>
</head>
<body>
  <a class="skip" href="#song-results">${escapeHtml(meta.skip)}</a>
  <header class="site-header">
    <div class="shell header-inner">
      <a class="wordmark" href="${homePath}"><img src="/icon.png" width="30" height="30" alt="maieat"> maieat</a>
      <nav class="header-nav" aria-label="${escapeHtml(meta.navLabel)}">
        <a href="${homePath}">${escapeHtml(meta.homeLabel)}</a>
        <a href="${meta.path}" aria-current="page">${escapeHtml(meta.lookupLabel)}</a>
        <span class="lang-switch" aria-label="${escapeHtml(meta.languageLabel)}">${languageSwitch(locale)}</span>
      </nav>
    </div>
  </header>
  <main id="main">
    <section class="hero shell hero-with-mascot">
      <div class="hero-main">
        <p class="eyebrow">${escapeHtml(meta.eyebrow)}</p>
        <h1>${escapeHtml(meta.h1)}</h1>
        <p class="lead">${escapeHtml(meta.lead)}</p>
        <p class="data-note">${escapeHtml(format(meta.updated, { date: dateLabel(checkedOn, locale), count: songCount }))}</p>
      </div>
      <img class="lookup-hero-mascot" src="/mascot/search.webp" width="128" height="128" decoding="async" alt="" aria-hidden="true">
    </section>
    <section class="search-section shell" aria-labelledby="search-heading">
      <h2 class="sr-only" id="search-heading">${escapeHtml(meta.searchHeading)}</h2>
      <form class="search-form" id="song-search-form" role="search">
        <label for="song-query">${escapeHtml(ui.searchLabel)}</label>
        <div class="search-row">
          <input id="song-query" name="q" type="search" placeholder="${escapeHtml(ui.searchPlaceholder)}" autocomplete="off" spellcheck="false">
          <button class="primary" type="submit">${escapeHtml(ui.searchButton)}</button>
        </div>
        <p class="search-hint">${escapeHtml(ui.searchHint)}</p>
        <div class="filter-row">
          <label><span>${escapeHtml(ui.region)}</span><select id="song-region">${regionOptions}</select></label>
          <label><span>${escapeHtml(ui.status)}</span><select id="song-status">${statusOptions}</select></label>
          <button class="ghost" id="song-clear" type="button">${escapeHtml(ui.clear)}</button>
        </div>
      </form>
      <div class="results-head">
        <p id="song-result-count" role="status" aria-live="polite">${escapeHtml(ui.loading)}</p>
      </div>
      <div class="song-grid" id="song-results"></div>
      <p class="empty" id="song-empty" hidden></p>
      <div class="more-row"><button class="more" id="song-more" type="button" hidden>${escapeHtml(ui.loadMore)}</button></div>
      <noscript><p class="noscript">${escapeHtml(meta.description)}</p></noscript>
    </section>
    <section class="feature-grid shell" aria-label="${escapeHtml(meta.searchHeading)}">${featureCards}</section>
    <section class="info-section shell" aria-labelledby="latest-heading">
      <h2 id="latest-heading">${escapeHtml(meta.latestTitle)}</h2>
      <p class="section-note">${escapeHtml(meta.latestNote)}</p>
      <ol class="removed-list">${latestItems}</ol>
      <p class="section-note"><a href="${escapeHtml(meta.removedArchiveHref)}">${escapeHtml(meta.removedArchiveLabel)}</a></p>
    </section>
    <section class="info-section shell" aria-labelledby="alias-heading">
      <h2 id="alias-heading">${escapeHtml(meta.aliasTitle)}</h2>
      <p class="section-note">${escapeHtml(meta.aliasNote)}</p>
      <div class="alias-cloud">${aliasItems}</div>
    </section>
    <section class="info-section shell" aria-labelledby="faq-heading">
      <h2 id="faq-heading">${escapeHtml(meta.faqTitle)}</h2>
      <div class="faq-list">${faqItems}</div>
    </section>
  </main>
  <footer class="site-footer">
    <div class="shell">
      <p>${escapeHtml(meta.footer)}</p>
      <p class="source-links"><strong>${escapeHtml(meta.footerSourceTitle)}</strong> ${sourceLinks(locale)}</p>
    </div>
  </footer>
</body>
</html>
`;
}

export function songLookupPages(home) {
  return new Map(Object.keys(LOCALES).map((locale) => [LOCALES[locale].path, renderPage(home, locale)]));
}
