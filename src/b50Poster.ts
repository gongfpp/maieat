import { ratingPlate } from "./b50";
import type { B50Entry, B50Summary } from "./b50";
import { displayTitle, regions, types } from "./catalog";
import type { Region } from "./catalog";
import { difficultyColors } from "./chartTheme";
import { t } from "./i18n";
import { jacketUrl, loadJackets } from "./jackets";
import { canvasToPngBlob } from "./png";
import type { PosterImage } from "./poster";
import { face, loadJacket, rounded, roundRectPath, strokeRounded } from "./posterDrawing";
import { checkMark } from "./record";
import { posterDomain, siteName } from "./site";

export type B50PosterTheme = "matcha" | "vinyl";

const cols = 5;
const cardW = 248;
const cardH = 96;
const gap = 12;
const margin = 32;
const innerW = cols * cardW + (cols - 1) * gap; // 1288
const width = innerW + margin * 2; // 1352
const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

interface Palette {
  canvasBg: string;
  dotColor: string;
  headerStops: readonly [string, string, string];
  headerBorder: string;
  accent: string;
  gold: string;
  sectionInk: string;
  sectionSub: string;
  cardBg: string;
  cardBorder: string;
  cardEdge: string;
  emptyBg: string;
  titleInk: string;
  subInk: string;
  rankSssPlus: string;
  rankOther: string;
  typeDxBg: string;
  typeDxInk: string;
  typeStdBg: string;
  typeStdInk: string;
  footerInk: string;
  footerLine: string;
  placeholderBg: string;
}

const palettes: Record<B50PosterTheme, Record<Region, Palette>> = {
  matcha: {
    cn: {
      canvasBg: "#f3faf6",
      dotColor: "#14695414",
      headerStops: ["#0d3d35", "#145c4c", "#1d7a64"],
      headerBorder: "#2b8a73",
      accent: "#98f2d0",
      gold: "#ffda69",
      sectionInk: "#0e4338",
      sectionSub: "#457065",
      cardBg: "#ffffff",
      cardBorder: "#d2e5dc",
      cardEdge: "#dcece4",
      emptyBg: "#ffffff99",
      titleInk: "#0c2b25",
      subInk: "#4d6d65",
      rankSssPlus: "#c97a00",
      rankOther: "#126954",
      typeDxBg: "#e3f5ff",
      typeDxInk: "#116699",
      typeStdBg: "#f2f4f3",
      typeStdInk: "#4a5c56",
      footerInk: "#476a61",
      footerLine: "#cde0d7",
      placeholderBg: "#e6f2ec",
    },
    jp: {
      canvasBg: "#f6f4fb",
      dotColor: "#4f3e8c14",
      headerStops: ["#211c45", "#352e69", "#4b3f8a"],
      headerBorder: "#6a59ad",
      accent: "#e2d0ff",
      gold: "#ffda69",
      sectionInk: "#251f4d",
      sectionSub: "#5d5585",
      cardBg: "#ffffff",
      cardBorder: "#dbd4ec",
      cardEdge: "#e5dff2",
      emptyBg: "#ffffff99",
      titleInk: "#1b1638",
      subInk: "#5e5680",
      rankSssPlus: "#c97a00",
      rankOther: "#4b3f8a",
      typeDxBg: "#ebe4ff",
      typeDxInk: "#4c3599",
      typeStdBg: "#f2f1f6",
      typeStdInk: "#544e6e",
      footerInk: "#5a527a",
      footerLine: "#d7d0e8",
      placeholderBg: "#ede8f7",
    },
  },
  vinyl: {
    cn: {
      canvasBg: "#081f20",
      dotColor: "#98f2d014",
      headerStops: ["#103f37", "#145949", "#1d7460"],
      headerBorder: "#3a786b",
      accent: "#98f2d0",
      gold: "#ffda69",
      sectionInk: "#eefbf6",
      sectionSub: "#94c4b8",
      cardBg: "#112b2c",
      cardBorder: "#295252",
      cardEdge: "#061516",
      emptyBg: "#0d2425aa",
      titleInk: "#f4fcf9",
      subInk: "#9cc4ba",
      rankSssPlus: "#ffda69",
      rankOther: "#8df0cb",
      typeDxBg: "#15435c",
      typeDxInk: "#9adfff",
      typeStdBg: "#1e3738",
      typeStdInk: "#b8d4ce",
      footerInk: "#8ab5ac",
      footerLine: "#244747",
      placeholderBg: "#18393a",
    },
    jp: {
      canvasBg: "#141226",
      dotColor: "#dfc8ff14",
      headerStops: ["#231e4a", "#373069", "#484285"],
      headerBorder: "#66599c",
      accent: "#e2d0ff",
      gold: "#ffda69",
      sectionInk: "#f4f0ff",
      sectionSub: "#b8aed9",
      cardBg: "#1e1a36",
      cardBorder: "#3e3666",
      cardEdge: "#0d0b1a",
      emptyBg: "#19162eaa",
      titleInk: "#f7f4ff",
      subInk: "#bdb4db",
      rankSssPlus: "#ffda69",
      rankOther: "#d9bfff",
      typeDxBg: "#2e2763",
      typeDxInk: "#d7c7ff",
      typeStdBg: "#2b2747",
      typeStdInk: "#c9c2de",
      footerInk: "#a99fc9",
      footerLine: "#342d57",
      placeholderBg: "#282247",
    },
  },
};

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1) {
    chars.pop();
    const candidate = chars.join("") + "…";
    if (ctx.measureText(candidate).width <= maxWidth) return candidate;
  }
  return "…";
}

async function loadImagesWithLimit(urls: string[], limit: number, signal: AbortSignal) {
  const map = new Map<string, HTMLImageElement | undefined>();
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, urls.length) }, async () => {
    while (cursor < urls.length) {
      signal.throwIfAborted();
      const index = cursor++;
      const url = urls[index];
      map.set(url, await loadJacket(url, signal));
    }
  });
  await Promise.all(workers);
  return map;
}

function drawSlotCard(
  ctx: CanvasRenderingContext2D,
  theme: Palette,
  x: number,
  y: number,
  index: number,
  item: B50Entry,
  image?: HTMLImageElement,
) {
  const { stripe, ink, isRemaster } = difficultyColors(item.entry.difficultyIndex);
  // Subtle crisp 2px bottom edge instead of expensive shadowBlur (faster on mobile + cleaner 1PC look).
  rounded(ctx, x, y + 2, cardW, cardH, 11, theme.cardEdge);
  rounded(ctx, x, y, cardW, cardH, 11, theme.cardBg);
  strokeRounded(ctx, x, y, cardW, cardH, 11, theme.cardBorder, 1);

  // Left difficulty accent bar (Re:MASTER uses soft lavender-silver #d4bce9 instead of pure white so it stays visible on light cards)
  ctx.save();
  roundRectPath(ctx, x, y, cardW, cardH, 11);
  ctx.clip();
  ctx.fillStyle = stripe;
  ctx.fillRect(x, y, 6, cardH);
  if (isRemaster) {
    ctx.fillStyle = "#a87fd6";
    ctx.fillRect(x + 5, y, 1, cardH);
  }
  ctx.restore();

  // Jacket thumbnail
  const jx = x + 12;
  const jy = y + 11;
  const jSize = 74;
  rounded(ctx, jx, jy, jSize, jSize, 8, theme.placeholderBg);
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.save();
    roundRectPath(ctx, jx, jy, jSize, jSize, 8);
    ctx.clip();
    ctx.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      jx,
      jy,
      jSize,
      jSize,
    );
    ctx.restore();
  } else {
    ctx.font = `800 26px ${face}`;
    ctx.fillStyle = theme.sectionSub;
    ctx.textAlign = "center";
    ctx.fillText(Array.from(displayTitle(item.entry.title).trim())[0] ?? "♪", jx + jSize / 2, jy + 46);
    ctx.textAlign = "left";
  }
  strokeRounded(ctx, jx, jy, jSize, jSize, 8, "#0000001f", 1);

  // Rank index pill on jacket top-left
  const rankNum = `#${index + 1}`;
  ctx.font = `800 10.5px ${mono}`;
  const numW = Math.ceil(ctx.measureText(rankNum).width) + 8;
  rounded(ctx, jx + 3, jy + 3, numW, 16, 4, "#0d2924d9");
  ctx.fillStyle = "#fff";
  ctx.fillText(rankNum, jx + 7, jy + 14.5);

  // Right column content
  const tx = jx + jSize + 10;
  const tw = x + cardW - 10 - tx;

  ctx.font = `800 13.5px ${face}`;
  ctx.fillStyle = theme.titleInk;
  ctx.fillText(truncateText(ctx, displayTitle(item.entry.title), tw), tx, y + 25);

  // Constant + Type pill row (Re:MASTER uses lavender-silver pill + deep purple ink, referencing Diving-Fish / LXNS B50 style)
  const constText = `${item.entry.constant?.toFixed(1) ?? "—"}`;
  ctx.font = `800 11px ${mono}`;
  const constW = Math.ceil(ctx.measureText(constText).width) + 10;
  if (isRemaster) {
    rounded(ctx, tx, y + 32, constW, 18, 4.5, "#e6d8f5");
    strokeRounded(ctx, tx, y + 32, constW, 18, 4.5, "#a677e0", 1.3);
    ctx.fillStyle = "#581c87";
  } else {
    rounded(ctx, tx, y + 32, constW, 18, 4.5, ink);
    ctx.fillStyle = "#fff";
  }
  ctx.fillText(constText, tx + 5, y + 44.5);

  const typeLabel = item.entry.type === "dx" ? "DX" : item.entry.type === "standard" ? "STD" : t(types[item.entry.type]);
  ctx.font = `700 10.5px ${face}`;
  const typeW = Math.ceil(ctx.measureText(typeLabel).width) + 9;
  const typeX = tx + constW + 5;
  rounded(ctx, typeX, y + 32, typeW, 18, 4.5, item.entry.type === "dx" ? theme.typeDxBg : theme.typeStdBg);
  ctx.fillStyle = item.entry.type === "dx" ? theme.typeDxInk : theme.typeStdInk;
  ctx.fillText(typeLabel, typeX + 4.5, y + 44.5);

  // FC / AP badge if present
  if (item.fcLabel) {
    const fcText = item.apBonus > 0 ? `${item.fcLabel} +1` : item.fcLabel;
    ctx.font = `800 10px ${mono}`;
    const fcW = Math.ceil(ctx.measureText(fcText).width) + 8;
    const fcX = typeX + typeW + 5;
    if (fcX + fcW <= x + cardW - 8) {
      rounded(ctx, fcX, y + 32, fcW, 18, 4.5, item.apBonus > 0 ? "#fff1bf" : "#e2f7ec");
      strokeRounded(ctx, fcX, y + 32, fcW, 18, 4.5, item.apBonus > 0 ? "#e8b431" : "#6cc299", 0.9);
      ctx.fillStyle = item.apBonus > 0 ? "#7a4d00" : "#0e6649";
      ctx.fillText(fcText, fcX + 4, y + 44.5);
    }
  }

  // Achievement row
  ctx.font = `700 12px ${mono}`;
  ctx.fillStyle = theme.subInk;
  ctx.fillText(`${item.score.achievement.toFixed(4)}%`, tx, y + 66);

  // Rank + Rating bottom row
  ctx.font = `800 12.5px ${face}`;
  ctx.fillStyle = item.score.achievement >= 100.5 ? theme.rankSssPlus : theme.rankOther;
  ctx.fillText(item.rank, tx, y + 84);

  ctx.textAlign = "right";
  ctx.font = `900 16px ${mono}`;
  const ratingText = String(item.rating);
  const rtW = Math.ceil(ctx.measureText(ratingText).width);
  ctx.fillStyle = theme.titleInk;
  ctx.fillText(ratingText, x + cardW - 10, y + 85);
  ctx.font = `700 10px ${mono}`;
  ctx.fillStyle = theme.subInk;
  ctx.fillText("Rt", x + cardW - 10 - rtW - 4, y + 84);
  ctx.textAlign = "left";
}

function drawEmptySlot(ctx: CanvasRenderingContext2D, theme: Palette, x: number, y: number, index: number) {
  rounded(ctx, x, y, cardW, cardH, 11, theme.emptyBg);
  strokeRounded(ctx, x, y, cardW, cardH, 11, theme.cardBorder, 1);
  ctx.font = `700 12px ${mono}`;
  ctx.fillStyle = theme.sectionSub + "99";
  ctx.textAlign = "center";
  ctx.fillText(`#${index + 1} · —`, x + cardW / 2, y + cardH / 2 + 4);
  ctx.textAlign = "left";
}

export interface B50PosterOptions {
  playerName?: string;
  dataVersion?: string;
  theme?: B50PosterTheme;
}

export async function createB50Poster(
  region: Region,
  summary: B50Summary,
  signal: AbortSignal,
  options?: B50PosterOptions,
): Promise<PosterImage> {
  await Promise.all([document.fonts.ready, loadJackets(region)]);
  signal.throwIfAborted();

  const style: B50PosterTheme = options?.theme ?? "matcha";
  const theme = palettes[style][region];
  const plate = ratingPlate(summary.total);
  const b35Rows = Math.max(1, Math.ceil(summary.b35.length / cols));
  const b15Rows = Math.max(1, Math.ceil(summary.b15.length / cols));

  const headerH = 152;
  const sectionHeadH = 38;
  const b35Top = margin + headerH + 24;
  const b35GridTop = b35Top + sectionHeadH;
  const b35GridH = b35Rows * cardH + (b35Rows - 1) * gap;
  const b15Top = b35GridTop + b35GridH + 26;
  const b15GridTop = b15Top + sectionHeadH;
  const b15GridH = b15Rows * cardH + (b15Rows - 1) * gap;
  const footerTop = b15GridTop + b15GridH + 22;
  const height = footerTop + 56;

  const allItems = [...summary.b35, ...summary.b15];
  const urls = [...new Set(allItems.map((item) => jacketUrl(item.entry)).filter((url): url is string => Boolean(url)))];
  const [images, mascotImg] = await Promise.all([
    loadImagesWithLimit(urls, 8, signal),
    loadJacket(`${import.meta.env.BASE_URL}mascot/eat.png`, signal),
  ]);
  signal.throwIfAborted();

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("无法生成 B50 海报。");

  // Background + subtle dot grid
  ctx.fillStyle = theme.canvasBg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = theme.dotColor;
  for (let y = 10; y < height; y += 18) {
    for (let x = 10; x < width; x += 18) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Header card
  const hx = margin;
  const hy = margin;
  const grad = ctx.createLinearGradient(hx, hy, hx + innerW, hy + headerH);
  grad.addColorStop(0, theme.headerStops[0]);
  grad.addColorStop(0.55, theme.headerStops[1]);
  grad.addColorStop(1, theme.headerStops[2]);
  rounded(ctx, hx, hy + 3, innerW, headerH, 16, "#061f1a24");
  rounded(ctx, hx, hy, innerW, headerH, 16, grad);
  strokeRounded(ctx, hx, hy, innerW, headerH, 16, theme.headerBorder, 1.5);

  // Subtle vinyl grooves on right of header
  ctx.save();
  roundRectPath(ctx, hx, hy, innerW, headerH, 16);
  ctx.clip();
  ctx.strokeStyle = "#ffffff18";
  ctx.lineWidth = 1.5;
  for (let r = 46; r < 240; r += 16) {
    ctx.beginPath();
    ctx.arc(hx + innerW - 76, hy + headerH + 14, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Right Rating Plate Box coordinates (computed first so left pills never collide)
  const plateW = 248;
  const plateH = 98;
  const plateX = hx + innerW - plateW - (mascotImg ? 128 : 26);
  const plateY = hy + 27;
  const leftMaxX = plateX - 18;

  // Brand & Version
  checkMark(ctx, hx + 32, hy + 34, 13, theme.accent, theme.gold);
  ctx.font = `900 20px ${face}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText(siteName, hx + 52, hy + 41);

  const verTag = options?.dataVersion ? `${t(regions[region])} · ${options.dataVersion}` : t(regions[region]);
  ctx.font = `650 13px ${face}`;
  ctx.fillStyle = "#ffffffbf";
  ctx.fillText(truncateText(ctx, verTag, leftMaxX - (hx + 142)), hx + 142, hy + 40);

  const trimmedName = options?.playerName?.trim();
  const playerTitle = trimmedName
    ? t("{name} 的 B50 成绩卡", { name: trimmedName })
    : t("舞萌 DX 2027 · B50 预估成绩卡");
  ctx.font = `900 30px ${face}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(truncateText(ctx, playerTitle, leftMaxX - (hx + 26)), hx + 26, hy + 88);

  // Stat pills row with strict right-boundary check so pills never overlap the Rating plate
  const pills = [
    `B35 ${summary.b35Total} (${summary.b35.length}/35)`,
    `B15 ${summary.b15Total} (${summary.b15.length}/15)`,
    summary.b35Floor !== null ? t("B35 地板 {rt}", { rt: summary.b35Floor }) : t("B35 未满"),
    summary.b15Floor !== null ? t("B15 地板 {rt}", { rt: summary.b15Floor }) : t("B15 未满"),
    ...(summary.apCount > 0 ? [`AP+1 ×${summary.apCount}`] : []),
  ];
  let px = hx + 26;
  const py = hy + 106;
  ctx.font = `750 12.5px ${face}`;
  for (const text of pills) {
    const pw = Math.ceil(ctx.measureText(text).width) + 16;
    if (px + pw > leftMaxX) break;
    const isAp = text.startsWith("AP+1");
    rounded(ctx, px, py, pw, 26, 7, isAp ? "#ffda692b" : "#ffffff1a");
    strokeRounded(ctx, px, py, pw, 26, 7, isAp ? "#ffda6999" : "#ffffff33", 1);
    ctx.fillStyle = isAp ? "#ffea9e" : "#eefbf6";
    ctx.fillText(text, px + 8, py + 17.5);
    px += pw + 7;
  }

  // Draw Rating Plate Box
  const plateGrad = ctx.createLinearGradient(plateX, plateY, plateX + plateW, plateY + plateH);
  plateGrad.addColorStop(0, plate.bg[0]);
  plateGrad.addColorStop(1, plate.bg[1]);
  rounded(ctx, plateX, plateY, plateW, plateH, 13, plateGrad);
  strokeRounded(ctx, plateX, plateY, plateW, plateH, 13, plate.border, 2);

  ctx.font = `800 11.5px ${mono}`;
  ctx.fillStyle = plate.ink + "bf";
  ctx.fillText(`DX RATING · ${plate.label}`, plateX + 16, plateY + 25);

  ctx.font = `900 44px ${mono}`;
  ctx.fillStyle = plate.ink;
  ctx.fillText(String(summary.total), plateX + 16, plateY + 75);

  ctx.textAlign = "right";
  ctx.font = `750 12px ${face}`;
  ctx.fillStyle = plate.ink + "cc";
  ctx.fillText(`SSS+ ×${summary.sssPlusCount}`, plateX + plateW - 14, plateY + 82);
  ctx.textAlign = "left";

  if (mascotImg) {
    ctx.drawImage(mascotImg, hx + innerW - 114, hy + 24, 98, 98);
  }

  // Helper to paint section headers dynamically without EN/JA text overlap
  const context = ctx;
  function paintSectionHeader(top: number, barColor: string, headingText: string, metaText: string) {
    rounded(context, margin, top + 6, 6, 22, 3, barColor);
    context.font = `900 19px ${face}`;
    context.fillStyle = theme.sectionInk;
    context.fillText(headingText, margin + 16, top + 24);
    const titleWidth = Math.ceil(context.measureText(headingText).width);
    const metaX = margin + 16 + titleWidth + 16;
    context.font = `700 14px ${mono}`;
    context.fillStyle = theme.sectionSub;
    context.fillText(truncateText(context, metaText, width - margin - metaX), metaX, top + 23);
  }

  // B35 section
  paintSectionHeader(
    b35Top,
    "#126954",
    t("Best 35 · 旧曲"),
    `${summary.b35Total} Rt  ·  ${summary.b35.length}/35${summary.b35Floor !== null ? `  ·  Floor ${summary.b35Floor}` : ""}`,
  );
  const cards: PosterImage["cards"] = [];
  const b35Slots = Math.max(summary.b35.length, Math.min(35, b35Rows * cols));
  for (let i = 0; i < b35Slots; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = margin + col * (cardW + gap);
    const y = b35GridTop + row * (cardH + gap);
    const item = summary.b35[i];
    if (item) {
      cards.push({ x, y, width: cardW, height: cardH });
      const url = jacketUrl(item.entry);
      drawSlotCard(ctx, theme, x, y, i, item, url ? images.get(url) : undefined);
    } else {
      drawEmptySlot(ctx, theme, x, y, i);
    }
  }

  // B15 section
  const poolNote = summary.b15Versions.length ? `  ·  ${summary.b15Versions.join(" + ")}` : "";
  paintSectionHeader(
    b15Top,
    "#d99b00",
    t("Best 15 · 新歌"),
    `${summary.b15Total} Rt  ·  ${summary.b15.length}/15${summary.b15Floor !== null ? `  ·  Floor ${summary.b15Floor}` : ""}${poolNote}`,
  );
  const b15Slots = Math.max(summary.b15.length, Math.min(15, b15Rows * cols));
  for (let i = 0; i < b15Slots; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = margin + col * (cardW + gap);
    const y = b15GridTop + row * (cardH + gap);
    const item = summary.b15[i];
    if (item) {
      cards.push({ x, y, width: cardW, height: cardH });
      const url = jacketUrl(item.entry);
      drawSlotCard(ctx, theme, x, y, i, item, url ? images.get(url) : undefined);
    } else {
      drawEmptySlot(ctx, theme, x, y, i);
    }
  }

  // Footer
  ctx.strokeStyle = theme.footerLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, footerTop);
  ctx.lineTo(width - margin, footerTop);
  ctx.stroke();

  const footerText = `${posterDomain} · ${t("由 {site} 生成", { site: siteName })} · ${t("含 2027 AP+1 与双版本 B15 算法")}`;
  ctx.font = `650 14px ${face}`;
  ctx.fillStyle = theme.footerInk;
  if (mascotImg) {
    const textW = ctx.measureText(footerText).width;
    const stamp = 26;
    const startX = (width - (stamp + 8 + textW)) / 2;
    ctx.drawImage(mascotImg, startX, footerTop + 12, stamp, stamp);
    ctx.fillText(footerText, startX + stamp + 8, footerTop + 30);
  } else {
    ctx.textAlign = "center";
    ctx.fillText(footerText, width / 2, footerTop + 30);
    ctx.textAlign = "left";
  }

  // Native C++ canvas.toBlob runs off the JS main thread and works on all mobile browsers (including iOS <16.4).
  let blob: Blob;
  try {
    blob = await canvasToPngBlob(canvas, signal);
  } finally {
    // Release GPU backing store immediately on iOS Safari to avoid memory spikes across theme/name re-renders.
    canvas.width = 0;
    canvas.height = 0;
  }
  return {
    region,
    columns: cols,
    columnStep: cardW + gap,
    cards,
    file: new File([blob], `${siteName}-b50-${region}-${style}.png`, { type: blob.type }),
    width,
    height,
  };
}
