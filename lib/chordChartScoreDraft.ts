import type { SongComposition, SongCompositionEvent } from "./songLibrary";

export type ScoreChartSection = {
  id: string;
  title: string;
  meter: string;
  bpm: number;
  tempoUnit: "quarter";
  repeats: number;
  chords: string[];
  beatDurations: number[];
};

export type ScoreChartDraft = { title: string; key: string; sections: ScoreChartSection[]; warnings: string[] };

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const CHORD_FORMS = [
  { suffix: "", intervals: [0, 4, 7] }, { suffix: "m", intervals: [0, 3, 7] },
  { suffix: "dim", intervals: [0, 3, 6] }, { suffix: "aug", intervals: [0, 4, 8] },
  { suffix: "sus2", intervals: [0, 2, 7] }, { suffix: "sus4", intervals: [0, 5, 7] },
  { suffix: "7", intervals: [0, 4, 7, 10] }, { suffix: "maj7", intervals: [0, 4, 7, 11] },
  { suffix: "m7", intervals: [0, 3, 7, 10] }, { suffix: "dim7", intervals: [0, 3, 6, 9] },
  { suffix: "m7b5", intervals: [0, 3, 6, 10] }, { suffix: "5", intervals: [0, 7] },
];

/** Suggests a chord name from simultaneous MIDI notes; returns null for weak/ambiguous pitch sets. */
export function inferChordSymbolFromPitches(input: readonly number[]) {
  const pitches = input.filter((value) => Number.isFinite(value) && value >= 0 && value <= 127).map(Math.round);
  const pitchClasses = [...new Set(pitches.map((value) => ((value % 12) + 12) % 12))];
  if (pitchClasses.length < 2) return null;
  const bass = pitches.length ? ((Math.min(...pitches) % 12) + 12) % 12 : -1;
  const ranked: Array<{ symbol: string; score: number; exact: boolean; root: number }> = [];
  for (let root = 0; root < 12; root += 1) for (const form of CHORD_FORMS) {
    const expected = form.intervals.map((interval) => (root + interval) % 12);
    const found = expected.filter((pitch) => pitchClasses.includes(pitch)).length;
    const extra = pitchClasses.filter((pitch) => !expected.includes(pitch)).length;
    if (found < Math.min(2, expected.length)) continue;
    const exact = found === expected.length && extra === 0;
    const score = found / expected.length * 100 - extra * 22 - (bass !== root && !expected.includes(bass) ? 8 : bass !== root ? 2 : 0);
    ranked.push({ symbol: NOTE_NAMES[root] + form.suffix, score, exact, root });
  }
  ranked.sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || a.root - b.root || a.symbol.localeCompare(b.symbol));
  const best = ranked[0];
  if (!best || best.score < 58) return null;
  const second = ranked.find((item) => item.symbol !== best.symbol);
  if (!best.exact && second && best.score - second.score < 9) return null;
  const rootPitch = best.root;
  return bass >= 0 && bass !== rootPitch ? `${best.symbol}/${NOTE_NAMES[bass]}` : best.symbol;
}

type PositionedChord = { chord: string; start: number; duration: number };
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function meterInfo(value: string | undefined) {
  const match = value?.match(/^(\d{1,2})\/(\d{1,2})$/);
  const numerator = clamp(Number(match?.[1]) || 4, 1, 16);
  const rawDenominator = Number(match?.[2]) || 4;
  const denominator = [2, 4, 8, 16].includes(rawDenominator) ? rawDenominator : 4;
  return { meter: `${numerator}/${denominator}`, quarterBeats: numerator * 4 / denominator, writtenUnitsPerQuarter: denominator / 4 };
}

function quantize(value: number, grid: number) {
  return grid > 0 ? Math.max(0, Math.round(value / grid) * grid) : Math.max(0, value);
}

function chordsInMeasure(events: readonly SongCompositionEvent[], measureBeats: number, gridQuarterBeats: number): PositionedChord[] {
  const direct = new Map<string, PositionedChord>();
  for (const event of events.slice(0, 512)) {
    if (event.kind !== "chord" || !event.chord?.trim()) continue;
    const start = clamp(quantize(event.startBeat, gridQuarterBeats), 0, Math.max(0, measureBeats - 0.0625));
    const key = start.toFixed(4);
    const current = direct.get(key);
    const duration = Math.max(0.0625, Number(event.durationBeats) || 0.25);
    if (!current || duration > current.duration) direct.set(key, { chord: event.chord.trim().slice(0, 40), start, duration });
  }
  if (direct.size) return [...direct.values()].sort((a, b) => a.start - b.start);

  const buckets = new Map<string, { start: number; pitches: number[]; duration: number }>();
  for (const event of events.slice(0, 512)) {
    if (event.kind !== "note" || !event.midiPitches?.length) continue;
    const start = clamp(quantize(event.startBeat, gridQuarterBeats), 0, Math.max(0, measureBeats - 0.0625));
    const key = start.toFixed(4);
    const bucket = buckets.get(key) ?? { start, pitches: [], duration: 0 };
    bucket.pitches.push(...event.midiPitches.slice(0, 8));
    bucket.duration = Math.max(bucket.duration, Number(event.durationBeats) || 0.25);
    buckets.set(key, bucket);
  }
  return [...buckets.values()].flatMap((bucket) => {
    const chord = inferChordSymbolFromPitches(bucket.pitches);
    return chord ? [{ chord, start: bucket.start, duration: bucket.duration }] : [];
  }).sort((a, b) => a.start - b.start);
}

/** Converts one selected MIDI/Guitar Pro part into a bounded chart progression draft. */
export function compositionTrackToChordChartDraft(composition: SongComposition, trackId: string, gridQuarterBeats = 0.25): ScoreChartDraft {
  const track = composition.tracks.find((item) => item.id === trackId);
  if (!track) throw new Error("Choose a valid track before building the chord-chart draft.");
  const sections: ScoreChartSection[] = [];
  let totalChords = 0;
  let measuresVisited = 0;
  let eventsVisited = 0;
  for (const source of composition.sections.slice(0, 64)) {
    if (totalChords >= 240 || measuresVisited >= 512 || eventsVisited >= 50_000) break;
    const timing = meterInfo(source.timeSignature ?? composition.timeSignature);
    const measures = (source.measuresByTrack[track.id] ?? []).slice(0, 512);
    const chords: string[] = [];
    const beatDurations: number[] = [];
    for (const measure of measures) {
      if (measuresVisited >= 512 || eventsVisited >= 50_000) break;
      measuresVisited += 1;
      const measureQuarterBeats = Math.max(0.125, Math.min(64, Number(measure.beats) || timing.quarterBeats));
      const boundedEvents = measure.events.slice(0, Math.min(512, 50_000 - eventsVisited));
      eventsVisited += boundedEvents.length;
      const positioned = chordsInMeasure(boundedEvents, measureQuarterBeats, gridQuarterBeats);
      positioned.forEach((item, index) => {
        if (totalChords + chords.length >= 240) return;
        const next = positioned[index + 1]?.start ?? measureQuarterBeats;
        const durationQuarterBeats = Math.max(0.125, Math.min(measureQuarterBeats - item.start, next - item.start || item.duration));
        chords.push(item.chord);
        beatDurations.push(clamp(durationQuarterBeats * timing.writtenUnitsPerQuarter, 0.125, 64));
      });
    }
    if (!chords.length) continue;
    totalChords += chords.length;
    sections.push({ id: `score-section-${sections.length + 1}`, title: (source.title || `Part ${sections.length + 1}`).slice(0, 80), meter: timing.meter, bpm: clamp(Number(source.bpm) || composition.bpm || 90, 30, 300), tempoUnit: "quarter", repeats: 1, chords, beatDurations });
  }
  if (!sections.length) throw new Error(`No chord symbols or sufficiently complete simultaneous-note groups were found on “${track.name}”. Try a chord track or another instrument part.`);
  const warnings = ["Imported note events were reduced to chord symbols; confirm the proposed harmony and durations before applying."];
  if (composition.sections.length > 64 || totalChords >= 240 || measuresVisited >= 512 || eventsVisited >= 50_000) warnings.push("The preview is capped at 64 sections, 512 measures, 50,000 note events, and 240 chord occurrences.");
  const title = (composition as SongComposition & { title?: string }).title;
  return { title: title?.trim().slice(0, 120) || "Imported score", key: composition.key || "C", sections, warnings };
}
