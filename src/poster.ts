import { getBlurredBackdrop, face, lines, loadJacketCached, rounded, roundRectPath, strokeRounded, wrap } from "./posterDrawing";
import { drawQrCode } from "./qrcode";
import { checkMark } from "./record";
import { createSleeve } from "./sleeve";
import { chartTagById, chartTagGroups, sortChartTagIds } from "./chartTags";
import { difficultyColors } from "./chartTheme";
import { displayTitle, levelRank, regions, types } from "./catalog";
import type { Region } from "./catalog";
import type { CollectionEntry, ScoreSnapshot } from "./collection";
import { locale, t } from "./i18n";
import { jacketUrl, loadJackets } from "./jackets";
import { canvasToPngBlob, encodePng, indexPngBands, MAX_SINGLE_CANVAS_PIXELS, PNG_BAND_HEIGHT } from "./png";
import { achievementRank, chartRating, fcLabel, targetRatings } from "./rating";
import { posterDomain, siteName } from "./site";

const margin = 26;
const gap = 12;
const insetLeft = 16;
const insetRight = 13;
const insetTop = 13;
const insetBottom = 13;
const jacketSize = 80;
const textOffset = insetLeft + jacketSize + 14;

const indexFont = `800 12px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
const titleFont = `800 20px ${face}`;
const pillFont = `750 13px ${face}`;
const typePillFont = `700 12px ${face}`;
const chartTagFont = `700 11.5px ${face}`;
const statFont = `650 12.5px ${face}`;
const scoreFont = `800 12.5px ${face}`;
const commentFont = `500 16.5px ${face}`;
const tagFont = `700 13.5px ${face}`;
const summaryPillFont = `700 13px ${face}`;

const chartTagStyles = {
  pattern: { bg: "rgba(56, 189, 248, 0.22)", border: "rgba(125, 211, 252, 0.45)", ink: "#bae6fd" },
  difficulty: { bg: "rgba(129, 140, 248, 0.24)", border: "rgba(165, 180, 252, 0.48)", ink: "#c7d2fe" },
  evaluation: { bg: "rgba(232, 121, 249, 0.22)", border: "rgba(240, 171, 252, 0.45)", ink: "#f5d0fe" },
} as const;

const themes = {
  cn: {
    pageStops: ["#071f20", "#0b2c2c", "#111e2b"] as const,
    headerStops: ["#103f37", "#135949", "#247562"] as const,
    headerBorder: "#3c5f68",
    strip: "#ffdb73",
    subtitle: "#9ee3d0",
    statPillBg: "#0f1d22",
    statPillBorder: "#355862",
    statPillInk: "#e4f7f1",
    scorePillBg: "#0f1d22",
    scorePillBorder: "#4e4268",
    scorePillInk: "#ffdb73",
    clearPillBg: "#0f1d22",
    clearPillBorder: "#2f6b5a",
    clearPillInk: "#93f2cf",
    placeholderBg: "#1a2f36",
    placeholderInk: "#8ed4c2",
    footerBorder: "#2c4650",
    footerInk: "#93b6b0",
  },
  jp: {
    pageStops: ["#141226", "#1e1b38", "#241936"] as const,
    headerStops: ["#24204b", "#373364", "#405070"] as const,
    headerBorder: "#53487a",
    strip: "#f4b9ff",
    subtitle: "#d3c2ff",
    statPillBg: "#141229",
    statPillBorder: "#4b4373",
    statPillInk: "#ece8ff",
    scorePillBg: "#141229",
    scorePillBorder: "#5a4573",
    scorePillInk: "#f4b9ff",
    clearPillBg: "#141229",
    clearPillBorder: "#4f687a",
    clearPillInk: "#b2ecff",
    placeholderBg: "#262047",
    placeholderInk: "#d3c2ff",
    footerBorder: "#3b325c",
    footerInk: "#b6add6",
  },
};
type Theme = typeof themes[Region];

interface DifficultyPalette {
  badge: string;
  badgeInk: string;
  badgeBorder?: string;
  neon: string;
  border: string;
  pillBg: string;
  pillBorder: string;
  pillInk: string;
}

function paletteFor(index: number | null): DifficultyPalette {
  const { stripe, ink, isRemaster } = difficultyColors(index);
  if (isRemaster) {
    return {
      badge: "#e6d8f5",
      badgeInk: "#581c87",
      badgeBorder: "#b794f4",
      neon: "#d4bce9",
      border: "rgba(212, 188, 233, 0.65)",
      pillBg: "rgba(230, 216, 245, 0.92)",
      pillBorder: "#b794f4",
      pillInk: "#581c87",
    };
  }
  return {
    badge: ink,
    badgeInk: "#ffffff",
    neon: stripe,
    border: stripe + "70",
    pillBg: stripe + "30",
    pillBorder: stripe + "70",
    pillInk: "#f4faf9",
  };
}

interface Label { text: string; left: number; top: number }
interface ChartTagPill {
  text: string;
  width: number;
  group: "pattern" | "difficulty" | "evaluation";
}

interface Card {
  entry: CollectionEntry;
  trackNumber: string;
  width: number;
  palette: DifficultyPalette;
  title: string[];
  diffPill: string;
  diffPillWidth: number;
  typePill: string;
  typePillWidth: number;
  chartTagPills: ChartTagPill[];
  targetText: string;
  scoreMain: string;
  scoreMainWidth: number;
  scoreRt: string;
  scoreRtWidth: number;
  scorePillWidth: number;
  zone1Height: number;
  comment: string[];
  labels: Label[];
  zone3Height: number;
  height: number;
}

interface PlacedCard {
  x: number;
  y: number;
  card: Card;
}

interface GroupHeader {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  countText: string;
  palette: DifficultyPalette;
}

interface HeaderPill {
  text: string;
  width: number;
  bg: string;
  border: string;
  ink: string;
}

export interface PosterOptions {
  title?: string;
  scores?: Record<string, ScoreSnapshot>;
  groupByLevel?: boolean;
  tagsByKey?: Record<string, number[]>;
  showChartTags?: boolean;
  qrUrl?: string;
}

export interface PosterImage {
  region: Region;
  file: File;
  columns: number;
  columnStep: number;
  cards: Array<{ x: number; y: number; width: number; height: number }>;
  width: number;
  height: number;
}

function labelLayout(context: CanvasRenderingContext2D, tags: string[], noteWidth: number) {
  context.font = tagFont;
  let left = 0;
  let top = 0;
  return tags.flatMap((tag) => wrap(context, "#" + tag, noteWidth).map((text) => {
    const width = Math.ceil(context.measureText(text).width);
    if (left > 0 && left + width > noteWidth) {
      top += 20;
      left = 0;
    }
    const label = { text, left, top };
    left += width + 10;
    return label;
  }));
}

function buildChartTagPills(context: CanvasRenderingContext2D, tagIds: readonly number[] | undefined, maxWidth: number): ChartTagPill[] {
  const sorted = sortChartTagIds(tagIds);
  if (!sorted.length) return [];
  context.font = chartTagFont;
  const pills: ChartTagPill[] = [];
  let used = 0;
  for (const id of sorted.slice(0, 4)) {
    const def = chartTagById(id);
    if (!def) continue;
    const text = def[locale];
    const width = Math.ceil(context.measureText(text).width) + 12;
    const gapWidth = pills.length ? 5 : 0;
    if (pills.length && used + gapWidth + width > maxWidth) break;
    pills.push({ text, width, group: chartTagGroups[def.groupId].key });
    used += gapWidth + width;
  }
  return pills;
}

function measureCard(
  context: CanvasRenderingContext2D,
  entry: CollectionEntry,
  orderIndex: number,
  cardWidth: number,
  score?: ScoreSnapshot,
  chartTagIds?: readonly number[],
): Card {
  const textWidth = cardWidth - textOffset - insetRight;
  const boxWidth = cardWidth - insetLeft - insetRight;
  const noteWidth = boxWidth - 26;
  const palette = paletteFor(entry.difficultyIndex);
  const trackNumber = String(orderIndex + 1).padStart(2, "0");

  context.font = titleFont;
  const title = wrap(context, displayTitle(entry.title), textWidth - 68);

  context.font = pillFont;
  const diffPill = `${entry.difficulty} · Lv. ${entry.level ?? "—"}`;
  const diffPillWidth = Math.ceil(context.measureText(diffPill).width) + 14;

  context.font = typePillFont;
  const typePill = t(types[entry.type]);
  const typePillWidth = Math.ceil(context.measureText(typePill).width) + 12;

  const chartTagPills = buildChartTagPills(context, chartTagIds, textWidth);

  const targets = targetRatings(entry.constant);
  const targetText = targets ? `AP ${targets.ap} · SSS+ ${targets.sssPlus} · SSS ${targets.sss}` : "";

  let scoreMain = "";
  let scoreMainWidth = 0;
  let scoreRt = "";
  let scoreRtWidth = 0;
  let scorePillWidth = 0;
  if (score) {
    const rt = chartRating(entry.constant, score.achievement, score.fc);
    const rank = achievementRank(score.achievement);
    const fc = fcLabel(score.fc);
    const prefix = localeScorePrefix();
    scoreMain = `${prefix}${score.achievement.toFixed(4)}% (${fc ? `${rank} · ${fc}` : rank})`;
    context.font = scoreFont;
    scoreMainWidth = Math.ceil(context.measureText(scoreMain).width);
    if (rt !== null) {
      scoreRt = `Rt ${rt}`;
      scoreRtWidth = Math.ceil(context.measureText(scoreRt).width);
    }
    scorePillWidth = Math.min(textWidth, scoreMainWidth + (scoreRt ? 8 + scoreRtWidth : 0) + 16);
  }

  let rightColBottom = insetTop + Math.max(26, title.length * 25) + 7 + 23;
  if (chartTagPills.length) rightColBottom += 24;
  if (targetText) rightColBottom += 19;
  if (scoreMain) rightColBottom += 30;
  const zone1Height = Math.max(insetTop + jacketSize, rightColBottom);

  context.font = commentFont;
  const comment = wrap(context, entry.comment, noteWidth);
  const labels = labelLayout(context, entry.tags, noteWidth);
  const hasNote = comment.length > 0 || labels.length > 0;
  const noteInnerHeight = (comment.length ? comment.length * 24 : 0)
    + (comment.length && labels.length ? 7 : 0)
    + (labels.length ? labels[labels.length - 1].top + 18 : 0);
  const zone3Height = hasNote ? noteInnerHeight + 18 : 0;

  const height = zone1Height
    + (zone3Height ? 11 + zone3Height : 0)
    + insetBottom;

  return {
    entry,
    trackNumber,
    width: cardWidth,
    palette,
    title,
    diffPill,
    diffPillWidth,
    typePill,
    typePillWidth,
    chartTagPills,
    targetText,
    scoreMain,
    scoreMainWidth,
    scoreRt,
    scoreRtWidth,
    scorePillWidth,
    zone1Height,
    comment,
    labels,
    zone3Height,
    height,
  };
}

function localeScorePrefix() {
  return document.documentElement.lang.startsWith("zh") ? "我的 " : "";
}

function drawJacket(context: CanvasRenderingContext2D, theme: Theme, title: string, x: number, y: number, image?: HTMLImageElement) {
  rounded(context, x, y, jacketSize, jacketSize, 9, theme.placeholderBg);
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.save();
    roundRectPath(context, x, y, jacketSize, jacketSize, 9);
    context.clip();
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, x, y, jacketSize, jacketSize);
    context.restore();
  } else {
    context.font = `700 28px ${face}`;
    context.fillStyle = theme.placeholderInk;
    context.textAlign = "center";
    context.fillText(Array.from(title.trim())[0] ?? "♪", x + jacketSize / 2, y + 48);
    context.textAlign = "left";
  }
  strokeRounded(context, x, y, jacketSize, jacketSize, 9, "rgba(255, 255, 255, 0.22)", 1.25);
}

function paintCard(
  context: CanvasRenderingContext2D,
  theme: Theme,
  placed: PlacedCard,
  image?: HTMLImageElement,
  backdrop?: HTMLCanvasElement,
) {
  const { x, y, card } = placed;
  const { palette } = card;
  const width = card.width;
  const height = card.height;
  const boxWidth = width - insetLeft - insetRight;

  context.save();
  roundRectPath(context, x, y, width, height, 13);
  context.clip();

  context.fillStyle = "#151d24";
  context.fillRect(x, y, width, height);

  if (backdrop) {
    const scale = Math.max(width / backdrop.width, height / backdrop.height) * 1.15;
    const drawW = backdrop.width * scale;
    const drawH = backdrop.height * scale;
    const drawX = x + (width - drawW) / 2;
    const drawY = y + (height - drawH) / 2;
    context.save();
    context.globalAlpha = 0.40;
    context.imageSmoothingEnabled = true;
    context.drawImage(backdrop, drawX, drawY, drawW, drawH);
    context.restore();
  }

  const overlay = context.createLinearGradient(x, y, x + width, y + height);
  overlay.addColorStop(0, "rgba(14, 22, 28, 0.88)");
  overlay.addColorStop(1, "rgba(22, 28, 40, 0.78)");
  context.fillStyle = overlay;
  context.fillRect(x, y, width, height);

  rounded(context, x, y + height * .14, 5, height * .72, 2.5, palette.neon);
  context.restore();

  strokeRounded(context, x, y, width, height, 13, palette.border, 1.25);

  drawJacket(context, theme, card.entry.title, x + insetLeft, y + insetTop, image);
  rounded(context, x + insetLeft + 4, y + insetTop + 4, 26, 19, 5, "rgba(12, 23, 28, 0.84)");
  strokeRounded(context, x + insetLeft + 4, y + insetTop + 4, 26, 19, 5, "rgba(255, 219, 115, 0.42)", 1);
  context.font = indexFont;
  context.fillStyle = "#baf0e3";
  context.textAlign = "center";
  context.fillText(card.trackNumber, x + insetLeft + 17, y + insetTop + 17);
  context.textAlign = "left";

  const left = x + textOffset;
  context.font = titleFont;
  context.fillStyle = "#ffffff";
  context.textAlign = "left";
  lines(context, card.title, left, y + insetTop + 19, 25);

  rounded(context, x + width - insetRight - 58, y + insetTop, 58, 28, 7, palette.badge);
  if (palette.badgeBorder) {
    strokeRounded(context, x + width - insetRight - 58, y + insetTop, 58, 28, 7, palette.badgeBorder, 1.5);
  }
  context.textAlign = "center";
  context.font = `800 17px ${face}`;
  context.fillStyle = palette.badgeInk;
  context.fillText(card.entry.constant?.toFixed(1) ?? "—", x + width - insetRight - 29, y + insetTop + 20);
  context.textAlign = "left";

  const pillY = y + insetTop + Math.max(26, card.title.length * 25) + 7;
  rounded(context, left, pillY, card.diffPillWidth, 23, 6, palette.pillBg);
  strokeRounded(context, left, pillY, card.diffPillWidth, 23, 6, palette.pillBorder, 1);
  context.font = pillFont;
  context.fillStyle = palette.pillInk;
  context.fillText(card.diffPill, left + 7, pillY + 16);

  const typeX = left + card.diffPillWidth + 6;
  rounded(context, typeX, pillY, card.typePillWidth, 23, 6, "rgba(255, 255, 255, 0.10)");
  strokeRounded(context, typeX, pillY, card.typePillWidth, 23, 6, "rgba(255, 255, 255, 0.16)", 1);
  context.font = typePillFont;
  context.fillStyle = "#cfe9e2";
  context.fillText(card.typePill, typeX + 6, pillY + 16);

  let infoY = pillY + 23;
  if (card.chartTagPills.length) {
    let tagX = left;
    const tagY = infoY + 5;
    context.font = chartTagFont;
    for (const pill of card.chartTagPills) {
      const style = chartTagStyles[pill.group];
      rounded(context, tagX, tagY, pill.width, 19, 9.5, style.bg);
      strokeRounded(context, tagX, tagY, pill.width, 19, 9.5, style.border, 1);
      context.fillStyle = style.ink;
      context.fillText(pill.text, tagX + 6, tagY + 13.5);
      tagX += pill.width + 5;
    }
    infoY += 24;
  }

  if (card.targetText) {
    context.font = statFont;
    context.fillStyle = "#8fc7ba";
    context.fillText(card.targetText, left, infoY + 15.5);
    infoY += 19;
  }

  if (card.scoreMain) {
    const scoreY = infoY + 6;
    rounded(context, left, scoreY, card.scorePillWidth, 24, 6, "rgba(16, 133, 96, 0.35)");
    strokeRounded(context, left, scoreY, card.scorePillWidth, 24, 6, "rgba(80, 227, 178, 0.45)", 1);
    context.font = scoreFont;
    context.fillStyle = "#8cf5cf";
    context.fillText(card.scoreMain, left + 8, scoreY + 16.5);
    if (card.scoreRt) {
      context.fillStyle = "#ffdb73";
      context.fillText(card.scoreRt, left + 8 + card.scoreMainWidth + 8, scoreY + 16.5);
    }
  }

  if (card.zone3Height > 0) {
    const noteTop = y + card.zone1Height + 11;
    rounded(context, x + insetLeft, noteTop, boxWidth, card.zone3Height, 9, "rgba(255, 255, 255, 0.10)");
    strokeRounded(context, x + insetLeft, noteTop, boxWidth, card.zone3Height, 9, "rgba(158, 232, 208, 0.24)", 1);
    rounded(context, x + insetLeft + 2, noteTop + 6, 3, card.zone3Height - 12, 2, theme.strip);

    let cursorY = noteTop + 9;
    if (card.comment.length) {
      context.font = commentFont;
      context.fillStyle = "#f5fbf9";
      lines(context, card.comment, x + insetLeft + 14, cursorY + 17, 24);
      cursorY += card.comment.length * 24 + 7;
    }
    if (card.labels.length) {
      context.font = tagFont;
      context.fillStyle = "#a4f2d7";
      for (const label of card.labels) {
        context.fillText(label.text, x + insetLeft + 14 + label.left, cursorY + 13 + label.top);
      }
    }
  }
}

function paintGroupHeader(context: CanvasRenderingContext2D, theme: Theme, group: GroupHeader) {
  context.save();
  roundRectPath(context, group.x, group.y, group.width, group.height, 9);
  context.clip();
  context.fillStyle = "rgba(255, 255, 255, 0.07)";
  context.fillRect(group.x, group.y, group.width, group.height);
  context.fillStyle = group.palette.badge;
  context.fillRect(group.x, group.y, 5, group.height);
  context.restore();

  strokeRounded(context, group.x, group.y, group.width, group.height, 9, group.palette.border, 1);

  context.font = `800 16px ${face}`;
  context.fillStyle = "#ffffff";
  context.textAlign = "left";
  context.fillText(group.label, group.x + 16, group.y + 23.5);

  context.font = `650 13.5px ${face}`;
  context.fillStyle = theme.subtitle;
  context.textAlign = "right";
  context.fillText(group.countText, group.x + group.width - 14, group.y + 23);
  context.textAlign = "left";
}

function buildHeaderPills(
  context: CanvasRenderingContext2D,
  theme: Theme,
  entries: CollectionEntry[],
  scores?: Record<string, ScoreSnapshot>,
): HeaderPill[] {
  const pills: HeaderPill[] = [];
  const constants = entries.flatMap((entry) => entry.constant !== null ? [entry.constant] : []);
  if (constants.length) {
    const min = Math.min(...constants);
    const max = Math.max(...constants);
    const avgConstant = (constants.reduce((sum, value) => sum + value, 0) / constants.length).toFixed(1);
    const text = min === max
      ? t("定数 {value}", { value: min.toFixed(1) })
      : t("定数 {min} – {max} · 均定 {avg}", { min: min.toFixed(1), max: max.toFixed(1), avg: avgConstant });
    context.font = summaryPillFont;
    pills.push({
      text,
      width: Math.ceil(context.measureText(text).width) + 20,
      bg: theme.statPillBg,
      border: theme.statPillBorder,
      ink: theme.statPillInk,
    });
  }

  if (scores) {
    let matchedCount = 0;
    let sumAchievement = 0;
    let maxRating: number | null = null;
    let sssPlusCount = 0;
    let apCount = 0;
    for (const entry of entries) {
      const score = scores[entry.key];
      if (!score) continue;
      matchedCount += 1;
      sumAchievement += score.achievement;
      if (score.achievement >= 100.5) sssPlusCount += 1;
      if (score.fc === "ap" || score.fc === "app") apCount += 1;
      const rt = chartRating(entry.constant, score.achievement, score.fc);
      if (rt !== null) maxRating = maxRating === null ? rt : Math.max(maxRating, rt);
    }
    if (matchedCount > 0) {
      const avg = (sumAchievement / matchedCount).toFixed(4);
      const text = maxRating !== null
        ? t("最高 Rt {max} · 我的均分 {avg}%", { max: maxRating, avg })
        : t("我的均分 {avg}%", { avg });
      context.font = summaryPillFont;
      pills.push({
        text,
        width: Math.ceil(context.measureText(text).width) + 20,
        bg: theme.scorePillBg,
        border: theme.scorePillBorder,
        ink: theme.scorePillInk,
      });

      if (sssPlusCount > 0 || apCount > 0) {
        const parts: string[] = [];
        if (sssPlusCount > 0) parts.push(`SSS+ ${sssPlusCount}/${matchedCount}`);
        if (apCount > 0) parts.push(`AP ${apCount}`);
        const clearText = parts.join(" · ");
        context.font = summaryPillFont;
        pills.push({
          text: clearText,
          width: Math.ceil(context.measureText(clearText).width) + 20,
          bg: theme.clearPillBg,
          border: theme.clearPillBorder,
          ink: theme.clearPillInk,
        });
      }
    }
  }
  return pills;
}

function levelGroups(entries: CollectionEntry[]) {
  const levelBuckets = new Map<string, CollectionEntry[]>();
  for (const entry of entries) {
    const levelKey = entry.level ?? "";
    const bucket = levelBuckets.get(levelKey);
    if (bucket) bucket.push(entry);
    else levelBuckets.set(levelKey, [entry]);
  }
  return [...levelBuckets.entries()].sort(
    ([a], [b]) => levelRank(b || null) - levelRank(a || null),
  );
}

export async function createPoster(
  region: Region,
  entries: CollectionEntry[],
  signal: AbortSignal,
  options?: string | PosterOptions,
): Promise<PosterImage> {
  await Promise.all([document.fonts.ready, loadJackets(region)]);
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false });
  if (!context || !entries.length) throw new Error("无法生成推荐图。");

  const resolved = typeof options === "string" ? { title: options } : (options ?? {});
  const heading = (resolved.title ?? "").trim() || t("推荐你吃这些歌！");
  const scores = resolved.scores;
  const groupByLevel = Boolean(resolved.groupByLevel);
  const tagsByKey = resolved.showChartTags === false ? undefined : resolved.tagsByKey;
  const qrUrl = resolved.qrUrl?.trim() || undefined;
  const count = entries.length;
  const columns = count <= 12 ? 1 : count <= 36 ? 2 : 3;
  const baseCardWidth = columns === 1 ? 640 : columns === 2 ? 460 : 440;
  const innerWidth = columns * baseCardWidth + (columns - 1) * gap;
  const width = innerWidth + margin * 2;
  const theme = themes[region];
  const entryIndex = new Map(entries.map((entry, idx) => [entry.key, idx]));

  const headerPills = buildHeaderPills(context, theme, entries, scores);
  if (count <= 5) {
    return createSleeve(context, region, entries, heading, scores, headerPills.map(p => p.text),
      groupByLevel ? levelGroups(entries) : undefined, signal, tagsByKey, qrUrl);
  }
  const pillsTotalWidth = headerPills.reduce((sum, pill) => sum + pill.width, 0) + Math.max(0, headerPills.length - 1) * 8;
  const stackHeaderPills = headerPills.length > 0 && (columns === 1 || innerWidth - 92 - pillsTotalWidth - 20 < 280);
  const headerBoxHeight = stackHeaderPills ? 124 : 90;
  const headerTop = margin;
  const headerBottom = headerTop + headerBoxHeight;
  const contentTop = headerBottom + 16;

  const placedCards: PlacedCard[] = [];
  const groupHeaders: GroupHeader[] = [];

  const placeMasonry = (groupEntries: CollectionEntry[], startTop: number, colCount: number, colWidth: number) => {
    const colTops = new Array<number>(colCount).fill(startTop);
    for (const entry of groupEntries) {
      let bestCol = 0;
      for (let col = 1; col < colCount; col += 1) {
        if (colTops[col] < colTops[bestCol]) bestCol = col;
      }
      const card = measureCard(
        context,
        entry,
        entryIndex.get(entry.key) ?? 0,
        colWidth,
        scores?.[entry.key],
        tagsByKey?.[entry.key],
      );
      placedCards.push({
        x: margin + bestCol * (colWidth + gap),
        y: colTops[bestCol],
        card,
      });
      colTops[bestCol] += card.height + gap;
    }
    return Math.max(...colTops) - gap;
  };

  let cursorY = contentTop;
  let cardsBottom = contentTop;
  if (groupByLevel) {
    for (const [levelKey, groupEntries] of levelGroups(entries)) {
      const groupPalette = paletteFor(groupEntries[0]?.difficultyIndex ?? null);
      groupHeaders.push({
        x: margin,
        y: cursorY,
        width: innerWidth,
        height: 36,
        label: levelKey ? `Lv. ${levelKey}` : t("未定级"),
        countText: groupEntries.length === 1 ? t("1 张谱面") : t("{count} 张谱面", { count: groupEntries.length }),
        palette: groupPalette,
      });
      cursorY += 36 + 10;
      const groupCols = Math.min(columns, groupEntries.length);
      const groupColWidth = Math.floor((innerWidth - (groupCols - 1) * gap) / groupCols);
      cardsBottom = placeMasonry(groupEntries, cursorY, groupCols, groupColWidth);
      cursorY = cardsBottom + 18;
    }
  } else {
    cardsBottom = placeMasonry(entries, cursorY, columns, baseCardWidth);
  }
  const footerHeight = qrUrl ? 166 : 64;
  const height = cardsBottom + footerHeight;

  // 一次性并行预加载所有封面图与吉祥物（并复用跨渲染缓存），消除旧版按 256px 分带串行等待网络/解码的瓶颈
  const uniqueUrls = new Set<string>();
  for (const { card } of placedCards) {
    const url = jacketUrl(card.entry);
    if (url) uniqueUrls.add(url);
  }
  const images = new Map<string, HTMLImageElement | undefined>();
  const blurredBackdrops = new Map<string, HTMLCanvasElement | undefined>();
  const [mascotImg] = await Promise.all([
    loadJacketCached(`${import.meta.env.BASE_URL}mascot/eat.png`, signal),
    ...[...uniqueUrls].map(async (url) => {
      const img = await loadJacketCached(url, signal);
      images.set(url, img);
      if (img) blurredBackdrops.set(url, getBlurredBackdrop(url, img));
    }),
  ]);
  signal.throwIfAborted();

  const paintRegion = (targetCtx: CanvasRenderingContext2D, bandTop: number, bandHeight: number,
    headers: GroupHeader[], cards: PlacedCard[]) => {
    const bandBottom = bandTop + bandHeight;
    const background = targetCtx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, theme.pageStops[0]);
    background.addColorStop(0.55, theme.pageStops[1]);
    background.addColorStop(1, theme.pageStops[2]);
    targetCtx.fillStyle = background;
    targetCtx.fillRect(0, bandTop, width, bandHeight);

    if (bandTop < headerBottom) {
      const headerGradient = targetCtx.createLinearGradient(margin, headerTop, width - margin, headerBottom);
      headerGradient.addColorStop(0, theme.headerStops[0]);
      headerGradient.addColorStop(0.6, theme.headerStops[1]);
      headerGradient.addColorStop(1, theme.headerStops[2]);
      rounded(targetCtx, margin, headerTop, innerWidth, headerBoxHeight, 14, headerGradient);
      strokeRounded(targetCtx, margin, headerTop, innerWidth, headerBoxHeight, 14, theme.headerBorder, 1.25);

      targetCtx.save();
      roundRectPath(targetCtx, margin, headerTop, innerWidth, headerBoxHeight, 14);
      targetCtx.clip();
      targetCtx.lineWidth = 1.5;
      targetCtx.strokeStyle = "#ffffff22";
      for (let r = 44; r < 242; r += 14) {
        targetCtx.beginPath();
        targetCtx.arc(width - margin - 72, headerBottom + 20, r, 0, 2 * Math.PI);
        targetCtx.stroke();
      }
      checkMark(targetCtx, margin + 39, headerTop + 44, 18, theme.subtitle, theme.strip);
      targetCtx.restore();

      const titleX = margin + 74;
      const maxTitleWidth = stackHeaderPills
        ? innerWidth - 92
        : innerWidth - 92 - (pillsTotalWidth > 0 ? pillsTotalWidth + 20 : 0);
      let headingSize = 27;
      targetCtx.font = `800 ${headingSize}px ${face}`;
      while (headingSize > 18 && targetCtx.measureText(heading).width > maxTitleWidth) {
        headingSize -= 1;
        targetCtx.font = `800 ${headingSize}px ${face}`;
      }
      targetCtx.fillStyle = "#ffffff";
      targetCtx.textAlign = "left";
      targetCtx.fillText(heading, titleX, headerTop + 44, maxTitleWidth);

      targetCtx.font = `600 14px ${face}`;
      targetCtx.fillStyle = theme.subtitle;
      const countText = count === 1 ? t("1 张谱面") : t("{count} 张谱面", { count });
      targetCtx.fillText(`${t(regions[region])} · ${countText} · ${posterDomain}`, titleX, headerTop + 68, maxTitleWidth);

      if (headerPills.length > 0) {
        let pillX = stackHeaderPills ? margin + 22 : width - margin - 16 - pillsTotalWidth;
        const pillY = stackHeaderPills ? headerTop + 82 : headerTop + 31;
        targetCtx.font = summaryPillFont;
        for (const pill of headerPills) {
          rounded(targetCtx, pillX, pillY, pill.width, 28, 8, pill.bg);
          strokeRounded(targetCtx, pillX, pillY, pill.width, 28, 8, pill.border, 1);
          targetCtx.fillStyle = pill.ink;
          targetCtx.fillText(pill.text, pillX + 10, pillY + 18.5);
          pillX += pill.width + 8;
        }
      }
    }

    for (const header of headers) paintGroupHeader(targetCtx, theme, header);
    for (const placed of cards) {
      const url = jacketUrl(placed.card.entry);
      paintCard(
        targetCtx,
        theme,
        placed,
        url ? images.get(url) : undefined,
        url ? blurredBackdrops.get(url) : undefined,
      );
    }

    if (bandBottom > cardsBottom + 8) {
      const footerLineY = cardsBottom + 16;
      targetCtx.strokeStyle = theme.footerBorder;
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      targetCtx.moveTo(margin, footerLineY);
      targetCtx.lineTo(width - margin, footerLineY);
      targetCtx.stroke();

      const footerText = `${posterDomain} · ${t("由 {site} 生成", { site: siteName })}`;
      if (qrUrl) {
        const qrSize = 132;
        const qrX = width - margin - qrSize;
        const qrY = footerLineY + 12;
        drawQrCode(targetCtx, qrUrl, qrX, qrY, qrSize, { radius: 10, border: theme.footerBorder });

        const leftX = margin;
        const textMaxW = qrX - leftX - 18;
        if (mascotImg) {
          const stamp = 42;
          targetCtx.drawImage(mascotImg, leftX, footerLineY + 56, stamp, stamp);
          const copyX = leftX + stamp + 14;
          const copyW = Math.max(120, textMaxW - stamp - 14);
          targetCtx.font = `750 16.5px ${face}`;
          targetCtx.fillStyle = "#f2fbf8";
          targetCtx.textAlign = "left";
          targetCtx.fillText(t("扫码在 maieat 查看完整歌单与推荐理由"), copyX, footerLineY + 74, copyW);
          targetCtx.font = `650 13.5px ${face}`;
          targetCtx.fillStyle = theme.footerInk;
          targetCtx.fillText(footerText, copyX, footerLineY + 97, copyW);
        } else {
          targetCtx.font = `750 16.5px ${face}`;
          targetCtx.fillStyle = "#f2fbf8";
          targetCtx.textAlign = "left";
          targetCtx.fillText(t("扫码在 maieat 查看完整歌单与推荐理由"), leftX, footerLineY + 74, textMaxW);
          targetCtx.font = `650 13.5px ${face}`;
          targetCtx.fillStyle = theme.footerInk;
          targetCtx.fillText(footerText, leftX, footerLineY + 97, textMaxW);
        }
      } else {
        targetCtx.font = `650 14.5px ${face}`;
        targetCtx.fillStyle = theme.footerInk;
        if (mascotImg) {
          const textW = targetCtx.measureText(footerText).width;
          const stamp = 28;
          const totalW = stamp + 8 + textW;
          const startX = (width - totalW) / 2;
          targetCtx.drawImage(mascotImg, startX, footerLineY + 9, stamp, stamp);
          targetCtx.textAlign = "left";
          targetCtx.fillText(footerText, startX + stamp + 8, footerLineY + 28);
        } else {
          targetCtx.textAlign = "center";
          targetCtx.fillText(footerText, width / 2, footerLineY + 28);
          targetCtx.textAlign = "left";
        }
      }
    }
  };

  let file: Blob;
  if (width * height <= MAX_SINGLE_CANVAS_PIXELS) {
    // 快速路径：单画布一次绘制 + 浏览器原生 C++ libpng 编码，避免 GPU->CPU getImageData 与 JS 逐像素过滤
    canvas.width = width;
    canvas.height = height;
    try {
      paintRegion(context, 0, height, groupHeaders, placedCards);
      file = await canvasToPngBlob(canvas, signal);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } else {
    // 超长图兜底路径（>1000 万像素）：按 256px 分带流式编码，保护移动端内存不崩溃
    const headerBands = indexPngBands(groupHeaders, header => header.height);
    const cardBands = indexPngBands(placedCards, placed => placed.card.height);
    const bandCanvas = document.createElement("canvas");
    const bandCtx = bandCanvas.getContext("2d", { alpha: false, willReadFrequently: true });
    if (!bandCtx) throw new Error("无法生成推荐图。");
    try {
      file = await encodePng(width, height, async (bandTop, bandHeight) => {
        bandCanvas.width = width;
        bandCanvas.height = bandHeight;
        bandCtx.translate(0, -bandTop);
        const band = bandTop / PNG_BAND_HEIGHT;
        paintRegion(bandCtx, bandTop, bandHeight, headerBands[band] ?? [], cardBands[band] ?? []);
        return bandCtx.getImageData(0, 0, width, bandHeight);
      }, signal);
    } finally {
      bandCanvas.width = 0;
      bandCanvas.height = 0;
    }
  }

  return { region, columns, columnStep: baseCardWidth + gap,
    cards: placedCards.map(({ x, y, card }) => ({ x, y, width: card.width, height: card.height })),
    file: new File([file], `${siteName}-${region}.png`, { type: file.type }), width, height };
}
