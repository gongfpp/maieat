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
  sources: { catalog: { url: string; fetchedAt: string } };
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
  return value.normalize("NFKC").toLowerCase().trim();
}

export function catalogEntries(catalog: Catalog): ChartEntry[] {
  return catalog.songs.flatMap(({ id, title, artist, genre, jacket, aliases, charts }) => {
    const searchText = normalizeQuery([title, artist, ...aliases].join("\n"));
    return charts.map((chart) => {
      const key = JSON.stringify([catalog.region, id, chart.type, chart.difficultyIndex ?? chart.difficulty]);
      return { ...chart, key, region: catalog.region, songId: id, title, artist, genre, jacket, aliases, searchText };
    });
  }).sort(compareCharts);
}

const titleCollation = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });

export function levelRank(level: string | null) {
  if (level === null) return -1;
  return Number.parseInt(level, 10) * 2 + Number(level.includes("+"));
}

export function compareCharts(a: Chart & { title: string }, b: Chart & { title: string }) {
  return levelRank(b.level) - levelRank(a.level)
    || (b.constant ?? -1) - (a.constant ?? -1)
    || titleCollation.compare(a.title, b.title);
}
