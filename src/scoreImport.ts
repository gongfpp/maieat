import Papa from "papaparse";
import { difficulties, normalizeQuery } from "./catalog";
import type { ChartEntry, ChartType, Region } from "./catalog";
import { t } from "./i18n";
import { normalizeFc } from "./rating";
import type { ScoreSnapshot } from "./collection";

type Row = Record<string, unknown>;
export type ScoreSource = ScoreSnapshot["source"];
export const sourceLabels: Record<ScoreSource, string> = { lxns: t("落雪"), "diving-fish": t("水鱼"), generic: t("通用谱面表") };
export interface ScoreMatch {
  input: string;
  score: ScoreSnapshot | null;
  chart: ChartEntry | null;
  status: "exact" | "fuzzy" | "unmatched";
  reason: string;
}

function readRows(value: string): unknown[] {
  const text = value.trim().replace(/^\uFEFF/, "");
  if (!text) throw new Error(t("请上传文件或粘贴成绩。"));
  if (text.startsWith("{") || text.startsWith("[")) {
    let payload: unknown;
    try { payload = JSON.parse(text); } catch { throw new Error(t("JSON 格式有误。")); }
    for (let depth = 0; depth < 3; depth += 1) {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") break;
      const object = payload as Row;
      if (Array.isArray(object.sd) && Array.isArray(object.dx)) return [...object.sd, ...object.dx];
      if (Array.isArray(object.standard) && Array.isArray(object.dx)) return [...object.standard, ...object.dx];
      if (object.achievements !== undefined || object.achievement !== undefined) return [object];
      payload = object.records ?? object.scores ?? object.data ?? object.charts;
    }
    throw new Error(t("JSON 中找不到成绩记录。"));
  }
  const parsed = Papa.parse<Row>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (name) => name.trim().toLowerCase(),
  });
  if (parsed.errors.some((error) => error.type === "Quotes" || error.type === "FieldMismatch")) {
    throw new Error(t("CSV 的引号或列数有误。"));
  }
  return parsed.data;
}

function valueText(value: unknown) {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  return "";
}

function readType(value: unknown, buddy: unknown): ChartType | null {
  const type = valueText(value).toLowerCase();
  if (["sd", "std", "standard", "标准"].includes(type)) return "standard";
  if (["dx", "deluxe"].includes(type)) return "dx";
  if (["utage2p", "buddy", "宴会场双人"].includes(type) || (type === "utage" && (buddy === true || buddy === "true"))) return "utage2p";
  if (["utage", "宴会场"].includes(type)) return "utage";
  return null;
}

function difficultyToken(value: unknown) {
  const text = normalizeQuery(valueText(value));
  if (/^[0-4]$/.test(text)) return Number(text);
  const index = difficulties.findIndex((name) => normalizeQuery(name) === text);
  return index < 0 ? text.replace(/^[【\[]|[】\]]$/g, "") : index;
}

export function matchScores(value: string, source: ScoreSource, region: Region, entries: ChartEntry[]): ScoreMatch[] {
  const rows = readRows(value);
  if (!rows.length || rows.length > 12500) throw new Error(t("每次导入需要 1 至 12,500 条成绩。"));
  const byId = new Map<string, ChartEntry[]>();
  const byName = new Map<string, ChartEntry[]>();
  for (const chart of entries) {
    byId.set(chart.songId, [...(byId.get(chart.songId) ?? []), chart]);
    for (const name of new Set([chart.title, ...chart.aliases].map(normalizeQuery))) {
      if (name) byName.set(name, [...(byName.get(name) ?? []), chart]);
    }
  }
  return rows.map((row, index) => {
    const fields = row && typeof row === "object" ? row as Row : {};
    const id = valueText(fields.song_id ?? fields.songid ?? fields.id);
    const title = valueText(fields.title ?? fields.song_name ?? fields["曲名"]);
    const artist = valueText(fields.artist ?? fields["艺术家"]);
    const type = readType(fields.type ?? fields.chart_type ?? fields.song_type ?? fields["谱面类型"], fields.is_buddy);
    const difficulty = difficultyToken((type === "utage" || type === "utage2p")
      ? fields.kanji ?? fields.difficulty ?? fields["难度"]
      : fields.level_index ?? fields.difficulty_index ?? fields.difficulty ?? fields["难度"]);
    const rawScore = valueText(fields.achievements ?? fields.achievement ?? fields["达成率"]).replace(/[%％]$/, "");
    const achievement = Number(rawScore);
    const fc = normalizeFc(fields.fc ?? fields.full_combo ?? fields["连击"]);
    const input = title || id || t("第 {index} 条", { index: index + 1 });
    const rawRegion = valueText(fields.region ?? fields["区服"]).toLowerCase();
    const rowRegion = rawRegion === "国服" ? "cn" : rawRegion === "日服" ? "jp" : rawRegion;
    const score: ScoreSnapshot | null = rawScore && Number.isFinite(achievement) && achievement >= 0 && achievement <= 101
      ? { source, achievement, ...(fc ? { fc } : {}) } : null;
    const unmatched = (reason: string): ScoreMatch => ({ input, score, chart: null, status: "unmatched", reason });
    if (!score) return unmatched(t("达成率无效"));
    if (rowRegion && rowRegion !== region) return unmatched(t("区服与所选曲库不一致"));
    if (!type || difficulty === "") return unmatched(t("缺少谱面类型或难度"));
    const signature = (chart: ChartEntry) => chart.type === type
      && (chart.difficultyIndex ?? difficultyToken(chart.difficulty)) === difficulty
      && (!artist || normalizeQuery(chart.artist ?? "") === normalizeQuery(artist));
    const titleKey = normalizeQuery(title);
    if (id && source !== "diving-fish") {
      const numericId = Number(id);
      const altId = Number.isInteger(numericId) && numericId > 10000 && numericId < 100000 ? String(numericId % 10000) : "";
      const idCandidates = byId.get(id) ?? (altId ? byId.get(altId) : undefined) ?? [];
      const identified = idCandidates.filter(signature);
      if (identified.length === 1 && (!titleKey || [identified[0].title, ...identified[0].aliases].some((name) => normalizeQuery(name) === titleKey))) {
        return { input, score, chart: identified[0], status: "exact", reason: t("区服、曲目 ID、类型和难度一致") };
      }
    }
    const named = (byName.get(titleKey) ?? []).filter(signature);
    if (named.length === 1) return { input, score, chart: named[0], status: "fuzzy", reason: t("曲名或别名唯一匹配，需确认") };
    return unmatched(named.length ? t("有多个同名谱面") : t("找不到对应谱面"));
  });
}
