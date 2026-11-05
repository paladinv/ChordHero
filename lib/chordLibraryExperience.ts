import type { Chord } from "../components/ChordDiagram";
import type { ChordLibraryItem } from "./chords";
import { soundingMidi, type ChordLabTuning } from "./chordLab";
import { chordQuality } from "./chordQualities";
import type { PracticeStat } from "./studentProfile";
import type { TransitionEvent } from "./chordLibraryWorkflow";

export type FeasibilitySeverity = "conflict" | "caution" | "review";
export type FingeringFeasibilityIssue = { severity: FeasibilitySeverity; message: string };
export type FingeringFeasibility = {
  status: "conflict" | "caution" | "review" | "clear";
  issues: FingeringFeasibilityIssue[];
  metadataComplete: boolean;
};

/**
 * Detects chart-data conflicts and broad reach warnings only. It deliberately
 * does not claim that a shape is anatomically playable for a specific person.
 */
export function analyzeFingeringFeasibility(chord: Chord): FingeringFeasibility {
  const issues: FingeringFeasibilityIssue[] = [];
  if (!Array.isArray(chord.frets) || chord.frets.length !== 6) {
    return { status: "review", metadataComplete: false, issues: [{ severity: "review", message: "Chart does not contain six valid string positions; fingering needs review." }] };
  }
  const frets = chord.frets.map(fret => Number.isInteger(fret) && fret >= -1 && fret <= 24 ? fret : -1);
  if (chord.frets.some((fret, index) => fret !== frets[index])) issues.push({ severity: "review", message: "One or more fret values are invalid or outside the supported range." });

  const rawFingers = Array.isArray(chord.fingers) ? chord.fingers : [];
  const metadataComplete = rawFingers.length === 6 && frets.every((fret, string) => fret > 0
    ? [1, 2, 3, 4].includes(rawFingers[string] as number)
    : rawFingers[string] === null || rawFingers[string] === undefined);
  if (!rawFingers.length) issues.push({ severity: "review", message: "Finger numbers are missing; only the shape and reach can be reviewed." });
  else if (!metadataComplete) issues.push({ severity: "review", message: "Finger metadata is incomplete or invalid on one or more fretted strings." });
  rawFingers.slice(0, 6).forEach((finger, string) => {
    if (finger !== null && finger !== undefined && ![1, 2, 3, 4].includes(finger as number)) issues.push({ severity: "review", message: `String ${6 - string} uses an unsupported finger number.` });
    if (frets[string] <= 0 && finger !== null && finger !== undefined) issues.push({ severity: "review", message: `String ${6 - string} assigns a finger to an open or muted string.` });
  });

  const assignments = new Map<number, Array<{ string: number; fret: number }>>();
  frets.forEach((fret, string) => {
    const finger = rawFingers[string];
    if (fret <= 0 || ![1, 2, 3, 4].includes(finger as number)) return;
    const rows = assignments.get(finger as number) ?? [];
    rows.push({ string, fret });
    assignments.set(finger as number, rows);
  });
  assignments.forEach((rows, finger) => {
    const assignedFrets = [...new Set(rows.map(row => row.fret))];
    if (assignedFrets.length > 1) issues.push({ severity: "conflict", message: `Finger ${finger} is assigned to different frets (${assignedFrets.join(" and ")}), which is a definite chart conflict.` });
    else if (rows.length > 1) {
      const strings = rows.map(row => row.string).sort((a, b) => a - b);
      const declaredBarre = chord.barre?.fret === assignedFrets[0] && chord.barre.from <= strings[0] && chord.barre.to >= strings[strings.length - 1];
      if (!declaredBarre) issues.push({ severity: "caution", message: `Finger ${finger} covers ${rows.length} strings at fret ${assignedFrets[0]}; this may be an intentional mini-barre, but the chart does not declare it.` });
    }
  });

  if (chord.barre) {
    const { fret, from, to } = chord.barre;
    if (!Number.isInteger(fret) || fret < 1 || fret > 24 || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > 5 || from >= to) {
      issues.push({ severity: "conflict", message: "The declared barre has invalid fret or string bounds." });
    } else {
      const width = to - from + 1;
      if (width >= 5) issues.push({ severity: "caution", message: `Wide ${width}-string barre: check comfort and clarity string by string.` });
      const incompatible = frets.slice(from, to + 1).some(position => position >= 0 && position < fret);
      if (incompatible) issues.push({ severity: "conflict", message: "A sounding string inside the declared barre is fretted below the barre fret." });
    }
  }

  const positive = frets.filter(fret => fret > 0);
  const span = positive.length ? Math.max(...positive) - Math.min(...positive) : 0;
  if (span >= 5) issues.push({ severity: "caution", message: `${span}-fret span: treat this as a broad reach warning, not a biomechanics verdict.` });
  else if (span === 4) issues.push({ severity: "caution", message: "Four-fret span: review hand comfort before increasing tempo." });
  if (positive.length > 4 && !chord.barre) issues.push({ severity: "review", message: "More than four fretted contacts are shown without declared barre metadata." });

  const status = issues.some(issue => issue.severity === "conflict") ? "conflict"
    : issues.some(issue => issue.severity === "caution") ? "caution"
      : issues.some(issue => issue.severity === "review") ? "review" : "clear";
  return { status, issues: issues.slice(0, 8), metadataComplete };
}

export type NearEquivalentVoicing = {
  entry: ChordLibraryItem;
  sharedPitchClasses: number;
  differences: string[];
};

/** Returns a small set of related, but not identical, visible voicings. */
export function findNearEquivalentVoicings(selected: ChordLibraryItem, entries: readonly ChordLibraryItem[], tuning: ChordLabTuning, capo = 0, limit = 6): NearEquivalentVoicing[] {
  if (selected.chord.frets.length !== 6 || tuning.semitoneOffsets.length !== 6) return [];
  const selectedMidi = soundingMidi(selected.chord, tuning, capo).sort((a, b) => a - b);
  const selectedKey = selectedMidi.join(",");
  const selectedPitches = new Set(selectedMidi.map(note => note % 12));
  const selectedBass = selectedMidi[0];
  const selectedTop = selectedMidi[selectedMidi.length - 1];
  const selectedFrets = selected.chord.frets.filter(fret => fret > 0);
  const selectedRange = selectedFrets.length ? [Math.min(...selectedFrets), Math.max(...selectedFrets)] : [0, 0];
  const boundedLimit = Math.max(1, Math.min(12, Math.floor(limit)));

  return entries.slice(0, 160).flatMap(entry => {
    if (entry.id === selected.id || entry.root !== selected.root || entry.quality !== selected.quality || entry.chord.frets.length !== 6) return [];
    const midi = soundingMidi(entry.chord, tuning, capo).sort((a, b) => a - b);
    if (!midi.length || midi.join(",") === selectedKey) return [];
    const pitches = new Set(midi.map(note => note % 12));
    const sharedPitchClasses = [...selectedPitches].filter(note => pitches.has(note)).length;
    if (sharedPitchClasses < Math.max(2, Math.min(selectedPitches.size, pitches.size) - 1)) return [];
    const frets = entry.chord.frets.filter(fret => fret > 0);
    const range = frets.length ? [Math.min(...frets), Math.max(...frets)] : [0, 0];
    const differences: string[] = [];
    if (midi[0] !== selectedBass) differences.push(`bass ${midi[0] > selectedBass ? "higher" : "lower"} by ${Math.abs(midi[0] - selectedBass)} semitone${Math.abs(midi[0] - selectedBass) === 1 ? "" : "s"}`);
    if (midi[midi.length - 1] !== selectedTop) differences.push(`top note ${midi[midi.length - 1] > selectedTop ? "higher" : "lower"} by ${Math.abs(midi[midi.length - 1] - selectedTop)} semitone${Math.abs(midi[midi.length - 1] - selectedTop) === 1 ? "" : "s"}`);
    if (range[0] !== selectedRange[0] || range[1] !== selectedRange[1]) differences.push(`fret range ${range[0]}-${range[1]} instead of ${selectedRange[0]}-${selectedRange[1]}`);
    const selectedSounding = selected.chord.frets.filter(fret => fret >= 0).length;
    const sounding = entry.chord.frets.filter(fret => fret >= 0).length;
    if (sounding !== selectedSounding) differences.push(`${sounding} sounding strings instead of ${selectedSounding}`);
    if (entry.inversion !== selected.inversion) differences.push(entry.inversion === "inverted" ? "different bass inversion" : "root-position bass");
    return [{ entry, sharedPitchClasses, differences: differences.slice(0, 4) }];
  }).sort((left, right) => right.sharedPitchClasses - left.sharedPitchClasses || left.differences.length - right.differences.length || left.entry.id.localeCompare(right.entry.id)).slice(0, boundedLimit);
}

export type EarEvidenceStat = {
  chordAttempts: number; chordCorrect: number;
  functionAttempts: number; functionCorrect: number;
  inversionAttempts: number; inversionCorrect: number;
};
export type EarEvidence = Record<string, EarEvidenceStat>;

const ROOT_PITCH_CLASS: Record<string, number> = { C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11 };
const BASS_TONE_NAMES: Record<number, string> = { 0:"root",1:"b9",2:"9",3:"b3",4:"3",5:"11",6:"#11",7:"5",8:"b13",9:"13",10:"b7",11:"7" };

const ordinal = (index: number) => {
  const value = index;
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? "th" : value % 10 === 1 ? "st" : value % 10 === 2 ? "nd" : value % 10 === 3 ? "rd" : "th";
  return `${value}${suffix}`;
};

export function inversionLabelForBass(entry: Pick<ChordLibraryItem, "root" | "quality">, bassPitchClass: number, capo = 0) {
  const root = ROOT_PITCH_CLASS[entry.root];
  const quality = chordQuality(entry.quality);
  if (root === undefined || !quality || !Number.isInteger(bassPitchClass) || !Number.isInteger(capo)) return "Unknown bass position";
  const interval = ((bassPitchClass - root - capo + 24) % 12);
  const index = quality.intervals.findIndex((tone) => tone % 12 === interval);
  if (index < 0) return "Non-chord slash bass";
  if (index === 0) return "Root position";
  return `${ordinal(index)} inversion (${BASS_TONE_NAMES[interval] ?? `+${interval}`} in bass)`;
}

export function chordInversionLabel(entry: Pick<ChordLibraryItem, "root" | "quality" | "chord">, tuning: ChordLabTuning, capo = 0) {
  const midi = soundingMidi(entry.chord, tuning, capo);
  return midi.length ? inversionLabelForBass(entry, Math.min(...midi) % 12, capo) : "No sounding bass";
}

export function chordInversionOptions(qualityId: string) {
  const quality = chordQuality(qualityId);
  if (!quality) return [];
  return [...new Set(quality.intervals.map((interval) => interval % 12))].map((interval, index) =>
    index === 0 ? "Root position" : `${ordinal(index)} inversion (${BASS_TONE_NAMES[interval] ?? `+${interval}`} in bass)`
  );
}

const boundedCount = (value: unknown, maximum = 100_000) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(maximum, Math.floor(value))) : 0;

export function normalizeEarEvidence(value: unknown): EarEvidence {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value as Record<string, unknown>).slice(0, 1000).reduce<EarEvidence>((result, [id, raw]) => {
    if (!id || id.length > 180 || !raw || typeof raw !== "object" || Array.isArray(raw)) return result;
    const source = raw as Partial<EarEvidenceStat>;
    const chordAttempts = boundedCount(source.chordAttempts), functionAttempts = boundedCount(source.functionAttempts), inversionAttempts = boundedCount(source.inversionAttempts);
    result[id] = {
      chordAttempts,
      chordCorrect: Math.min(chordAttempts, boundedCount(source.chordCorrect)),
      functionAttempts,
      functionCorrect: Math.min(functionAttempts, boundedCount(source.functionCorrect)),
      inversionAttempts,
      inversionCorrect: Math.min(inversionAttempts, boundedCount(source.inversionCorrect))
    };
    return result;
  }, {});
}

export function recordEarEvidence(value: unknown, chordId: string, prompt: "chord" | "function" | "inversion", correct: boolean): EarEvidence {
  const current = normalizeEarEvidence(value);
  if (!chordId || chordId.length > 180) return current;
  const row = current[chordId] ?? { chordAttempts: 0, chordCorrect: 0, functionAttempts: 0, functionCorrect: 0, inversionAttempts: 0, inversionCorrect: 0 };
  current[chordId] = prompt === "chord"
    ? { ...row, chordAttempts: Math.min(100_000, row.chordAttempts + 1), chordCorrect: Math.min(100_000, row.chordCorrect + (correct ? 1 : 0)) }
    : prompt === "function"
      ? { ...row, functionAttempts: Math.min(100_000, row.functionAttempts + 1), functionCorrect: Math.min(100_000, row.functionCorrect + (correct ? 1 : 0)) }
      : { ...row, inversionAttempts: Math.min(100_000, row.inversionAttempts + 1), inversionCorrect: Math.min(100_000, row.inversionCorrect + (correct ? 1 : 0)) };
  return current;
}

export function skillEvidenceForChord(chordId: string, practice: PracticeStat | undefined, ear: EarEvidenceStat | undefined, transitions: readonly TransitionEvent[]) {
  const reps = boundedCount(practice?.reps);
  const trackedAttempts = Math.min(reps, boundedCount(practice?.trackedAttempts));
  const cleanReps = Math.min(trackedAttempts, boundedCount(practice?.cleanReps));
  const relevantTransitions = transitions.slice(-500).filter(event => event.fromId === chordId || event.toId === chordId);
  return {
    practice: { cleanReps, trackedAttempts, legacyReps: Math.max(0, reps - trackedAttempts) },
    ear: normalizeEarEvidence({ [chordId]: ear })[chordId] ?? { chordAttempts: 0, chordCorrect: 0, functionAttempts: 0, functionCorrect: 0, inversionAttempts: 0, inversionCorrect: 0 },
    transitions: {
      clean: relevantTransitions.filter(event => event.outcome === "clean").length,
      missed: relevantTransitions.filter(event => event.outcome === "missed").length
    }
  };
}
