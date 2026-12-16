import { chartRating } from "./rating";
import type { FullCombo } from "./rating";
import { chartTagSearchText, sortChartTagIds } from "./chartTags";
import { foldSearchText } from "./cjkFold";

export type Region = "cn" | "jp";
export type ChartType = "standard" | "dx" | "utage" | "utage2p";
export type ChartStatus = "active" | "removed" | "disabled" | "upcoming" | "archived";

export interface Chart {
  type: ChartType;
  difficultyIndex: number | null;
  difficulty: string;
  level: string | null;
  constant: number | null;
  version: string | null;
  status: ChartStatus;
  tags?: number[];
}

export interface Song {
  id: string;
  title: string;
  artist: string | null;
  genre: string | null;
  jacket: string | null;
  aliases: string[];
  charts: Chart[];
}

export interface ChartEntry extends Chart {
  key: string;
  region: Region;
  songId: string;
  title: string;
  artist: string | null;
  genre: string | null;
  jacket: string | null;
  aliases: string[];
  searchText: string;
}

export interface Catalog {
  region: Region;
  schemaVersion: 1;
  dataVersion: string;
  sources: {
    catalog: { url: string; fetchedAt: string };
    tags?: { url: string; fetchedAt: string };
  };
  versions: string[];
  songs: Song[];
}

export const regions: Record<Region, string> = { cn: "国服", jp: "日服" };
export const types: Record<ChartType, string> = {
  dx: "DX",
  standard: "标准",
  utage: "宴会场",
  utage2p: "宴会场双人",
};
export const difficulties = ["BASIC", "ADVANCED", "EXPERT", "MASTER", "Re:MASTER"];
export const statuses: Record<ChartStatus, string> = {
  active: "可游玩",
  removed: "已下架",
  disabled: "已停用",
  upcoming: "未配信",
  archived: "历史收录",
};

export function displayTitle(title: string) {
  return title.trim() ? title : "（空白曲名）";
}

/**
 * 返回当前曲库的 B15 新歌版本池：
 * 舞萌DX 2027（及日服 CiRCLE / MAGiCAL）起，B15 包含最近 2 个大版本（国服为 2026 + 2027）；
 * 此前版本仅包含最新 1 个版本。
 */
export function b15Versions(catalog: Catalog): string[] {
  if (!catalog.versions.length) return [];
  const latest = catalog.dataVersion || catalog.versions[catalog.versions.length - 1];
  const twoVersionB15 =
    (catalog.region === "cn" && /202[7-9]|20[3-9]\d/.test(latest))
    || (catalog.region === "jp" && /CiRCLE|MAGiCAL/i.test(latest));
  return catalog.versions.slice(twoVersionB15 ? -2 : -1);
}

export async function loadCatalog(region: Region, signal: AbortSignal): Promise<Catalog> {
  const response = await fetch(`${import.meta.env.BASE_URL}catalog/${region}.json`, { signal });
  if (!response.ok) throw new Error(`Catalog HTTP ${response.status}`);
  const catalog: Catalog = await response.json();
  if (catalog.region !== region || catalog.schemaVersion !== 1 || !Array.isArray(catalog.songs)) {
    throw new Error("Unexpected catalog format");
  }
  return catalog;
}

export function normalizeQuery(value: string) {
  return foldSearchText(value.normalize("NFKC").toLowerCase().trim());
}

export function queryTokens(value: string) {
  const normalized = normalizeQuery(value);
  return normalized ? normalized.split(/\s+/).filter(Boolean) : [];
}

export function matchesQuery(entry: ChartEntry, tokens: string[]) {
  if (!tokens.length) return true;
  return tokens.every((token) => entry.searchText.includes(token));
}

export function normalizeGenre(genre: string | null) {
  if (!genre) return null;
  const trimmed = genre.trim();
  if (trimmed === "niconico＆VOCALOID" || trimmed === "niconico&VOCALOID") return "niconico＆VOCALOID™";
  return trimmed;
}

export function catalogEntries(catalog: Catalog): ChartEntry[] {
  return catalog.songs.flatMap(({ id, title, artist, genre, jacket, aliases, charts }) => {
    const normalizedGenre = normalizeGenre(genre);
    const baseSearchText = normalizeQuery([title, artist, ...aliases].join("\n"));
    return charts.map((chart) => {
      const key = JSON.stringify([catalog.region, id, chart.type, chart.difficultyIndex ?? chart.difficulty]);
      const sortedTags = sortChartTagIds(chart.tags);
      const tagSearch = sortedTags.length ? normalizeQuery(chartTagSearchText(sortedTags)) : "";
      const searchText = tagSearch ? `${baseSearchText}\n${tagSearch}` : baseSearchText;
      return {
        ...chart,
        tags: sortedTags.length ? sortedTags : undefined,
        key,
        region: catalog.region,
        songId: id,
        title,
        artist,
        genre: normalizedGenre,
        jacket,
        aliases,
        searchText,
      };
    });
  }).sort(compareCharts);
}

const titleCollation = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

export function levelRank(level: string | null) {
  if (level === null) return -1;
  return Number.parseInt(level, 10) * 2 + Number(level.includes("+"));
}

export function compareCharts(a: Pick<Chart, "level" | "constant"> & { title: string }, b: Pick<Chart, "level" | "constant"> & { title: string }) {
  return levelRank(b.level) - levelRank(a.level)
    || (b.constant ?? -1) - (a.constant ?? -1)
    || titleCollation.compare(a.title, b.title);
}

export type SortMode = "playlist" | "level-desc" | "level-asc" | "rating-desc" | "score-desc" | "score-asc" | "version-desc" | "title-asc";

export function sortCharts(
  entries: ChartEntry[],
  mode: SortMode,
  options: {
    playlistOrder?: Map<string, number>;
    scores?: Record<string, { achievement: number; fc?: FullCombo }>;
    versionOrder?: Map<string, number>;
  } = {},
): ChartEntry[] {
  const { playlistOrder, scores, versionOrder } = options;
  return [...entries].sort((a, b) => {
    if (mode === "playlist" && playlistOrder) {
      return (playlistOrder.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (playlistOrder.get(b.key) ?? Number.MAX_SAFE_INTEGER)
        || compareCharts(a, b);
    }
    if (mode === "level-asc") {
      const aLevel = a.level === null ? Number.MAX_SAFE_INTEGER : levelRank(a.level);
      const bLevel = b.level === null ? Number.MAX_SAFE_INTEGER : levelRank(b.level);
      return aLevel - bLevel
        || (a.constant ?? Number.MAX_SAFE_INTEGER) - (b.constant ?? Number.MAX_SAFE_INTEGER)
        || titleCollation.compare(a.title, b.title);
    }
    if (mode === "rating-desc") {
      const aSnap = scores?.[a.key];
      const bSnap = scores?.[b.key];
      const aScore = aSnap?.achievement;
      const bScore = bSnap?.achievement;
      const aRating = aScore !== undefined ? chartRating(a.constant, aScore, aSnap?.fc) : null;
      const bRating = bScore !== undefined ? chartRating(b.constant, bScore, bSnap?.fc) : null;
      if ((aRating !== null) !== (bRating !== null)) return aRating !== null ? -1 : 1;
      if (aRating !== null && bRating !== null) {
        if (aRating !== bRating) return bRating - aRating;
        if (aScore !== undefined && bScore !== undefined && aScore !== bScore) return bScore - aScore;
      }
      return compareCharts(a, b);
    }
    if (mode === "score-desc" || mode === "score-asc") {
      const aScore = scores?.[a.key]?.achievement;
      const bScore = scores?.[b.key]?.achievement;
      const aHas = aScore !== undefined;
      const bHas = bScore !== undefined;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && bHas && aScore !== bScore) {
        return mode === "score-desc" ? bScore - aScore : aScore - bScore;
      }
      return compareCharts(a, b);
    }
    if (mode === "version-desc") {
      const aVer = versionOrder?.get(a.version ?? "") ?? -1;
      const bVer = versionOrder?.get(b.version ?? "") ?? -1;
      return bVer - aVer || compareCharts(a, b);
    }
    if (mode === "title-asc") {
      return titleCollation.compare(a.title, b.title) || compareCharts(a, b);
    }
    return compareCharts(a, b);
  });
}
