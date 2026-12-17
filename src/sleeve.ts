import { displayTitle, regions, types } from "./catalog";
import type { Region } from "./catalog";
import { chartTagById, chartTagGroups, sortChartTagIds } from "./chartTags";
import { difficultyColors } from "./chartTheme";
import type { CollectionEntry, ScoreSnapshot } from "./collection";
import { locale, t } from "./i18n";
import { jacketUrl } from "./jackets";
import { canvasToPngBlob, encodePng, MAX_SINGLE_CANVAS_PIXELS } from "./png";
import type { PosterImage } from "./poster";
import { face, lines, loadJacketCached, rounded, splitGraphemes, strokeRounded, wrap } from "./posterDrawing";
import { drawQrCode } from "./qrcode";
import { achievementRank, chartRating, fcLabel, targetRatings } from "./rating";
import { checkMark, vinyl } from "./record";
import { posterDomain, siteName } from "./site";

type Brush = CanvasRenderingContext2D;
const width = 600;
const scale = 2;
const inset = 32;
const end = width - inset;
const paper = "#fffdf1";
const gold = "#ffda69";
const mono = 'Consolas, "SF Mono", monospace';
const themes = {
  cn: { ink: "#072422", wash: "#116855", accent: "#98f2d0", light: "#b8d8d3", label: gold },
  jp: { ink: "#191830", wash: "#56478b", accent: "#dfc8ff", light: "#d5d1ee", label: "#e3c0ff" },
};
const sleeveTagStyles = {
  pattern: { bg: "rgba(56, 189, 248, 0.22)", border: "rgba(125, 211, 252, 0.48)", ink: "#bae6fd" },
  difficulty: { bg: "rgba(129, 140, 248, 0.24)", border: "rgba(165, 180, 252, 0.50)", ink: "#c7d2fe" },
  evaluation: { bg: "rgba(232, 121, 249, 0.22)", border: "rgba(240, 171, 252, 0.48)", ink: "#f5d0fe" },
} as const;

function star(ctx: Brush, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r * 1.22);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -1);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(.09, -.09, 1, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function rule(ctx: Brush, y: number) {
  ctx.fillStyle = "#ffffff38";
  ctx.fillRect(inset, y, end - inset, 1);
}

function cover(ctx: Brush, size: number, x: number, y: number, entry: CollectionEntry, image?: HTMLImageElement) {
  ctx.save();
  rounded(ctx, x, y, size, size, 6, "#123836");
  ctx.clip();
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, x, y, size, size);
  } else {
    const theme = themes[entry.region];
    ctx.fillStyle = theme.wash;
    ctx.fillRect(x, y, size, size);
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, 0, 100, 64);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(74, 64, 19, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    for (let r = 24; r <= 88; r += 5) {
      ctx.beginPath();
      ctx.arc(74, 64, r, 0, Math.PI);
      ctx.stroke();
    }
    star(ctx, 83, 16, 6, theme.wash);
    ctx.font = `900 42px ${face}`;
    ctx.fillStyle = theme.ink;
    const first = splitGraphemes(displayTitle(entry.title).trim())[0];
    ctx.fillText(first ?? "♪", 7, 49, 48);
  }
  ctx.restore();
  strokeRounded(ctx, x, y, size, size, 6, "#ffffff66");
}

function orbits(ctx: Brush, x: number, y: number, radius: number, label: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#e5fff84a";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 19, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 80; i++) {
    ctx.rotate(Math.PI / 40);
    ctx.fillStyle = i % 5 ? "#d9fff782" : label;
    ctx.fillRect(radius + 12, 0, i % 5 ? 3 : 7, 1.3);
  }
  vinyl(ctx, 0, 0, radius, label);
  ctx.restore();
}

function countText(count: number) {
  return count === 1 ? t("1 张谱面") : t("{count} 张谱面", { count });
}

// Measure in logical units. The preview geometry and PNG both use the doubled coordinates.
export async function createSleeve(
  ctx: Brush, region: Region, entries: CollectionEntry[], heading: string,
  scores: Record<string, ScoreSnapshot> | undefined, summary: string[],
  groups: [string, CollectionEntry[]][] | undefined, signal: AbortSignal,
  tagsByKey?: Record<string, number[]>,
  qrUrl?: string,
): Promise<PosterImage> {
  const theme = themes[region];
  const single = entries.length === 1;
  const compact = entries.length >= 4;
  const size = single ? 310 : compact ? 110 : 142;
  const titleSize = single ? 36 : compact ? 22 : 25;
  const titleStep = titleSize + 6;
  const textX = single ? inset : inset + size + 20;
  const textWidth = end - textX;
  const headingWidth = single ? end - inset : 359;
  let headlineSize = single ? 39 : 34;
  while (headlineSize > 28) {
    ctx.font = `900 ${headlineSize}px ${face}`;
    if (ctx.measureText(heading).width <= headingWidth) break;
    headlineSize--;
  }
  const headingFont = `900 ${headlineSize}px ${face}`;
  ctx.font = headingFont;
  let headline = wrap(ctx, heading, headingWidth);
  if (headline.length > 1) {
    for (let limit = headingWidth - 12; limit > headingWidth * .5; limit -= 12) {
      const balanced = wrap(ctx, heading, limit);
      if (balanced.length > headline.length) break;
      headline = balanced;
    }
  }
  const statsFont = `650 15px ${face}`;
  ctx.font = statsFont;
  const joined = summary.join("  /  ");
  const stats = ctx.measureText(joined).width > headingWidth ? summary : joined ? [joined] : [];
  const headlineBottom = 60 + headline.length * (headlineSize + 7);
  const headerHeight = headlineBottom + stats.length * 22 + (single ? 19 : 28);
  const washHeight = single ? headerHeight + size + 190 : headerHeight;
  const cards: PosterImage["cards"] = [];
  const images = new Map<string, HTMLImageElement | undefined>();
  const urls = new Set(entries.map(jacketUrl).filter((url): url is string => !!url));
  const [mascot] = await Promise.all([
    loadJacketCached(`${import.meta.env.BASE_URL}mascot/eat.png`, signal),
    ...([...urls].map(async url => images.set(url, await loadJacketCached(url, signal)))),
  ]);
  signal.throwIfAborted();

  function masthead() {
    const wash = ctx.createRadialGradient(435, 0, 25, 435, 0, single ? washHeight : 540);
    wash.addColorStop(0, theme.wash);
    wash.addColorStop(1, theme.ink);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, washHeight);
    ctx.fillStyle = "#caffdf30";
    for (let x = 300; x < width; x += 8) {
      for (let y = 5; y < Math.min(126, headerHeight, (x - 300) / 2); y += 8) {
        ctx.fillRect(x, y, 1.3, 1.3);
      }
    }
    if (single) {
      star(ctx, 538, 31, 11, gold);
      star(ctx, 559, 23, 4, paper);
    }
    if (!single) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, headerHeight);
      ctx.clip();
      orbits(ctx, 525, 64, 115, theme.label);
      star(ctx, 397, 34, 11, gold);
      ctx.restore();
    }
    checkMark(ctx, inset + 12, 36, 11, theme.accent, gold);
    ctx.fillStyle = theme.accent;
    ctx.font = `900 23px ${face}`;
    ctx.fillText(siteName, inset + 32, 44);
    ctx.fillStyle = theme.light;
    ctx.font = `650 15px ${face}`;
    ctx.fillText(`${t(regions[region])}   /   ${countText(entries.length)}`, inset + 132, 42);
    ctx.fillStyle = paper;
    ctx.font = headingFont;
    lines(ctx, headline, inset, 56 + headlineSize, headlineSize + 7);
    ctx.font = statsFont;
    ctx.fillStyle = theme.accent;
    lines(ctx, stats, inset, headlineBottom + 16, 22);
    if (!single) rule(ctx, headerHeight);
  }

  const titleFont = `850 ${titleSize}px ${face}`;
  const artistFont = `500 ${single ? 19 : 16}px ${face}`;
  const noteFont = `500 ${single ? 21 : 18}px ${face}`;
  const tagsFont = `700 16px ${face}`;
  const chartTagFont = `700 13px ${face}`;
  const noteStep = single ? 32 : 27;
  const sections: { top: number; bottom: number; paint: () => void }[] = [];
  let cursor = headerHeight;
  function track(entry: CollectionEntry) {
    const top = cursor;
    const index = entries.indexOf(entry);
    const artTop = top + (single ? 14 : 20);
    const image = images.get(jacketUrl(entry) ?? "");
    const { stripe, ink, isRemaster } = difficultyColors(entry.difficultyIndex);
    const score = scores?.[entry.key];
    const targets = targetRatings(entry.constant);
    const number = String(index + 1).padStart(2, "0");

    const chartTagPills: Array<{ text: string; width: number; group: "pattern" | "difficulty" | "evaluation" }> = [];
    const sortedTagIds = sortChartTagIds(tagsByKey?.[entry.key]);
    if (sortedTagIds.length) {
      ctx.font = chartTagFont;
      let used = 0;
      for (const id of sortedTagIds.slice(0, 4)) {
        const def = chartTagById(id);
        if (!def) continue;
        const text = def[locale];
        const pillW = Math.ceil(ctx.measureText(text).width) + 14;
        const gapW = chartTagPills.length ? 6 : 0;
        if (chartTagPills.length && used + gapW + pillW > textWidth) break;
        chartTagPills.push({ text, width: pillW, group: chartTagGroups[def.groupId].key });
        used += gapW + pillW;
      }
    }

    ctx.font = titleFont;
    const title = wrap(ctx, displayTitle(entry.title), textWidth - 68);
    ctx.font = artistFont;
    const artist = wrap(ctx, entry.artist ?? "", textWidth);
    const titleHeight = title.length * titleStep;
    const artistHeight = artist.length * (single ? 27 : 22);
    const infoHeight = titleHeight + artistHeight + 36 + (chartTagPills.length ? 28 : 0) + (targets ? 23 : 0) + (score ? 26 : 0);
    const infoTop = single ? artTop + size + 32 : artTop + Math.max(0, Math.floor((size - infoHeight) / 2));
    const infoBottom = Math.max(artTop + size, infoTop + infoHeight);
    ctx.font = noteFont;
    const notes = wrap(ctx, entry.comment, end - inset - 22);
    ctx.font = tagsFont;
    const tags = wrap(ctx, entry.tags.map(tag => "#" + tag).join("   "), end - inset - 22);
    const noteTop = infoBottom + 14;
    const tagTop = noteTop + notes.length * noteStep + (notes.length && tags.length ? 4 : 0);
    const bottom = (tags.length || notes.length ? tagTop + tags.length * 24 : infoBottom) + 20;
    cursor = bottom;
    cards.push({ x: inset * scale, y: top * scale, width: (end - inset) * scale, height: (bottom - top) * scale });

    sections.push({ top, bottom, paint() {
      if (single) {
        orbits(ctx, 412, artTop + size / 2, 148, theme.label);
        star(ctx, 526, artTop + 29, 17, gold);
        star(ctx, 550, artTop + 13, 6, paper);
        ctx.save();
        ctx.shadowColor = "#000a";
        ctx.shadowBlur = 26;
        ctx.shadowOffsetX = 9;
        rounded(ctx, 44, artTop, size, size, 6, theme.ink);
        ctx.restore();
        cover(ctx, size, 44, artTop, entry, image);
      } else {
        const glow = ctx.createRadialGradient(inset + size / 2, artTop + size / 2, size * .35, inset + size / 2, artTop + size / 2, size * 1.85);
        glow.addColorStop(0, stripe + "22");
        glow.addColorStop(1, stripe + "00");
        ctx.fillStyle = glow;
        ctx.fillRect(0, top + 1, width, bottom - top - 1);
        cover(ctx, size, inset, artTop, entry, image);
        rounded(ctx, inset, artTop + size - 24, 34, 24, 4, theme.label);
        ctx.fillStyle = theme.ink;
        ctx.font = `bold 16px ${mono}`;
        ctx.fillText(number, inset + 8, artTop + size - 7);
      }

      ctx.font = titleFont;
      ctx.fillStyle = paper;
      lines(ctx, title, textX, infoTop + titleSize, titleStep);
      ctx.font = artistFont;
      ctx.fillStyle = theme.light;
      lines(ctx, artist, textX, infoTop + titleHeight + (single ? 20 : 17), single ? 27 : 22);
      if (isRemaster) {
        rounded(ctx, end - 58, infoTop, 58, 30, 6, "#f7f3ff");
        strokeRounded(ctx, end - 58, infoTop, 58, 30, 6, "#c498ff", 1.5);
        ctx.fillStyle = "#6d28d9";
      } else {
        rounded(ctx, end - 58, infoTop, 58, 30, 6, ink);
        ctx.fillStyle = "#fff";
      }
      ctx.font = `800 19px ${face}`;
      ctx.textAlign = "center";
      ctx.fillText(entry.constant?.toFixed(1) ?? "—", end - 29, infoTop + 22);
      ctx.textAlign = "left";
      let y = infoTop + titleHeight + artistHeight + 8;
      rounded(ctx, textX, y, 4, 19, 2, stripe);
      ctx.font = `750 16px ${face}`;
      ctx.fillStyle = paper;
      ctx.fillText(`${entry.difficulty}  ·  Lv. ${entry.level ?? "—"}    /    ${t(types[entry.type])}`, textX + 10, y + 15, textWidth - 10);
      y += 28;
      if (chartTagPills.length) {
        let tagX = textX;
        ctx.font = chartTagFont;
        for (const pill of chartTagPills) {
          const style = sleeveTagStyles[pill.group];
          rounded(ctx, tagX, y, pill.width, 22, 11, style.bg);
          strokeRounded(ctx, tagX, y, pill.width, 22, 11, style.border, 1);
          ctx.fillStyle = style.ink;
          ctx.fillText(pill.text, tagX + 7, y + 15.5);
          tagX += pill.width + 6;
        }
        y += 28;
      }
      if (targets) {
        ctx.font = `650 15px ${face}`;
        ctx.fillStyle = theme.accent;
        ctx.fillText(`AP ${targets.ap}  ·  SSS+ ${targets.sssPlus}  ·  SSS ${targets.sss}`, textX, y + 14, textWidth);
        y += 23;
      }
      if (score) {
        const rt = chartRating(entry.constant, score.achievement, score.fc);
        const fc = fcLabel(score.fc);
        const rank = achievementRank(score.achievement);
        const prefix = document.documentElement.lang.startsWith("zh") ? "我的 " : "";
        ctx.font = `750 16px ${face}`;
        ctx.fillStyle = gold;
        ctx.fillText(`${prefix}${score.achievement.toFixed(4)}% (${fc ? `${rank} · ${fc}` : rank})${rt === null ? "" : "   Rt " + rt}`, textX, y + 17, textWidth);
      }
      if (notes.length || tags.length) {
        rounded(ctx, inset, noteTop + 2, 3, bottom - noteTop - 24, 1.5, gold);
        ctx.font = noteFont;
        ctx.fillStyle = paper;
        lines(ctx, notes, inset + 16, noteTop + noteStep - 7, noteStep);
        ctx.font = tagsFont;
        ctx.fillStyle = theme.accent;
        lines(ctx, tags, inset + 16, tagTop + 18, 24);
      }
      rule(ctx, bottom);
    }});
  }

  if (groups) {
    for (const [level, group] of groups) {
      const top = cursor;
      cursor += 38;
      sections.push({ top, bottom: cursor, paint() {
        ctx.fillStyle = theme.accent;
        ctx.font = `750 16px ${face}`;
        ctx.fillText(`${level ? "Lv. " + level : t("未定级")}   /   ${countText(group.length)}`, inset, top + 26);
        rule(ctx, top + 38);
      }});
      group.forEach(track);
    }
  } else entries.forEach(track);

  const height = cursor + (qrUrl ? 116 : 64);
  function footer() {
    if (qrUrl) {
      const qrSize = 84;
      const qrX = end - qrSize;
      const qrY = cursor + 16;
      drawQrCode(ctx, qrUrl, qrX, qrY, qrSize, { radius: 7 });

      const maxLeftW = qrX - inset - 16;
      ctx.font = `800 17px ${face}`;
      ctx.fillStyle = paper;
      ctx.textAlign = "left";
      ctx.fillText(t("扫码查看推荐歌单"), inset, cursor + 44, maxLeftW);

      ctx.font = `bold 14.5px ${mono}`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(posterDomain, inset, cursor + 68, maxLeftW);

      const credit = t("由 {site} 生成", { site: siteName });
      ctx.font = `650 13px ${face}`;
      ctx.fillStyle = theme.light;
      if (mascot) {
        const stamp = 20;
        ctx.drawImage(mascot, inset, cursor + 78, stamp, stamp);
        ctx.fillText(credit, inset + stamp + 6, cursor + 93, maxLeftW - stamp - 6);
      } else {
        ctx.fillText(credit, inset, cursor + 93, maxLeftW);
      }
      return;
    }
    ctx.font = `bold 16px ${mono}`;
    ctx.fillStyle = theme.light;
    ctx.fillText(posterDomain, inset, cursor + 37);
    const credit = t("由 {site} 生成", { site: siteName });
    ctx.font = `650 14px ${face}`;
    if (mascot) {
      const stamp = 26;
      const textW = ctx.measureText(credit).width;
      ctx.drawImage(mascot, end - textW - stamp - 6, cursor + 19, stamp, stamp);
    }
    ctx.textAlign = "right";
    ctx.fillText(credit, end, cursor + 37);
    ctx.textAlign = "left";
    for (let i = -10; i <= 10; i++) {
      const lit = i >= -Math.floor(entries.length / 2) && i < Math.ceil(entries.length / 2);
      const h = lit ? 19 : i % 4 ? 5 : 11;
      rounded(ctx, width / 2 + i * 6, cursor + 32 - h / 2, 2.5, h, 1, lit ? gold : theme.light + "77");
    }
  }

  const pixelW = width * scale;
  const pixelH = height * scale;
  let blob: Blob;
  if (pixelW * pixelH <= MAX_SINGLE_CANVAS_PIXELS) {
    ctx.canvas.width = pixelW;
    ctx.canvas.height = pixelH;
    try {
      ctx.scale(scale, scale);
      ctx.fillStyle = theme.ink;
      ctx.fillRect(0, 0, width, height);
      masthead();
      for (const section of sections) section.paint();
      footer();
      blob = await canvasToPngBlob(ctx.canvas, signal);
    } finally {
      ctx.canvas.width = 0;
      ctx.canvas.height = 0;
    }
  } else {
    blob = await encodePng(pixelW, pixelH, async (top, rows) => {
      ctx.canvas.width = pixelW;
      ctx.canvas.height = rows;
      ctx.translate(0, -top);
      ctx.scale(scale, scale);
      ctx.fillStyle = theme.ink;
      ctx.fillRect(0, top / scale, width, rows / scale);
      if (top < washHeight * scale) masthead();
      for (const section of sections) {
        if (section.top * scale < top + rows && section.bottom * scale >= top) section.paint();
      }
      if (top + rows > cursor * scale) footer();
      return ctx.getImageData(0, 0, pixelW, rows);
    }, signal);
  }

  return { region, columns: 1, columnStep: (width - inset) * scale, cards,
    file: new File([blob], `${siteName}-${region}.png`, { type: blob.type }),
    width: pixelW, height: pixelH };
}
