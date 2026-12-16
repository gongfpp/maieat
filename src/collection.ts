import type { ChartEntry } from "./catalog";
import { t } from "./i18n";
import { fcRank, normalizeFc } from "./rating";
import type { FullCombo } from "./rating";
import { siteName } from "./site";

export type CollectionEntry = Omit<ChartEntry, "searchText" | "aliases" | "tags"> & { comment: string; tags: string[] };
export interface ScoreSnapshot {
  source: "lxns" | "diving-fish" | "generic";
  achievement: number;
  fc?: FullCombo;
}
export interface Collection {
  entries: CollectionEntry[];
  manualOrder: boolean;
  scores: Record<string, ScoreSnapshot>;
}

export function mergeScores(current: Collection["scores"], incoming: Collection["scores"]) {
  let merged = current;
  for (const [key, score] of Object.entries(incoming)) {
    const existing = current[key];
    if (existing) {
      if (existing.achievement > score.achievement) continue;
      if (existing.achievement === score.achievement && fcRank(existing.fc) >= fcRank(score.fc)) continue;
    }
    if (merged === current) merged = { ...current };
    merged[key] = score;
  }
  return merged;
}

export const collectionKey = (owner: string) => "maipick.collection.v2:" + owner;

export const MAX_TAGS = 4;
const allowedRegions = new Set(["cn", "jp"]);
const allowedTypes = new Set(["dx", "standard", "utage", "utage2p"]);
const allowedStatuses = new Set(["active", "removed", "disabled", "upcoming", "archived"]);
const allowedSources = new Set(["lxns", "diving-fish", "generic"]);
const allowedJacketHost = /^https:\/\/(assets2\.lxns\.net|shama\.dxrating\.net|maimaidx\.jp|maimai\.sega\.jp)\//;

export function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const unique: string[] = [];
  for (const tag of tags) {
    if (typeof tag !== "string") continue;
    const cleaned = tag.trim();
    if (!cleaned || cleaned.length > 128 || unique.includes(cleaned)) continue;
    unique.push(cleaned);
    if (unique.length >= MAX_TAGS) break;
  }
  return unique;
}

export function readCollection(owner: string): Collection {
  try {
    const raw = localStorage.getItem(collectionKey(owner));
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.entries) && typeof saved.manualOrder === "boolean") {
        const entries = saved.entries.map((entry: CollectionEntry) => ({
          ...entry,
          tags: normalizeTags(entry.tags),
        }));
        return { entries, manualOrder: saved.manualOrder, scores: saved.scores ?? {} };
      }
    }
  } catch {
    // A blocked or unavailable browser store still allows an in-memory list.
  }
  return { entries: [], manualOrder: false, scores: {} };
}

export function saveCollection(owner: string, collection: Collection) {
  try {
    localStorage.setItem(collectionKey(owner), JSON.stringify(collection));
    return true;
  } catch {
    return false;
  }
}

export function toggleChart(collection: Collection, chart: ChartEntry, selected: boolean): Collection {
  if (!selected) return removeChart(collection, chart.key);
  if (collection.entries.some((entry) => entry.key === chart.key)) return collection;
  const entry = {
    key: chart.key, region: chart.region, songId: chart.songId, title: chart.title,
    artist: chart.artist, genre: chart.genre, jacket: chart.jacket, type: chart.type,
    difficultyIndex: chart.difficultyIndex, difficulty: chart.difficulty, status: chart.status,
    level: chart.level, constant: chart.constant, version: chart.version, comment: "", tags: [],
  };
  const entries = [...collection.entries, entry];
  return { ...collection, entries };
}

export function removeChart(collection: Collection, key: string): Collection {
  const entries = collection.entries.filter((entry) => entry.key !== key);
  return { ...collection, entries, manualOrder: entries.length > 0 && collection.manualOrder };
}

export function moveChart(collection: Collection, source: string, target: string): Collection {
  const from = collection.entries.findIndex((entry) => entry.key === source);
  const to = collection.entries.findIndex((entry) => entry.key === target);
  if (from < 0 || to < 0 || from === to) return collection;
  const entries = [...collection.entries];
  entries.splice(to, 0, entries.splice(from, 1)[0]);
  return { ...collection, entries, manualOrder: true };
}

export function moveChartToIndex(collection: Collection, key: string, targetIndex: number): Collection {
  const from = collection.entries.findIndex((entry) => entry.key === key);
  if (from < 0) return collection;
  const to = Math.max(0, Math.min(collection.entries.length - 1, targetIndex));
  if (from === to) return collection;
  const entries = [...collection.entries];
  entries.splice(to, 0, entries.splice(from, 1)[0]);
  return { ...collection, entries, manualOrder: true };
}

export interface BackupParseResult {
  entries: CollectionEntry[];
  scores: Collection["scores"];
  invalidCount: number;
  duplicateInFile: number;
}

export function parseCollectionBackup(text: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(t("JSON 格式有误。"));
  }
  const items = Array.isArray((parsed as { items?: unknown })?.items)
    ? (parsed as { items: unknown[] }).items
    : Array.isArray((parsed as { entries?: unknown })?.entries)
      ? (parsed as { entries: unknown[] }).entries
      : null;
  if (!items || !items.length) throw new Error(t("备份文件中找不到有效的清单谱面。"));
  const entries: CollectionEntry[] = [];
  const scores: Collection["scores"] = {};
  const seen = new Set<string>();
  let invalidCount = 0;
  let duplicateInFile = 0;
  for (const raw of items) {
    if (!raw || typeof raw !== "object") {
      invalidCount += 1;
      continue;
    }
    const item = raw as Partial<CollectionEntry> & { scoreSnapshot?: Partial<ScoreSnapshot> };
    const { key, region, songId, title, type, difficultyIndex, difficulty, status, constant } = item;
    if (
      typeof key !== "string"
      || typeof region !== "string" || !allowedRegions.has(region)
      || typeof songId !== "string" || !songId || songId.length > 120
      || typeof title !== "string" || title.length > 350
      || typeof type !== "string" || !allowedTypes.has(type)
      || typeof difficulty !== "string" || !difficulty || difficulty.length > 48
      || (difficultyIndex !== null && (typeof difficultyIndex !== "number" || !Number.isInteger(difficultyIndex) || difficultyIndex < 0 || difficultyIndex > 4))
      || typeof status !== "string" || !allowedStatuses.has(status)
      || (constant !== null && (typeof constant !== "number" || !Number.isFinite(constant)))
    ) {
      invalidCount += 1;
      continue;
    }
    const expectedKey = JSON.stringify([region, songId, type, difficultyIndex ?? difficulty]);
    if (key !== expectedKey) {
      invalidCount += 1;
      continue;
    }
    if (seen.has(key)) {
      duplicateInFile += 1;
      continue;
    }
    seen.add(key);
    const jacket = typeof item.jacket === "string" && item.jacket.length <= 330 && allowedJacketHost.test(item.jacket)
      ? item.jacket
      : null;
    entries.push({
      key,
      region: region as CollectionEntry["region"],
      songId,
      title,
      artist: typeof item.artist === "string" && item.artist.length <= 350 ? item.artist : null,
      genre: typeof item.genre === "string" && item.genre.length <= 100 ? item.genre : null,
      jacket,
      type: type as CollectionEntry["type"],
      difficultyIndex,
      difficulty,
      status: status as CollectionEntry["status"],
      level: typeof item.level === "string" && item.level.length <= 16 ? item.level : null,
      constant,
      version: typeof item.version === "string" && item.version.length <= 100 ? item.version : null,
      comment: typeof item.comment === "string" ? item.comment.slice(0, 30000) : "",
      tags: normalizeTags(item.tags),
    });
    if (
      item.scoreSnapshot
      && typeof item.scoreSnapshot.achievement === "number"
      && Number.isFinite(item.scoreSnapshot.achievement)
      && item.scoreSnapshot.achievement >= 0
      && item.scoreSnapshot.achievement <= 101
      && typeof item.scoreSnapshot.source === "string"
      && allowedSources.has(item.scoreSnapshot.source)
    ) {
      const fc = normalizeFc(item.scoreSnapshot.fc);
      scores[key] = {
        source: item.scoreSnapshot.source as ScoreSnapshot["source"],
        achievement: item.scoreSnapshot.achievement,
        ...(fc ? { fc } : {}),
      };
    }
  }
  if (!entries.length) {
    throw new Error(invalidCount > 0
      ? t("备份文件包含 {count} 条无效谱面，已拒绝导入。请确认导出文件完整且未被篡改。", { count: invalidCount })
      : t("备份文件中找不到有效的清单谱面。"));
  }
  return { entries, scores, invalidCount, duplicateInFile };
}

export function downloadCollection(entries: CollectionEntry[], scores: Collection["scores"] = {}) {
  const region = entries.every((entry) => entry.region === entries[0]?.region) ? entries[0]?.region : null;
  const content = {
    schemaVersion: 1,
    title: t("我的推荐清单"),
    region,
    items: entries.map((entry, sortOrder) => {
      const scoreSnapshot = scores[entry.key];
      return { ...entry, sortOrder, ...(scoreSnapshot ? { scoreSnapshot } : {}) };
    }),
  };
  downloadFile(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }), `${siteName}-list.json`);
}

export function downloadFile(file: Blob, filename: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
