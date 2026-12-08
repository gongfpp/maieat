import { compareCharts } from "./catalog";
import type { ChartEntry } from "./catalog";
import { t } from "./i18n";
import { siteName } from "./site";

export type CollectionEntry = Omit<ChartEntry, "searchText" | "aliases"> & { comment: string; tags: string[] };
export interface ScoreSnapshot {
  source: "lxns" | "diving-fish" | "generic";
  achievement: number;
}
export interface Collection {
  entries: CollectionEntry[];
  manualOrder: boolean;
  scores: Record<string, ScoreSnapshot>;
}

export function mergeScores(current: Collection["scores"], incoming: Collection["scores"]) {
  let merged = current;
  for (const [key, score] of Object.entries(incoming)) {
    if ((current[key]?.achievement ?? -1) >= score.achievement) continue;
    if (merged === current) merged = { ...current };
    merged[key] = score;
  }
  return merged;
}

const storageKey = "maipick.collection.v1";

export function readCollection(): Collection {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.entries) && typeof saved.manualOrder === "boolean") {
        return { entries: saved.entries, manualOrder: saved.manualOrder, scores: saved.scores ?? {} };
      }
    }
  } catch {
    // A blocked or unavailable browser store still allows an in-memory list.
  }
  return { entries: [], manualOrder: false, scores: {} };
}

export function saveCollection(collection: Collection) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(collection));
    return true;
  } catch {
    return false;
  }
}

export function toggleChart(collection: Collection, chart: ChartEntry): Collection {
  if (collection.entries.some((entry) => entry.key === chart.key)) return removeChart(collection, chart.key);
  const entry = {
    key: chart.key, region: chart.region, songId: chart.songId, title: chart.title,
    artist: chart.artist, genre: chart.genre, jacket: chart.jacket, type: chart.type,
    difficultyIndex: chart.difficultyIndex, difficulty: chart.difficulty, status: chart.status,
    level: chart.level, constant: chart.constant, version: chart.version, comment: "", tags: [],
  };
  const entries = [...collection.entries, entry];
  if (!collection.manualOrder) entries.sort(compareCharts);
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
