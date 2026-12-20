const checksumTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});

function chunk(name: string, data: Uint8Array) {
  const bytes = new Uint8Array(data.length + 12);
  const fields = new DataView(bytes.buffer);
  fields.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(name), 4);
  bytes.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < bytes.length - 4; i += 1) crc = (crc >>> 8) ^ checksumTable[(crc ^ bytes[i]) & 255];
  fields.setUint32(bytes.length - 4, crc ^ 0xffffffff);
  return bytes;
}

/**
 * 单画布原生 canvas.toBlob("image/png") 安全像素上限。
 * 绝大多数推荐图（例如 984×2783 = 2.74M px）远低于此上限，走原生 C++ libpng 编码可比 JS 分带快 15–40 倍；
 * 仅在超长图（> 10M px）时回退到 256px 分带流式编码以保护移动端内存。
 */
export const MAX_SINGLE_CANVAS_PIXELS = 10_000_000;

export const PNG_BAND_HEIGHT = 256;

// Preserve paint order and the half-open overlap rule, including cards spanning several bands.
export function indexPngBands<T extends { y: number }>(items: readonly T[], heightOf: (item: T) => number) {
  const bands: T[][] = [];
  for (const item of items) {
    const top = item.y;
    const end = Math.ceil((top + heightOf(item)) / PNG_BAND_HEIGHT);
    for (let i = Math.floor(top / PNG_BAND_HEIGHT); i < end; i++) {
      (bands[i] ??= []).push(item);
    }
  }
  return bands;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement, signal?: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    canvas.toBlob((blob) => {
      if (signal?.aborted) {
        reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
        return;
      }
      if (!blob) reject(new Error("无法导出 PNG 图片。"));
      else resolve(blob);
    }, "image/png");
  });
}

export async function encodePng(
  width: number,
  height: number,
  paint: (top: number, height: number) => Promise<ImageData>,
  signal: AbortSignal,
) {
  // Fallback for iOS <16.4 / older WebViews where CompressionStream is unavailable.
  if (typeof CompressionStream === "undefined") {
    if (width * height > 12_000_000) throw new Error("当前浏览器版本过旧，无法导出超长图，请减少谱面数量或升级浏览器。");
    const full = document.createElement("canvas");
    full.width = width;
    full.height = height;
    const ctx = full.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("无法创建画布。");
    try {
      for (let top = 0; top < height; top += PNG_BAND_HEIGHT) {
        signal.throwIfAborted();
        const count = Math.min(height - top, PNG_BAND_HEIGHT);
        const imageData = await paint(top, count);
        ctx.putImageData(imageData, 0, top);
      }
      return await canvasToPngBlob(full, signal);
    } finally {
      full.width = 0;
      full.height = 0;
    }
  }

  const header = new Uint8Array(13);
  const fields = new DataView(header.buffer);
  fields.setUint32(0, width);
  fields.setUint32(4, height);
  header[8] = 8;
  header[9] = 2;
  const fragments: BlobPart[] = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header),
  ];
  const stream = new CompressionStream("deflate");
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const collect = (async () => {
    for (let result = await reader.read(); !result.done; result = await reader.read()) {
      fragments.push(chunk("IDAT", result.value));
    }
  })();
  // Draw into a small canvas band and emit one continuous PNG scanline stream.
  const stride = 1 + width * 3;
  try {
    for (let top = 0; top < height; top += PNG_BAND_HEIGHT) {
      signal.throwIfAborted();
      const count = Math.min(height - top, PNG_BAND_HEIGHT);
      const { data } = await paint(top, count);
      signal.throwIfAborted();
      const filtered = new Uint8Array(count * stride);
      let pixel = 0;
      for (let row = 0; row < count; row += 1) {
        let offset = row * stride;
        filtered[offset++] = 1;
        let red = 0;
        let green = 0;
        let blue = 0;
        for (let x = 0; x < width; x += 1) {
          filtered[offset++] = data[pixel] - red;
          filtered[offset++] = data[pixel + 1] - green;
          filtered[offset++] = data[pixel + 2] - blue;
          red = data[pixel];
          green = data[pixel + 1];
          blue = data[pixel + 2];
          pixel += 4;
        }
      }
      await writer.write(filtered);
    }
    await writer.close();
    await collect;
  } catch (error) {
    await Promise.allSettled([writer.abort(error), collect]);
    throw error;
  }
  fragments.push(chunk("IEND", new Uint8Array()));
  return new Blob(fragments, { type: "image/png" });
}
