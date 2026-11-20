import { INSTRUMENT_TUNINGS, type SupportedInstrument } from "./chordChartDeepTools.ts";
import type { ChordCatalogPackEntry } from "./chordLibraryNewTools.ts";

export type MidiProgressionPattern = "down-strum" | "up-strum" | "arpeggio" | "eighth-strums";
const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const BASE_TICKS = 480;

function midiNotes(entry: ChordCatalogPackEntry) {
  const instrument = (entry.instrument ?? (entry.frets.length === 6 ? "guitar" : "")) as SupportedInstrument;
  const preset = INSTRUMENT_TUNINGS[instrument];
  if (!preset || entry.frets.length !== preset.notes.length || entry.tuning.length !== preset.notes.length) return [];
  return entry.frets.flatMap((fret, index) => {
    if (fret < 0 || !Number.isInteger(fret)) return [];
    const target = NOTE_PITCH[entry.tuning[index]], base = NOTE_PITCH[preset.notes[index]];
    if (target === undefined || base === undefined) return [];
    let delta = (target - base + 12) % 12;
    if (delta > 6) delta -= 12;
    return [Math.max(24, Math.min(108, preset.midi[index] + delta + fret + entry.capo))];
  });
}

function variableLength(value: number) {
  let buffer = Math.max(0, Math.floor(value)) & 0x7f;
  const bytes = [];
  while ((value = Math.floor(value / 128)) > 0) { buffer <<= 8; buffer |= (value & 0x7f) | 0x80; }
  for (;;) { bytes.push(buffer & 0xff); if (buffer & 0x80) buffer >>= 8; else break; }
  return bytes;
}
const intBytes = (value: number, length: number) => Array.from({ length }, (_, index) => (value >> ((length - index - 1) * 8)) & 0xff);
const textBytes = (value: string) => Array.from(new TextEncoder().encode(value));

export function chordProgressionToMidi(entries: readonly ChordCatalogPackEntry[], options: { bpm?: number; pattern?: MidiProgressionPattern; beatsPerChord?: number; title?: string } = {}) {
  const charts = entries.slice(0, 100).flatMap((entry) => {
    const notes = midiNotes(entry);
    return notes.length ? [{ entry, notes }] : [];
  });
  if (!charts.length) throw new Error("No playable chart entries with a supported instrument tuning were provided.");
  const bpm = Math.max(30, Math.min(240, Math.round(options.bpm ?? 90)));
  const beats = Math.max(1, Math.min(16, Math.round(options.beatsPerChord ?? 4)));
  const barTicks = beats * BASE_TICKS;
  const pattern = options.pattern ?? "down-strum";
  const events: Array<{ tick: number; bytes: number[]; order: number }> = [];
  const add = (tick: number, bytes: number[], order: number) => events.push({ tick, bytes, order });
  const title = textBytes((options.title ?? "Chord Hero progression").slice(0, 100));
  add(0, [0xff, 0x03, ...variableLength(title.length), ...title], -3);
  const microseconds = Math.round(60_000_000 / bpm);
  add(0, [0xff, 0x51, 0x03, ...intBytes(microseconds, 3)], -2);
  add(0, [0xff, 0x58, 0x04, beats, 2, 24, 8], -1);

  charts.forEach(({ notes }, chordIndex) => {
    const start = chordIndex * barTicks;
    const ordered = pattern === "up-strum" || pattern === "arpeggio" ? [...notes].reverse() : notes;
    const strokes = pattern === "eighth-strums" ? Array.from({ length: beats * 2 }, (_, index) => ({ tick: start + index * BASE_TICKS / 2, reverse: index % 2 === 1 })) : [{ tick: start, reverse: false }];
    strokes.forEach((stroke) => {
      const strokeNotes = stroke.reverse ? [...ordered].reverse() : ordered;
      strokeNotes.forEach((note, noteIndex) => {
        const strumStep = pattern === "arpeggio" ? Math.max(1, Math.floor(barTicks / Math.max(1, strokeNotes.length))) : 14;
        const onTick = stroke.tick + noteIndex * strumStep;
        const offTick = Math.min(start + barTicks - 1, pattern === "arpeggio" ? start + barTicks - 18 : pattern === "eighth-strums" ? onTick + Math.floor(BASE_TICKS / 3) : start + barTicks - 24 + noteIndex * 14);
        add(onTick, [0x90, note, 92], 1);
        add(Math.max(onTick + 1, offTick), [0x80, note, 0], 0);
      });
    });
  });
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const track = [];
  let lastTick = 0;
  events.forEach((event) => { track.push(...variableLength(event.tick - lastTick), ...event.bytes); lastTick = event.tick; });
  track.push(...variableLength(0), 0xff, 0x2f, 0x00);
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, ...intBytes(6, 4), ...intBytes(0, 2), ...intBytes(1, 2), ...intBytes(BASE_TICKS, 2), 0x4d, 0x54, 0x72, 0x6b, ...intBytes(track.length, 4), ...track]);
}
