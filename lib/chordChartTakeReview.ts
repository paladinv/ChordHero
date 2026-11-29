import { parseSavedPartChord } from "./chordChartParts.ts";

export type PlannedTakeChord = { chord: string; startSeconds: number; endSeconds: number };
export type DetectedTakeChord = { symbol: string; fromSeconds: number; toSeconds: number; score?: number };
export type TakeReviewRow = {
  kind: "matched" | "different" | "missed" | "extra";
  planned?: string;
  detected?: string;
  plannedAt?: number;
  detectedAt?: number;
  driftSeconds?: number;
  timing: "early" | "close" | "late" | "unpaired";
  evidenceScore?: number;
};

const PITCH_CLASS: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

function chordIdentity(symbol: string) {
  const parsed = parseSavedPartChord(symbol);
  if (!parsed) return null;
  const root = PITCH_CLASS[parsed.root];
  return root === undefined ? null : root + ":" + parsed.quality;
}

export function compareTakeToChart(plannedInput: readonly PlannedTakeChord[], detectedInput: readonly DetectedTakeChord[], toleranceSeconds = 0.55) {
  const planned = plannedInput.slice(0, 240).filter((item) => item.chord && Number.isFinite(item.startSeconds) && Number.isFinite(item.endSeconds) && item.endSeconds > item.startSeconds);
  const detected = detectedInput.slice(0, 80).filter((item) => item.symbol && Number.isFinite(item.fromSeconds) && Number.isFinite(item.toSeconds));
  const n = planned.length;
  const m = detected.length;
  if (!n && !m) return { rows: [] as TakeReviewRow[], matched: 0, different: 0, missed: 0, extra: 0, meanAbsoluteDriftSeconds: null as number | null, state: "no-data" as const };

  const costs = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity) as number[]);
  const back = Array.from({ length: n + 1 }, () => Array(m + 1).fill("") as string[]);
  costs[0][0] = 0;
  for (let i = 1; i <= n; i += 1) { costs[i][0] = i; back[i][0] = "miss"; }
  for (let j = 1; j <= m; j += 1) { costs[0][j] = j; back[0][j] = "extra"; }
  for (let i = 1; i <= n; i += 1) for (let j = 1; j <= m; j += 1) {
    const plannedIdentity = chordIdentity(planned[i - 1].chord);
    const observedIdentity = chordIdentity(detected[j - 1].symbol);
    const substitution = plannedIdentity && observedIdentity && plannedIdentity === observedIdentity ? 0
      : plannedIdentity?.split(":")[0] === observedIdentity?.split(":")[0] ? 0.65 : 1.55;
    const choices = [
      { value: costs[i - 1][j - 1] + substitution, operation: "pair" },
      { value: costs[i - 1][j] + 1, operation: "miss" },
      { value: costs[i][j - 1] + 1, operation: "extra" },
    ].sort((a, b) => a.value - b.value);
    costs[i][j] = choices[0].value;
    back[i][j] = choices[0].operation;
  }
  const reversed: Array<{ kind: "pair" | "miss" | "extra"; plan?: PlannedTakeChord; seen?: DetectedTakeChord }> = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const operation = back[i][j];
    if (operation === "pair" && i > 0 && j > 0) reversed.push({ kind: "pair", plan: planned[--i], seen: detected[--j] });
    else if (operation === "miss" && i > 0) reversed.push({ kind: "miss", plan: planned[--i] });
    else if (j > 0) reversed.push({ kind: "extra", seen: detected[--j] });
    else break;
  }
  const threshold = Math.max(0.05, Math.min(3, toleranceSeconds));
  const resultRows: TakeReviewRow[] = reversed.reverse().map((row) => {
    if (row.kind === "miss") return { kind: "missed", planned: row.plan?.chord, plannedAt: row.plan?.startSeconds, timing: "unpaired" };
    if (row.kind === "extra") return { kind: "extra", detected: row.seen?.symbol, detectedAt: row.seen?.fromSeconds, timing: "unpaired", evidenceScore: row.seen?.score };
    const plan = row.plan!;
    const seen = row.seen!;
    const driftSeconds = seen.fromSeconds - plan.startSeconds;
    const exact = Boolean(chordIdentity(plan.chord) && chordIdentity(plan.chord) === chordIdentity(seen.symbol));
    return { kind: exact ? "matched" : "different", planned: plan.chord, detected: seen.symbol, plannedAt: plan.startSeconds, detectedAt: seen.fromSeconds, driftSeconds, timing: driftSeconds < -threshold ? "early" : driftSeconds > threshold ? "late" : "close", evidenceScore: seen.score };
  });
  const absoluteDrifts = resultRows.flatMap((row) => row.driftSeconds === undefined ? [] : [Math.abs(row.driftSeconds)]);
  const counts = { matched: resultRows.filter((row) => row.kind === "matched").length, different: resultRows.filter((row) => row.kind === "different").length, missed: resultRows.filter((row) => row.kind === "missed").length, extra: resultRows.filter((row) => row.kind === "extra").length };
  return { rows: resultRows, ...counts, meanAbsoluteDriftSeconds: absoluteDrifts.length ? absoluteDrifts.reduce((sum, value) => sum + value, 0) / absoluteDrifts.length : null, state: "review" as const };
}
