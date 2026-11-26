import type { RecordingAnalysis } from "./songRecordingAnalysis";
import type { RightHandTechnique } from "./rightHandExercises";

const pickRoute = [6, 4, 3, 2, 1, 2, 3, 4] as const;
const bassRoute = [6, 4, 5, 4] as const;
const fingerRoute = ["i3", "m2", "i2", "a1"] as const;

/** Preserve step count, rests and accents while choosing a playable target route. */
export function transferRightHandPattern(pattern: readonly string[], from: RightHandTechnique, to: RightHandTechnique) {
  const warnings = new Set<string>();
  const converted = pattern.map((token, index) => {
    const accent = token.endsWith("!");
    const body = accent ? token.slice(0, -1) : token;
    if (body === "·" || body === "-") return "·";
    const muted = body === "X" || body.endsWith("X");
    if (muted) {
      if (to === "fingerpicking") { warnings.add("Fingerstyle has no single muted-stroke token here; muted steps become rests while their timing position is retained."); return "·"; }
      return `X${accent ? "!" : ""}`;
    }
    const pick = /^([1-6])([DU])$/.exec(body);
    const strum = /^([DU])$/.exec(body);
    const fingerString = body.match(/[1-6]/)?.[0];
    const direction = pick?.[2] ?? strum?.[1] ?? (index % 2 === 0 ? "D" : "U");
    const sourceString = pick ? Number(pick[1]) : fingerString ? Number(fingerString) : null;
    const suffix = accent ? "!" : "";
    if (from === "fingerpicking" && to === "fingerpicking") return `${body}${suffix}`;
    if (to === "strumming") {
      if (from === "fingerpicking" && body.includes("+")) warnings.add("A simultaneous fingerstyle pinch is represented by one strum attack; timing and accents are retained, but individual notes are not.");
      return `${direction}${suffix}`;
    }
    if (to === "plectrum") {
      if (from === "fingerpicking" && body.includes("+")) warnings.add("A simultaneous fingerstyle pinch is represented by one picked note; timing and accents are retained, but individual notes are not.");
      const string = sourceString ?? pickRoute[index % pickRoute.length];
      return `${string}${direction}${suffix}`;
    }
    if (from === "plectrum" && sourceString !== null) return `${sourceString >= 4 ? "P" : "i"}${sourceString}${suffix}`;
    return `P${bassRoute[index % bassRoute.length]}+${fingerRoute[index % fingerRoute.length]}${suffix}`;
  });
  return { pattern: converted, warnings: [...warnings] };
}

export const PICK_ROUTES = {
  alternate: ["5D", "4U", "3D", "2U", "2D", "3U", "4D", "5U"],
  economy: ["5D", "4D", "3D", "2D", "2U", "3U", "4U", "5U"]
};
export function stringCrossings(tokens: readonly string[]) {
  return tokens.flatMap((token, index) => {
    const current = /^([1-6])([DU])!?$/.exec(token);
    const next = /^([1-6])([DU])!?$/.exec(tokens[index + 1] ?? "");
    if (!current || !next || current[1] === next[1]) return [];
    return [{ step: index, from: Number(current[1]), to: Number(next[1]), direction: Number(next[1]) < Number(current[1]) ? "toward thinner strings" : "toward thicker strings", strokes: `${current[2]}→${next[2]}`, skip: Math.abs(Number(current[1]) - Number(next[1])) > 1 }];
  });
}
export type TransferTarget = { exerciseId: string; bpm: number; pattern: string[]; chordProgression: string[]; startedAt: string };
export function acceptedTransferEvidence(analysis: RecordingAnalysis, target: TransferTarget, recordedAt: string) {
  const context = analysis.practiceContext;
  const fullPattern = target.pattern.every((token, index) => token === "·" || analysis.beatTimings.some((beat) => beat.step === index));
  const window = analysis.scoringWindow;
  const fullSource = !analysis.analysisOptions?.scoringWindow && (!window || (!window.originalRecordingId && window.startMs === 0 && Number.isFinite(window.sourceDurationMs) && window.sourceDurationMs > 0 && window.endMs >= window.sourceDurationMs - 1));
  const enoughTargets = (analysis.expectedTimingCount ?? analysis.beatTimings.length) >= target.pattern.filter((token) => token !== "·").length;
  return Boolean(fullSource && fullPattern && enoughTargets && analysis.recordingId && analysis.reviewAccepted === true && analysis.scoreReliability === "reliable" && analysis.timingScore >= 80 && Date.parse(recordedAt) >= Date.parse(target.startedAt) && context?.bpm === target.bpm && JSON.stringify(context.pattern) === JSON.stringify(target.pattern) && JSON.stringify(context.chordProgression) === JSON.stringify(target.chordProgression));
}
