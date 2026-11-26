import type { RecordingAnalysis } from "./songRecordingAnalysis";
function summarizeHarmonicListeningClues(evidence: RecordingAnalysis["harmonicEvidence"], pattern: string[] = []) {
  const transitions: Array<{ step: number; label: string }> = []; const mismatches: Array<{ step: number; label: string }> = [];
  [...evidence].sort((left, right) => left.step - right.step).forEach((item, index, ordered) => {
    const step = Number.isFinite(item.step) ? item.step : index; const token = item.patternToken ?? pattern[step % Math.max(1, pattern.length)];
    if (item.detectedChord !== item.expectedChord) mismatches.push({ step, label: `Step ${step + 1}${token ? ` (${token})` : ""}: expected ${item.expectedChord}, closest template ${item.detectedChord}.` });
    const previous = ordered[index - 1]; if (previous && previous.expectedChord !== item.expectedChord) transitions.push({ step, label: `Step ${step + 1}${token ? ` (${token})` : ""}: listen for ${previous.expectedChord} → ${item.expectedChord}.` });
  });
  return { transitions, mismatches };
}
type Take = { id: string; createdAt: string; reviewAccepted?: boolean; analysis: RecordingAnalysis };
type FullAcceptedRightHandAnalysis = RecordingAnalysis & { practiceContext: { bpm: number; pattern: string[]; chordProgression: string[]; tuning: string; profileId: string; subdivisionsPerBeat: number; technique: "strumming" | "plectrum" | "fingerpicking"; targetSound: "acoustic-strum" | "muted-funk" | "fingerstyle" | "clean-electric"; meter?: string } };
function comparisonContext(analysis: RecordingAnalysis) {
  const context = analysis.practiceContext;
  if (!context || !context.profileId || !context.tuning || !Number.isFinite(context.subdivisionsPerBeat) || !context.technique || !context.targetSound || !analysis.analysisOptions?.instrumentProfile || !analysis.analysisOptions.pitchScoringMode) return null;
  return JSON.stringify({ practiceContext: { ...context, meter: context.meter ?? "4/4" }, instrumentProfile: analysis.analysisOptions.instrumentProfile, scoringMode: analysis.analysisOptions.pitchScoringMode });
}
export function fullAcceptedRightHandTake(analysis: RecordingAnalysis | null): analysis is FullAcceptedRightHandAnalysis {
  if (!analysis?.recordingId || analysis.reviewAccepted !== true || analysis.scoreReliability !== "reliable" || analysis.signalDiagnostics?.materiallyClipped || !analysis.practiceContext?.pattern.length || analysis.analysisOptions?.scoringWindow) return false;
  const window = analysis.scoringWindow;
  if (window && (window.originalRecordingId || window.startMs !== 0 || window.endMs < window.sourceDurationMs - 1)) return false;
  return analysis.practiceContext.pattern.every((token, index) => token === "·" || token === "-" || analysis.beatTimings.some((beat) => beat.step === index));
}
export function previousComparableTake(current: RecordingAnalysis | null, history: readonly Take[]): Take | null {
  if (!fullAcceptedRightHandTake(current)) return null;
  const saved = history.find((take) => take.id === current.recordingId);
  if (!saved || !Number.isFinite(Date.parse(saved.createdAt))) return null;
  const currentContext = comparisonContext(current);
  if (!currentContext) return null;
  return [...history].filter((take) => take.id !== current.recordingId && take.reviewAccepted === true && fullAcceptedRightHandTake(take.analysis) && Date.parse(take.createdAt) < Date.parse(saved.createdAt) && comparisonContext(take.analysis) === currentContext).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

export type RightHandComparisonRow = { step: number; expectedMs: number | null; observedA: number | null; observedB: number | null; offsetBMinusA: number | null };
export type RightHandTakePair = { a: Take; b: Take };

/** A comparison is meaningful only for two complete, accepted, reliable takes with identical scoring context. */
export function compatibleRightHandTakePair(a: Take | null, b: Take | null): boolean {
  if (!a || !b || a.id === b.id || a.reviewAccepted !== true || b.reviewAccepted !== true || !fullAcceptedRightHandTake(a.analysis) || !fullAcceptedRightHandTake(b.analysis)) return false;
  const left = comparisonContext(a.analysis); const right = comparisonContext(b.analysis);
  return left !== null && right !== null && left === right;
}

export function comparableRightHandTakePairs(history: readonly Take[]): RightHandTakePair[] {
  const ordered = [...history].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const pairs: RightHandTakePair[] = [];
  for (let index = 0; index < ordered.length; index += 1) for (let other = index + 1; other < ordered.length; other += 1) if (compatibleRightHandTakePair(ordered[index], ordered[other])) pairs.push({ a: ordered[index], b: ordered[other] });
  return pairs;
}

export function alignRightHandTakeRows(a: RecordingAnalysis, b: RecordingAnalysis): RightHandComparisonRow[] {
  const byStep = new Map<number, { expectedMs: number | null; observedA: number | null; observedB: number | null }>();
  a.beatTimings.forEach((beat) => byStep.set(beat.step, { expectedMs: beat.expectedMs, observedA: beat.observedMs, observedB: null }));
  b.beatTimings.forEach((beat) => {
    const current = byStep.get(beat.step) ?? { expectedMs: beat.expectedMs, observedA: null, observedB: null };
    byStep.set(beat.step, { ...current, expectedMs: current.expectedMs ?? beat.expectedMs, observedB: beat.observedMs });
  });
  return [...byStep.entries()].sort(([left], [right]) => left - right).map(([step, row]) => ({ ...row, step, offsetBMinusA: row.observedA !== null && row.observedB !== null ? row.observedB - row.observedA : null }));
}

export function rightHandTakeMetricDeltas(a: RecordingAnalysis, b: RecordingAnalysis) {
  return {
    timing: Number.isFinite(a.timingScore) && Number.isFinite(b.timingScore) ? b.timingScore - a.timingScore : null,
    chord: a.chordAccuracyScore !== null && b.chordAccuracyScore !== null ? b.chordAccuracyScore - a.chordAccuracyScore : null,
    dynamics: a.dynamics?.consistency !== null && a.dynamics?.consistency !== undefined && b.dynamics?.consistency !== null && b.dynamics?.consistency !== undefined ? b.dynamics.consistency - a.dynamics.consistency : null,
    accent: a.dynamics?.deliberateAccentScore !== null && a.dynamics?.deliberateAccentScore !== undefined && b.dynamics?.deliberateAccentScore !== null && b.dynamics?.deliberateAccentScore !== undefined ? b.dynamics.deliberateAccentScore - a.dynamics.deliberateAccentScore : null
  };
}

export type RightHandNextAction = { kind: "timing" | "chord" | "repeat"; start: number; end: number; label: string; evidence: string };

/** Timing hotspots win; chord clues are only a fallback for accepted full takes. */
export function nextRightHandAction(analysis: RecordingAnalysis | null, patternLength: number, bpm: number, title: string): RightHandNextAction {
  const length = Math.max(1, patternLength);
  const accepted = fullAcceptedRightHandTake(analysis);
  if (!accepted) return { kind: "repeat", start: 0, end: length - 1, label: `Repeat ${title} once at ${bpm} BPM and record the full pattern.`, evidence: "No accepted full-pattern evidence is available; do not choose a chord action from this take." };
  const hotspot = analysis.beatTimings.filter((beat) => beat.status !== "on-time").sort((left, right) => (right.status === "missed" ? 1 : 0) - (left.status === "missed" ? 1 : 0) || Math.abs(right.offsetMs ?? Number.POSITIVE_INFINITY) - Math.abs(left.offsetMs ?? Number.POSITIVE_INFINITY))[0];
  if (hotspot) {
    const step = hotspot.step % length;
    return { kind: "timing", start: step, end: Math.min(length - 1, step + 1), label: `Loop step ${step + 1} with a neighbouring step at ${bpm} BPM.`, evidence: `One observed ${hotspot.status} timing miss at step ${step + 1} has priority over chord clues.` };
  }
  const clues = summarizeHarmonicListeningClues(analysis.harmonicEvidence, analysis.practiceContext.pattern);
  const transitionSteps = new Set(clues.transitions.map((transition) => transition.step));
  const clue = clues.mismatches.find((mismatch) => transitionSteps.has(mismatch.step)) ?? clues.mismatches[0];
  if (clue) {
    const step = Math.max(0, Math.min(length - 1, clue.step));
    return { kind: "chord", start: Math.max(0, step - 1), end: Math.min(length - 1, step + 1), label: `Listen around step ${step + 1} at ${bpm} BPM.`, evidence: `${clue.label} This is a heuristic listening clue, not a finger or pitch diagnosis.` };
  }
  return { kind: "repeat", start: 0, end: length - 1, label: `Repeat ${title} once at ${bpm} BPM and record the full pattern.`, evidence: `Evidence: ${analysis.timingScore}% accepted timing, without a timing miss or retained chord mismatch.` };
}
