import { readFileSync } from "node:fs";
import { escapeHtml, socialTags } from "./page-meta.mjs";
import { pvuvSnippet } from "./pvuv.mjs";

const playlists = JSON.parse(readFileSync(new URL("../src/playlist-picks.json", import.meta.url), "utf8"));

const GUIDE_TAGS = {
  8: { group: "pattern", zh: "交互", en: "Trill", ja: "トリル" },
  10: { group: "pattern", zh: "一笔画", en: "Chain Slide", ja: "一筆書き" },
  17: { group: "pattern", zh: "跳拍", en: "Swing", ja: "ハネリズム" },
  1: { group: "pattern", zh: "错位", en: "Umiyuri", ja: "ウミユリ配置" },
  6: { group: "pattern", zh: "扫键", en: "Swipe", ja: "ながし" },
  3: { group: "pattern", zh: "转圈", en: "Spinning", ja: "回転" },
  7: { group: "pattern", zh: "散打", en: "Scatter", ja: "乱打" },
  18: { group: "pattern", zh: "纵连", en: "Jacks", ja: "縦連" },
  4: { group: "pattern", zh: "绝赞段", en: "Break Section", ja: "絶賛落とし" },
  19: { group: "pattern", zh: "爆发", en: "Burst", ja: "発狂" },
  20: { group: "pattern", zh: "拆弹", en: "Deciphering", ja: "認識難" },
  24: { group: "pattern", zh: "大位移", en: "Jump", ja: "大移動" },
  9: { group: "pattern", zh: "反手", en: "Cross-hand", ja: "出張" },
  23: { group: "pattern", zh: "定拍", en: "Steady Beat", ja: "定拍" },
  11: { group: "difficulty", zh: "水", en: "Overrated", ja: "逆詐称" },
  13: { group: "difficulty", zh: "诈称谱", en: "Underrated", ja: "詐称" },
  14: { group: "evaluation", zh: "星星谱", en: "Slide-heavy", ja: "スライド譜面" },
  15: { group: "evaluation", zh: "键盘谱", en: "Tap-heavy", ja: "タップ譜面" },
  16: { group: "evaluation", zh: "底力谱", en: "Foundation", ja: "地力譜面" },
  21: { group: "evaluation", zh: "体力谱", en: "Stamina", ja: "体力譜面" },
  22: { group: "evaluation", zh: "高物量", en: "Dense", ja: "物量譜面" },
};

const sites = {
  zh: {
    home: "/", chart: "/guides/13-plus/", importPath: "/guides/lxns-import/",
    htmlLang: "zh-CN", ogLocale: "zh_CN", label: "中文",
    nav: "站点导航", wordmark: "maieat",
    chartTitle: "舞萌 DX 13+ 吃分谱面推荐",
    chartDescription: "20 首国服舞萌 DX 13+ 选谱推荐。对照曲绘、谱面类型、定数和打法，挑适合自己的谱面加入吃分清单。",
    openLevel: "打开国服 13+ 曲库",
    methodsTitle: "这几张怎么选出来的",
    pickMethod: "先核对落雪曲库的国服在架 13+ 紫谱，再参考社区手元和水鱼公开统计。保留四张不同打法的原推荐，其余优先挑有较多成绩记录、拟合难度不高于当前国服定数的谱面。样本数反映水鱼记录量，试打成绩还要看个人打法。",
    analysisLabel: "B 站 · 国服 13.7／13.8／13.9 全谱面简析",
    playlistSection: "按配置看歌单",
    openPlaylist: "在曲库打开整份歌单",
    trainingTitle: "怎么练",
    selectionTitle: "选谱依据",
    picksHeading: (count) => `${count} 首国服谱面`,
    reference: "查看谱面资料",
    playReference: "看打法参考",
    communityReference: (index) => `社区练习参考 ${index}`,
    statsReference: "水鱼公开谱面统计",
    noteCount: (count) => "物量 " + count,
    howTitle: "怎么选适合自己的谱面",
    how: [
      "先按自己擅长的打法挑两三张。显示等级同为 13+，具体定数、节奏和体力要求各有差别。",
      "试打一遍后看最容易丢分的段落。能稳定复现的谱面优先留在清单里，更适合下次继续练。",
      "打开曲库勾选对应谱面，在推荐理由里记下要复习的段落。清单可以导出推荐图，也能分享只读链接。",
    ],
    source: (version, date) => `国服 · ${version} · 曲库快照 ${date}。谱面数据来自 <a href="https://maimai.lxns.net/songs">落雪咖啡屋</a>。`,
    openChart: (title) => `在曲库打开 ${title}`,
    cardAction: "在曲库打开",
    constant: "定数",
    importTitle: "落雪咖啡屋成绩导入指南",
    importDescription: "把落雪咖啡屋导出的国服舞萌 DX 成绩 CSV 导入 maieat，在曲库里查看个人达成率。",
    openImport: "打开 maieat 成绩导入",
    importSection: "导出并导入成绩",
    steps: [
      "<strong>从落雪导出 CSV。</strong> 登录 <a href=\"https://maimai.lxns.net/\">落雪咖啡屋</a>，确认当前游戏为舞萌 DX。在个人「成绩管理」打开「备份成绩」，选择「导出成绩」，保存原始 CSV。",
      "<strong>在 maieat 选择落雪。</strong> 打开上方的导入入口，确认面板显示「匹配国服曲库」，成绩来源选择「落雪」。选取刚导出的 CSV，或粘贴完整 CSV 文本，包括表头。",
      "<strong>预览匹配并确认。</strong> 点击「预览匹配」。精确匹配默认勾选；待确认的记录可核对曲名、谱面类型和难度后手动勾选。检查无误后点击「确认导入」。",
      "<strong>在曲库查看达成率。</strong> 关闭导入面板，在曲库找到相应谱面即可看到达成率。同一谱面有多条记录时保留最高值，原推荐理由、标签和排序继续保留。",
    ],
    faqTitle: "常见问题",
    faq: [
      ["显示「未匹配」时怎么办？", "先确认导出的是国服舞萌 DX 成绩，并使用落雪导出的原始文件。检查区服、谱面类型和难度。没有对应谱面的记录不会进入清单。"],
      ["导入需要账号吗？成绩会公开吗？", "CSV 在浏览器里解析。游客成绩保存在当前浏览器，已登录 maieat 时成绩会随清单同步。只读分享不会公开个人达成率。"],
    ],
    sourceNote: "落雪的 CSV 导出功能可查阅 <a href=\"https://maimai.lxns.net/docs/changelog\">官方更新日志</a>。",
    sibling: { chart: "落雪成绩导入", import: "13+ 吃分谱面" },
  },
  en: {
    home: "/en/", chart: "/en/guides/13-plus/", importPath: "/en/guides/lxns-import/",
    htmlLang: "en", ogLocale: "en_US", label: "English",
    nav: "Site navigation", wordmark: "maieat",
    chartTitle: "maimai DX 13+ score-farming chart picks",
    chartDescription: "Twenty Mainland China maimai DX 13+ picks with jackets, chart types, constants and play tips.",
    openLevel: "Open the Mainland China 13+ catalog",
    methodsTitle: "How these charts were selected",
    pickMethod: "We checked active Mainland China 13+ MASTER charts in LXNS and consulted community gameplay and public Diving Fish chart statistics. The four original picks cover different play styles. For the rest, we prioritized charts with many score records and fitted difficulty at or below their current Chinese chart constant. Try a chart first to see if it fits you.",
    analysisLabel: "Bilibili · Mainland China 13.7–13.9 chart analysis series",
    playlistSection: "Playlists by pattern",
    openPlaylist: "Open the full playlist in the catalog",
    trainingTitle: "How to practise",
    selectionTitle: "How we picked the charts",
    picksHeading: (count) => `${count} Mainland China charts`,
    reference: "View chart details",
    playReference: "See gameplay reference",
    communityReference: (index) => `Community practice reference ${index}`,
    statsReference: "Diving Fish public chart statistics",
    noteCount: (count) => count + " notes",
    howTitle: "How to choose charts that fit you",
    how: [
      "Pick two or three charts that match your strengths. They all show 13+, but their constants, rhythms and stamina demands differ.",
      "After a test play, note where you lose the most accuracy. Keep charts you can reproduce consistently and practise them next time.",
      "Tick the charts in the catalog and write the sections to review in the recommendation note. You can export a poster or share a read-only link.",
    ],
    source: (version, date) => `Mainland China · ${version} · catalog snapshot ${date}. Chart data from <a href="https://maimai.lxns.net/songs">LXNS</a>.`,
    openChart: (title) => `Open ${title} in the catalog`,
    cardAction: "Open in catalog",
    constant: "Constant",
    importTitle: "LXNS score import guide",
    importDescription: "Import a maimai DX score CSV exported from LXNS into maieat and see your personal achievement in the catalog.",
    openImport: "Open maieat score import",
    importSection: "Export and import scores",
    steps: [
      "<strong>Export the CSV from LXNS.</strong> Sign in to <a href=\"https://maimai.lxns.net/\">LXNS</a> and make sure the current game is maimai DX. Open “Score management” → “Backup scores” → “Export scores” and save the original CSV.",
      "<strong>Choose LXNS in maieat.</strong> Open the import panel, confirm it says “Match Mainland China catalog”, choose LXNS as the source, then select the CSV or paste the full text including the header.",
      "<strong>Preview and confirm.</strong> Click “Preview matches”. Exact matches are selected by default; review fuzzy matches by title, chart type and difficulty, then confirm the import.",
      "<strong>Check achievement in the catalog.</strong> Close the panel and find the chart in the catalog. If there are several records for one chart, the highest is kept; comments, tags and order stay unchanged.",
    ],
    faqTitle: "FAQ",
    faq: [
      ["What if a record shows “unmatched”?", "Check that you exported Mainland China maimai DX scores and used the original LXNS file. Verify region, chart type (DX vs. Standard) and difficulty. Songs removed from the active catalog or exclusive to Japan/International servers have no matching Mainland China chart and are safely skipped."],
      ["Do I need an account? Are scores public?", "No account is required. The CSV is parsed entirely inside your browser and never uploaded as a raw file. Guest scores stay in local browser storage; when signed in to maieat, synced scores remain private to your account. Read-only shared lists and exported posters never expose personal achievement rates."],
      ["How does LXNS compare with Diving Fish (水鱼) for importing scores?", "Both LXNS (落雪咖啡屋) and Diving Fish (水鱼查分器) are popular Mainland China maimai DX score trackers. maieat natively parses the official LXNS score backup CSV because it exports clean UTF-8 columns for song title, chart type, difficulty, and achievement percentage. If you primarily use Diving Fish, you can sync your scores to LXNS first or export a compatible CSV with matching headers."],
      ["Why does a song show two rows in my CSV (DX and Standard)?", "Many classic maimai songs have both a Standard (STD) chart and a newer DX chart with completely different note patterns and chart constants. maieat matches each row by title, chart type, and difficulty index so your DX achievement never overwrites your Standard achievement."],
      ["Will re-importing a newer CSV erase my custom notes, tags, or playlist order?", "Never. Re-importing updates only your achievement percentages (always keeping the highest score when duplicate rows exist for the same chart). Your personal recommendation notes, tags, ticked charts, and custom list order remain untouched."],
    ],
    extraImportSection: {
      heading: "CSV format, matching rules, and troubleshooting",
      paragraphs: [
        "When exporting your backup from LXNS, keep the original UTF-8 CSV file unmodified—avoid re-saving it in Excel with legacy GBK encoding, which can garble Japanese song titles and trigger fuzzy-match warnings. If you prefer pasting text directly into the import box, make sure to include the header row so maieat detects column positions automatically.",
        "During preview, maieat separates results into exact matches (checked automatically), fuzzy matches that need manual confirmation (for example, songs with alternate punctuation or multiple versions), and unmatched rows. After confirming the import, you can sort or filter any playlist—such as the 13+ score-farming picks or star-slides practice list—while viewing your current achievement rate alongside each chart constant.",
      ],
    },
    sourceNote: "See the <a href=\"https://maimai.lxns.net/docs/changelog\">LXNS changelog</a> for CSV export details.",
    sibling: { chart: "LXNS score import", import: "13+ chart picks" },
  },
  ja: {
    home: "/ja/", chart: "/ja/guides/13-plus/", importPath: "/ja/guides/lxns-import/",
    htmlLang: "ja", ogLocale: "ja_JP", label: "日本語",
    nav: "サイトナビゲーション", wordmark: "maieat",
    chartTitle: "maimai DX 13+ 稼ぎ譜面おすすめ",
    chartDescription: "中国版 maimai DX 13+ おすすめ20曲。ジャケット、譜面タイプ、定数、ポイントを確認できます。",
    openLevel: "中国版 13+ の曲ライブラリを開く",
    methodsTitle: "譜面の選定方法",
    pickMethod: "LXNSで現行の中国版13+紫譜面を確認し、プレイヤーの手元動画と水魚の公開統計を参考にしました。従来の4曲に加え、記録件数が多く、統計上の難易度が中国版定数以下の譜面を優先しています。まずは試しに遊んで相性を確かめましょう。",
    analysisLabel: "Bilibili · 中国版13.7〜13.9の全譜面解説シリーズ",
    playlistSection: "配置別プレイリスト",
    openPlaylist: "プレイリスト全体を曲ライブラリで開く",
    trainingTitle: "練習のポイント",
    selectionTitle: "譜面の選定方法",
    picksHeading: (count) => `中国版の譜面${count}曲`,
    reference: "譜面情報を見る",
    playReference: "攻略・プレイ参考",
    communityReference: (index) => `練習の参考 ${index}`,
    statsReference: "水魚の公開譜面統計",
    noteCount: (count) => count + " ノーツ",
    howTitle: "自分に合う譜面の選び方",
    how: [
      "得意な打法に合う譜面を2〜3枚選びます。表示レベルは同じ 13+ でも、定数・リズム・スタミナ要求は異なります。",
      "試打して最も精度を落とす区間を確認します。安定して再現できる譜面をリストに残し、次回の練習に使いましょう。",
      "曲ライブラリで譜面をチェックし、推薦理由に復習する区間をメモします。おすすめ画像の書き出しや読み取り専用リンクの共有もできます。",
    ],
    source: (version, date) => `中国版 · ${version} · 曲ライブラリのスナップショット ${date}。譜面データは <a href="https://maimai.lxns.net/songs">LXNS</a> より。`,
    openChart: (title) => `曲ライブラリで ${title} を開く`,
    cardAction: "曲ライブラリで開く",
    constant: "定数",
    importTitle: "LXNS スコア取り込みガイド",
    importDescription: "LXNS から書き出した中国版 maimai DX のスコア CSV を maieat に取り込み、曲ライブラリで個人達成率を確認します。",
    openImport: "maieat のスコア取り込みを開く",
    importSection: "スコアを書き出して取り込む",
    steps: [
      "<strong>LXNS から CSV を書き出す。</strong> <a href=\"https://maimai.lxns.net/\">LXNS</a> にログインし、現在のゲームが maimai DX であることを確認します。「スコア管理」→「スコアのバックアップ」→「スコアを書き出す」を開き、元の CSV を保存します。",
      "<strong>maieat で LXNS を選ぶ。</strong> 取り込み画面を開き、「中国版の曲ライブラリに一致」と表示されていることを確認します。スコアの取得元で「LXNS」を選び、CSV を選択するか、ヘッダーを含む全文を貼り付けます。",
      "<strong>プレビューして確定する。</strong> 「一致をプレビュー」を押します。完全一致は既定で選択され、要確認の記録は曲名・譜面タイプ・難易度を確認して手動で選択します。問題なければ「取り込みを確定」を押します。",
      "<strong>曲ライブラリで達成率を確認する。</strong> パネルを閉じ、曲ライブラリで該当譜面を探すと達成率が表示されます。同じ譜面に複数の記録がある場合は最高値が残り、推薦理由・タグ・順序は変わりません。",
    ],
    faqTitle: "よくある質問",
    faq: [
      ["「未一致」と表示されたら？", "中国版 maimai DX のスコアを、LXNS の元ファイルから書き出したか確認してください。区服・譜面タイプ・難易度も確認します。対応する譜面がない記録はリストに入りません。"],
      ["アカウントは必要？スコアは公開される？", "CSV はブラウザ内で解析されます。ゲストのスコアはこのブラウザに保存され、ログイン中はリストと同期します。読み取り専用の共有に個人達成率は含まれません。"],
    ],
    sourceNote: "CSV 書き出しの詳細は <a href=\"https://maimai.lxns.net/docs/changelog\">LXNS の更新履歴</a> を参照してください。",
    sibling: { chart: "LXNS スコア取り込み", import: "13+ 稼ぎ譜面" },
  },
};


const stripHtml = (value) => String(value)
  .replace(/<[^>]*>/g, "")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function itemListSchema(site, songs, id, address) {
  const items = playlists[id].picks
    .map((pick) => ({ pick, song: songs.get(pick.id) }))
    .filter(({ song }) => song)
    .map(({ pick, song }, index) => ({
      "@type": "ListItem", position: index + 1, name: song.title,
      url: `${address}#${pick.id}`,
    }));
  return {
    "@type": "ItemList", name: playlists[id].title[site.code],
    numberOfItems: items.length, itemListElement: items,
  };
}

function importSchema(site) {
  return [
    {
      "@type": "HowTo", name: site.importTitle, description: site.importDescription,
      inLanguage: site.htmlLang,
      step: site.steps.map((step, index) => ({
        "@type": "HowToStep", position: index + 1, text: stripHtml(step),
      })),
    },
    {
      "@type": "FAQPage",
      mainEntity: site.faq.map(([question, answer]) => ({
        "@type": "Question", name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
}

function structuredData(site, address, title, description, extra, dateModified) {
  const root = new URL("/", address).href;
  const ogImage = new URL("/og-card.png", root).href;
  const graph = [
    {
      "@type": "Article", headline: title, description, inLanguage: site.htmlLang,
      mainEntityOfPage: address, url: address,
      datePublished: "2026-12-01",
      dateModified: dateModified || new Date().toISOString().slice(0, 10),
      image: ogImage,
      author: { "@type": "Organization", name: "maieat", url: root },
      isPartOf: { "@type": "WebSite", name: "maieat", url: root },
      publisher: { "@type": "Organization", name: "maieat", url: root },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "maieat", item: root },
        { "@type": "ListItem", position: 2, name: title, item: address },
      ],
    },
    ...extra,
  ];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}

function layout(home, site, path, title, description, content, sibling, alternates, playlistId, extraSchema = [], dateModified = "") {
  const address = new URL(path, home).href;
  const pageTitle = `${title} | maieat`;
  const tags = socialTags(address, pageTitle, description, "article", site.ogLocale).map(({ property, name, content }) =>
    `  <meta ${property ? `property="${property}"` : `name="${name}"`} content="${escapeHtml(content)}">`).join("\n");
  const languages = Object.entries(alternates)
    .map(([code, href]) => `  <link rel="alternate" hreflang="${code === "zh" ? "zh-CN" : code}" href="${escapeHtml(new URL(href, home).href)}">`)
    .join("\n");
  const xDefault = alternates.zh
    ? `  <link rel="alternate" hreflang="x-default" href="${escapeHtml(new URL(alternates.zh, home).href)}">\n`
    : "";
  return `<!doctype html>
<html lang="${site.htmlLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#16443b">
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="canonical" href="${escapeHtml(address)}">
  ${languages}
${xDefault}  ${pvuvSnippet}
  <link rel="icon" href="/icon.png" type="image/png">
  <link rel="stylesheet" href="/guides/style.css">
${tags}
  <script type="application/ld+json">${structuredData(site, address, title, description, extraSchema, dateModified)}</script>
  <title>${escapeHtml(pageTitle)}</title>
</head>
<body${playlistId ? ` class="playlist-page" data-playlist="${playlistId}"` : ""}>
  <header class="site-header">
    <nav class="shell" aria-label="${escapeHtml(site.nav)}">
      <a class="wordmark" href="${escapeHtml(site.home)}"><img src="/icon.png" width="34" height="34" alt="maieat"> maieat</a>
      <a href="${escapeHtml(sibling.href)}">${escapeHtml(sibling.label)}</a>
      <span class="language-switch">${Object.entries(alternates).map(([code, href]) =>
        `<a href="${escapeHtml(href)}" hreflang="${code === "zh" ? "zh-CN" : code}"${code === site.code ? ` aria-current="page"` : ""}>${code === "zh" ? "中文" : code === "en" ? "EN" : "日本語"}</a>`).join("")}</span>
    </nav>
  </header>
  <main class="shell">
    <article>
      ${playlistId ? `${playlistLinks(site, playlistId)}${playlistHeader(site, title, description, playlistId)}` : `
      <div class="guide-simple-hero">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p class="lead">${escapeHtml(description)}</p>
        </div>
        <img class="guide-hero-mascot" src="/mascot/search.webp" width="104" height="104" decoding="async" alt="" aria-hidden="true">
      </div>`}
      ${content}
    </article>
  </main>
</body>
</html>
`;
}

function renderPick(site, songs, pick, playlistId) {
  const song = songs.get(pick.id);
  const chart = song?.charts.find(({ type, difficultyIndex, status }) =>
    type === pick.type && difficultyIndex === pick.index && status === "active");
  if (!chart) return "";
  const filters = new URLSearchParams({ playlist: playlistId, song: pick.id, type: chart.type, difficulty: chart.difficulty, q: song.title });
  const type = chart.type === "dx" ? "DX" : site.htmlLang === "zh-CN" ? "标准" : site.htmlLang === "ja" ? "スタンダード" : "Standard";
  const constant = chart.constant == null ? "" : chart.constant.toFixed(1);
  const notes = chart.notes?.total == null ? "" : site.noteCount(chart.notes.total);
  const alias = site.code === "zh" && pick.alias ? `<span class="guide-alias">${escapeHtml(pick.alias)}</span>` : "";
  const title = escapeHtml(song.title);
  const source = portalUrl(pick.source, site.code);
  const reference = new URL(source).hostname === "dxrating.net" ? site.reference : site.playReference;
  const rawTags = Array.isArray(chart.tags) ? chart.tags.map((id) => GUIDE_TAGS[id]).filter(Boolean) : [];
  const visibleTags = rawTags.slice(0, 6);
  const extraTags = rawTags.length - visibleTags.length;
  const tagsHtml = visibleTags.length
    ? `<div class="guide-tags" aria-label="DXRating tags">${visibleTags.map((tag) => `<span class="guide-tag" data-group="${tag.group}">${escapeHtml(tag[site.code])}</span>`).join("")}${extraTags > 0 ? `<span class="guide-tag guide-tag-more">+${extraTags}</span>` : ""}</div>`
    : "";
  return `<section class="guide-card" id="${pick.id}" data-difficulty="${chart.difficultyIndex}">
    <div class="guide-card-title">
      <img class="guide-jacket" src="/guides/jackets/${pick.id}.webp" width="84" height="84" loading="lazy" decoding="async" alt="${escapeHtml(song.title)}">
      <div class="guide-card-song">
        <h3>${title}${alias}</h3>
        <p class="guide-meta"><span class="guide-difficulty">${escapeHtml(chart.difficulty)}</span><span>${type}</span></p>
      </div>
      <div class="guide-level"><strong>Lv. ${escapeHtml(chart.level || "—")}</strong>
        ${constant ? `<small>${escapeHtml(site.constant)} ${constant}</small>` : ""}</div>
    </div>
    ${tagsHtml}
    <p class="guide-tip">${escapeHtml(pick.tip[site.code])}</p>
    <div class="guide-card-actions">
      <a class="guide-open" href="${escapeHtml(site.home)}?${escapeHtml(filters)}" aria-label="${escapeHtml(site.openChart(song.title))}">${escapeHtml(site.cardAction)} <span aria-hidden="true">→</span></a>
      <a href="${escapeHtml(source)}" aria-label="${escapeHtml(reference + " · " + song.title)}">${escapeHtml(reference)}</a>
      ${notes ? `<small>${escapeHtml(notes)}</small>` : ""}
    </div>
  </section>`;
}

function portalUrl(source, locale) {
  const url = new URL(source);
  if (url.hostname === "dxrating.net") {
    const prefix = { zh: "/zh-hans", ja: "/ja", en: "" }[locale];
    url.pathname = url.pathname.replace(/^\/zh-hans(?=\/)/, prefix);
  }
  return url.href;
}

function playlistSummaryTable(site, songs, id) {
  const labels = site.code === "zh"
    ? { summary: "展开全部谱面数据速查表（定数 / 物量 / 打法要点）", song: "曲名", type: "类型", diff: "难度", level: "等级", constant: "定数", notes: "物量", tip: "打法要点" }
    : site.code === "ja"
      ? { summary: "全譜面データ一覧表を開く（定数・ノーツ数・ポイント）", song: "曲名", type: "種類", diff: "難易度", level: "レベル", constant: "定数", notes: "ノーツ", tip: "ポイント" }
      : { summary: "Expand full chart data table (constant, notes & play tips)", song: "Song", type: "Type", diff: "Difficulty", level: "Level", constant: "Constant", notes: "Notes", tip: "Play tip" };
  const rows = playlists[id].picks.map((pick) => {
    const song = songs.get(pick.id);
    const chart = song?.charts.find(({ type, difficultyIndex, status }) =>
      type === pick.type && difficultyIndex === pick.index && status === "active");
    if (!song || !chart) return "";
    const typeLabel = chart.type === "dx" ? "DX" : site.code === "zh" ? "标准" : "STD";
    const constant = chart.constant == null ? "—" : chart.constant.toFixed(1);
    const notes = chart.notes?.total ?? "—";
    return `<tr><td><a href="#${escapeHtml(pick.id)}">${escapeHtml(song.title)}</a></td><td>${escapeHtml(typeLabel)}</td><td>${escapeHtml(chart.difficulty)}</td><td>${escapeHtml(chart.level || "—")}</td><td>${escapeHtml(constant)}</td><td>${escapeHtml(String(notes))}</td><td>${escapeHtml(pick.tip[site.code] || "")}</td></tr>`;
  }).filter(Boolean).join("");
  return `<details class="guide-table-wrap"><summary>${escapeHtml(labels.summary)}</summary><div class="data-table-wrap"><table class="data-table"><thead><tr><th>${escapeHtml(labels.song)}</th><th>${escapeHtml(labels.type)}</th><th>${escapeHtml(labels.diff)}</th><th>${escapeHtml(labels.level)}</th><th>${escapeHtml(labels.constant)}</th><th>${escapeHtml(labels.notes)}</th><th>${escapeHtml(labels.tip)}</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

function playlistCards(site, songs, id) {
  const cards = playlists[id].picks.map((pick) => renderPick(site, songs, pick, id)).filter(Boolean);
  return `<h2>${escapeHtml(site.picksHeading(cards.length))}</h2>
    <div class="guide-grid">${cards.join("")}</div>
    ${playlistSummaryTable(site, songs, id)}`;
}

function playlistLinks(site, active) {
  return '<nav class="playlist-nav" aria-label="' + escapeHtml(site.playlistSection) + '">' +
    Object.entries(playlists).map(([id, list]) =>
      '<a' + (id === active ? ' aria-current="page"' : '') + ' href="' +
        escapeHtml(site.home + "guides/" + id + "/") + '">' + escapeHtml(list.title[site.code]) + "</a>",
    ).join(" ") + "</nav>";
}

const playlistMascots = {
  "13-plus": "cheer",
  "star-slides": "slide",
  "stamina": "stamina",
  "quirky-charts": "quirky",
};

function playlistHeader(site, title, description, id) {
  const covers = playlists[id].picks.slice(0, 4).map(({ id: songId }, index) =>
    `<img src="/guides/jackets/${songId}.webp" width="120" height="120" decoding="async" alt="${escapeHtml(playlists[id].title[site.code])} ${index + 1}">`).join("");
  const mascot = playlistMascots[id] || "eat";
  return `
    <header class="playlist-hero">
      <div class="playlist-hero-copy">
        <h1>${escapeHtml(title)}</h1>
        <p class="lead">${escapeHtml(description)}</p>
        <div class="playlist-actions">
          <a class="action" href="${escapeHtml(site.home)}?playlist=${encodeURIComponent(id)}">${escapeHtml(site.openPlaylist)} <span aria-hidden="true">→</span></a>
          ${id === "13-plus" ? `<a href="${escapeHtml(site.home)}?level=13%2B">${escapeHtml(site.openLevel)}</a>` : ""}
        </div>
      </div>
      <div class="playlist-art" aria-hidden="true">
        ${covers}
        <img class="playlist-mascot" src="/mascot/${mascot}.webp" width="96" height="96" decoding="async" alt="">
      </div>
    </header>`;
}

export function guidePages(home) {
  const catalog = JSON.parse(readFileSync(new URL("../public/catalog/cn.json", import.meta.url), "utf8"));
  const songs = new Map(catalog.songs.map((song) => [song.id, song]));
  const pages = new Map();
  const alternates = Object.fromEntries(Object.entries(sites).map(([code, site]) => [code, site.chart]));
  const importAlternates = Object.fromEntries(Object.entries(sites).map(([code, site]) => [code, site.importPath]));

  for (const [code, base] of Object.entries(sites)) {
    const site = { ...base, code };
    const snapshotDate = catalog.sources.catalog.fetchedAt.slice(0, 10);
    const source = site.source(escapeHtml(catalog.dataVersion), escapeHtml(snapshotDate));
    const chartPage = layout(home, site, site.chart, site.chartTitle, site.chartDescription, `
      ${playlistCards(site, songs, "13-plus")}
      <section class="playlist-method">
        <h2>${escapeHtml(site.methodsTitle)}</h2>
        <p>${escapeHtml(site.pickMethod)}</p>
        <div class="guide-links">
          <a href="https://www.bilibili.com/video/BV1ihVfzVEYk/">${escapeHtml(site.analysisLabel)}</a>
          <a href="https://maimai.diving-fish.com/manual/docs/developer/zh-api-document/">${escapeHtml(site.statsReference)}</a>
        </div>
      </section>
      <h2>${escapeHtml(site.howTitle)}</h2>
      <ol>${site.how.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
      <p class="source-note">${source}</p>`,
    { href: site.importPath, label: site.sibling.chart }, alternates, "13-plus",
    [itemListSchema(site, songs, "13-plus", new URL(site.chart, home).href)], snapshotDate);

    const extraImportHtml = site.extraImportSection ? `<h2>${escapeHtml(site.extraImportSection.heading)}</h2>${site.extraImportSection.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}` : "";
    const importPage = layout(home, site, site.importPath, site.importTitle, site.importDescription, `
      <a class="action" href="${escapeHtml(site.home)}?panel=import">${escapeHtml(site.openImport)}</a>
      <h2>${escapeHtml(site.importSection)}</h2>
      <ol class="steps">${site.steps.map((step) => `<li>${step}</li>`).join("")}</ol>
      ${extraImportHtml}
      <h2>${escapeHtml(site.faqTitle)}</h2>
      <dl class="faq">${site.faq.map(([question, answer]) => `<dt>${escapeHtml(question)}</dt><dd>${escapeHtml(answer)}</dd>`).join("")}</dl>
      <p class="source-note">${site.sourceNote}</p>`,
    { href: site.chart, label: site.sibling.import }, importAlternates, undefined, importSchema(site), snapshotDate);

    pages.set(site.chart, chartPage);
    pages.set(site.importPath, importPage);
    for (const [id, list] of Object.entries(playlists)) {
      if (id === "13-plus") continue;
      const path = "guides/" + id + "/";
      const languages = Object.fromEntries(Object.entries(sites).map(([lang, target]) => [lang, target.home + path]));
      const references = list.references.map((href, index) =>
        `<a href="${escapeHtml(href)}">${escapeHtml(site.communityReference(index + 1))}</a>`).join("");
      pages.set(site.home + path, layout(home, site, site.home + path, list.title[code], list.description[code], `
        ${playlistCards(site, songs, id)}
        <section class="playlist-method">
          <h2>${escapeHtml(references ? site.trainingTitle : site.selectionTitle)}</h2>
          <p>${escapeHtml(list.method[code])}</p>
          ${references ? `<div class="guide-links">${references}</div>` : ""}
        </section>
        <p class="source-note">${source}</p>`,
      { href: site.importPath, label: site.sibling.chart }, languages, id,
      [itemListSchema(site, songs, id, new URL(site.home + path, home).href)], snapshotDate));
    }
  }
  return pages;
}
