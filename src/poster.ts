import { displayTitle, regions, types } from "./catalog";
import type { Region } from "./catalog";
import type { CollectionEntry, ScoreSnapshot } from "./collection";
import { locale, t } from "./i18n";
import { encodePng } from "./png";
import { achievementRank, chartRating, targetRatings } from "./rating";
import { posterDomain, siteName } from "./site";
import { jacketUrl } from "./jackets";

const face = '"Microsoft YaHei UI", "PingFang SC", "Hiragino Sans", sans-serif';
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const margin = 32;
const gap = 14;
const headerHeight = 148;
const footerHeight = 98;
const cardWidth = 424;
const insetLeft = 18;
const insetRight = 14;
const insetTop = 14;
const jacketSize = 96;
const textOffset = insetLeft + jacketSize + 12;
const textWidth = cardWidth - textOffset - insetRight;
const boxWidth = cardWidth - insetLeft - insetRight;
const noteWidth = boxWidth - 24;

const titleFont = `700 21px ${face}`;
const pillFont = `700 13px ${face}`;
const versionFont = `600 13px ${face}`;
const statFont = `650 14px ${face}`;
const scoreFont = `750 13.5px ${face}`;
const commentFont = `400 18.5px ${face}`;
const tagFont = `700 15.5px ${face}`;

const themes = {
  cn: {
    top: "#cdeee9",
    bottom: "#f5e4cc",
    accent: "#146b60",
    detail: "#fed582",
    ink: "#1a3833",
    border: "#75b7a8",
    badge: "#d2efdc",
    statBg: "#edf8f3",
    statBorder: "#c5e4d6",
  },
  jp: {
    top: "#e5e3fa",
    bottom: "#dedff7",
    accent: "#4d3990",
    detail: "#e8b9f0",
    ink: "#392a59",
    border: "#aaa0d1",
    badge: "#e5d9fc",
    statBg: "#f2effc",
    statBorder: "#d7cef0",
  },
};
type Theme = typeof themes[Region];

interface DifficultyPalette {
  ink: string;
  bg: string;
  badge: string;
  border: string;
}

const difficultyPalettes: Record<string, DifficultyPalette> = {
  "0": { ink: "#1e6b3a", bg: "#d7f4dc", badge: "#278748", border: "#8ccca0" },
  "1": { ink: "#8f520d", bg: "#fff0cf", badge: "#d4831b", border: "#e3ba70" },
  "2": { ink: "#a82947", bg: "#fde1e5", badge: "#d94563", border: "#eaa0af" },
  "3": { ink: "#6133a0", bg: "#eee2fc", badge: "#8348c9", border: "#c0a1e6" },
  "4": { ink: "#572f96", bg: "#f4edff", badge: "#9c6fe0", border: "#b896e8" },
  party: { ink: "#254e7c", bg: "#dcebfa", badge: "#3872b4", border: "#95bce3" },
};

function paletteFor(difficultyIndex: number | null): DifficultyPalette {
  return difficultyPalettes[String(difficultyIndex ?? "party")] ?? difficultyPalettes.party;
}

interface Label { text: string; left: number; top: number }
interface Card {
  entry: CollectionEntry;
  palette: DifficultyPalette;
  title: string[];
  version: string[];
  diffPill: string;
  diffPillWidth: number;
  typePill: string;
  typePillWidth: number;
  targetText: string;
  targetWidth: number;
  scoreText: string;
  scoreWidth: number;
  statStacked: boolean;
  zone1Height: number;
  zone2Height: number;
  comment: string[];
  labels: Label[];
  zone3Height: number;
  height: number;
}
interface Row { cards: Card[]; top: number; height: number }

export interface PosterOptions {
  title?: string;
  scores?: Record<string, ScoreSnapshot>;
}

export interface PosterImage {
  region: Region;
  file: File;
  width: number;
  height: number;
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  if (!text.trim()) return [];
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = "";
    for (const { segment } of graphemes.segment(paragraph)) {
      if (line && context.measureText(line + segment).width > width) {
        lines.push(line.trimEnd());
        line = segment.trimStart();
      } else line += segment;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function labelLayout(context: CanvasRenderingContext2D, tags: string[]) {
  context.font = tagFont;
  let left = 0;
  let top = 0;
  return tags.flatMap((tag) => wrap(context, "#" + tag, noteWidth).map((text) => {
    const width = Math.ceil(context.measureText(text).width);
    if (left + width > noteWidth) {
      top += 22;
      left = 0;
    }
    const label = { text, left, top };
    left += width + 12;
    return label;
  }));
}

function measureCard(context: CanvasRenderingContext2D, entry: CollectionEntry, score?: ScoreSnapshot): Card {
  const palette = paletteFor(entry.difficultyIndex);
  context.font = titleFont;
  const title = wrap(context, displayTitle(entry.title), textWidth - 62);
  context.font = versionFont;
  const version = wrap(context, entry.version ?? "", jacketSize);

  context.font = pillFont;
  const diffPill = `${entry.difficulty} · Lv. ${entry.level ?? "—"}`;
  const diffPillWidth = Math.ceil(context.measureText(diffPill).width) + 14;
  const typePill = t(types[entry.type]);
  const typePillWidth = Math.ceil(context.measureText(typePill).width) + 12;

  const targets = targetRatings(entry.constant);
  const targetText = targets
    ? (locale === "zh" ? `鸟+ ${targets.sssPlus} · 鸟 ${targets.sss}` : `SSS+ ${targets.sssPlus} · SSS ${targets.sss}`)
    : "";
  context.font = statFont;
  const targetWidth = targetText ? Math.ceil(context.measureText(targetText).width) : 0;

  let scoreText = "";
  let scoreWidth = 0;
  if (score) {
    const rt = chartRating(entry.constant, score.achievement);
    const rank = achievementRank(score.achievement);
    const prefix = locale === "zh" ? "我的 " : "";
    scoreText = `${prefix}${score.achievement.toFixed(2)}% (${rank})${rt !== null ? ` · Rt ${rt}` : ""}`;
    context.font = scoreFont;
    scoreWidth = Math.ceil(context.measureText(scoreText).width) + 14;
  }

  const statStacked = Boolean(targetText && scoreText && targetWidth + scoreWidth + 28 > boxWidth);
  const zone2Height = (!targetText && !scoreText) ? 0 : statStacked ? 62 : 34;

  context.font = commentFont;
  const comment = wrap(context, entry.comment, noteWidth);
  const labels = labelLayout(context, entry.tags);
  const hasNote = comment.length > 0 || labels.length > 0;
  const noteInnerHeight = (comment.length ? comment.length * 25 : 0)
    + (comment.length && labels.length ? 6 : 0)
    + (labels.length ? labels[labels.length - 1].top + 21 : 0);
  const zone3Height = hasNote ? noteInnerHeight + 18 : 0;

  const leftColBottom = insetTop + jacketSize + (version.length ? 4 + version.length * 16 : 0);
  const rightColBottom = insetTop + 4 + title.length * 26 + 6 + 24;
  const zone1Height = Math.max(leftColBottom, rightColBottom);
  const totalHeight = zone1Height
    + (zone2Height ? 10 + zone2Height : 0)
    + (zone3Height ? 8 + zone3Height : 0)
    + 14;

  return {
    entry,
    palette,
    title,
    version,
    diffPill,
    diffPillWidth,
    typePill,
    typePillWidth,
    targetText,
    targetWidth,
    scoreText,
    scoreWidth,
    statStacked,
    zone1Height,
    zone2Height,
    comment,
    labels,
    zone3Height,
    height: totalHeight,
  };
}

function rounded(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, fill: string) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  context.fillStyle = fill;
  context.fill();
}

function lines(context: CanvasRenderingContext2D, text: string[], x: number, y: number, step: number) {
  for (const [index, line] of text.entries()) context.fillText(line, x, y + step * index);
}

function drawJacket(context: CanvasRenderingContext2D, theme: Theme, title: string, x: number, y: number, image?: HTMLImageElement) {
  rounded(context, x, y, jacketSize, jacketSize, 9, theme.badge);
  if (!image) {
    context.font = `700 32px ${face}`;
    context.fillStyle = theme.accent;
    context.textAlign = "center";
    context.fillText(Array.from(title.trim())[0] ?? "♪", x + jacketSize / 2, y + 60);
    context.textAlign = "left";
    return;
  }
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  context.save();
  context.clip();
  context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, x, y, jacketSize, jacketSize);
  context.restore();
}

function paintCard(context: CanvasRenderingContext2D, theme: Theme, card: Card, x: number, y: number, height: number, image?: HTMLImageElement) {
  const { palette } = card;
  rounded(context, x, y, cardWidth, height, 13, "#ffffff");
  context.save();
  context.beginPath();
  context.roundRect(x, y, cardWidth, height, 13);
  context.clip();
  context.fillStyle = palette.badge;
  context.fillRect(x, y, 6, height);
  context.restore();
  context.beginPath();
  context.roundRect(x, y, cardWidth, height, 13);
  context.strokeStyle = palette.border;
  context.lineWidth = 1.25;
  context.stroke();

  drawJacket(context, theme, card.entry.title, x + insetLeft, y + insetTop, image);

  const left = x + textOffset;
  context.font = titleFont;
  context.fillStyle = theme.ink;
  lines(context, card.title, left, y + insetTop + 21, 26);

  rounded(context, x + cardWidth - insetRight - 54, y + insetTop, 54, 27, 7, palette.badge);
  context.textAlign = "center";
  context.font = `750 17px ${face}`;
  context.fillStyle = "#ffffff";
  context.fillText(card.entry.constant?.toFixed(1) ?? "—", x + cardWidth - insetRight - 27, y + insetTop + 20);

  if (card.version.length) {
    context.font = versionFont;
    context.fillStyle = theme.accent;
    lines(context, card.version, x + insetLeft + jacketSize / 2, y + insetTop + jacketSize + 15, 16);
  }
  context.textAlign = "left";

  const pillY = y + insetTop + 4 + card.title.length * 26 + 5;
  rounded(context, left, pillY, card.diffPillWidth, 23, 6, palette.bg);
  context.font = pillFont;
  context.fillStyle = palette.ink;
  context.fillText(card.diffPill, left + 7, pillY + 16);

  const typeX = left + card.diffPillWidth + 6;
  rounded(context, typeX, pillY, card.typePillWidth, 23, 6, "#eef6f2");
  context.fillStyle = "#2b5b4d";
  context.fillText(card.typePill, typeX + 6, pillY + 16);

  let cursorY = y + card.zone1Height + 10;

  if (card.zone2Height > 0) {
    rounded(context, x + insetLeft, cursorY, boxWidth, card.zone2Height, 8, theme.statBg);
    context.beginPath();
    context.roundRect(x + insetLeft, cursorY, boxWidth, card.zone2Height, 8);
    context.strokeStyle = theme.statBorder;
    context.lineWidth = 1;
    context.stroke();

    if (card.targetText) {
      context.font = statFont;
      context.fillStyle = theme.ink;
      context.fillText(card.targetText, x + insetLeft + 10, cursorY + 22);
    }

    if (card.scoreText) {
      const scoreY = card.statStacked ? cursorY + 32 : cursorY + 5;
      const scoreX = card.statStacked || !card.targetText
        ? x + insetLeft + 10
        : x + cardWidth - insetRight - 10 - card.scoreWidth;
      rounded(context, scoreX, scoreY, card.scoreWidth, 24, 6, "#d3f2e1");
      context.font = scoreFont;
      context.fillStyle = "#0b5e45";
      context.fillText(card.scoreText, scoreX + 7, scoreY + 17);
    }

    cursorY += card.zone2Height + 8;
  }

  if (card.zone3Height > 0) {
    rounded(context, x + insetLeft, cursorY, boxWidth, card.zone3Height, 8, "#fdf8ec");
    context.beginPath();
    context.roundRect(x + insetLeft, cursorY, boxWidth, card.zone3Height, 8);
    context.strokeStyle = "#ead9ab";
    context.lineWidth = 1;
    context.stroke();

    let noteY = cursorY + 9;
    if (card.comment.length) {
      context.font = commentFont;
      context.fillStyle = theme.ink;
      lines(context, card.comment, x + insetLeft + 12, noteY + 18, 25);
      noteY += card.comment.length * 25 + 6;
    }
    if (card.labels.length) {
      context.font = tagFont;
      context.fillStyle = theme.accent;
      for (const label of card.labels) {
        context.fillText(label.text, x + insetLeft + 12 + label.left, noteY + 15 + label.top);
      }
    }
  }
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

export async function createPoster(
  region: Region,
  entries: CollectionEntry[],
  signal: AbortSignal,
  options?: string | PosterOptions,
): Promise<PosterImage> {
  await document.fonts.ready;
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context || !entries.length) throw new Error("无法生成推荐图。");
  const resolved = typeof options === "string" ? { title: options } : (options ?? {});
  const heading = (resolved.title ?? "").trim() || "推荐你吃这些歌！";
  const scores = resolved.scores;
  const count = entries.length;
  const columns = count === 1 ? 1 : count <= 6 ? 2 : count <= 15 ? 3 : count <= 24 ? 4 : Math.min(9, Math.max(5, Math.ceil(Math.sqrt(count / 3))));
  const width = columns * cardWidth + (columns - 1) * gap + margin * 2;
  const theme = themes[region];
  const rows: Row[] = [];
  let top = headerHeight;
  for (let index = 0; index < count; index += columns) {
    const cards = entries.slice(index, index + columns).map((entry) => measureCard(context, entry, scores?.[entry.key]));
    const height = Math.max(...cards.map((card) => card.height));
    rows.push({ cards, top, height });
    top += height + gap;
  }
  const height = top + footerHeight;
  const jackets = new Map<string, Promise<HTMLImageElement | undefined>>();
  let firstRow = 0;

  const file = await encodePng(width, height, async (bandTop, bandHeight) => {
    while (firstRow < rows.length && rows[firstRow].top + rows[firstRow].height <= bandTop) firstRow += 1;
    const visible: Row[] = [];
    for (let index = firstRow; index < rows.length && rows[index].top < bandTop + bandHeight; index += 1) visible.push(rows[index]);
    const images = new Map<string, HTMLImageElement | undefined>();
    const urls = new Set<string>();
    for (const row of visible) {
      for (const { entry } of row.cards) {
        const url = jacketUrl(entry);
        if (url) urls.add(url);
      }
    }
    await Promise.all([...urls].map(async (url) => {
      const image = jackets.get(url) ?? loadJacket(url, signal);
      jackets.delete(url);
      jackets.set(url, image);
      images.set(url, await image);
    }));
    if (jackets.size > 90) {
      for (const url of jackets.keys()) {
        if (jackets.size <= 90) break;
        jackets.delete(url);
      }
    }
    canvas.width = width;
    canvas.height = bandHeight;
    context.translate(0, -bandTop);
    const background = context.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, theme.top);
    background.addColorStop(1, theme.bottom);
    context.fillStyle = background;
    context.fillRect(0, bandTop, width, bandHeight);
    if (bandTop === 0) {
      context.fillStyle = theme.accent;
      context.fillRect(0, 0, width, 10);
      rounded(context, margin, 26, width - margin * 2, 100, 15, "#ffffff");
      rounded(context, margin + 20, 47, 6, 56, 3, theme.detail);
      context.fillStyle = theme.ink;
      const maxTitleWidth = width - margin * 2 - 58;
      let headingSize = 34;
      context.font = `800 ${headingSize}px ${face}`;
      while (headingSize > 20 && context.measureText(heading).width > maxTitleWidth) {
        headingSize -= 2;
        context.font = `800 ${headingSize}px ${face}`;
      }
      context.fillText(heading, margin + 39, 71, maxTitleWidth);
      context.font = `650 19px ${face}`;
      context.fillStyle = theme.accent;
      context.fillText(`${t(regions[region])} · ${t("{count} 张谱面", { count })}`, margin + 39, 101);
    }
    for (const row of visible) {
      for (const [column, card] of row.cards.entries()) {
        const url = jacketUrl(card.entry);
        paintCard(context, theme, card, margin + column * (cardWidth + gap), row.top, row.height, url ? images.get(url) : undefined);
      }
    }
    if (bandTop + bandHeight > top) {
      context.strokeStyle = theme.border;
      context.beginPath();
      context.moveTo(margin, top + 8);
      context.lineTo(width - margin, top + 8);
      context.stroke();
      context.textAlign = "center";
      context.font = `650 22px ${face}`;
      context.fillStyle = theme.ink;
      context.fillText(posterDomain, width / 2, top + 43);
      context.font = `400 16px ${face}`;
      context.fillStyle = "#686872";
      context.fillText(t("由 {site} 生成", { site: siteName }), width / 2, top + 68);
    }
    return context.getImageData(0, 0, width, bandHeight);
  }, signal);
  return { region, file: new File([file], `${siteName}-${region}.png`, { type: file.type }), width, height };
}
