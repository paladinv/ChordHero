export type RightHandMotionPoint = { x: number; y: number; energy: number; atMs: number };
export type RightHandMotionSummary = { sampledFrames: number; activeFrames: number; activePercent: number; horizontalRange: number; verticalRange: number; directionChanges: number };

/**
 * Low-resolution frame-difference centroid. This is a movement trace only:
 * it cannot identify a hand, wrist, pick angle, or technique quality.
 */
export function measureRightHandFrameMotion(previous: Uint8ClampedArray, current: Uint8ClampedArray, width: number, height: number, atMs: number, threshold = 28): RightHandMotionPoint | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || previous.length !== current.length || current.length < width * height * 4 || !Number.isFinite(atMs)) return null;
  let weightedX = 0;
  let weightedY = 0;
  let totalWeight = 0;
  let changed = 0;
  const pixels = width * height;
  for (let pixel = 0; pixel < pixels; pixel += 1) {
    const offset = pixel * 4;
    const before = (previous[offset] * 0.299 + previous[offset + 1] * 0.587 + previous[offset + 2] * 0.114);
    const after = (current[offset] * 0.299 + current[offset + 1] * 0.587 + current[offset + 2] * 0.114);
    const difference = Math.abs(after - before);
    if (difference < threshold) continue;
    const weight = difference - threshold;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    weightedX += (x / Math.max(1, width - 1)) * weight;
    weightedY += (y / Math.max(1, height - 1)) * weight;
    totalWeight += weight;
    changed += 1;
  }
  if (changed < Math.max(3, Math.ceil(pixels * 0.002)) || totalWeight <= 0) return null;
  return { x: weightedX / Math.max(1, totalWeight), y: weightedY / Math.max(1, totalWeight), energy: changed / pixels, atMs };
}

export function summarizeRightHandMotion(points: readonly RightHandMotionPoint[]): RightHandMotionSummary {
  const valid = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.energy) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1);
  const active = valid.filter((point) => point.energy >= 0.01);
  const xs = active.map((point) => point.x);
  const ys = active.map((point) => point.y);
  const directions = active.slice(1).map((point, index) => Math.sign(point.x - active[index].x)).filter((direction) => direction !== 0);
  let directionChanges = 0;
  for (let index = 1; index < directions.length; index += 1) if (directions[index] !== directions[index - 1]) directionChanges += 1;
  return {
    sampledFrames: valid.length,
    activeFrames: active.length,
    activePercent: valid.length ? Math.round(active.length / valid.length * 100) : 0,
    horizontalRange: xs.length ? Math.round((Math.max(...xs) - Math.min(...xs)) * 100) : 0,
    verticalRange: ys.length ? Math.round((Math.max(...ys) - Math.min(...ys)) * 100) : 0,
    directionChanges
  };
}
