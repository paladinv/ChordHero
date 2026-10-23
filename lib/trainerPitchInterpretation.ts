import type { ChordLibraryItem } from "./chords";
import { actualChordName, completenessAudit, soundingSummary, type ChordLabTuning } from "./chordLab";
import { chordQuality } from "./chordQualities";
import type { TrainerTuningChoice } from "./trainerEnhancements";

const NOTE_PC: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const CANONICAL_PITCHES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

export function interpretCatalogShape(entry: ChordLibraryItem, tuning: TrainerTuningChoice, capo = 0) {
  const sixString = entry.chord.frets.length === 6 && tuning.semitoneOffsets.length === 6;
  if (!sixString) return { diagramName: entry.chord.name, soundingName: "Unverified sounding result", pitches: [], supported: false, verified: false, reason: "This profile is not a verified six-string voicing." };
  const lab: ChordLabTuning = { label: tuning.label, strings: tuning.notes, semitoneOffsets: tuning.semitoneOffsets };
  const summary = soundingSummary(entry, lab, capo), audit = completenessAudit(entry, lab, capo), soundingName = actualChordName(entry, lab, capo), quality = chordQuality(entry.quality);
  const expectedName = `${CANONICAL_PITCHES[(NOTE_PC[entry.root] + capo + 12) % 12]}${quality?.suffix ?? ""}`;
  const unambiguous = soundingName === expectedName || soundingName.startsWith(`${expectedName}/`);
  const verified = tuning.verified && summary.supported && audit.supported && audit.missing.length === 0 && unambiguous;
  return { diagramName: entry.chord.name, soundingName, pitches: summary.pitches, supported: summary.supported, verified, reason: verified ? "Calculated from catalog frets, selected tuning, and capo; no audio was detected." : "Calculated pitch set is incomplete, mismatched, or ambiguous; confirm manually." };
}
