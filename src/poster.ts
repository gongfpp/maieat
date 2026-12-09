import { displayTitle, regions, types } from "./catalog";
import type { Region } from "./catalog";
import type { CollectionEntry } from "./collection";
import { encodePng } from "./png";
import { posterDomain, siteName } from "./site";
import { jacketUrl } from "./jackets";

const face = '"Microsoft YaHei UI", "PingFang SC", "Hiragino Sans", sans-serif';
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const margin = 32;
const gap = 14;
const headerHeight = 148;
const footerHeight = 98;
const cardWidth = 424;
const inset = 14;
const jacketSize = 100;
const textOffset = jacketSize + inset * 2;
const textWidth = cardWidth - textOffset - inset;
const titleFont = `700 22px ${face}`;
const metaFont = `600 16px ${face}`;
const commentFont = `400 20px ${face}`;
const tagFont = `700 17px ${face}`;

const themes = {
  cn: { top: "#cdeee9", bottom: "#f5e4cc", accent: "#146b60", detail: "#fed582", ink: "#1a3833", border: "#75b7a8", badge: "#d2efdc" },
  jp: { top: "#e5e3fa", bottom: "#dedff7", accent: "#4d3990", detail: "#e8b9f0", ink: "#392a59", border: "#aaa0d1", badge: "#e5d9fc" },
};
type Theme = typeof themes[Region];
interface Label { text: string; left: number; top: number }
interface Card {
  entry: CollectionEntry;
  title: string[];
  meta: string[];
  comment: string[];
  version: string[];
  labels: Label[];
  height: number;
  detailsHeight: number;
}
interface Row { cards: Card[]; top: number; height: number }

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
  return tags.flatMap((tag) => wrap(context, "#" + tag, cardWidth - inset * 2).map((text) => {
    const width = Math.ceil(context.measureText(text).width);
    if (left + width > cardWidth - inset * 2) {
      top += 23;
      left = 0;
    }
    const label = { text, left, top };
    left += width + 15;
    return label;
  }));
}

function measureCard(context: CanvasRenderingContext2D, entry: CollectionEntry): Card {
  context.font = titleFont;
  const title = wrap(context, displayTitle(entry.title), textWidth - 57);
  context.font = metaFont;
  const meta = wrap(context, `${entry.difficulty} · ${types[entry.type]} · Lv. ${entry.level ?? "—"}`, textWidth);
  const version = wrap(context, entry.version ?? "", jacketSize);
  context.font = commentFont;
  const comment = wrap(context, entry.comment, textWidth);
  const labels = labelLayout(context, entry.tags);
  const detailsHeight = Math.max(jacketSize + version.length * 19, title.length * 27 + meta.length * 22 + comment.length * 27 + 8);
  const tagsHeight = labels.length ? labels[labels.length - 1].top + 27 : 0;
  return { entry, title, meta, version, comment, labels, detailsHeight, height: inset * 2 + detailsHeight + tagsHeight };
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
    context.font = `700 34px ${face}`;
    context.fillStyle = theme.accent;
    context.textAlign = "center";
    context.fillText(Array.from(title.trim())[0] ?? "♪", x + jacketSize / 2, y + 62);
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
  rounded(context, x, y, cardWidth, height, 13, "#ffffff");
  context.strokeStyle = theme.border;
  context.lineWidth = 1;
  context.stroke();
  drawJacket(context, theme, card.entry.title, x + inset, y + inset, image);
  const left = x + textOffset;
  context.font = titleFont;
  context.fillStyle = theme.ink;
  lines(context, card.title, left, y + 33, 27);
  rounded(context, x + cardWidth - 67, y + inset, 53, 27, 7, theme.accent);
  context.textAlign = "center";
  context.font = `700 18px ${face}`;
  context.fillStyle = "#fff";
  context.fillText(card.entry.constant?.toFixed(1) ?? "—", x + cardWidth - 40, y + 33);
  context.font = metaFont;
  context.fillStyle = theme.accent;
  lines(context, card.version, x + inset + jacketSize / 2, y + inset + jacketSize + 17, 19);
  context.textAlign = "left";
  lines(context, card.meta, left, y + 28 + card.title.length * 27, 22);
  context.font = commentFont;
  context.fillStyle = theme.ink;
  lines(context, card.comment, left, y + 37 + card.title.length * 27 + card.meta.length * 22, 27);
  if (card.labels.length) {
    const labelStart = y + inset + card.detailsHeight + 23;
    context.font = tagFont;
    context.fillStyle = theme.accent;
    for (const label of card.labels) {
      context.fillText(label.text, x + inset + label.left, labelStart + label.top);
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

export async function createPoster(region: Region, entries: CollectionEntry[], signal: AbortSignal, title?: string): Promise<PosterImage> {
  await document.fonts.ready;
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context || !entries.length) throw new Error("无法生成推荐图。");
  const heading = (title ?? "").trim() || "推荐你吃这些歌！";
  const count = entries.length;
  const columns = count === 1 ? 1 : count <= 6 ? 2 : count <= 15 ? 3 : count <= 24 ? 4 : Math.min(9, Math.max(5, Math.ceil(Math.sqrt(count / 3))));
  const width = columns * cardWidth + (columns - 1) * gap + margin * 2;
  const theme = themes[region];
  const rows: Row[] = [];
  let top = headerHeight;
  for (let index = 0; index < count; index += columns) {
    const cards = entries.slice(index, index + columns).map((entry) => measureCard(context, entry));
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
      context.fillText(`${regions[region]} · ${count} 张谱面`, margin + 39, 101);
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
      context.fillText(`由 ${siteName} 生成`, width / 2, top + 68);
    }
    return context.getImageData(0, 0, width, bandHeight);
  }, signal);
  return { region, file: new File([file], `${siteName}-${region}.png`, { type: file.type }), width, height };
}
