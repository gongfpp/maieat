// Minimal ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1-10)
// Zero external dependencies; renders crisp pixel-aligned QR codes onto Canvas2D.

export interface QrMatrix {
  size: number;
  modules: Uint8Array;
}

interface VersionSpec {
  version: number;
  ecPerBlock: number;
  groups: ReadonlyArray<readonly [count: number, dataWords: number]>;
  align: readonly number[];
}

// ISO/IEC 18004 Table 9 (ECC Level M) & Annex E alignment coordinates (Versions 1-10)
const VERSIONS: readonly VersionSpec[] = [
  { version: 1, ecPerBlock: 10, groups: [[1, 16]], align: [] },
  { version: 2, ecPerBlock: 16, groups: [[1, 28]], align: [6, 18] },
  { version: 3, ecPerBlock: 26, groups: [[1, 44]], align: [6, 22] },
  { version: 4, ecPerBlock: 18, groups: [[2, 32]], align: [6, 26] },
  { version: 5, ecPerBlock: 24, groups: [[2, 43]], align: [6, 30] },
  { version: 6, ecPerBlock: 16, groups: [[4, 27]], align: [6, 34] },
  { version: 7, ecPerBlock: 18, groups: [[4, 31]], align: [6, 22, 38] },
  { version: 8, ecPerBlock: 22, groups: [[2, 38], [2, 39]], align: [6, 24, 42] },
  { version: 9, ecPerBlock: 22, groups: [[3, 36], [2, 37]], align: [6, 26, 46] },
  { version: 10, ecPerBlock: 26, groups: [[4, 43], [1, 44]], align: [6, 28, 50] },
];

// GF(256) with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function bchFormatInfo(mask: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | (mask & 7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersionInfo(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(modules: Uint8Array, size: number): number {
  let penalty = 0;
  // Rule 1: 5+ consecutive same-colored modules in row/col
  for (let r = 0; r < size; r++) {
    let runColor = modules[r * size];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      const v = modules[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      const v = modules[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r * size + c];
      if (
        v === modules[r * size + c + 1]
        && v === modules[(r + 1) * size + c]
        && v === modules[(r + 1) * size + c + 1]
      ) {
        penalty += 3;
      }
    }
  }
  // Rule 3: finder-like patterns 10111010000 or 00001011101
  const matchPattern = (get: (i: number) => number, len: number) => {
    for (let i = 0; i <= len - 11; i++) {
      const p1 = get(i) === 1 && get(i + 1) === 0 && get(i + 2) === 1 && get(i + 3) === 1
        && get(i + 4) === 1 && get(i + 5) === 0 && get(i + 6) === 1
        && get(i + 7) === 0 && get(i + 8) === 0 && get(i + 9) === 0 && get(i + 10) === 0;
      const p2 = get(i) === 0 && get(i + 1) === 0 && get(i + 2) === 0 && get(i + 3) === 0
        && get(i + 4) === 1 && get(i + 5) === 0 && get(i + 6) === 1 && get(i + 7) === 1
        && get(i + 8) === 1 && get(i + 9) === 0 && get(i + 10) === 1;
      if (p1 || p2) penalty += 40;
    }
  };
  for (let r = 0; r < size; r++) matchPattern((c) => modules[r * size + c], size);
  for (let c = 0; c < size; c++) matchPattern((r) => modules[r * size + c], size);
  // Rule 4: dark module ratio balance
  let dark = 0;
  for (let i = 0; i < modules.length; i++) dark += modules[i];
  const k = Math.floor(Math.abs((dark * 100) / modules.length - 50) / 5);
  penalty += k * 10;
  return penalty;
}

export function encodeQr(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => {
    const totalData = v.groups.reduce((sum, [cnt, dw]) => sum + cnt * dw, 0);
    const countBits = v.version <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + bytes.length * 8;
    return neededBits <= totalData * 8;
  });
  if (!spec) throw new Error("QR payload exceeds version 10 capacity.");

  const totalData = spec.groups.reduce((sum, [cnt, dw]) => sum + cnt * dw, 0);
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Byte mode indicator 0100
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  // Terminator (up to 4 zero bits)
  const capBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords = new Uint8Array(totalData);
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataWords[i >> 3] = val;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length >> 3, p = 0; i < totalData; i++, p ^= 1) {
    dataWords[i] = padBytes[p];
  }

  // Split into RS blocks and interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [count, dw] of spec.groups) {
    for (let i = 0; i < count; i++) {
      const block = dataWords.slice(offset, offset + dw);
      offset += dw;
      dataBlocks.push(block);
      ecBlocks.push(rsEncode(block, spec.ecPerBlock));
    }
  }

  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  const stream: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) if (i < block.length) stream.push(block[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) stream.push(block[i]);
  }

  const size = spec.version * 4 + 17;
  const base = new Uint8Array(size * size);
  const reserved = new Uint8Array(size * size);

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    base[r * size + c] = dark ? 1 : 0;
    reserved[r * size + c] = 1;
  };

  // Finder patterns + separators
  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inOuter && (
          r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        );
        setFn(top + r, left + c, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r * size + c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Dark module + reserve format info areas
  setFn(4 * spec.version + 9, 8, true);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8 * size + i] = 1;
      reserved[i * size + 8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8 * size + (size - 1 - i)] = 1;
    reserved[(size - 1 - i) * size + 8] = 1;
  }

  // Version info (versions >= 7)
  if (spec.version >= 7) {
    const vInfo = bchVersionInfo(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vInfo >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Place data bits in upward/downward 2-column zig-zag
  let bitIdx = 0;
  const totalBits = stream.length * 8;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    const upward = (((size - 1 - col) >> 1) & 1) === 0;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[row * size + c]) continue;
        const bit = bitIdx < totalBits
          ? (stream[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1
          : 0;
        base[row * size + c] = bit;
        bitIdx++;
      }
    }
  }

  // Pick optimal mask (0..7)
  let bestModules = new Uint8Array(size * size);
  let bestPenalty = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Uint8Array(base);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r * size + c] && maskBit(mask, r, c)) {
          candidate[r * size + c] ^= 1;
        }
      }
    }
    const fmt = bchFormatInfo(mask);
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> i) & 1;
      // Copy 1: around top-left finder
      if (i < 6) candidate[i * size + 8] = bit;
      else if (i < 8) candidate[(i + 1) * size + 8] = bit;
      else candidate[8 * size + (14 - i)] = bit;
      // Copy 2: top-right & bottom-left
      if (i < 8) candidate[8 * size + (size - 1 - i)] = bit;
      else candidate[(size - 15 + i) * size + 8] = bit;
    }
    const penalty = evaluatePenalty(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  return { size, modules: bestModules };
}

export function drawQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  boxSize: number,
  options?: { fg?: string; bg?: string; radius?: number; border?: string },
) {
  const { size, modules } = encodeQr(text);
  const bg = options?.bg ?? "#ffffff";
  const fg = options?.fg ?? "#0b2421";
  const radius = options?.radius ?? 8;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, boxSize, boxSize, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  if (options?.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  const quiet = 3;
  const totalModules = size + quiet * 2;
  const transformScale = Math.max(1, Math.hypot(ctx.getTransform().a, ctx.getTransform().b));
  const cell = Math.max(1, Math.floor((boxSize * transformScale) / totalModules)) / transformScale;
  const gridSize = cell * size;
  const originX = Math.round((x + (boxSize - gridSize) / 2) * transformScale) / transformScale;
  const originY = Math.round((y + (boxSize - gridSize) / 2) * transformScale) / transformScale;
  ctx.fillStyle = fg;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!modules[r * size + c]) continue;
      ctx.fillRect(originX + c * cell, originY + r * cell, cell, cell);
    }
  }
  ctx.restore();
}
