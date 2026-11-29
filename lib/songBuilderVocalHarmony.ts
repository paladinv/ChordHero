import type { SongComposition, SongCompositionEvent } from "./songLibrary";
import { addCompositionTrack, eventMidiPitches, measureQuarterBeats } from "./songBuilder";

export type SongVocalHarmonyInterval = "third-above" | "third-below" | "sixth-below";

const PITCH_CLASS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const KEY_INTERVALS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const DIATONIC_STEPS: Record<SongVocalHarmonyInterval, number> = { "third-above": 2, "third-below": -2, "sixth-below": -5 };
const id = () => `harmony-${crypto.randomUUID()}`;

function scaleForKey(key: string) {
  const match = key.match(/^([A-G](?:#|b)?)(m?)$/);
  if (!match || PITCH_CLASS[match[1]] === undefined) return Array.from({ length: 12 }, (_, index) => index);
  const intervals = match[2] ? KEY_INTERVALS.minor : KEY_INTERVALS.major;
  return intervals.map((interval) => (PITCH_CLASS[match[1]] + interval) % 12);
}

function targetNote(source: number, steps: number, scale: number[], chordPitchClasses: Set<number>) {
  const scaleNotes = Array.from({ length: 96 }, (_, index) => index + 24).filter((pitch) => scale.includes(pitch % 12));
  const sourceIndex = scaleNotes.reduce((best, pitch, index) => Math.abs(pitch - source) < Math.abs(scaleNotes[best] - source) ? index : best, 0);
  let pitch = scaleNotes[Math.max(0, Math.min(scaleNotes.length - 1, sourceIndex + steps))] ?? source;
  if (!chordPitchClasses.size) return pitch;
  const candidates = Array.from({ length: 13 }, (_, index) => pitch - 6 + index).filter((candidate) => candidate >= 36 && candidate <= 96 && chordPitchClasses.has(candidate % 12) && (steps > 0 ? candidate > source : candidate < source));
  return candidates.sort((left, right) => Math.abs(left - pitch) - Math.abs(right - pitch) || left - right)[0] ?? pitch;
}

/** Generate one chord-aware harmony line for the selected vocal part and section. */
export function generateVocalHarmony(composition: SongComposition, sectionId: string, sourceTrackId: string, targetTrackId: string, interval: SongVocalHarmonyInterval): SongComposition {
  const displayedSection = composition.sections.find((section) => section.id === sectionId);
  const sourceTrack = composition.tracks.find((track) => track.id === sourceTrackId);
  const targetTrack = composition.tracks.find((track) => track.id === targetTrackId);
  if (!displayedSection || !sourceTrack || sourceTrack.instrument !== "vocals") throw new Error("Choose a vocal lead part and section first.");
  if (!targetTrack || targetTrack.instrument !== "vocals" || targetTrack.id === sourceTrack.id) throw new Error("Choose a separate vocal track for the generated harmony.");
  const sectionIdToEdit = displayedSection.linkedTo ?? displayedSection.id;
  const section = composition.sections.find((item) => item.id === sectionIdToEdit) ?? displayedSection;
  const melodyMeasures = section.measuresByTrack[sourceTrack.id] ?? [];
  if (!melodyMeasures.some((measure) => measure.events.some((event) => event.kind === "note" && eventMidiPitches(sourceTrack, event).length))) throw new Error("The selected vocal part has no pitched notes in this section.");
  const measureStarts: number[] = [];
  let sectionBeat = 0;
  melodyMeasures.forEach((measure) => { measureStarts.push(sectionBeat); sectionBeat += measure.beats ?? measureQuarterBeats(section.timeSignature ?? composition.timeSignature); });
  const chordTracks = composition.tracks.filter((track) => track.id !== sourceTrack.id && track.instrument !== "vocals" && track.instrument !== "percussion");
  const chordEvents = chordTracks.flatMap((track) => (section.measuresByTrack[track.id] ?? []).flatMap((measure, measureIndex) => {
    return measure.events.filter((event) => event.kind === "chord").map((event) => ({ at: (measureStarts[measureIndex] ?? 0) + event.startBeat, pitches: eventMidiPitches(track, event) }));
  })).sort((left, right) => left.at - right.at);
  const scale = scaleForKey(composition.key);
  const steps = DIATONIC_STEPS[interval];
  const measures = melodyMeasures.map((measure, measureIndex) => {
    const generated: SongCompositionEvent[] = measure.events.flatMap((event) => {
      if (event.kind !== "note") return [];
      return eventMidiPitches(sourceTrack, event).slice(0, 1).map((sourcePitch) => {
        const absoluteBeat = (measureStarts[measureIndex] ?? 0) + event.startBeat;
        const activeChord = chordEvents.filter((cue) => cue.at <= absoluteBeat + 0.001).at(-1);
        const chordPitches = new Set((activeChord?.pitches ?? []).map((pitch) => pitch % 12));
        const pitch = targetNote(sourcePitch, steps, scale, chordPitches);
        return { id: id(), kind: "note" as const, startBeat: event.startBeat, durationBeats: event.durationBeats, midiPitches: [pitch], velocity: event.velocity ?? 0.72, lyric: event.lyric, accent: event.accent, dynamic: event.dynamic, articulation: event.articulation, tie: event.tie, tuplet: event.tuplet };
      });
    });
    return { ...(section.measuresByTrack[targetTrack.id]?.[measureIndex] ?? { id: `harmony-measure-${measureIndex + 1}`, events: [] }), events: generated.sort((left, right) => left.startBeat - right.startBeat) };
  });
  const targetMeasures = [...measures];
  while (targetMeasures.length < (section.measuresByTrack[targetTrack.id]?.length ?? 0)) targetMeasures.push({ ...section.measuresByTrack[targetTrack.id][targetMeasures.length], events: [] });
  return { ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, measuresByTrack: { ...item.measuresByTrack, [targetTrack.id]: targetMeasures } } : item) };
}

export function createHarmonyVocalTrack(composition: SongComposition) {
  const added = addCompositionTrack(composition, "vocals");
  const track = added.tracks.at(-1)!;
  const base = "Harmony vocals";
  const name = added.tracks.some((candidate) => candidate.id !== track.id && candidate.name === base) ? `${base} ${added.tracks.filter((candidate) => candidate.instrument === "vocals").length}` : base;
  return { ...added, tracks: added.tracks.map((candidate) => candidate.id === track.id ? { ...candidate, name } : candidate) };
}
