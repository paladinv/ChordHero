type QrBlock = readonly [count: number, totalCodewords: number, dataCodewords: number];

const LOW_ECC_BLOCKS: QrBlock[][] = [
  [],
  [[1, 26, 19]], [[1, 44, 34]], [[1, 70, 55]], [[1, 100, 80]], [[1, 134, 108]],
  [[2, 86, 68]], [[2, 98, 78]], [[2, 121, 97]], [[2, 146, 116]], [[2, 86, 68], [2, 87, 69]]
];

const ALIGNMENT_CENTERS: number[][] = [
  [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
];

const appendBits = (bits: number[], value: number, count: number) => {
  for (let i = count - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
};

function multiply(a: number, b: number) {
  let result = 0;
  for (let i = 7; i >= 0; i -= 1) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d);
    result ^= ((b >>> i) & 1) * a;
  }
  return result;
}

function reedSolomonRemainder(data: number[], degree: number) {
  let generator = [1];
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    const next = Array(generator.length + 1).fill(0) as number[];
    generator.forEach((coefficient, index) => {
      next[index] ^= coefficient;
      next[index + 1] ^= multiply(coefficient, root);
    });
    generator = next;
    root = multiply(root, 2);
  }
  const remainder = [...data, ...Array(degree).fill(0)] as number[];
  for (let i = 0; i < data.length; i += 1) {
    const factor = remainder[i];
    if (factor) generator.forEach((coefficient, offset) => { remainder[i + offset] ^= multiply(coefficient, factor); });
  }
  return remainder.slice(data.length);
}

function interleaveCodewords(data: number[], version: number) {
  const blocks: number[][] = [];
  let cursor = 0;
  for (const [count, total, dataLength] of LOW_ECC_BLOCKS[version]) {
    for (let i = 0; i < count; i += 1) {
      const blockData = data.slice(cursor, cursor + dataLength);
      cursor += dataLength;
      const ecc = reedSolomonRemainder(blockData, total - dataLength);
      blocks.push([...blockData, ...ecc]);
    }
  }
  if (cursor !== data.length) throw new Error("Invalid QR data block layout.");
  const output: number[] = [];
  const dataLengths = LOW_ECC_BLOCKS[version].flatMap(([count, , dataLength]) => Array(count).fill(dataLength) as number[]);
  const eccLength = blocks[0] ? blocks[0].length - (dataLengths[0] ?? 0) : 0;
  for (let column = 0; column < Math.max(...dataLengths); column += 1) blocks.forEach((block, index) => { if (column < dataLengths[index]) output.push(block[column]); });
  for (let column = 0; column < eccLength; column += 1) blocks.forEach((block, index) => { output.push(block[dataLengths[index] + column]); });
  return output;
}

function dataCodewords(text: string, version: number) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const [ , total, data ] = LOW_ECC_BLOCKS[version].reduce<[number, number, number]>((sum, [count, blockTotal, blockData]) => [sum[0] + count, sum[1] + count * blockTotal, sum[2] + count * blockData], [0, 0, 0]);
  const bits: number[] = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => appendBits(bits, byte, 8));
  if (bits.length > data * 8) throw new Error("QR payload exceeds the supported capacity.");
  appendBits(bits, 0, Math.min(4, data * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const result: number[] = [];
  for (let i = 0; i < bits.length; i += 8) result.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  for (let pad = 0xec; result.length < data; pad ^= 0xec ^ 0x11) result.push(pad);
  if (result.length !== data || total <= data) throw new Error("Invalid QR codeword capacity.");
  return result;
}

function setFunction(matrix: boolean[][], reserved: boolean[][], x: number, y: number, dark: boolean) {
  if (y < 0 || y >= matrix.length || x < 0 || x >= matrix.length) return;
  matrix[y][x] = dark;
  reserved[y][x] = true;
}

function drawFinder(matrix: boolean[][], reserved: boolean[][], centerX: number, centerY: number) {
  for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    setFunction(matrix, reserved, centerX + dx, centerY + dy, distance !== 2 && distance !== 4);
  }
}

function drawAlignment(matrix: boolean[][], reserved: boolean[][], centerX: number, centerY: number) {
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    setFunction(matrix, reserved, centerX + dx, centerY + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
}

function formatBits(mask: number) {
  let value = (0b01 << 3) | mask;
  let remainder = value;
  for (let i = 0; i < 10; i += 1) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  return ((value << 10) | remainder) ^ 0x5412;
}

function versionBits(version: number) {
  let remainder = version;
  for (let i = 0; i < 12; i += 1) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
  return (version << 12) | remainder;
}

function drawFormat(matrix: boolean[][], reserved: boolean[][], mask: number) {
  const size = matrix.length;
  const bits = formatBits(mask);
  const bit = (index: number) => ((bits >>> index) & 1) !== 0;
  for (let i = 0; i <= 5; i += 1) setFunction(matrix, reserved, 8, i, bit(i));
  setFunction(matrix, reserved, 8, 7, bit(6));
  setFunction(matrix, reserved, 8, 8, bit(7));
  setFunction(matrix, reserved, 7, 8, bit(8));
  for (let i = 9; i < 15; i += 1) setFunction(matrix, reserved, 14 - i, 8, bit(i));
  for (let i = 0; i < 8; i += 1) setFunction(matrix, reserved, size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i += 1) setFunction(matrix, reserved, 8, size - 15 + i, bit(i));
  setFunction(matrix, reserved, 8, size - 8, true);
}

function maskApplies(mask: number, x: number, y: number) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
    default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
  }
}

function penalty(matrix: boolean[][]) {
  const size = matrix.length;
  let score = 0;
  const lines: boolean[][] = [...matrix, ...Array.from({ length: size }, (_, x) => matrix.map((row) => row[x]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i < size; i += 1) {
      if (line[i] === line[i - 1]) run += 1;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    if (run >= 5) score += run - 2;
    const padded = [false, false, false, false, ...line, false, false, false, false];
    for (let i = 0; i <= padded.length - 11; i += 1) {
      const slice = padded.slice(i, i + 11).map((cell) => cell ? "1" : "0").join("");
      if (slice === "10111010000" || slice === "00001011101") score += 40;
    }
  }
  for (let y = 0; y < size - 1; y += 1) for (let x = 0; x < size - 1; x += 1) {
    const value = matrix[y][x];
    if (matrix[y][x + 1] === value && matrix[y + 1][x] === value && matrix[y + 1][x + 1] === value) score += 3;
  }
  const dark = matrix.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
  return score;
}

/** Creates a standards-compliant QR matrix (byte mode, error correction L, versions 1–10). */
export function encodeTrainerQr(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const version = Array.from({ length: 10 }, (_, index) => index + 1).find((candidate) => {
    const capacity = LOW_ECC_BLOCKS[candidate].reduce((sum, [count, , data]) => sum + count * data, 0);
    return 4 + (candidate < 10 ? 8 : 16) + bytes.length * 8 <= capacity * 8;
  });
  if (!version) throw new Error("QR payload is too large. Use a shorter challenge or an exported JSON file.");
  const size = version * 4 + 17;
  const base = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const reserved = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  drawFinder(base, reserved, 3, 3);
  drawFinder(base, reserved, size - 4, 3);
  drawFinder(base, reserved, 3, size - 4);
  for (let i = 8; i < size - 8; i += 1) {
    setFunction(base, reserved, 6, i, i % 2 === 0);
    setFunction(base, reserved, i, 6, i % 2 === 0);
  }
  const centers = ALIGNMENT_CENTERS[version];
  for (const y of centers) for (const x of centers) {
    const finderOverlap = (x === 6 && y === 6) || (x === 6 && y === size - 7) || (x === size - 7 && y === 6);
    if (!finderOverlap) drawAlignment(base, reserved, x, y);
  }
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      const dark = ((bits >>> i) & 1) !== 0;
      setFunction(base, reserved, a, b, dark);
      setFunction(base, reserved, b, a, dark);
    }
  }
  drawFormat(base, reserved, 0);
  const codewords = interleaveCodewords(dataCodewords(text, version), version);
  const dataBits = codewords.flatMap((word) => Array.from({ length: 8 }, (_, index) => (word >>> (7 - index)) & 1));
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      const y = upward ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (!reserved[y][x]) base[y][x] = bitIndex < dataBits.length ? dataBits[bitIndex++] === 1 : false;
      }
    }
    upward = !upward;
  }
  let best: boolean[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = base.map((row) => [...row]);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!reserved[y][x] && maskApplies(mask, x, y)) candidate[y][x] = !candidate[y][x];
    const candidateReserved = reserved.map((row) => [...row]);
    drawFormat(candidate, candidateReserved, mask);
    const score = penalty(candidate);
    if (score < bestScore) { best = candidate; bestScore = score; }
  }
  if (!best || bitIndex > dataBits.length) throw new Error("QR code matrix could not be assembled.");
  return best;
}
