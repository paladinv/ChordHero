const NOTE_INDEX: Record<string, number> = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4,
  "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11,
};

const CHORD_INTERVALS: Record<string, readonly number[]> = {
  "": [0, 4, 7], maj: [0, 4, 7], major: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], minor: [0, 3, 7],
  "7": [0, 4, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
  "5": [0, 7], add9: [0, 2, 4, 7], m7b5: [0, 3, 6, 10], "6": [0, 4, 7, 9], m6: [0, 3, 7, 9],
};

/** Semitone delta between key roots; key mode is intentionally left to the caller. */
export function keyRootShift(from: string, to: string): number | null {
  const rootOf = (key: string) => key.trim().match(/^[A-G](?:#|b)?/)?.[0];
  const fromRoot = rootOf(from);
  const toRoot = rootOf(to);
  if (!fromRoot || !toRoot || NOTE_INDEX[fromRoot] === undefined || NOTE_INDEX[toRoot] === undefined) return null;
  const semitones = (NOTE_INDEX[toRoot] - NOTE_INDEX[fromRoot] + 12) % 12;
  return semitones > 6 ? semitones - 12 : semitones;
}

export type MelodyFit = { status: "chord-tone" | "non-chord-tone" | "unknown"; interval?: number; note: string };

/** A lightweight, non-judgmental pitch-class check for a player-entered melody note. */
export function checkMelodyNoteFit(chord: string, note: string): MelodyFit {
  const normalizedNote = note.trim();
  const notePitch = NOTE_INDEX[normalizedNote];
  const match = chord.trim().match(/^([A-G](?:#|b)?)([^/]*)/);
  const rootPitch = match ? NOTE_INDEX[match[1]] : undefined;
  const quality = match?.[2] ?? "";
  const intervals = CHORD_INTERVALS[quality];
  if (notePitch === undefined || rootPitch === undefined || !intervals) return { status: "unknown", note: normalizedNote || "?" };
  const interval = (notePitch - rootPitch + 12) % 12;
  return { status: intervals.includes(interval) ? "chord-tone" : "non-chord-tone", interval, note: normalizedNote };
}

export const PICKING_ACTIONS = ["6", "5", "4", "3", "2", "1", "rest"] as const;
export type PickingAction = (typeof PICKING_ACTIONS)[number];

/** Normalize a short string-by-string picking pattern, always capped to one bar of actions. */
export function normalizePickingPattern(value: unknown): PickingAction[] {
  const source = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\s,|>]+/).filter(Boolean)
      : [];
  return source.slice(0, 16).flatMap((candidate) => {
    const action = String(candidate).trim().toLowerCase();
    if (["6", "5", "4", "3", "2", "1"].includes(action)) return [action as PickingAction];
    if (["-", "x", "rest", "r"].includes(action)) return ["rest"];
    return [];
  });
}

export function selectOccurrencePhrase<T>(events: readonly T[], startIndex: number, endIndex: number, limit = 512): T[] {
  const bounded = events.slice(0, Math.max(0, Math.min(512, Math.floor(limit) || 512)));
  if (!bounded.length) return [];
  const start = Math.max(0, Math.min(bounded.length - 1, Math.floor(Number(startIndex) || 0)));
  const end = Math.max(start, Math.min(bounded.length - 1, Math.floor(Number(endIndex) || 0)));
  return bounded.slice(start, end + 1);
}

export type ChartVoiceCommand = "next" | "previous" | "pause" | "resume" | "repeat-section";

/** Match only a deliberately small set of rehearsal commands; unknown speech is ignored. */
export function parseChartVoiceCommand(transcript: string): ChartVoiceCommand | null {
  const phrase = transcript.toLocaleLowerCase().replace(/[^a-z\s-]/g, " ").trim().replace(/\s+/g, " ");
  if (/^(next|next chord|advance|go forward)$/.test(phrase)) return "next";
  if (/^(previous|previous chord|go back|back)$/.test(phrase)) return "previous";
  if (/^(pause|pause rehearsal|stop rehearsal)$/.test(phrase)) return "pause";
  if (/^(resume|resume rehearsal|start rehearsal)$/.test(phrase)) return "resume";
  if (/^(repeat section|loop section|start section again)$/.test(phrase)) return "repeat-section";
  return null;
}
