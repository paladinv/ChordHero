import type { ChordAudioEstimate } from "./chordChartAudioAnalysis";

const MIN_SEGMENT_SECONDS = 0.1;
const MAX_SEGMENTS = 80;
const MAX_SECONDS = 30;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Applies a bounded edit while keeping neighboring segment boundaries ordered. */
export function editAudioSegment(input: readonly ChordAudioEstimate[], index: number, patch: Partial<Pick<ChordAudioEstimate, "symbol" | "fromSeconds" | "toSeconds">>) {
  if (index < 0 || index >= input.length) return input.slice(0, MAX_SEGMENTS);
  const items = input.slice(0, MAX_SEGMENTS).map((item) => ({ ...item }));
  const item = items[index];
  const previousEnd = index > 0 ? items[index - 1].toSeconds : 0;
  const nextStart = index + 1 < items.length ? items[index + 1].fromSeconds : MAX_SECONDS;
  const min = Math.max(0, Math.min(MAX_SECONDS - MIN_SEGMENT_SECONDS, previousEnd));
  const max = Math.max(min + MIN_SEGMENT_SECONDS, Math.min(MAX_SECONDS, nextStart));
  const from = clamp(Number(patch.fromSeconds ?? item.fromSeconds) || 0, min, max - MIN_SEGMENT_SECONDS);
  const to = clamp(Number(patch.toSeconds ?? item.toSeconds) || 0, from + MIN_SEGMENT_SECONDS, max);
  items[index] = {
    ...item,
    ...(typeof patch.symbol === "string" ? { symbol: patch.symbol.slice(0, 20) } : {}),
    fromSeconds: from,
    toSeconds: to,
  };
  return items;
}

/** Splits an interval at its midpoint; the duplicated symbol is editable before applying. */
export function splitAudioSegment(input: readonly ChordAudioEstimate[], index: number) {
  if (input.length >= MAX_SEGMENTS || index < 0 || index >= input.length) return input.slice(0, MAX_SEGMENTS);
  const item = input[index];
  const midpoint = (item.fromSeconds + item.toSeconds) / 2;
  if (!Number.isFinite(midpoint) || midpoint - item.fromSeconds < MIN_SEGMENT_SECONDS || item.toSeconds - midpoint < MIN_SEGMENT_SECONDS) return input.slice(0, MAX_SEGMENTS);
  const left = { ...item, toSeconds: midpoint };
  const right = { ...item, fromSeconds: midpoint };
  return [...input.slice(0, index), left, right, ...input.slice(index + 1)].slice(0, MAX_SEGMENTS);
}

/** Merges a segment with its following neighbor and keeps the first label for review. */
export function mergeAudioSegmentWithNext(input: readonly ChordAudioEstimate[], index: number) {
  if (index < 0 || index + 1 >= input.length) return input.slice(0, MAX_SEGMENTS);
  const left = input[index];
  const right = input[index + 1];
  const merged: ChordAudioEstimate = {
    ...left,
    toSeconds: Math.max(left.toSeconds, right.toSeconds),
    score: Math.round((left.score + right.score) / 2),
    supportedTones: Math.max(left.supportedTones, right.supportedTones),
  };
  return [...input.slice(0, index), merged, ...input.slice(index + 2)].slice(0, MAX_SEGMENTS);
}

