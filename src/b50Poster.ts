import { ratingPlate } from "./b50";
import type { B50Entry, B50Summary } from "./b50";
import { displayTitle, regions, types } from "./catalog";
import type { Region } from "./catalog";
import { difficultyColors } from "./chartTheme";
import { t } from "./i18n";
import { jacketUrl, loadJackets } from "./jackets";
import { encodePng } from "./png";
import type { PosterImage } from "./poster";
import { face, loadJacket, rounded, strokeRounded } from "./posterDrawing";
import { checkMark } from "./record";
import { posterDomain, siteName } from "./site";

const cols = 5;
const cardW = 248;
const cardH = 96;
const gap = 12;
const margin = 32;
const innerW = cols * cardW + (cols - 1) * gap; // 1288
const width = innerW + margin * 2; // 1352
const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

const themes = {
  cn: {
    canvasBg: "#f3faf6",
    dotColor: "#14695414",
    headerStops: ["#0d3d35", "#145c4c", "#1d7a64"] as const,
    headerBorder: "#2b8a73",
    accent: "#98f2d0",
    gold: "#ffda69",
    sectionInk: "#0e4338",
    sectionSub: "#457065",
    cardBg: "#ffffff",
    cardBorder: "#d2e5dc",
    titleInk: "#0c2b25",
    subInk: "#4d6d65",
    footerInk: "#476a61",
    footerLine: "#cde0d7",
  },
  jp: {
    canvasBg: "#f6f4fb",
    dotColor: "#4f3e8c14",
    headerStops: ["#211c45", "#352e69", "#4b3f8a"] as const,
    headerBorder: "#6a59ad",
    accent: "#e2d0ff",
    gold: "#ffda69",
    sectionInk: "#251f4d",
    sectionSub: "#5d5585",
    cardBg: "#ffffff",
    cardBorder: "#dbd4ec",
    titleInk: "#1b1638",
    subInk: "#5e5680",
    footerInk: "#5a527a",
    footerLine: "#d7d0e8",
  },
};

type Theme = typeof themes[Region];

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

function drawSlotCard(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  x: number,
  y: number,
  index: number,
  item: B50Entry,
  image?: HTMLImageElement,
) {
  const { stripe, ink } = difficultyColors(item.entry.difficultyIndex);
  // Crisp 1PC-inspired collector card: clean white card surface, left difficulty bar, subtle drop shadow.
  ctx.save();
  ctx.shadowColor = "#0b312914";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  rounded(ctx, x, y, cardW, cardH, 11, theme.cardBg);
  ctx.restore();
  strokeRounded(ctx, x, y, cardW, cardH, 11, theme.cardBorder, 1);

  // Left difficulty accent bar
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, cardW, cardH, 11);
  ctx.clip();
  ctx.fillStyle = stripe;
  ctx.fillRect(x, y, 5, cardH);
  ctx.restore();

  // Jacket thumbnail
  const jx = x + 12;
  const jy = y + 11;
  const jSize = 74;
  rounded(ctx, jx, jy, jSize, jSize, 8, "#e6f2ec");
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(jx, jy, jSize, jSize, 8);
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
  strokeRounded(ctx, jx, jy, jSize, jSize, 8, "#00000018", 1);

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

  // Title (single line truncated cleanly)
  ctx.font = `800 13.5px ${face}`;
  ctx.fillStyle = theme.titleInk;
  ctx.fillText(truncateText(ctx, displayTitle(item.entry.title), tw), tx, y + 25);

  // Constant + Type pill row
  const constText = `${item.entry.constant?.toFixed(1) ?? "—"}`;
  ctx.font = `800 11px ${mono}`;
  const constW = Math.ceil(ctx.measureText(constText).width) + 10;
  rounded(ctx, tx, y + 32, constW, 18, 4.5, ink);
  ctx.fillStyle = "#fff";
  ctx.fillText(constText, tx + 5, y + 44.5);

  const typeLabel = item.entry.type === "dx" ? "DX" : t(types[item.entry.type]);
  ctx.font = `700 10.5px ${face}`;
  const typeW = Math.ceil(ctx.measureText(typeLabel).width) + 9;
  const typeX = tx + constW + 5;
  rounded(ctx, typeX, y + 32, typeW, 18, 4.5, item.entry.type === "dx" ? "#e3f5ff" : "#f2f4f3");
  ctx.fillStyle = item.entry.type === "dx" ? "#116699" : "#4a5c56";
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
  ctx.fillStyle = item.score.achievement >= 100.5 ? "#c97a00" : "#126954";
  ctx.fillText(item.rank, tx, y + 84);

  ctx.textAlign = "right";
  ctx.font = `900 16px ${mono}`;
  ctx.fillStyle = theme.titleInk;
  ctx.fillText(String(item.rating), x + cardW - 10, y + 85);
  ctx.font = `700 10px ${mono}`;
  ctx.fillStyle = theme.subInk;
  const rtW = ctx.measureText(String(item.rating)).width;
  ctx.fillText("Rt", x + cardW - 14 - rtW - 6, y + 84);
  ctx.textAlign = "left";
}

function drawEmptySlot(ctx: CanvasRenderingContext2D, theme: Theme, x: number, y: number, index: number) {
  rounded(ctx, x, y, cardW, cardH, 11, "#ffffff88");
  strokeRounded(ctx, x, y, cardW, cardH, 11, theme.cardBorder, 1);
  ctx.font = `700 12px ${mono}`;
  ctx.fillStyle = theme.sectionSub + "88";
  ctx.textAlign = "center";
  ctx.fillText(`#${index + 1} · —`, x + cardW / 2, y + cardH / 2 + 4);
  ctx.textAlign = "left";
}

export interface B50PosterOptions {
  playerName?: string;
  dataVersion?: string;
}

export async function createB50Poster(
  region: Region,
  summary: B50Summary,
  signal: AbortSignal,
  options?: B50PosterOptions,
): Promise<PosterImage> {
  await Promise.all([document.fonts.ready, loadJackets(region)]);
  signal.throwIfAborted();

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!ctx) throw new Error("无法生成 B50 海报。");

  const theme = themes[region];
  const plate = ratingPlate(summary.total);
  const b35Rows = Math.max(1, Math.ceil(summary.b35.length / cols));
  const b15Rows = Math.max(1, Math.ceil(summary.b15.length / cols));

  const headerH = 148;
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
  const images = new Map<string, HTMLImageElement | undefined>();
  const urls = new Set(allItems.map((item) => jacketUrl(item.entry)).filter((url): url is string => Boolean(url)));
  const mascotPromise = loadJacket(`${import.meta.env.BASE_URL}mascot/eat.png`, signal);
  await Promise.all([...urls].map(async (url) => {
    images.set(url, await loadJacket(url, signal));
  }));
  const mascotImg = await mascotPromise;
  signal.throwIfAborted();

  const cards: PosterImage["cards"] = [];
  summary.b35.forEach((_, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    cards.push({ x: margin + col * (cardW + gap), y: b35GridTop + row * (cardH + gap), width: cardW, height: cardH });
  });
  summary.b15.forEach((_, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    cards.push({ x: margin + col * (cardW + gap), y: b15GridTop + row * (cardH + gap), width: cardW, height: cardH });
  });

  const file = await encodePng(width, height, async (bandTop, bandHeight) => {
    canvas.width = width;
    canvas.height = bandHeight;
    ctx.translate(0, -bandTop);

    // Fresh 1PC-inspired light canvas background + subtle dot grid
    ctx.fillStyle = theme.canvasBg;
    ctx.fillRect(0, bandTop, width, bandHeight);
    ctx.fillStyle = theme.dotColor;
    const startDotY = Math.max(0, Math.floor(bandTop / 18) * 18);
    for (let y = startDotY; y < bandTop + bandHeight; y += 18) {
      for (let x = 10; x < width; x += 18) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    // Header card
    if (bandTop < margin + headerH + 8) {
      const hx = margin;
      const hy = margin;
      const grad = ctx.createLinearGradient(hx, hy, hx + innerW, hy + headerH);
      grad.addColorStop(0, theme.headerStops[0]);
      grad.addColorStop(0.55, theme.headerStops[1]);
      grad.addColorStop(1, theme.headerStops[2]);
      ctx.save();
      ctx.shadowColor = "#0a332b24";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      rounded(ctx, hx, hy, innerW, headerH, 16, grad);
      ctx.restore();
      strokeRounded(ctx, hx, hy, innerW, headerH, 16, theme.headerBorder, 1.5);

      // Subtle vinyl grooves on right of header
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(hx, hy, innerW, headerH, 16);
      ctx.clip();
      ctx.strokeStyle = "#ffffff18";
      ctx.lineWidth = 1.5;
      for (let r = 46; r < 240; r += 16) {
        ctx.beginPath();
        ctx.arc(hx + innerW - 76, hy + headerH + 14, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Brand & Player Name
      checkMark(ctx, hx + 32, hy + 34, 13, theme.accent, theme.gold);
      ctx.font = `900 20px ${face}`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(siteName, hx + 52, hy + 41);

      const verTag = options?.dataVersion ? `${t(regions[region])} · ${options.dataVersion}` : t(regions[region]);
      ctx.font = `650 13px ${face}`;
      ctx.fillStyle = "#ffffffbf";
      ctx.fillText(verTag, hx + 142, hy + 40);

      const playerTitle = options?.playerName
        ? t("{name} 的 B50 成绩卡", { name: options.playerName })
        : t("舞萌 DX 2027 · B50 预估成绩卡");
      ctx.font = `900 30px ${face}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(truncateText(ctx, playerTitle, 640), hx + 26, hy + 88);

      // Stat pills row
      const pills = [
        `B35 ${summary.b35Total} (${summary.b35.length}/35)`,
        `B15 ${summary.b15Total} (${summary.b15.length}/15)`,
        summary.b35Floor !== null ? t("B35 地板 {rt}", { rt: summary.b35Floor }) : t("B35 未满"),
        summary.b15Floor !== null ? t("B15 地板 {rt}", { rt: summary.b15Floor }) : t("B15 未满"),
        ...(summary.apCount > 0 ? [`AP+1 ×${summary.apCount}`] : []),
      ];
      let px = hx + 26;
      const py = hy + 104;
      ctx.font = `750 13px ${face}`;
      for (const text of pills) {
        const pw = Math.ceil(ctx.measureText(text).width) + 18;
        const isAp = text.startsWith("AP+1");
        rounded(ctx, px, py, pw, 26, 7, isAp ? "#ffda692b" : "#ffffff1a");
        strokeRounded(ctx, px, py, pw, 26, 7, isAp ? "#ffda6999" : "#ffffff33", 1);
        ctx.fillStyle = isAp ? "#ffea9e" : "#eefbf6";
        ctx.fillText(text, px + 9, py + 17.5);
        px += pw + 8;
      }

      // 1PC-style Rating Plate Box on right
      const plateW = 248;
      const plateH = 98;
      const plateX = hx + innerW - plateW - (mascotImg ? 128 : 26);
      const plateY = hy + 25;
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

      // Mascot companion on far right
      if (mascotImg) {
        ctx.drawImage(mascotImg, hx + innerW - 114, hy + 22, 98, 98);
      }
    }

    // B35 section header
    if (bandTop < b35GridTop && bandTop + bandHeight > b35Top) {
      rounded(ctx, margin, b35Top + 6, 6, 22, 3, "#126954");
      ctx.font = `900 19px ${face}`;
      ctx.fillStyle = theme.sectionInk;
      ctx.fillText(t("Best 35 · 旧曲"), margin + 16, b35Top + 24);
      ctx.font = `700 14px ${mono}`;
      ctx.fillStyle = theme.sectionSub;
      ctx.fillText(
        `${summary.b35Total} Rt  ·  ${summary.b35.length}/35${summary.b35Floor !== null ? `  ·  Floor ${summary.b35Floor}` : ""}`,
        margin + 172,
        b35Top + 23,
      );
    }

    // B35 cards
    const b35Slots = Math.max(summary.b35.length, Math.min(35, b35Rows * cols));
    for (let i = 0; i < b35Slots; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = margin + col * (cardW + gap);
      const y = b35GridTop + row * (cardH + gap);
      if (y + cardH < bandTop || y > bandTop + bandHeight) continue;
      const item = summary.b35[i];
      if (item) {
        const url = jacketUrl(item.entry);
        drawSlotCard(ctx, theme, x, y, i, item, url ? images.get(url) : undefined);
      } else {
        drawEmptySlot(ctx, theme, x, y, i);
      }
    }

    // B15 section header
    if (bandTop < b15GridTop && bandTop + bandHeight > b15Top) {
      rounded(ctx, margin, b15Top + 6, 6, 22, 3, "#d99b00");
      ctx.font = `900 19px ${face}`;
      ctx.fillStyle = theme.sectionInk;
      ctx.fillText(t("Best 15 · 新歌"), margin + 16, b15Top + 24);
      ctx.font = `700 14px ${mono}`;
      ctx.fillStyle = theme.sectionSub;
      const poolNote = summary.b15Versions.length ? `  ·  ${summary.b15Versions.join(" + ")}` : "";
      ctx.fillText(
        `${summary.b15Total} Rt  ·  ${summary.b15.length}/15${summary.b15Floor !== null ? `  ·  Floor ${summary.b15Floor}` : ""}${poolNote}`,
        margin + 172,
        b15Top + 23,
      );
    }

    // B15 cards
    const b15Slots = Math.max(summary.b15.length, Math.min(15, b15Rows * cols));
    for (let i = 0; i < b15Slots; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = margin + col * (cardW + gap);
      const y = b15GridTop + row * (cardH + gap);
      if (y + cardH < bandTop || y > bandTop + bandHeight) continue;
      const item = summary.b15[i];
      if (item) {
        const url = jacketUrl(item.entry);
        drawSlotCard(ctx, theme, x, y, i, item, url ? images.get(url) : undefined);
      } else {
        drawEmptySlot(ctx, theme, x, y, i);
      }
    }

    // Footer
    if (bandTop + bandHeight > footerTop) {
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
    }

    return ctx.getImageData(0, 0, width, bandHeight);
  }, signal);

  return {
    region,
    columns: cols,
    columnStep: cardW + gap,
    cards,
    file: new File([file], `${siteName}-b50-${region}.png`, { type: file.type }),
    width,
    height,
  };
}
