import { trainerTuningNotes, type TrainerTuningId } from "./trainerTuning.ts";

export const TRAINER_NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"] as const;

const NATURAL_NOTE_PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const INTERVALS = [
  { semitones: 1, name: "Minor second" },
  { semitones: 2, name: "Major second" },
  { semitones: 3, name: "Minor third" },
  { semitones: 4, name: "Major third" },
  { semitones: 5, name: "Perfect fourth" },
  { semitones: 6, name: "Tritone" },
  { semitones: 7, name: "Perfect fifth" },
  { semitones: 8, name: "Minor sixth" },
  { semitones: 9, name: "Major sixth" },
  { semitones: 10, name: "Minor seventh" },
  { semitones: 11, name: "Major seventh" },
  { semitones: 12, name: "Octave" },
] as const;

export type TrainerInterval = (typeof INTERVALS)[number];

export function trainerNoteMidi(note: string) {
  const match = /^([A-Ga-g])([#b♯♭]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;
  const accidental = match[2].replace("♯", "#").replace("♭", "b");
  const letter = match[1].toUpperCase();
  const pitch = NATURAL_NOTE_PITCH[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
  const octave = Number(match[3]);
  if (!(letter in NATURAL_NOTE_PITCH) || !Number.isInteger(octave) || octave < -1 || octave > 9) return null;
  const midi = (octave + 1) * 12 + pitch;
  return midi < 0 || midi > 131 ? null : midi;
}

/** Returns the sounding note at a fret relative to the capo. */
export function trainerFretboardNote(tuningId: TrainerTuningId, customTuning: string, stringIndex: number, relativeFret: number, capo = 0) {
  if (!Number.isInteger(stringIndex) || stringIndex < 0 || stringIndex > 5 || !Number.isInteger(relativeFret) || relativeFret < 0 || relativeFret > 24 || !Number.isInteger(capo) || capo < 0 || capo > 12 || relativeFret + capo > 24) return null;
  const openMidi = trainerNoteMidi(trainerTuningNotes(tuningId, customTuning)[stringIndex]);
  if (openMidi === null || openMidi + relativeFret + capo > 131) return null;
  return TRAINER_NOTE_NAMES[(openMidi + relativeFret + capo) % 12];
}

export function trainerFretboardMidi(tuningId: TrainerTuningId, customTuning: string, stringIndex: number, relativeFret: number, capo = 0) {
  if (!Number.isInteger(stringIndex) || stringIndex < 0 || stringIndex > 5 || !Number.isInteger(relativeFret) || relativeFret < 0 || relativeFret > 24 || !Number.isInteger(capo) || capo < 0 || capo > 12 || relativeFret + capo > 24) return null;
  const openMidi = trainerNoteMidi(trainerTuningNotes(tuningId, customTuning)[stringIndex]);
  const midi = openMidi === null ? null : openMidi + relativeFret + capo;
  return midi !== null && midi <= 131 ? midi : null;
}

export function trainerNoteFrequency(midi: number) {
  return Number.isFinite(midi) && midi >= 0 && midi <= 131 ? 440 * 2 ** ((midi - 69) / 12) : null;
}

export function trainerInterval(semitones: number): TrainerInterval | null {
  return INTERVALS.find((interval) => interval.semitones === semitones) ?? null;
}

export function trainerIntervalChoices(answer: TrainerInterval, random: () => number = Math.random) {
  const choices = [...INTERVALS].filter((interval) => interval.semitones !== answer.semitones);
  for (let index = choices.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [choices[index], choices[swap]] = [choices[swap], choices[index]];
  }
  const result = [answer, ...choices.slice(0, 3)];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}
