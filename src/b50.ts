import type { ChartEntry } from "./catalog";
import type { ScoreSnapshot } from "./collection";
import { achievementRank, apBonus, chartRating, fcLabel, fcRank } from "./rating";

export interface B50Entry {
  entry: ChartEntry;
  score: ScoreSnapshot;
  rating: number;
  isB15: boolean;
  rank: string;
  fcLabel: string;
  apBonus: number;
}

export interface B50Summary {
  total: number;
  b35Total: number;
  b15Total: number;
  b35: B50Entry[];
  b15: B50Entry[];
  b35Keys: Set<string>;
  b15Keys: Set<string>;
  b35Floor: number | null;
  b15Floor: number | null;
  apCount: number;
  sssPlusCount: number;
  b15Versions: string[];
  scoredCount: number;
}

export interface NearMissChart {
  entry: ChartEntry;
  score: ScoreSnapshot;
  kind: "sssPlus" | "ap";
  gain: number;
  currentRating: number;
  targetRating: number;
}

export interface RatingPlate {
  label: string;
  bg: [string, string];
  ink: string;
  border: string;
}

const ratingPlates: Array<{ min: number; plate: RatingPlate }> = [
  { min: 15000, plate: { label: "RAINBOW", bg: ["#ff8db8", "#65d9c6"], ink: "#092522", border: "#ffda69" } },
  { min: 14500, plate: { label: "PLATINUM", bg: ["#f7e8a4", "#fff4c9"], ink: "#3d2f07", border: "#e2bf54" } },
  { min: 14000, plate: { label: "GOLD", bg: ["#ffd96b", "#ffb84d"], ink: "#3b2300", border: "#f59e0b" } },
  { min: 13000, plate: { label: "SILVER", bg: ["#d7e4ec", "#eef5f9"], ink: "#1b303d", border: "#98b4c4" } },
  { min: 12000, plate: { label: "BRONZE", bg: ["#e3a87c", "#f3c7a2"], ink: "#3a1e0a", border: "#c77d48" } },
  { min: 10000, plate: { label: "PURPLE", bg: ["#c5a3f5", "#e2d0ff"], ink: "#291447", border: "#9b6ee6" } },
  { min: 7000, plate: { label: "RED", bg: ["#f89b9b", "#ffc2c2"], ink: "#471111", border: "#e06262" } },
  { min: 4000, plate: { label: "YELLOW", bg: ["#ffe680", "#fff4b8"], ink: "#3d3000", border: "#d9b426" } },
  { min: 2000, plate: { label: "GREEN", bg: ["#98e8bd", "#c6f7dc"], ink: "#0d3826", border: "#3db87e" } },
  { min: 1000, plate: { label: "BLUE", bg: ["#93cef8", "#c5e6ff"], ink: "#0e2d47", border: "#4da3e3" } },
  { min: 0, plate: { label: "WHITE", bg: ["#eef3f1", "#ffffff"], ink: "#18332c", border: "#b8cfc6" } },
];

export function ratingPlate(total: number): RatingPlate {
  for (const tier of ratingPlates) {
    if (total >= tier.min) return tier.plate;
  }
  return ratingPlates[ratingPlates.length - 1].plate;
}

function compareB50(a: B50Entry, b: B50Entry): number {
  return b.rating - a.rating
    || b.score.achievement - a.score.achievement
    || fcRank(b.score.fc) - fcRank(a.score.fc)
    || (b.entry.constant ?? 0) - (a.entry.constant ?? 0)
    || a.entry.title.localeCompare(b.entry.title, "zh-CN");
}

export function computeB50(
  entries: ChartEntry[],
  scores: Record<string, ScoreSnapshot>,
  b15VersionList: string[],
): B50Summary {
  const b15Set = new Set(b15VersionList);
  const oldPool: B50Entry[] = [];
  const newPool: B50Entry[] = [];
  let scoredCount = 0;

  for (const entry of entries) {
    if (entry.status !== "active" || entry.type === "utage" || entry.type === "utage2p") continue;
    const score = scores[entry.key];
    if (!score) continue;
    scoredCount += 1;
    const rating = chartRating(entry.constant, score.achievement, score.fc);
    if (rating === null) continue;
    const isB15 = entry.version !== null && b15Set.has(entry.version);
    const item: B50Entry = {
      entry,
      score,
      rating,
      isB15,
      rank: achievementRank(score.achievement),
      fcLabel: fcLabel(score.fc),
      apBonus: apBonus(score.fc),
    };
    if (isB15) newPool.push(item);
    else oldPool.push(item);
  }

  oldPool.sort(compareB50);
  newPool.sort(compareB50);

  const b35 = oldPool.slice(0, 35);
  const b15 = newPool.slice(0, 15);
  const b35Total = b35.reduce((sum, item) => sum + item.rating, 0);
  const b15Total = b15.reduce((sum, item) => sum + item.rating, 0);
  const all50 = [...b35, ...b15];

  return {
    total: b35Total + b15Total,
    b35Total,
    b15Total,
    b35,
    b15,
    b35Keys: new Set(b35.map((item) => item.entry.key)),
    b15Keys: new Set(b15.map((item) => item.entry.key)),
    b35Floor: b35.length >= 35 ? b35[34].rating : null,
    b15Floor: b15.length >= 15 ? b15[14].rating : null,
    apCount: all50.filter((item) => item.apBonus > 0).length,
    sssPlusCount: all50.filter((item) => item.score.achievement >= 100.5).length,
    b15Versions: b15VersionList,
    scoredCount,
  };
}

/**
 * 计算单张谱面打到目标分（默认 SSS+ 100.5%）时，对当前 B50 总分的净涨幅。
 * 若已在 B35/B15 内则计算差值；若不在则与对应池地板分对比（池未满则地板按 0 计）。
 */
export function computeRatingGain(
  entry: ChartEntry,
  score: ScoreSnapshot | undefined,
  summary: B50Summary,
  isB15: boolean,
  targetAchievement = 100.5,
  targetFc?: "ap",
): number {
  if (entry.status !== "active" || entry.type === "utage" || entry.type === "utage2p" || entry.constant === null) {
    return 0;
  }
  const targetRt = chartRating(entry.constant, targetAchievement, targetFc);
  if (targetRt === null) return 0;

  const inPool = isB15 ? summary.b15Keys.has(entry.key) : summary.b35Keys.has(entry.key);
  if (inPool && score) {
    const currentRt = chartRating(entry.constant, score.achievement, score.fc) ?? 0;
    return Math.max(0, targetRt - currentRt);
  }
  const floor = isB15 ? (summary.b15Floor ?? 0) : (summary.b35Floor ?? 0);
  return Math.max(0, targetRt - floor);
}

/**
 * 找出「临门一脚」最容易提分的谱面：
 * 1) 100.0% ~ 100.4999%（差一点 SSS+）
 * 2) >= 100.5% 但尚未 AP（刷成 AP 可白拿 2027 AP+1）
 */
export function findNearMissCharts(
  entries: ChartEntry[],
  scores: Record<string, ScoreSnapshot>,
  summary: B50Summary,
  limit = 10,
): NearMissChart[] {
  const b15Set = new Set(summary.b15Versions);
  const candidates: NearMissChart[] = [];

  for (const entry of entries) {
    if (entry.status !== "active" || entry.type === "utage" || entry.type === "utage2p" || entry.constant === null) continue;
    const score = scores[entry.key];
    if (!score) continue;
    const isB15 = entry.version !== null && b15Set.has(entry.version);
    const currentRating = chartRating(entry.constant, score.achievement, score.fc) ?? 0;

    if (score.achievement >= 100.0 && score.achievement < 100.5) {
      const gain = computeRatingGain(entry, score, summary, isB15, 100.5);
      if (gain > 0) {
        candidates.push({
          entry,
          score,
          kind: "sssPlus",
          gain,
          currentRating,
          targetRating: chartRating(entry.constant, 100.5) ?? currentRating,
        });
      }
    } else if (score.achievement >= 100.5 && apBonus(score.fc) === 0) {
      const gain = computeRatingGain(entry, score, summary, isB15, 100.5, "ap");
      if (gain > 0) {
        candidates.push({
          entry,
          score,
          kind: "ap",
          gain,
          currentRating,
          targetRating: chartRating(entry.constant, 100.5, "ap") ?? currentRating,
        });
      }
    }
  }

  candidates.sort((a, b) =>
    b.gain - a.gain
    || b.score.achievement - a.score.achievement
    || (b.entry.constant ?? 0) - (a.entry.constant ?? 0),
  );
  return candidates.slice(0, limit);
}
