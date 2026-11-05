import type { HarmonicEvidence } from "./songRecordingAnalysis";

const ROOT_PITCH_CLASS: Record<string, number> = {
  C: 0, "C#": 1, DB: 1, D: 2, "D#": 3, EB: 3, E: 4, F: 5,
  "F#": 6, GB: 6, G: 7, "G#": 8, AB: 8, A: 9, "A#": 10, BB: 10, B: 11
};

function chordIdentity(value: string) {
  const match = value.trim().match(/^([A-G](?:#|b)?)(.*)$/i);
  if (!match) return null;
  const root = ROOT_PITCH_CLASS[match[1].toUpperCase()];
  if (root === undefined) return null;
  const suffix = match[2].toLowerCase();
  const quality = suffix === "" || suffix === "maj" ? "major"
    : suffix === "m" || suffix === "min" ? "minor"
      : suffix;
  return { root, quality };
}

export function rightHandChordLabelsMatch(expected: string, detected: string) {
  const target = chordIdentity(expected);
  const heard = chordIdentity(detected);
  return Boolean(target && heard && target.root === heard.root && target.quality === heard.quality);
}

export type RightHandChordEvidenceSummary = {
  retainedCount: number;
  excludedCount: number;
  labelComparisonCount: number;
  matchingLabelCount: number;
  possibleMismatchCount: number;
  averageFit: number | null;
};

/**
 * Summarize retained chord-template observations without treating template fit as
 * a calibrated probability or claiming that a polyphonic chord was transcribed.
 */
export function summarizeRightHandChordEvidence(evidence: readonly HarmonicEvidence[], excludedCount = 0): RightHandChordEvidenceSummary {
  const compared = evidence.filter((item) => chordIdentity(item.expectedChord) && chordIdentity(item.detectedChord));
  const matchingLabelCount = compared.filter((item) => rightHandChordLabelsMatch(item.expectedChord, item.detectedChord)).length;
  const fitValues = evidence.map((item) => item.confidence).filter((value) => Number.isFinite(value) && value >= 0 && value <= 100);
  return {
    retainedCount: evidence.length,
    excludedCount: Number.isInteger(excludedCount) && excludedCount > 0 ? excludedCount : 0,
    labelComparisonCount: compared.length,
    matchingLabelCount,
    possibleMismatchCount: compared.length - matchingLabelCount,
    averageFit: fitValues.length ? Math.round(fitValues.reduce((sum, value) => sum + value, 0) / fitValues.length) : null
  };
}
