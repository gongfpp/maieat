import { readFileSync } from "node:fs";
import { escapeHtml, socialTags } from "./page-meta.mjs";
import { pvuvSnippet } from "./pvuv.mjs";

const catalog = JSON.parse(readFileSync(new URL("../public/catalog/global.json", import.meta.url), "utf8"));
const checkedOn = catalog.checkedOn;
const totalSongs = catalog.songs.filter((song) => typeof song.title === "string"
  && song.title.replace(/[\s\u3000]/g, "").length > 0).length;

export const removedSongsPaths = {
  zh: "/removed-songs/",
  en: "/en/removed-songs/",
  ja: "/ja/removed-songs/",
};

const REGION_ORDER = ["cn", "jp", "intl", "us"];

function removalEntries(song, region) {
  return (song.regions?.[region]?.removals || []).filter(([date]) => Boolean(date));
}

function latestRemoval(song, region) {
  const entries = removalEntries(song, region).sort((a, b) => a[0].localeCompare(b[0]));
  return entries.at(-1) || null;
}

function regionState(song, region) {
  const rec = song.regions?.[region];
  if (!rec) return "not_listed";
  const charts = rec.charts || [];
  if (charts.some((c) => c[4] === "active")) return "playable";
  if (charts.some((c) => c[4] === "upcoming")) return "upcoming";
  if (charts.some((c) => c[4] === "removed") || (rec.removals && rec.removals.length > 0)) return "removed";
  if (charts.some((c) => c[4] === "archived" || c[4] === "disabled")) return "archived";
  return "not_listed";
}

function songVersion(song, region) {
  const charts = song.regions?.[region]?.charts || [];
  const versions = [...new Set(charts.map((c) => c[3]).filter(Boolean))];
  if (versions.length > 0) return versions[0];
  const hist = song.history || [];
  const histVersions = [...new Set(hist.map((c) => c[3]).filter(Boolean))];
  return histVersions[0] || "—";
}

const jpDatedRemovals = catalog.songs
  .filter((song) => latestRemoval(song, "jp") !== null)
  .sort((a, b) => {
    const da = latestRemoval(a, "jp")[0];
    const db = latestRemoval(b, "jp")[0];
    return db.localeCompare(da) || String(a.title).localeCompare(String(b.title));
  });

const cnRemovedSongs = catalog.songs
  .filter((song) => regionState(song, "cn") === "removed")
  .sort((a, b) => String(a.title).localeCompare(String(b.title)));

const historyOnlyCount = catalog.songs.filter((song) => {
  const hasAnyActive = REGION_ORDER.some((r) => regionState(song, r) === "playable");
  return !hasAnyActive && (song.history || []).length > 0;
}).length;

const formatters = {
  zh: new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }),
  ja: new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeZone: "UTC" }),
};

function fmtDate(iso, locale) {
  return formatters[locale].format(new Date(`${iso}T00:00:00Z`));
}

function displayTitle(song, locale) {
  const key = locale === "zh" ? "zh" : locale === "ja" ? "ja" : "en";
  return song.names?.[key] || song.title || "";
}

const LOCALES = {
  zh: {
    code: "zh",
    path: removedSongsPaths.zh,
    home: "/",
    lookupPath: "/song-check/",
    guidesPath: "/guides/13-plus/",
    htmlLang: "zh-CN",
    ogLocale: "zh_CN",
    nav: "站点导航",
    siblingLabel: "全服查曲",
    title: "舞萌 DX 下架曲目列表（日服公告与国服下架记录）",
    metaTitle: "舞萌 DX 下架曲目列表（国服 / 日服 / 国际服）| maieat",
    description: "汇总舞萌 DX 日服 SEGA 公告带明确日期的下架曲目与国服已下架曲目，附国服、日服、国际服与美服四服当前可玩状态对照表。",
    answerFirst: `截至 ${checkedOn} 的全服曲库快照（共 ${totalSongs} 首曲目），本页整理了 ${jpDatedRemovals.length} 首带有 SEGA 官方公告日期的日服下架曲目，以及 ${cnRemovedSongs.length} 首在落雪咖啡屋国服曲库中标记为已下架的曲目（另有 ${historyOnlyCount} 首仅保留历史收录记录的归档曲目）。每首曲目均同步标注国服、日服、国际服与美服的当前状态，方便玩家快速确认某首歌是“全服下架”还是“仅单一区服下架”。`,
    openLookup: "打开全服查曲搜索全部曲目",
    openGuides: "浏览 13+ 吃分推荐歌单",
    jpSectionTitle: `日服 SEGA 公告下架曲目（${jpDatedRemovals.length} 首）`,
    jpSectionLead: "以下曲目均附有 SEGA 官方公告链接与明确下架日期。点击曲名可在全服查曲中查看完整谱面定数、别名与历史记录。",
    cnSectionTitle: `国服已下架曲目列表（${cnRemovedSongs.length} 首）`,
    cnSectionLead: "以下曲目在国服曲库快照中所有谱面均为已下架状态。由于国服上游接口未记录逐曲下架日期，此处严格标注状态而不猜测日期；部分曲目在日服、国际服或美服仍可正常游玩。",
    cols: { song: "曲名", artist: "曲师", date: "日服下架日期", notice: "官方公告", version: "国服版本", cn: "国服", jp: "日服", intl: "国际服", us: "美服" },
    noticeLink: "SEGA 公告",
    states: { playable: "可游玩", removed: "已下架", upcoming: "待配信", archived: "历史归档", not_listed: "未收录" },
    whyTitle: "为什么不同区服的下架曲目不一样？",
    whyParagraphs: [
      "舞萌 DX 的曲目授权按地区与运营主体分别签署，因此版权到期时间在日服（SEGA 日本街机）、国际服（亚洲及大洋洲地区）、美服（北美地区）以及中国大陆国服（华立代理）之间并不完全同步。最常见的情况是：某首动漫联动或流行授权曲在日服到期删除后，国服因版本进度滞后或授权周期不同，仍可继续游玩数月甚至更久；反过来，也有部分曲目在国服因审批或本地版权原因提前下架，但在日服与国际服依然保持在架。",
      "此外，谱面状态本身也分为“明确下架（removed）”与“仅历史归档（archived）”两类。当一首曲目在某区服的当前活跃目录中消失，如果 SEGA 官网发布了明确的下架公告，maieat 会记录精确日期并附上公告链接；如果是国服落雪快照只返回谱面停用或下架标记，页面会如实展示状态，避免用推测日期误导玩家。",
      "如果你在机厅里找不到某首印象中的歌，建议先在本页对照曲名，再点击进入全服查曲页面，用中文社区别名（如「社畜歌」「拔大蒜」）、英文罗马音或日文原名交叉检索，确认它是已经下架、仅在海外服配信，还是属于宴会场（UTAGE）特殊谱面。",
    ],
    faqTitle: "常见问题",
    faqs: [
      ["曲目下架后，我之前打过的成绩和 DX Rating 还会保留吗？", "日服与国际服在曲目正式删除后，相关曲目的成绩与对应 Rating 会按官方公告规则处理，通常不再计入新版本 B50；国服在落雪或水鱼等第三方查分器中，已上传的历史成绩通常仍可查阅，但在机台端无法继续选曲。"],
      ["为什么国服下架曲目没有显示具体下架日期？", "国服上游数据快照（落雪咖啡屋）仅提供谱面当前是否可玩的状态标记，并不包含逐曲的正式下架日期。maieat 坚持只展示可溯源的数据，不会根据版本发布日猜测下架日期。"],
      ["这里的日服下架日期来自哪里？", "所有带日期的日服下架条目均来自 SEGA 官方舞萌 DX 资讯站（info-maimai.sega.jp）发布的删除公告，每一行表格右侧均提供原始公告链接可供核验。"],
      ["列表没有找到我想查的歌怎么办？", "本页仅列出已明确标记下架的核心汇总表。你可以在全服查曲页面搜索全部 1,800+ 首曲目，支持中文别名、英文、日文原名与曲师筛选，也能单独筛选“仅历史”曲目。"],
    ],
    sourceNote: `数据快照整理于 ${checkedOn}，汇总自 <a href="https://dxrating.net/" rel="noopener noreferrer">DXRating</a>、<a href="https://github.com/realtvop/SaltMeta" rel="noopener noreferrer">SaltMeta</a>、<a href="https://maimai.lxns.net/songs" rel="noopener noreferrer">落雪咖啡屋</a> 与 <a href="https://info-maimai.sega.jp/" rel="noopener noreferrer">SEGA 官方公告</a>。`,
  },
  en: {
    code: "en",
    path: removedSongsPaths.en,
    home: "/en/",
    lookupPath: "/en/song-check/",
    guidesPath: "/en/guides/13-plus/",
    htmlLang: "en",
    ogLocale: "en_US",
    nav: "Site navigation",
    siblingLabel: "All-region song lookup",
    title: "maimai DX Removed Songs List (JP, CN, Intl & US)",
    metaTitle: "maimai DX Removed Songs List (JP, CN, Intl) | maieat",
    description: "maimai DX removed songs archive with SEGA Japan removal dates, Mainland China removals, and cross-region status across JP, CN, Intl & US.",
    answerFirst: `As of the ${checkedOn} worldwide catalog snapshot (${totalSongs} songs indexed), this archive tracks ${jpDatedRemovals.length} Japan maimai DX songs with explicit SEGA removal notices and dates, plus ${cnRemovedSongs.length} songs marked as removed in the Mainland China catalog snapshot (${historyOnlyCount} additional legacy songs remain in history-only archive status). Every row compares Mainland China, Japan, International, and United States availability side by side so players can immediately verify whether a track is gone worldwide or still playable on another server.`,
    openLookup: "Search all 1,800+ songs in Song Lookup",
    openGuides: "Browse 13+ score-farming picks",
    jpSectionTitle: `Japan SEGA-dated removed songs (${jpDatedRemovals.length})`,
    jpSectionLead: "Each entry below has an explicit removal date published on the official SEGA maimai DX news portal. Click any title to inspect its full chart constants, community aliases, and regional history.",
    cnSectionTitle: `Mainland China removed songs (${cnRemovedSongs.length})`,
    cnSectionLead: "Every song below has all charts marked as removed in the Mainland China LXNS catalog snapshot. Because upstream Mainland China snapshots do not publish per-song removal dates, dates are intentionally omitted rather than guessed. Many of these songs remain playable on Japan, International, or United States cabinets.",
    cols: { song: "Song", artist: "Artist", date: "JP removal date", notice: "Official notice", version: "CN version", cn: "CN", jp: "JP", intl: "Intl", us: "US" },
    noticeLink: "SEGA notice",
    states: { playable: "Playable", removed: "Removed", upcoming: "Upcoming", archived: "Archived", not_listed: "Not listed" },
    whyTitle: "Why do removed songs differ across maimai DX servers?",
    whyParagraphs: [
      "Music licensing in maimai DX is negotiated per territory and regional operator. As a result, license expirations rarely happen on the same date across Japan (SEGA domestic cabinets), International (Asia-Pacific), the United States, and Mainland China (Wahlap). A licensed anime opening or pop track frequently expires in Japan first while remaining playable in Mainland China for months due to staggered version rollouts or separate licensing windows. Conversely, a song can be pulled early on Mainland China cabinets while staying active on Japanese and International servers.",
      "It is also important to distinguish confirmed removals from archived legacy entries. When SEGA Japan publishes an official removal announcement, maieat records the exact removal date and links directly to the notice. When an upstream regional snapshot only flags charts as removed or archived without a public date, maieat preserves that exact status instead of fabricating a removal date from version release calendars.",
      "If you cannot find a song at your local arcade, check both tables on this page first and then open the All-Region Song Lookup. You can search by Japanese original title, romanized English title, artist name, or popular Chinese community nicknames to confirm whether the track was removed, stays exclusive to another server, or belongs to the UTAGE category.",
    ],
    faqTitle: "Frequently asked questions",
    faqs: [
      ["What happens to my scores and DX Rating when a song is removed?", "When a song is removed on Japan or International cabinets, it can no longer be selected in-game and stops counting toward active version rating calculations according to SEGA's update notice. Third-party score trackers such as LXNS or Diving Fish may still display previously uploaded historical records for reference."],
      ["Why don't Mainland China removed songs show an exact removal date?", "The Mainland China upstream snapshot (LXNS) tracks current chart availability status but does not store per-song removal dates. maieat only displays verifiable dates backed by official notices and never guesses missing dates."],
      ["Where do the Japan removal dates come from?", "Every dated Japan removal entry is sourced directly from official removal announcements on SEGA's maimai DX information portal (info-maimai.sega.jp), with a direct link to the notice in the table."],
      ["What if the song I am looking for is not in these tables?", "This page highlights songs explicitly flagged as removed. Use the All-Region Song Lookup to search all 1,800+ songs across Mainland China, Japan, International, and United States servers, including archived history-only tracks and community aliases."],
    ],
    sourceNote: `Catalog snapshot compiled on ${checkedOn} from <a href="https://dxrating.net/" rel="noopener noreferrer">DXRating</a>, <a href="https://github.com/realtvop/SaltMeta" rel="noopener noreferrer">SaltMeta</a>, <a href="https://maimai.lxns.net/songs" rel="noopener noreferrer">LXNS</a>, and <a href="https://info-maimai.sega.jp/" rel="noopener noreferrer">SEGA official notices</a>.`,
  },
  ja: {
    code: "ja",
    path: removedSongsPaths.ja,
    home: "/ja/",
    lookupPath: "/ja/song-check/",
    guidesPath: "/ja/guides/13-plus/",
    htmlLang: "ja",
    ogLocale: "ja_JP",
    nav: "サイトナビゲーション",
    siblingLabel: "全サーバー楽曲検索",
    title: "maimai DX 削除曲一覧（日本版公式お知らせ・中国版削除記録）",
    metaTitle: "maimai DX 削除曲一覧（日本版・中国版・海外版）| maieat",
    description: "maimai DX 日本版の SEGA 公式お知らせに基づく削除曲・削除日と、中国版の削除済み楽曲を一覧化。日本版・中国版・海外版・米国版の配信状況を一目で比較できます。",
    answerFirst: `${checkedOn} 時点の全サーバー曲データ（全 ${totalSongs} 曲）に基づき、SEGA 公式お知らせで削除日が明記された日本版削除曲 ${jpDatedRemovals.length} 曲と、中国版（LXNS）スナップショットで削除済みとなっている ${cnRemovedSongs.length} 曲を一覧にまとめました（このほか履歴のみ残るアーカイブ曲が ${historyOnlyCount} 曲あります）。各行で中国版・日本版・海外版・米国版の最新状況を並べて確認できるため、全地域で遊べないのか、特定サーバーのみ削除なのかをすぐ判断できます。`,
    openLookup: "全サーバー楽曲検索で1,800曲以上を調べる",
    openGuides: "13+ 稼ぎ譜面おすすめを見る",
    jpSectionTitle: `日本版 SEGA 公式お知らせ削除曲（${jpDatedRemovals.length} 曲）`,
    jpSectionLead: "SEGA 公式サイトのお知らせに削除日が記載されている楽曲です。曲名をクリックすると、全サーバー楽曲検索で譜面定数・別名・配信履歴を確認できます。",
    cnSectionTitle: `中国版で削除済みの楽曲（${cnRemovedSongs.length} 曲）`,
    cnSectionLead: "中国版データスナップショット上で全譜面が削除済みとなっている楽曲です。中国版の上流データには曲ごとの削除日が含まれないため、日付は推測せず状態のみを正確に記載しています。日本版や海外版では現在もプレイ可能な曲が多く含まれます。",
    cols: { song: "曲名", artist: "アーティスト", date: "日本版削除日", notice: "公式お知らせ", version: "中国版バージョン", cn: "中国版", jp: "日本版", intl: "海外版", us: "米国版" },
    noticeLink: "SEGA お知らせ",
    states: { playable: "プレイ可能", removed: "削除済み", upcoming: "配信予定", archived: "履歴のみ", not_listed: "未収録" },
    whyTitle: "サーバーごとに削除曲が異なる理由は？",
    whyParagraphs: [
      "maimai DX の版権楽曲は地域や運営ごとにライセンス契約が結ばれているため、権利期限のタイミングは日本版・海外版（アジア・オセアニア）・米国版・中国版で一致しないことがよくあります。アニメやポップスの版権曲が日本版で先に削除されても、バージョン進行や契約期間の違いにより中国版や海外版ではしばらく遊べるケースがある一方、中国版のみで先に削除・非公開となる楽曲も存在します。",
      "また、maieat では「公式に削除日が告知された曲」と「スナップショット上で削除・履歴扱いになっている曲」を明確に区別しています。SEGA の公式お知らせが存在する日本版削除曲には正確な日付と原文リンクを掲載し、中国版など日付記録がない項目については推測で補完せず、確認できる状態のみをそのまま表示しています。",
      "ゲームセンターで目当ての曲が見つからない場合は、まずこの一覧で削除状況を確認し、続けて全サーバー楽曲検索で原題・ローマ字・アーティスト名・中国語コミュニティ別名から横断検索してみてください。",
    ],
    faqTitle: "よくある質問",
    faqs: [
      ["楽曲が削除されると、過去のスコアやレーティングはどうなりますか？", "削除実施後は筐体で選曲できなくなり、公式のお知らせ方針に従って現行バージョンのレーティング対象外となります。外部のスコア管理サイトでは過去記録が履歴として閲覧できる場合があります。"],
      ["中国版の削除曲に削除日が表示されていないのはなぜですか？", "中国版の参照元データ（LXNS）には譜面の現在状態のみが記録されており、曲ごとの正確な削除日は保持されていません。maieat では確認できない日付を推測して記載しない方針をとっています。"],
      ["日本版の削除日はどこから取得していますか？", "日付付きの日本版削除曲はすべて SEGA の maimai DX 公式インフォメーション（info-maimai.sega.jp）の削除お知らせを出典としており、表内のリンクから原文を確認できます。"],
      ["探している曲がこの一覧に見つからない場合は？", "このページは削除済みフラグが明確な楽曲のまとめです。全サーバー楽曲検索では 1,800 曲以上を対象に、履歴のみの楽曲やコミュニティ別名も含めて検索できます。"],
    ],
    sourceNote: `${checkedOn} 時点のスナップショット。<a href="https://dxrating.net/" rel="noopener noreferrer">DXRating</a>、<a href="https://github.com/realtvop/SaltMeta" rel="noopener noreferrer">SaltMeta</a>、<a href="https://maimai.lxns.net/songs" rel="noopener noreferrer">LXNS</a>、<a href="https://info-maimai.sega.jp/" rel="noopener noreferrer">SEGA 公式お知らせ</a>より集計。`,
  },
};

function statusCell(song, region, locale) {
  const state = regionState(song, region);
  const label = LOCALES[locale].states[state];
  return `<span class="rm-badge rm-${state}">${escapeHtml(label)}</span>`;
}

function renderJpTable(locale) {
  const copy = LOCALES[locale];
  const rows = jpDatedRemovals.map((song) => {
    const title = displayTitle(song, locale);
    const [date, noticeUrl] = latestRemoval(song, "jp");
    const lookupHref = `${copy.lookupPath}?q=${encodeURIComponent(title)}`;
    const noticeCell = noticeUrl
      ? `<a href="${escapeHtml(noticeUrl)}" rel="noopener noreferrer">${escapeHtml(copy.noticeLink)}</a>`
      : "—";
    return `<tr>
      <td><a href="${escapeHtml(lookupHref)}">${escapeHtml(title)}</a></td>
      <td>${escapeHtml(song.artist || "—")}</td>
      <td><time datetime="${escapeHtml(date)}">${escapeHtml(fmtDate(date, locale))}</time></td>
      <td>${noticeCell}</td>
      <td>${statusCell(song, "cn", locale)}</td>
      <td>${statusCell(song, "intl", locale)}</td>
      <td>${statusCell(song, "us", locale)}</td>
    </tr>`;
  }).join("");
  return `<div class="data-table-wrap"><table class="data-table">
    <thead><tr>
      <th>${escapeHtml(copy.cols.song)}</th>
      <th>${escapeHtml(copy.cols.artist)}</th>
      <th>${escapeHtml(copy.cols.date)}</th>
      <th>${escapeHtml(copy.cols.notice)}</th>
      <th>${escapeHtml(copy.cols.cn)}</th>
      <th>${escapeHtml(copy.cols.intl)}</th>
      <th>${escapeHtml(copy.cols.us)}</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function renderCnTable(locale) {
  const copy = LOCALES[locale];
  const rows = cnRemovedSongs.map((song) => {
    const title = displayTitle(song, locale);
    const lookupHref = `${copy.lookupPath}?q=${encodeURIComponent(title)}`;
    return `<tr>
      <td><a href="${escapeHtml(lookupHref)}">${escapeHtml(title)}</a></td>
      <td>${escapeHtml(song.artist || "—")}</td>
      <td>${escapeHtml(songVersion(song, "cn"))}</td>
      <td>${statusCell(song, "cn", locale)}</td>
      <td>${statusCell(song, "jp", locale)}</td>
      <td>${statusCell(song, "intl", locale)}</td>
      <td>${statusCell(song, "us", locale)}</td>
    </tr>`;
  }).join("");
  return `<div class="data-table-wrap"><table class="data-table">
    <thead><tr>
      <th>${escapeHtml(copy.cols.song)}</th>
      <th>${escapeHtml(copy.cols.artist)}</th>
      <th>${escapeHtml(copy.cols.version)}</th>
      <th>${escapeHtml(copy.cols.cn)}</th>
      <th>${escapeHtml(copy.cols.jp)}</th>
      <th>${escapeHtml(copy.cols.intl)}</th>
      <th>${escapeHtml(copy.cols.us)}</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function buildSchema(home, copy, address) {
  const root = new URL("/", home).href;
  const ogImage = new URL("/og-card.png", home).href;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Dataset",
        name: copy.title,
        description: copy.description,
        url: address,
        inLanguage: copy.htmlLang,
        dateModified: checkedOn,
        creator: { "@type": "Organization", name: "maieat", url: root },
        isBasedOn: [
          "https://info-maimai.sega.jp/",
          "https://maimai.lxns.net/songs",
          "https://dxrating.net/",
          "https://github.com/realtvop/SaltMeta",
        ],
      },
      {
        "@type": "Article",
        headline: copy.title,
        description: copy.description,
        inLanguage: copy.htmlLang,
        mainEntityOfPage: address,
        url: address,
        datePublished: "2026-12-14",
        dateModified: checkedOn,
        image: ogImage,
        author: { "@type": "Organization", name: "maieat", url: root },
        publisher: { "@type": "Organization", name: "maieat", url: root },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "maieat", item: root },
          { "@type": "ListItem", position: 2, name: copy.siblingLabel, item: new URL(copy.lookupPath, home).href },
          { "@type": "ListItem", position: 3, name: copy.title, item: address },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: copy.faqs.map(([question, answer]) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ],
  }).replace(/</g, "\\u003c");
}

function renderRemovedPage(home, locale) {
  const copy = LOCALES[locale];
  const address = new URL(copy.path, home).href;
  const alternates = Object.values(LOCALES)
    .map((item) => `  <link rel="alternate" hreflang="${item.htmlLang}" href="${escapeHtml(new URL(item.path, home).href)}">`)
    .join("\n");
  const xDefault = `  <link rel="alternate" hreflang="x-default" href="${escapeHtml(new URL(LOCALES.zh.path, home).href)}">`;
  const social = socialTags(address, copy.metaTitle, copy.description, "article", copy.ogLocale)
    .map(({ property, name, content }) =>
      `  <meta ${property ? `property="${property}"` : `name="${name}"`} content="${escapeHtml(content)}">`)
    .join("\n");
  const langSwitch = Object.values(LOCALES)
    .map((item) => `<a href="${escapeHtml(item.path)}" hreflang="${item.htmlLang}"${item.code === locale ? ' aria-current="page"' : ""}>${item.code === "zh" ? "中文" : item.code === "en" ? "EN" : "日本語"}</a>`)
    .join("");
  const faqHtml = copy.faqs
    .map(([q, a]) => `<dt>${escapeHtml(q)}</dt><dd>${escapeHtml(a)}</dd>`)
    .join("");

  return `<!doctype html>
<html lang="${copy.htmlLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#16443b">
  <meta name="description" content="${escapeHtml(copy.description)}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="canonical" href="${escapeHtml(address)}">
${alternates}
${xDefault}
  ${pvuvSnippet}
  <link rel="icon" href="/icon.png" type="image/png">
  <link rel="stylesheet" href="/guides/style.css">
${social}
  <script type="application/ld+json">${buildSchema(home, copy, address)}</script>
  <title>${escapeHtml(copy.metaTitle)}</title>
</head>
<body>
  <header class="site-header">
    <nav class="shell" aria-label="${escapeHtml(copy.nav)}">
      <a class="wordmark" href="${escapeHtml(copy.home)}"><img src="/icon.png" width="34" height="34" alt="maieat"> maieat</a>
      <a href="${escapeHtml(copy.lookupPath)}">${escapeHtml(copy.siblingLabel)}</a>
      <span class="language-switch">${langSwitch}</span>
    </nav>
  </header>
  <main class="shell">
    <article>
      <div class="guide-simple-hero">
        <div>
          <h1>${escapeHtml(copy.title)}</h1>
          <p class="lead">${escapeHtml(copy.answerFirst)}</p>
        </div>
        <img class="guide-hero-mascot" src="/mascot/search.webp" width="108" height="108" decoding="async" alt="" aria-hidden="true">
      </div>
      <div class="playlist-actions">
        <a class="action" href="${escapeHtml(copy.lookupPath)}">${escapeHtml(copy.openLookup)}</a>
        <a href="${escapeHtml(copy.guidesPath)}">${escapeHtml(copy.openGuides)}</a>
      </div>
      <h2>${escapeHtml(copy.jpSectionTitle)}</h2>
      <p class="lead">${escapeHtml(copy.jpSectionLead)}</p>
      ${renderJpTable(locale)}
      <h2>${escapeHtml(copy.cnSectionTitle)}</h2>
      <p class="lead">${escapeHtml(copy.cnSectionLead)}</p>
      ${renderCnTable(locale)}
      <h2>${escapeHtml(copy.whyTitle)}</h2>
      ${copy.whyParagraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("\n      ")}
      <h2>${escapeHtml(copy.faqTitle)}</h2>
      <dl class="faq">${faqHtml}</dl>
      <p class="source-note">${copy.sourceNote}</p>
    </article>
  </main>
</body>
</html>
`;
}

export function removedSongsPages(home) {
  return new Map(Object.keys(LOCALES).map((locale) => [LOCALES[locale].path, renderRemovedPage(home, locale)]));
}
