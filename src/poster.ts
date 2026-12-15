import { difficultyColors } from "./chartTheme";
import { displayTitle, levelRank, regions, types } from "./catalog";
import type { Region } from "./catalog";
import type { CollectionEntry, ScoreSnapshot } from "./collection";
import { t } from "./i18n";
import { jacketUrl, loadJackets } from "./jackets";
import { encodePng } from "./png";
import { achievementRank, chartRating, targetRatings } from "./rating";
import { posterDomain, siteName } from "./site";

const face = '"Microsoft YaHei UI", "PingFang SC", "Hiragino Sans", sans-serif';
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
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
const statFont = `650 12.5px ${face}`;
const scoreFont = `800 12.5px ${face}`;
const commentFont = `500 16.5px ${face}`;
const tagFont = `700 13.5px ${face}`;
const summaryPillFont = `700 13px ${face}`;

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
    placeholderBg: "#262047",
    placeholderInk: "#d3c2ff",
    footerBorder: "#3b325c",
    footerInk: "#b6add6",
  },
};
type Theme = typeof themes[Region];

interface DifficultyPalette {
  badge: string;
  neon: string;
  border: string;
  pillBg: string;
  pillBorder: string;
  pillInk: string;
}

function paletteFor(index: number | null): DifficultyPalette {
  const { stripe, ink } = difficultyColors(index);
  return {
    badge: ink, neon: stripe, border: stripe + "70",
    pillBg: stripe + "30", pillBorder: stripe + "70", pillInk: "#f4faf9",
  };
}

interface Label { text: string; left: number; top: number }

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

function wrapTokens(text: string): string[] {
  const tokens: string[] = [];
  const pattern = /[A-Za-z0-9][A-Za-z0-9'’./+-]*[.,!?:;)]?|\s+/g;
  let lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      for (const { segment } of graphemes.segment(text.slice(lastIndex, index))) {
        tokens.push(segment);
      }
    }
    tokens.push(match[0]);
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) {
    for (const { segment } of graphemes.segment(text.slice(lastIndex))) {
      tokens.push(segment);
    }
  }
  return tokens;
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  if (!text.trim()) return [];
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = "";
    for (const token of wrapTokens(paragraph)) {
      if (line && context.measureText(line + token).width > width) {
        lines.push(line.trimEnd());
        const next = token.trimStart();
        if (next && context.measureText(next).width > width) {
          line = "";
          for (const { segment } of graphemes.segment(next)) {
            if (line && context.measureText(line + segment).width > width) {
              lines.push(line.trimEnd());
              line = segment.trimStart();
            } else line += segment;
          }
        } else {
          line = next;
        }
      } else if (!line && context.measureText(token.trimStart()).width > width) {
        for (const { segment } of graphemes.segment(token.trimStart())) {
          if (line && context.measureText(line + segment).width > width) {
            lines.push(line.trimEnd());
            line = segment.trimStart();
          } else line += segment;
        }
      } else {
        line += token;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines;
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

function measureCard(context: CanvasRenderingContext2D, entry: CollectionEntry, orderIndex: number, cardWidth: number, score?: ScoreSnapshot): Card {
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

  const targets = targetRatings(entry.constant);
  const targetText = targets ? `SSS+ ${targets.sssPlus} · SSS ${targets.sss}` : "";

  let scoreMain = "";
  let scoreMainWidth = 0;
  let scoreRt = "";
  let scoreRtWidth = 0;
  let scorePillWidth = 0;
  if (score) {
    const rt = chartRating(entry.constant, score.achievement);
    const rank = achievementRank(score.achievement);
    const prefix = localeScorePrefix();
    scoreMain = `${prefix}${score.achievement.toFixed(4)}% (${rank})`;
    context.font = scoreFont;
    scoreMainWidth = Math.ceil(context.measureText(scoreMain).width);
    if (rt !== null) {
      scoreRt = `Rt ${rt}`;
      scoreRtWidth = Math.ceil(context.measureText(scoreRt).width);
    }
    scorePillWidth = Math.min(textWidth, scoreMainWidth + (scoreRt ? 8 + scoreRtWidth : 0) + 16);
  }

  let rightColBottom = insetTop + Math.max(26, title.length * 25) + 7 + 23;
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

function rounded(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, fill: string | CanvasGradient) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  context.fillStyle = fill;
  context.fill();
}

function strokeRounded(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, stroke: string, lineWidth = 1) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  context.strokeStyle = stroke;
  context.lineWidth = lineWidth;
  context.stroke();
}

function lines(context: CanvasRenderingContext2D, text: string[], x: number, y: number, step: number) {
  for (const [index, line] of text.entries()) context.fillText(line, x, y + step * index);
}

function buildBlurredBackdrop(image: HTMLImageElement): HTMLCanvasElement | undefined {
  const size = 128;
  const offscreen = document.createElement("canvas");
  offscreen.width = size;
  offscreen.height = size;
  const ctx = offscreen.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#151d24";
  ctx.fillRect(0, 0, size, size);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (!side) return undefined;
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;
  if ("filter" in ctx && typeof ctx.filter === "string") {
    ctx.filter = "blur(9px) saturate(1.28)";
    ctx.drawImage(image, sx, sy, side, side, -18, -18, size + 36, size + 36);
    ctx.filter = "none";
  } else {
    const tiny = document.createElement("canvas");
    tiny.width = 18;
    tiny.height = 18;
    const tinyCtx = tiny.getContext("2d");
    if (tinyCtx) {
      tinyCtx.drawImage(image, sx, sy, side, side, 0, 0, 18, 18);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tiny, -10, -10, size + 20, size + 20);
    }
  }
  return offscreen;
}

function drawJacket(context: CanvasRenderingContext2D, theme: Theme, title: string, x: number, y: number, image?: HTMLImageElement) {
  rounded(context, x, y, jacketSize, jacketSize, 9, theme.placeholderBg);
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.save();
    context.beginPath();
    context.roundRect(x, y, jacketSize, jacketSize, 9);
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
  context.beginPath();
  context.roundRect(x, y, width, height, 13);
  context.clip();

  context.fillStyle = "#151d24";
  context.fillRect(x, y, width, height);

  if (backdrop) {
    const scale = Math.max(width / backdrop.width, height / backdrop.height);
    const drawW = backdrop.width * scale;
    const drawH = backdrop.height * scale;
    const drawX = x + (width - drawW) / 2;
    const drawY = y + (height - drawH) / 2;
    context.save();
    context.globalAlpha = 0.40;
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
  context.textAlign = "center";
  context.font = `800 17px ${face}`;
  context.fillStyle = "#ffffff";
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
  context.beginPath();
  context.roundRect(group.x, group.y, group.width, group.height, 9);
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

function loadJacket(url: string, signal: AbortSignal) {
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const image = new Image();
    const done = (result?: HTMLImageElement) => {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      image.onload = image.onerror = null;
      if (!result) image.removeAttribute("src");
      resolve(result);
    };
    const stop = () => done();
    const timeout = window.setTimeout(stop, 3_500);
    signal.addEventListener("abort", stop, { once: true });
    image.onload = () => done(image);
    image.onerror = stop;
    image.src = url;
  });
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
    const text = min === max
      ? t("定数 {value}", { value: min.toFixed(1) })
      : t("定数 {min} – {max}", { min: min.toFixed(1), max: max.toFixed(1) });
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
    for (const entry of entries) {
      const score = scores[entry.key];
      if (!score) continue;
      matchedCount += 1;
      sumAchievement += score.achievement;
      const rt = chartRating(entry.constant, score.achievement);
      if (rt !== null) maxRating = maxRating === null ? rt : Math.max(maxRating, rt);
    }
    if (matchedCount > 0) {
      const avg = (sumAchievement / matchedCount).toFixed(4);
      const text = maxRating !== null
        ? t("最高 Rt {max} · 均分 {avg}%", { max: maxRating, avg })
        : t("均分 {avg}%", { avg });
      context.font = summaryPillFont;
      pills.push({
        text,
        width: Math.ceil(context.measureText(text).width) + 20,
        bg: theme.scorePillBg,
        border: theme.scorePillBorder,
        ink: theme.scorePillInk,
      });
    }
  }
  return pills;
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
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context || !entries.length) throw new Error("无法生成推荐图。");

  const resolved = typeof options === "string" ? { title: options } : (options ?? {});
  const heading = (resolved.title ?? "").trim() || t("推荐你吃这些歌！");
  const scores = resolved.scores;
  const groupByLevel = Boolean(resolved.groupByLevel);
  const count = entries.length;
  const columns = count <= 12 ? 1 : count <= 36 ? 2 : 3;
  const baseCardWidth = columns === 1 ? 640 : columns === 2 ? 460 : 440;
  const innerWidth = columns * baseCardWidth + (columns - 1) * gap;
  const width = innerWidth + margin * 2;
  const theme = themes[region];
  const entryIndex = new Map(entries.map((entry, idx) => [entry.key, idx]));

  const headerPills = buildHeaderPills(context, theme, entries, scores);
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
      const card = measureCard(context, entry, entryIndex.get(entry.key) ?? 0, colWidth, scores?.[entry.key]);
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
    const levelBuckets = new Map<string, CollectionEntry[]>();
    for (const entry of entries) {
      const levelKey = entry.level ?? "";
      const bucket = levelBuckets.get(levelKey);
      if (bucket) bucket.push(entry);
      else levelBuckets.set(levelKey, [entry]);
    }
    const sortedGroups = [...levelBuckets.entries()].sort(
      ([a], [b]) => levelRank(b || null) - levelRank(a || null),
    );
    for (const [levelKey, groupEntries] of sortedGroups) {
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
  const footerHeight = 64;
  const height = cardsBottom + footerHeight;

  const jackets = new Map<string, Promise<HTMLImageElement | undefined>>();
  const blurredBackdrops = new Map<string, HTMLCanvasElement | undefined>();

  const file = await encodePng(width, height, async (bandTop, bandHeight) => {
    const bandBottom = bandTop + bandHeight;
    const visibleCards = placedCards.filter(
      ({ y, card }) => y + card.height > bandTop && y < bandBottom,
    );
    const visibleHeaders = groupHeaders.filter(
      (header) => header.y + header.height > bandTop && header.y < bandBottom,
    );

    const images = new Map<string, HTMLImageElement | undefined>();
    const urls = new Set<string>();
    for (const { card } of visibleCards) {
      const url = jacketUrl(card.entry);
      if (url) urls.add(url);
    }
    await Promise.all([...urls].map(async (url) => {
      const pending = jackets.get(url) ?? loadJacket(url, signal);
      jackets.delete(url);
      jackets.set(url, pending);
      const image = await pending;
      images.set(url, image);
      if (image && !blurredBackdrops.has(url)) {
        blurredBackdrops.set(url, buildBlurredBackdrop(image));
      }
    }));
    if (jackets.size > 90) {
      for (const url of jackets.keys()) {
        if (jackets.size <= 90) break;
        jackets.delete(url);
        blurredBackdrops.delete(url);
      }
    }

    canvas.width = width;
    canvas.height = bandHeight;
    context.translate(0, -bandTop);

    const background = context.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, theme.pageStops[0]);
    background.addColorStop(0.55, theme.pageStops[1]);
    background.addColorStop(1, theme.pageStops[2]);
    context.fillStyle = background;
    context.fillRect(0, bandTop, width, bandHeight);

    if (bandTop < headerBottom) {
      const headerGradient = context.createLinearGradient(margin, headerTop, width - margin, headerBottom);
      headerGradient.addColorStop(0, theme.headerStops[0]);
      headerGradient.addColorStop(0.6, theme.headerStops[1]);
      headerGradient.addColorStop(1, theme.headerStops[2]);
      rounded(context, margin, headerTop, innerWidth, headerBoxHeight, 14, headerGradient);
      strokeRounded(context, margin, headerTop, innerWidth, headerBoxHeight, 14, theme.headerBorder, 1.25);

      // Reuse the catalog's record grooves and checked circle on the exported print.
      context.save();
      context.beginPath();
      context.roundRect(margin, headerTop, innerWidth, headerBoxHeight, 14);
      context.clip();
      context.lineWidth = 1.5;
      context.strokeStyle = "#ffffff22";
      for (let r = 44; r < 242; r += 14) {
        context.beginPath();
        context.arc(width - margin - 72, headerBottom + 20, r, 0, 2 * Math.PI);
        context.stroke();
      }
      context.translate(margin + 39, headerTop + 44);
      context.lineCap = "round";
      context.lineJoin = "round";
      context.lineWidth = 3.5;
      context.strokeStyle = theme.subtitle;
      context.beginPath();
      context.arc(0, 0, 18, -.38, 5.35);
      context.moveTo(-8, 0);
      context.lineTo(-2, 6);
      context.lineTo(9, -6);
      context.stroke();
      context.fillStyle = theme.strip;
      context.beginPath();
      context.arc(15, -11, 3.5, 0, Math.PI * 2);
      context.fill();
      context.restore();

      const titleX = margin + 74;
      const maxTitleWidth = stackHeaderPills
        ? innerWidth - 92
        : innerWidth - 92 - (pillsTotalWidth > 0 ? pillsTotalWidth + 20 : 0);
      let headingSize = 27;
      context.font = `800 ${headingSize}px ${face}`;
      while (headingSize > 18 && context.measureText(heading).width > maxTitleWidth) {
        headingSize -= 1;
        context.font = `800 ${headingSize}px ${face}`;
      }
      context.fillStyle = "#ffffff";
      context.textAlign = "left";
      context.fillText(heading, titleX, headerTop + 44, maxTitleWidth);

      context.font = `600 14px ${face}`;
      context.fillStyle = theme.subtitle;
      const countText = count === 1 ? t("1 张谱面") : t("{count} 张谱面", { count });
      context.fillText(`${t(regions[region])} · ${countText} · ${posterDomain}`, titleX, headerTop + 68, maxTitleWidth);

      if (headerPills.length > 0) {
        let pillX = stackHeaderPills ? margin + 22 : width - margin - 16 - pillsTotalWidth;
        const pillY = stackHeaderPills ? headerTop + 82 : headerTop + 31;
        context.font = summaryPillFont;
        for (const pill of headerPills) {
          rounded(context, pillX, pillY, pill.width, 28, 8, pill.bg);
          strokeRounded(context, pillX, pillY, pill.width, 28, 8, pill.border, 1);
          context.fillStyle = pill.ink;
          context.fillText(pill.text, pillX + 10, pillY + 18.5);
          pillX += pill.width + 8;
        }
      }
    }

    for (const header of visibleHeaders) {
      paintGroupHeader(context, theme, header);
    }

    for (const placed of visibleCards) {
      const url = jacketUrl(placed.card.entry);
      paintCard(
        context,
        theme,
        placed,
        url ? images.get(url) : undefined,
        url ? blurredBackdrops.get(url) : undefined,
      );
    }

    if (bandBottom > cardsBottom + 8) {
      const footerLineY = cardsBottom + 16;
      context.strokeStyle = theme.footerBorder;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(margin, footerLineY);
      context.lineTo(width - margin, footerLineY);
      context.stroke();

      context.textAlign = "center";
      context.font = `650 14.5px ${face}`;
      context.fillStyle = theme.footerInk;
      context.fillText(`${posterDomain} · ${t("由 {site} 生成", { site: siteName })}`, width / 2, footerLineY + 28);
      context.textAlign = "left";
    }

    return context.getImageData(0, 0, width, bandHeight);
  }, signal);

  return { region, columns, columnStep: baseCardWidth + gap,
    cards: placedCards.map(({ x, y, card }) => ({ x, y, width: card.width, height: card.height })),
    file: new File([file], `${siteName}-${region}.png`, { type: file.type }), width, height };
}
