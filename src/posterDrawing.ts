export const face = '"Microsoft YaHei UI", "PingFang SC", "Hiragino Sans", sans-serif';
const segmenter = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
  : null;

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (!segmenter) return Array.from(text);
  const result: string[] = [];
  for (const { segment } of segmenter.segment(text)) result.push(segment);
  return result;
}

function wrapTokens(text: string): string[] {
  const tokens: string[] = [];
  const pattern = /[A-Za-z0-9][A-Za-z0-9'’./+-]*[.,!?:;)]?|\s+/g;
  let lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) tokens.push(...splitGraphemes(text.slice(lastIndex, index)));
    tokens.push(match[0]);
    lastIndex = index + match[0].length;
  }
  if (lastIndex < text.length) tokens.push(...splitGraphemes(text.slice(lastIndex)));
  return tokens;
}

export function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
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
          for (const segment of splitGraphemes(next)) {
            if (line && context.measureText(line + segment).width > width) {
              lines.push(line.trimEnd());
              line = segment.trimStart();
            } else line += segment;
          }
        } else {
          line = next;
        }
      } else if (!line && context.measureText(token.trimStart()).width > width) {
        for (const segment of splitGraphemes(token.trimStart())) {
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

export function roundRectPath(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  context.beginPath();
  if (typeof context.roundRect === "function") {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

export function rounded(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, fill: string | CanvasGradient) {
  roundRectPath(context, x, y, w, h, radius);
  context.fillStyle = fill;
  context.fill();
}

export function strokeRounded(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, stroke: string, lineWidth = 1) {
  roundRectPath(context, x, y, w, h, radius);
  context.strokeStyle = stroke;
  context.lineWidth = lineWidth;
  context.stroke();
}

export function lines(context: CanvasRenderingContext2D, text: string[], x: number, y: number, step: number) {
  for (const [index, line] of text.entries()) context.fillText(line, x, y + step * index);
}

export function loadJacket(url: string, signal: AbortSignal) {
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
    const timeout = window.setTimeout(stop, 6_000);
    signal.addEventListener("abort", stop, { once: true });
    image.onload = () => done(image);
    image.onerror = stop;
    image.src = url;
  });
}

const MAX_JACKET_CACHE = 180;
const jacketCache = new Map<string, HTMLImageElement>();
const jacketInflight = new Map<string, Promise<HTMLImageElement | undefined>>();
const backdropCache = new Map<string, HTMLCanvasElement>();

function touchCache<V>(cache: Map<string, V>, key: string, value: V) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_JACKET_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

export function loadJacketCached(url: string, signal: AbortSignal): Promise<HTMLImageElement | undefined> {
  const cached = jacketCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    touchCache(jacketCache, url, cached);
    return Promise.resolve(cached);
  }
  const existing = jacketInflight.get(url);
  if (existing) {
    if (signal.aborted) return Promise.resolve(undefined);
    return new Promise<HTMLImageElement | undefined>((resolve) => {
      const stop = () => resolve(undefined);
      signal.addEventListener("abort", stop, { once: true });
      void existing.then((img) => {
        signal.removeEventListener("abort", stop);
        resolve(signal.aborted ? undefined : img);
      });
    });
  }
  const promise = loadJacket(url, signal).then((img) => {
    jacketInflight.delete(url);
    if (img && img.naturalWidth > 0) touchCache(jacketCache, url, img);
    return img;
  });
  jacketInflight.set(url, promise);
  return promise;
}

/**
 * 极速模糊背景：通过 18x18 双线性降采样 + 绘制时平滑放大实现柔和背景，
 * 避免 Safari/移动端上同步 ctx.filter="blur(...)" 的高昂 CPU 开销（提速 100x+），
 * 并按 URL 跨渲染缓存。
 */
export function getBlurredBackdrop(url: string, image: HTMLImageElement): HTMLCanvasElement | undefined {
  const cached = backdropCache.get(url);
  if (cached) {
    touchCache(backdropCache, url, cached);
    return cached;
  }
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (!side) return undefined;
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;
  const tiny = document.createElement("canvas");
  tiny.width = 18;
  tiny.height = 18;
  const tinyCtx = tiny.getContext("2d", { alpha: false });
  if (!tinyCtx) return undefined;
  tinyCtx.fillStyle = "#151d24";
  tinyCtx.fillRect(0, 0, 18, 18);
  tinyCtx.imageSmoothingEnabled = true;
  tinyCtx.drawImage(image, sx, sy, side, side, 0, 0, 18, 18);
  touchCache(backdropCache, url, tiny);
  return tiny;
}
