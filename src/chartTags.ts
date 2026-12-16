import type { Locale } from "./locales";

export type ChartTagGroupId = 1 | 2 | 3;

export interface ChartTagDef {
  id: number;
  groupId: ChartTagGroupId;
  zh: string;
  en: string;
  ja: string;
}

export const chartTagGroups: Record<ChartTagGroupId, { id: ChartTagGroupId; zh: string; en: string; ja: string; key: "pattern" | "difficulty" | "evaluation" }> = {
  1: { id: 1, zh: "配置", en: "Patterns", ja: "パターン", key: "pattern" },
  2: { id: 2, zh: "难度", en: "Difficulty", ja: "難易度", key: "difficulty" },
  3: { id: 3, zh: "评价", en: "Evaluation", ja: "評価", key: "evaluation" },
};

/**
 * Curated chart tags sourced from DXRating (https://dxrating.net / miruku.dxrating.net/api/v1/tags).
 * Ordered by group (Patterns -> Difficulty -> Evaluation) and practical display priority.
 */
export const chartTags: readonly ChartTagDef[] = [
  // Group 1: Patterns (配置)
  { id: 8, groupId: 1, zh: "交互", en: "Trill", ja: "トリル" },
  { id: 10, groupId: 1, zh: "一笔画", en: "Chain Slide", ja: "一筆書き" },
  { id: 17, groupId: 1, zh: "跳拍", en: "Swing", ja: "ハネリズム" },
  { id: 1, groupId: 1, zh: "错位", en: "Umiyuri", ja: "ウミユリ配置" },
  { id: 6, groupId: 1, zh: "扫键", en: "Swipe", ja: "ながし" },
  { id: 3, groupId: 1, zh: "转圈", en: "Spinning", ja: "回転" },
  { id: 7, groupId: 1, zh: "散打", en: "Scatter", ja: "乱打" },
  { id: 18, groupId: 1, zh: "纵连", en: "Jacks", ja: "縦連" },
  { id: 4, groupId: 1, zh: "绝赞段", en: "Break Section", ja: "絶賛落とし" },
  { id: 19, groupId: 1, zh: "爆发", en: "Burst", ja: "発狂" },
  { id: 20, groupId: 1, zh: "拆弹", en: "Deciphering", ja: "認識難" },
  { id: 24, groupId: 1, zh: "大位移", en: "Jump", ja: "大移動" },
  { id: 9, groupId: 1, zh: "反手", en: "Cross-hand", ja: "出張" },
  { id: 23, groupId: 1, zh: "定拍", en: "Steady Beat", ja: "定拍" },
  // Group 2: Difficulty (难度)
  { id: 11, groupId: 2, zh: "水", en: "Overrated", ja: "逆詐称" },
  { id: 13, groupId: 2, zh: "诈称谱", en: "Underrated", ja: "詐称" },
  // Group 3: Evaluation (评价)
  { id: 14, groupId: 3, zh: "星星谱", en: "Slide-heavy", ja: "スライド譜面" },
  { id: 15, groupId: 3, zh: "键盘谱", en: "Tap-heavy", ja: "タップ譜面" },
  { id: 16, groupId: 3, zh: "底力谱", en: "Foundation", ja: "地力譜面" },
  { id: 21, groupId: 3, zh: "体力谱", en: "Stamina", ja: "体力譜面" },
  { id: 22, groupId: 3, zh: "高物量", en: "Dense", ja: "物量譜面" },
];

const tagMap = new Map<number, ChartTagDef>(chartTags.map((tag) => [tag.id, tag]));
const tagOrder = new Map<number, number>(chartTags.map((tag, index) => [tag.id, index]));

export function chartTagById(id: number): ChartTagDef | undefined {
  return tagMap.get(id);
}

export function chartTagLabel(id: number, locale: Locale): string {
  const def = tagMap.get(id);
  return def ? def[locale] : "";
}

export function sortChartTagIds(ids: readonly number[] | undefined): number[] {
  if (!ids?.length) return [];
  const unique: number[] = [];
  for (const id of ids) {
    if (tagMap.has(id) && !unique.includes(id)) unique.push(id);
  }
  unique.sort((a, b) => (tagOrder.get(a) ?? 999) - (tagOrder.get(b) ?? 999));
  return unique;
}

export function chartTagSearchText(ids: readonly number[] | undefined): string {
  if (!ids?.length) return "";
  const parts: string[] = [];
  for (const id of ids) {
    const def = tagMap.get(id);
    if (def) parts.push(def.zh, def.en, def.ja);
  }
  return parts.join(" ");
}
