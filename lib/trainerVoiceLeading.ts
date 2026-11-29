import type { Chord } from "../components/ChordDiagram.tsx";

const NOTE_PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function noteMidi(note: string) {
  const match = /^([A-G])([#b♯♭]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;
  const accidental = match[2] === "#" || match[2] === "♯" ? 1 : match[2] === "b" || match[2] === "♭" ? -1 : 0;
  return (Number(match[3]) + 1) * 12 + NOTE_PITCH[match[1]] + accidental;
}

export type TrainerVoiceLeading = {
  fromMidi: number[];
  toMidi: number[];
  sharedMidi: number[];
  movingFromMidi: number[];
  movingToMidi: number[];
};

/** Match shared pitches once (including octave); unsupported tuning labels return null. */
export function analyzeTrainerVoiceLeading(from: Chord, to: Chord, tuningNotes: readonly string[], capo = 0): TrainerVoiceLeading | null {
  if (tuningNotes.length !== 6 || from.frets.length !== 6 || to.frets.length !== 6) return null;
  const open = tuningNotes.map(noteMidi);
  if (open.some((value) => value === null)) return null;
  const pitches = (chord: Chord) => chord.frets.flatMap((fret, index) => Number.isInteger(fret) && fret >= 0 ? [open[index]! + fret + Math.max(0, Math.min(12, Math.round(capo)))] : []);
  const fromMidi = pitches(from).sort((a, b) => a - b);
  const toMidi = pitches(to).sort((a, b) => a - b);
  const remaining = new Map<number, number>();
  toMidi.forEach((pitch) => remaining.set(pitch, (remaining.get(pitch) ?? 0) + 1));
  const sharedMidi: number[] = [];
  const movingFromMidi: number[] = [];
  fromMidi.forEach((pitch) => {
    const count = remaining.get(pitch) ?? 0;
    if (count > 0) { sharedMidi.push(pitch); remaining.set(pitch, count - 1); }
    else movingFromMidi.push(pitch);
  });
  const fromCounts = new Map<number, number>();
  sharedMidi.forEach((pitch) => fromCounts.set(pitch, (fromCounts.get(pitch) ?? 0) + 1));
  const movingToMidi: number[] = [];
  toMidi.forEach((pitch) => {
    const count = fromCounts.get(pitch) ?? 0;
    if (count > 0) fromCounts.set(pitch, count - 1);
    else movingToMidi.push(pitch);
  });
  return { fromMidi, toMidi, sharedMidi, movingFromMidi, movingToMidi };
}

export function trainerMidiNoteName(midi: number, flats = false) {
  const notes = flats ? ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] : ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const safe = Math.max(0, Math.min(127, Math.round(midi)));
  return `${notes[safe % 12]}${Math.floor(safe / 12) - 1}`;
}
