import { readFileSync } from "node:fs";

const playlists = JSON.parse(readFileSync(new URL("../src/playlist-picks.json", import.meta.url), "utf8"));
const cnCatalog = JSON.parse(readFileSync(new URL("../public/catalog/cn.json", import.meta.url), "utf8"));
const globalCatalog = JSON.parse(readFileSync(new URL("../public/catalog/global.json", import.meta.url), "utf8"));

const cnSongs = new Map(cnCatalog.songs.map((song) => [song.id, song]));
const checkedOn = globalCatalog.checkedOn;
const cnDate = cnCatalog.sources?.catalog?.fetchedAt?.slice(0, 10) || checkedOn;

function latestJpRemoval(song) {
  const entries = (song.regions?.jp?.removals || []).filter(([d]) => Boolean(d)).sort((a, b) => a[0].localeCompare(b[0]));
  return entries.at(-1) || null;
}

function regionStatus(song, region) {
  const rec = song.regions?.[region];
  if (!rec) return "Not listed";
  const charts = rec.charts || [];
  if (charts.some((c) => c[4] === "active")) return "Playable";
  if (charts.some((c) => c[4] === "upcoming")) return "Upcoming";
  if (charts.some((c) => c[4] === "removed") || (rec.removals && rec.removals.length > 0)) return "Removed";
  if (charts.some((c) => c[4] === "archived" || c[4] === "disabled")) return "Archived";
  return "Not listed";
}

export function buildLlmsTxt(home) {
  const base = home.replace(/\/$/, "");
  const totalGlobal = globalCatalog.songs.length;
  const jpRemovedCount = globalCatalog.songs.filter((s) => latestJpRemoval(s) !== null).length;
  return `# maieat

> Unofficial maimai DX player tool for building shareable score-farming chart lists, exporting recommendation posters, importing LXNS / Diving Fish scores, and checking song availability & removal records across Mainland China, Japan, International, and United States servers.

- Primary site (Chinese): ${base}/
- English site: ${base}/en/
- Japanese site: ${base}/ja/
- Full machine-readable knowledge file: ${base}/llms-full.txt
- Data snapshot: Global ${checkedOn} (${totalGlobal} songs) · Mainland China ${cnCatalog.dataVersion} (${cnDate})
- Source code: https://github.com/gongfpp/maieat

## Core Tools & Lookup Pages

- [All-Region Song Lookup (EN)](${base}/en/song-check/): Search ${totalGlobal} maimai DX songs across Mainland China, Japan, International, and United States by EN/JA/ZH title or community alias, with chart constants and removal records.
- [全服查曲 (ZH)](${base}/song-check/): 搜索舞萌 DX 国服、日服、国际服、美服全服曲目、定数、社区别名与下架时间。
- [全サーバー楽曲検索 (JA)](${base}/ja/song-check/): 中国版・日本版・海外版・米国版の楽曲横断検索と削除日確認。
- [maimai DX Removed Songs Archive (EN)](${base}/en/removed-songs/): ${jpRemovedCount} SEGA-dated Japan removals plus Mainland China removed songs with 4-server availability comparison.
- [舞萌 DX 下架曲目列表 (ZH)](${base}/removed-songs/): 日服 SEGA 公告下架曲目与国服已下架曲目汇总对照表。
- [maimai DX 削除曲一覧 (JA)](${base}/ja/removed-songs/): 日本版公式お知らせ削除曲・中国版削除曲一覧。

## Curated Score-Farming Playlists (Mainland China)

- [maimai DX 13+ Score-Farming Picks (EN)](${base}/en/guides/13-plus/) | [ZH](${base}/guides/13-plus/) | [JA](${base}/ja/guides/13-plus/): 20 Mainland China Lv. 13+ MASTER charts selected from LXNS and Diving Fish stats.
- [Star & Slide Chart Picks (EN)](${base}/en/guides/star-slides/) | [ZH](${base}/guides/star-slides/) | [JA](${base}/ja/guides/star-slides/): 20 slide-heavy & star-pattern practice charts.
- [Stamina Chart Picks (EN)](${base}/en/guides/stamina/) | [ZH](${base}/guides/stamina/) | [JA](${base}/ja/guides/stamina/): 20 high-BPM / high-density stamina charts.
- [Quirky & Tech Chart Picks (EN)](${base}/en/guides/quirky-charts/) | [ZH](${base}/guides/quirky-charts/) | [JA](${base}/ja/guides/quirky-charts/): 20 gimmick, BPM-change, and unconventional pattern charts.

## Guides

- [LXNS & Diving Fish Score Import Guide (EN)](${base}/en/guides/lxns-import/) | [ZH](${base}/guides/lxns-import/) | [JA](${base}/ja/guides/lxns-import/): Step-by-step browser-side CSV import for viewing personal achievement rates directly in the catalog.

## Data Attribution

Catalog and chart data are compiled from DXRating (https://dxrating.net/), SaltMeta (https://github.com/realtvop/SaltMeta), LXNS (https://maimai.lxns.net/songs), Diving Fish public chart statistics, and official SEGA maimai DX notices (https://info-maimai.sega.jp/). maieat is an independent player tool not affiliated with SEGA or Wahlap.
`;
}

export function buildLlmsFullTxt(home) {
  const base = home.replace(/\/$/, "");
  const sections = [];

  sections.push(`# maieat — Full Knowledge Reference

URL: ${base}/
Languages: Chinese (zh-CN), English (en), Japanese (ja)
Global catalog snapshot: ${checkedOn} (${globalCatalog.songs.length} songs across Mainland China, Japan, International, and United States)
Mainland China catalog snapshot: ${cnCatalog.dataVersion} (${cnDate})
GitHub: https://github.com/gongfpp/maieat

## 1. What maieat Does

maieat is a free, browser-based maimai DX player utility designed for:
1. Building personal score-farming ("吃分" / rating-push) chart collections with custom per-chart notes, tags, and ordering.
2. Exporting clean, high-resolution recommendation posters (PNG) and read-only shareable collection links.
3. Importing personal achievement rates client-side from LXNS CSV exports (without uploading raw personal CSVs to third-party servers).
4. Checking song availability, chart constants, community aliases (e.g. 社畜歌, 拔大蒜, Bad Ass), and official removal records across Mainland China (CN), Japan (JP), International (Intl), and United States (US) servers.
`);

  sections.push(`## 2. Curated Mainland China Score-Farming Playlists`);
  for (const [id, list] of Object.entries(playlists)) {
    const lines = [
      `### ${list.title.en} (${list.title.zh})`,
      `URL (EN): ${base}/en/guides/${id}/`,
      `URL (ZH): ${base}/guides/${id}/`,
      `URL (JA): ${base}/ja/guides/${id}/`,
      ``,
      `| # | Song | Type | Difficulty | Level | Constant | Notes | Play Tip (EN) | 推荐语 (ZH) |`,
      `|---|---|---|---|---|---|---|---|---|`,
    ];
    list.picks.forEach((pick, index) => {
      const song = cnSongs.get(pick.id);
      const chart = song?.charts.find((c) => c.type === pick.type && c.difficultyIndex === pick.index && c.status === "active");
      if (!song || !chart) return;
      const typeLabel = chart.type === "dx" ? "DX" : "STD";
      const constant = chart.constant != null ? chart.constant.toFixed(1) : "—";
      const notes = chart.notes?.total ?? "—";
      const tipEn = (pick.tip?.en || "").replace(/\|/g, "/").replace(/\n/g, " ");
      const tipZh = (pick.tip?.zh || "").replace(/\|/g, "/").replace(/\n/g, " ");
      const title = song.title.replace(/\|/g, "/");
      lines.push(`| ${index + 1} | ${title} | ${typeLabel} | ${chart.difficulty} | ${chart.level} | ${constant} | ${notes} | ${tipEn} | ${tipZh} |`);
    });
    sections.push(lines.join("\n"));
  }

  const jpDated = globalCatalog.songs
    .filter((s) => latestJpRemoval(s) !== null)
    .sort((a, b) => latestJpRemoval(b)[0].localeCompare(latestJpRemoval(a)[0]));
  const jpLines = [
    `## 3. Japan SEGA-Dated Removed Songs (${jpDated.length} songs, snapshot ${checkedOn})`,
    `Full archive: ${base}/en/removed-songs/ | ${base}/removed-songs/ | ${base}/ja/removed-songs/`,
    ``,
    `| Song | Artist | JP Removal Date | CN | Intl | US | Official Notice |`,
    `|---|---|---|---|---|---|---|`,
    ...jpDated.map((song) => {
      const [date, notice] = latestJpRemoval(song);
      return `| ${(song.title || "").replace(/\|/g, "/")} | ${(song.artist || "—").replace(/\|/g, "/")} | ${date} | ${regionStatus(song, "cn")} | ${regionStatus(song, "intl")} | ${regionStatus(song, "us")} | ${notice || "—"} |`;
    }),
  ];
  sections.push(jpLines.join("\n"));

  const cnRemoved = globalCatalog.songs
    .filter((s) => regionStatus(s, "cn") === "Removed")
    .sort((a, b) => String(a.title).localeCompare(String(b.title)));
  const cnLines = [
    `## 4. Mainland China Removed Songs (${cnRemoved.length} songs, snapshot ${checkedOn})`,
    ``,
    `| Song | Artist | CN | JP | Intl | US |`,
    `|---|---|---|---|---|---|`,
    ...cnRemoved.map((song) => `| ${(song.title || "").replace(/\|/g, "/")} | ${(song.artist || "—").replace(/\|/g, "/")} | ${regionStatus(song, "cn")} | ${regionStatus(song, "jp")} | ${regionStatus(song, "intl")} | ${regionStatus(song, "us")} |`),
  ];
  sections.push(cnLines.join("\n"));

  sections.push(`## 5. Score Import Guide (LXNS CSV)

URL (EN): ${base}/en/guides/lxns-import/
URL (ZH): ${base}/guides/lxns-import/
URL (JA): ${base}/ja/guides/lxns-import/

1. Sign in to LXNS (https://maimai.lxns.net/), confirm the active game is maimai DX, open Score Management -> Backup Scores -> Export Scores, and save the raw CSV.
2. Open ${base}/en/?panel=import, verify the target catalog is Mainland China, select LXNS, and upload or paste the CSV including header rows.
3. Click "Preview matches": exact matches are auto-selected; review any fuzzy matches by title, chart type (DX vs. Standard), and difficulty before confirming.
4. Parsed entirely in the browser. Guest scores stay in local storage; signed-in accounts sync scores privately with their list. Read-only shared links never expose personal achievement rates.
`);

  return sections.join("\n\n") + "\n";
}
