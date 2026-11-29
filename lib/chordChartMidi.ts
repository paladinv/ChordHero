import { tempoPulseQuarterBeats, type TempoUnit } from "./chordChartArrangement.ts";

export type MidiChartEvent = {
  chord: string;
  startMs: number;
  endMs: number;
  bpm: number;
  tempoUnit?: TempoUnit;
  meter?: string;
};

export const MAX_MIDI_CHART_EVENTS = 512;
const PPQ = 480;
const NOTE_NAMES: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

const QUALITY_INTERVALS: Record<string, number[]> = {
  major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], diminished7: [0, 3, 6, 9], halfDiminished: [0, 3, 6, 10],
  augmented: [0, 4, 8], dominant7: [0, 4, 7, 10], major7: [0, 4, 7, 11], minor7: [0, 3, 7, 10],
  minorMajor7: [0, 3, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], dominant7sus4: [0, 5, 7, 10], major6: [0, 4, 7, 9], minor6: [0, 3, 7, 9], add9: [0, 2, 4, 7], dominant9: [0, 4, 7, 10, 14],
  minor9: [0, 3, 7, 10, 14], major9: [0, 4, 7, 11, 14], major13: [0, 4, 7, 11, 14, 17, 21], minor13: [0, 3, 7, 10, 14, 17, 21], dominant11: [0, 4, 7, 10, 14, 17], dominant13: [0, 4, 7, 10, 14, 17, 21], dominant7flat13: [0, 4, 7, 10, 20], dominant7sharp5: [0, 4, 8, 10], power5: [0, 7],
};

export function chordSymbolMidiNotes(symbol: string): number[] {
  const match = symbol.trim().match(/^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/i);
  if (!match) return [];
  const rootName = match[1][0].toUpperCase() + match[1].slice(1);
  const root = NOTE_NAMES[rootName];
  if (root === undefined) return [];
  const suffix = match[2].toLowerCase().replace(/[()\s]/g, "");
  let key = "major";
  if (/^(?:mmaj7|minmaj7|m\+maj7)$/.test(suffix)) key = "minorMajor7";
  else if (/^(?:maj13|ma13)$/.test(suffix)) key = "major13";
  else if (/^(?:m13|min13)$/.test(suffix)) key = "minor13";
  else if (/^(?:7b13)$/.test(suffix)) key = "dominant7flat13";
  else if (/^(?:7\+5)$/.test(suffix)) key = "dominant7sharp5";
  else if (/^(?:13)$/.test(suffix)) key = "dominant13";
  else if (/^11$/.test(suffix)) key = "dominant11";
  else if (/^7sus4$/.test(suffix)) key = "dominant7sus4";
  else if (/^(?:maj9|ma9)$/.test(suffix)) key = "major9";
  else if (/^(?:m9|min9)$/.test(suffix)) key = "minor9";
  else if (/^(?:9|7add9)$/.test(suffix)) key = "dominant9";
  else if (/^(?:maj7|ma7|Δ7)$/.test(suffix)) key = "major7";
  else if (/^(?:m7b5|ø7|halfdim7)$/.test(suffix)) key = "halfDiminished";
  else if (/^(?:dim7|°7)$/.test(suffix)) key = "diminished7";
  else if (/^(?:dim|°)$/.test(suffix)) key = "diminished";
  else if (/^(?:aug|\+)$/.test(suffix)) key = "augmented";
  else if (/^(?:m7|min7)$/.test(suffix)) key = "minor7";
  else if (/^(?:7)$/.test(suffix)) key = "dominant7";
  else if (/^(?:m|min)$/.test(suffix)) key = "minor";
  else if (/^sus2$/.test(suffix)) key = "sus2";
  else if (/^(?:sus4|sus)$/.test(suffix)) key = "sus4";
  else if (/^add9$/.test(suffix)) key = "add9";
  else if (/^(?:5|power)$/.test(suffix)) key = "power5";
  else if (/^(?:m6|min6)$/.test(suffix)) key = "minor6";
  else if (/^6$/.test(suffix)) key = "major6";
  else if (suffix && !/^(?:maj|min|m)$/.test(suffix)) return [];
  const intervals = QUALITY_INTERVALS[key];
  const notes = intervals.map((interval) => 48 + root + interval);
  const bassName = match[3] ? match[3][0].toUpperCase() + match[3].slice(1) : "";
  const bassPitch = bassName ? NOTE_NAMES[bassName] : undefined;
  if (bassPitch !== undefined) notes.unshift(36 + bassPitch);
  return [...new Set(notes)].filter((note) => note >= 0 && note <= 127).sort((a, b) => a - b);
}

type MidiEvent = { tick: number; bytes: number[]; order: number };
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function variableLength(value: number) {
  let remaining = Math.max(0, Math.floor(value));
  const bytes = [remaining & 0x7f];
  while ((remaining >>= 7) > 0) bytes.unshift((remaining & 0x7f) | 0x80);
  return bytes;
}

function chunk(name: string, data: number[]) {
  const length = data.length >>> 0;
  return [name.charCodeAt(0), name.charCodeAt(1), name.charCodeAt(2), name.charCodeAt(3), (length >>> 24) & 255, (length >>> 16) & 255, (length >>> 8) & 255, length & 255, ...data];
}

function encodeTrack(events: MidiEvent[]) {
  const ordered = [...events].sort((a, b) => a.tick - b.tick || a.order - b.order);
  const bytes: number[] = [];
  let previousTick = 0;
  for (const event of ordered) {
    const tick = Math.max(previousTick, Math.round(event.tick));
    bytes.push(...variableLength(tick - previousTick), ...event.bytes);
    previousTick = tick;
  }
  bytes.push(0, 0xff, 0x2f, 0);
  return chunk("MTrk", bytes);
}

function normalizedMeter(value: string | undefined) {
  const match = value?.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!match) return { numerator: 4, denominator: 4 };
  return { numerator: clamp(Number(match[1]), 1, 16), denominator: [1, 2, 4, 8, 16].includes(Number(match[2])) ? Number(match[2]) : 4 };
}

export function buildChordChartMidi(input: readonly MidiChartEvent[], title = "Chord chart") {
  const events = input.slice(0, MAX_MIDI_CHART_EVENTS).flatMap((event) => {
    const notes = chordSymbolMidiNotes(event.chord);
    if (!notes.length || !Number.isFinite(event.startMs) || !Number.isFinite(event.endMs) || event.endMs <= event.startMs) return [];
    return [{ ...event, notes, startMs: Math.max(0, event.startMs), endMs: Math.max(0, event.endMs), bpm: clamp(Number(event.bpm) || 80, 30, 300) }];
  }).sort((a, b) => a.startMs - b.startMs).slice(0, MAX_MIDI_CHART_EVENTS);
  if (!events.length) throw new Error("There are no supported timed chord events to export.");

  const tempoSegments = events.reduce<Array<{ atMs: number; microsPerQuarter: number }>>((segments, event) => {
    const unit = tempoPulseQuarterBeats(event.tempoUnit);
    const microsPerQuarter = Math.round(60_000_000 / (event.bpm * unit));
    if (segments.at(-1)?.atMs === event.startMs) segments[segments.length - 1] = { atMs: event.startMs, microsPerQuarter };
    else if (segments.at(-1)?.microsPerQuarter !== microsPerQuarter) segments.push({ atMs: event.startMs, microsPerQuarter });
    return segments;
  }, []);
  if (!tempoSegments.length || tempoSegments[0].atMs > 0) tempoSegments.unshift({ atMs: 0, microsPerQuarter: 500_000 });

  const tickAt = (milliseconds: number) => {
    let ticks = 0;
    let previousMs = 0;
    let micros = 500_000;
    for (const segment of tempoSegments) {
      if (segment.atMs > milliseconds) break;
      ticks += Math.max(0, segment.atMs - previousMs) * 1000 * PPQ / micros;
      previousMs = segment.atMs;
      micros = segment.microsPerQuarter;
    }
    ticks += Math.max(0, milliseconds - previousMs) * 1000 * PPQ / micros;
    return Math.round(ticks);
  };

  const titleBytes = Array.from(new TextEncoder().encode(title.slice(0, 80)));
  const tempoEvents: MidiEvent[] = [{ tick: 0, order: 0, bytes: [0xff, 0x03, ...variableLength(titleBytes.length), ...titleBytes] }];
  for (const segment of tempoSegments) {
    const value = segment.microsPerQuarter;
    tempoEvents.push({ tick: tickAt(segment.atMs), order: 1, bytes: [0xff, 0x51, 0x03, (value >>> 16) & 255, (value >>> 8) & 255, value & 255] });
  }
  let priorMeter = "";
  for (const event of events) {
    const meter = normalizedMeter(event.meter);
    const meterKey = meter.numerator + "/" + meter.denominator;
    if (meterKey === priorMeter) continue;
    priorMeter = meterKey;
    const exponent = Math.round(Math.log2(meter.denominator));
    tempoEvents.push({ tick: tickAt(event.startMs), order: 2, bytes: [0xff, 0x58, 0x04, meter.numerator, exponent, 24, 8] });
  }
  const noteEvents: MidiEvent[] = [{ tick: 0, order: 0, bytes: [0xc0, 24] }];
  for (const event of events) {
    const start = tickAt(event.startMs);
    const end = Math.max(start + 24, tickAt(event.endMs));
    event.notes.forEach((note) => {
      noteEvents.push({ tick: start, order: 1, bytes: [0x90, note, 82] });
      noteEvents.push({ tick: end, order: 0, bytes: [0x80, note, 0] });
    });
  }
  const tracks = [encodeTrack(tempoEvents), encodeTrack(noteEvents)];
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, (PPQ >>> 8) & 255, PPQ & 255];
  return new Uint8Array([...header, ...tracks.flat()]);
}
