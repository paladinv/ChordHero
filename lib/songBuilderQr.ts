const ECC_CODEWORDS_LOW = [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
const ECC_BLOCKS_LOW = [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
const ALIGNMENT_POSITIONS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]];

function dataCodewords(version: number) {
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const alignments = Math.floor(version / 7) + 2;
    modules -= (25 * alignments - 10) * alignments - 55;
    if (version >= 7) modules -= 36;
  }
  return Math.floor(modules / 8) - ECC_CODEWORDS_LOW[version] * ECC_BLOCKS_LOW[version];
}

function appendBits(bits: number[], value: number, length: number) {
  for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
}

function multiply(left: number, right: number) {
  let result = 0;
  for (let bit = 7; bit >= 0; bit -= 1) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d);
    result ^= ((right >>> bit) & 1) * left;
  }
  return result;
}

function divisor(degree: number) {
  const result = Array(degree).fill(0) as number[];
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < result.length; j += 1) {
      result[j] = multiply(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = multiply(root, 2);
  }
  return result;
}

function remainder(data: number[], generator: number[]) {
  const result = Array(generator.length).fill(0) as number[];
  for (const byte of data) {
    const factor = byte ^ result[0];
    result.shift();
    result.push(0);
    for (let i = 0; i < result.length; i += 1) result[i] ^= multiply(generator[i], factor);
  }
  return result;
}

function codewordsFor(bytes: Uint8Array, version: number) {
  const capacity = dataCodewords(version);
  const bits: number[] = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) appendBits(bits, byte, 8);
  const capacityBits = capacity * 8;
  appendBits(bits, 0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

  const blocks = ECC_BLOCKS_LOW[version];
  const eccLength = ECC_CODEWORDS_LOW[version];
  const rawCodewords = dataCodewords(version) + blocks * eccLength;
  const shortBlocks = blocks - rawCodewords % blocks;
  const shortBlockLength = Math.floor(rawCodewords / blocks);
  const shortDataLength = shortBlockLength - eccLength;
  const generator = divisor(eccLength);
  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (let i = 0; i < blocks; i += 1) {
    const length = shortDataLength + (i < shortBlocks ? 0 : 1);
    const block = data.slice(offset, offset + length);
    offset += length;
    dataBlocks.push(block);
    eccBlocks.push(remainder(block, generator));
  }
  const result: number[] = [];
  for (let i = 0; i <= shortDataLength; i += 1) for (let block = 0; block < blocks; block += 1) if (i < dataBlocks[block].length) result.push(dataBlocks[block][i]);
  for (let i = 0; i < eccLength; i += 1) for (let block = 0; block < blocks; block += 1) result.push(eccBlocks[block][i]);
  return result;
}

function maskBit(mask: number, x: number, y: number) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
    default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
  }
}

function penalty(matrix: boolean[][]) {
  const size = matrix.length;
  let score = 0;
  const lines = [...matrix, ...Array.from({ length: size }, (_, x) => Array.from({ length: size }, (_, y) => matrix[y][x]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= size; i += 1) {
      if (i < size && line[i] === line[i - 1]) run += 1;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    for (let i = 0; i <= size - 11; i += 1) {
      const pattern = line.slice(i, i + 11).map((bit) => bit ? "1" : "0").join("");
      if (pattern === "10111010000" || pattern === "00001011101") score += 40;
    }
  }
  for (let y = 0; y < size - 1; y += 1) for (let x = 0; x < size - 1; x += 1) {
    const bit = matrix[y][x];
    if (matrix[y][x + 1] === bit && matrix[y + 1][x] === bit && matrix[y + 1][x + 1] === bit) score += 3;
  }
  const dark = matrix.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
  score += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
  return score;
}

/** Creates a self-contained QR SVG for share URLs up to version 40 at error correction L. */
export function createSongBuilderQrSvg(value: string) {
  const bytes = new TextEncoder().encode(value);
  const version = Array.from({ length: 40 }, (_, index) => index + 1).find((candidate) => bytes.length <= dataCodewords(candidate) - (candidate <= 9 ? 2 : 3));
  if (!version) throw new Error("This share link is too long for a rehearsal-sheet QR code. Create a shorter composition link or use the copy-link option.");
  const codewords = codewordsFor(bytes, version);
  const size = version * 4 + 17;
  const matrix = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const functionModules = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const setFunction = (x: number, y: number, dark: boolean) => { if (x < 0 || y < 0 || x >= size || y >= size) return; matrix[y][x] = dark; functionModules[y][x] = true; };
  for (let i = 0; i < size; i += 1) { setFunction(6, i, i % 2 === 0); setFunction(i, 6, i % 2 === 0); }
  const finder = (centerX: number, centerY: number) => {
    for (let dy = -1; dy <= 7; dy += 1) for (let dx = -1; dx <= 7; dx += 1) {
      const distance = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      setFunction(centerX + dx, centerY + dy, distance !== 2 && distance !== 4);
    }
  };
  finder(0, 0); finder(size - 7, 0); finder(0, size - 7);
  for (const y of ALIGNMENT_POSITIONS[version]) for (const x of ALIGNMENT_POSITIONS[version]) {
    if (functionModules[y][x]) continue;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) setFunction(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }

  const drawFormat = (target: boolean[][], mask: number) => {
    const data = (1 << 3) | mask;
    let remainderBits = data << 10;
    for (let bit = 14; bit >= 10; bit -= 1) if ((remainderBits >>> bit) & 1) remainderBits ^= 0x537 << (bit - 10);
    const bits = ((data << 10) | remainderBits) ^ 0x5412;
    const set = (x: number, y: number, bit: number) => { target[y][x] = ((bits >>> bit) & 1) !== 0; functionModules[y][x] = true; };
    for (let i = 0; i <= 5; i += 1) set(8, i, i);
    set(8, 7, 6); set(8, 8, 7); set(7, 8, 8);
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, i);
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, i);
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, i);
    target[size - 8][8] = true; functionModules[size - 8][8] = true;
  };
  drawFormat(matrix, 0);
  if (version >= 7) {
    let versionBits = version;
    for (let i = 0; i < 12; i += 1) versionBits = (versionBits << 1) ^ ((versionBits >>> 11) * 0x1f25);
    versionBits |= version << 12;
    for (let i = 0; i < 18; i += 1) {
      const bit = ((versionBits >>> i) & 1) !== 0;
      const a = size - 11 + i % 3; const b = Math.floor(i / 3);
      setFunction(a, b, bit); setFunction(b, a, bit);
    }
  }
  const dataBits = codewords.flatMap((byte) => Array.from({ length: 8 }, (_, index) => (byte >>> (7 - index)) & 1));
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      const upward = ((right + 1) & 2) === 0;
      const y = upward ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (!functionModules[y][x] && bitIndex < dataBits.length) matrix[y][x] = dataBits[bitIndex++] === 1;
      }
    }
  }
  let best: boolean[][] | undefined;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = matrix.map((row) => [...row]);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!functionModules[y][x] && maskBit(mask, x, y)) candidate[y][x] = !candidate[y][x];
    drawFormat(candidate, mask);
    const score = penalty(candidate);
    if (score < bestScore) { best = candidate; bestScore = score; }
  }
  const quiet = 4;
  const path = best!.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + quiet},${y + quiet}h1v1h-1z`] : [])).join("");
  const fullSize = size + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fullSize} ${fullSize}" role="img" aria-label="QR code to open the playable song arrangement"><rect width="${fullSize}" height="${fullSize}" fill="#fff"/><path d="${path}" fill="#111" shape-rendering="crispEdges"/></svg>`;
}
