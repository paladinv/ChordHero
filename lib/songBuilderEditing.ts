import type { SongComposition, SongCompositionEvent, SongCompositionMeasure, SongCompositionSection, SongCompositionTrack } from "./songLibrary";
import { addCompositionTrack, chordIntervals, createSongComposition, eventMidiPitches, measureCount, measureQuarterBeats } from "./songBuilder";
import { songTrackMidiChannel } from "./songBuilderMidi";

const uid = () => crypto.randomUUID();
export const TECHNIQUES = ["hammer-on", "pull-off", "slide", "bend", "vibrato", "palm-mute", "strum-up", "strum-down"] as const;
export const TEMPLATES = ["Blank", "Pop song", "Twelve-bar blues", "Fingerpicking", "Bass groove", "Folk acoustic", "Indie pop band", "Rock band", "R&B keys"] as const;
export type BuilderTemplate = typeof TEMPLATES[number];

export function resolveSection(composition: SongComposition, section: SongCompositionSection): SongCompositionSection {
  const source = composition.sections.find((item) => item.id === section.linkedTo && !item.linkedTo);
  if (!source) return section;
  const mixByTrack = { ...(source.mixByTrack ?? {}) };
  Object.entries(section.mixByTrack ?? {}).forEach(([trackId, mix]) => { mixByTrack[trackId] = { ...mixByTrack[trackId], ...mix }; });
  return { ...source, id: section.id, title: section.title, repeats: section.repeats, key: section.key ?? source.key, linkedTo: source.id, pageBreak: section.pageBreak, mixByTrack: Object.keys(mixByTrack).length ? mixByTrack : undefined, reviewThreads: section.reviewThreads ?? source.reviewThreads };
}

export function syncLinkedSections(composition: SongComposition): SongComposition {
  return { ...composition, sections: composition.sections.map((section) => resolveSection(composition, section)) };
}

export function editMeasure(composition: SongComposition, sectionId: string, trackId: string, index: number, change: (measure: SongCompositionMeasure) => SongCompositionMeasure) {
  const section = composition.sections.find((item) => item.id === sectionId);
  const sourceId = section?.linkedTo ?? sectionId;
  return syncLinkedSections({ ...composition, sections: composition.sections.map((item) => item.id !== sourceId ? item : { ...item, measuresByTrack: { ...item.measuresByTrack, [trackId]: (item.measuresByTrack[trackId] ?? []).map((measure, position) => position === index ? change(measure) : measure) } }) });
}

export function transposeEvent(event: SongCompositionEvent, semitones: number): SongCompositionEvent {
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const rootValues: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  return { ...event, id: uid(), chord: event.chord?.replace(/(^|\/)([A-G](?:#|b)?)/g, (_, prefix: string, root: string) => prefix + names[(rootValues[root] + semitones + 120) % 12]), fret: event.fret === undefined ? undefined : event.fret + semitones, voicing: event.voicing?.map((fret) => fret === null ? null : fret + semitones), midiPitches: event.midiPitches?.map((pitch) => pitch + semitones) };
}

export function pasteMeasures(composition: SongComposition, sectionId: string, trackId: string, start: number, clipboard: SongCompositionMeasure[], transpose = 0, shift = 0) {
  const target = composition.sections.find((section) => section.id === sectionId);
  if (!target) return composition;
  const sourceId = target.linkedTo ?? sectionId;
  const copiedIds=new Map(clipboard.flatMap(measure=>measure.events.map(event=>[event.id,uid()] as const)));
  return syncLinkedSections({ ...composition, sections: composition.sections.map((section) => {
    if (section.id !== sourceId) return section;
    const count = Math.max(measureCount(section), start + clipboard.length);
    const measuresByTrack = Object.fromEntries(composition.tracks.map((track) => {
      const measures = [...(section.measuresByTrack[track.id] ?? [])];
      while (measures.length < count) measures.push({ id: uid(), events: [] });
      if (track.id === trackId) clipboard.forEach((measure, offset) => { measures[start + offset] = { ...measure, id: uid(), events: measure.events.map((event) => {
        const copied = { ...transposeEvent(event, transpose), id:copiedIds.get(event.id)!, connectedTo:event.connectedTo?copiedIds.get(event.connectedTo):undefined, splitGroup:event.splitGroup?copiedIds.get(event.splitGroup):undefined, startBeat: event.startBeat + shift };
        if (copied.midiPitches?.length) {
          const occupied = new Set<number>();
          const frets: Array<number | null> = track.tuning.map(() => null);
          for (const pitch of copied.midiPitches) {
            const candidates = track.tuning.flatMap((open, index) => { const fret = pitch - open - track.capo; return fret >= 0 && fret <= 24 && !occupied.has(index) ? [{ index, fret }] : []; }).sort((a, b) => a.fret - b.fret);
            const best = candidates[0]; if (best) { occupied.add(best.index); frets[best.index] = best.fret; }
          }
          if (copied.kind === "chord") copied.voicing = frets;
          else { const index = frets.findIndex((fret) => fret !== null); copied.string = index < 0 ? undefined : track.tuning.length - index; copied.fret = index < 0 ? undefined : frets[index]!; }
        }
        return copied;
      }) }; });
      return [track.id, measures];
    }));
    return { ...section, measuresByTrack };
  }) });
}

/** Search practical frets and rank shapes by hand span and distance from the last chord. */
export function suggestVoicings(track: SongCompositionTrack, chord: string, previous?: Array<number | null>) {
  if (!(["guitar", "ukulele", "bass"] as string[]).includes(track.instrument)) return [];
  const root = chord.match(/^([A-G](?:#|b)?)/)?.[1];
  const values: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  if (!root) return [];
  const tones = chordIntervals(chord).map((interval) => (values[root] + interval) % 12);
  const results: { frets: Array<number | null>; score: number }[] = [];
  for (let position = 0; position <= 9; position++) {
    const frets = track.tuning.map((pitch) => {
      for (let fret = position; fret <= position + 3; fret++) if (tones.includes((pitch + track.capo + fret) % 12)) return fret;
      return null;
    });
    const sounded = frets.flatMap((fret, i) => fret === null ? [] : [(track.tuning[i] + track.capo + fret) % 12]);
    if (new Set(sounded).size < Math.min(tones.length, 3) || !sounded.includes(values[root])) continue;
    if (results.some((item) => item.frets.join() === frets.join())) continue;
    const distance = frets.reduce<number>((sum, fret, i) => sum + Math.abs((fret ?? 0) - (previous?.[i] ?? 0)), 0);
    results.push({ frets, score: previous ? distance : position });
  }
  return results.sort((a, b) => a.score - b.score).slice(0, 4).map((item) => item.frets);
}

/** Apply the lowest-movement practical shape to each chord in order across a whole section. */
export function optimizeSectionVoicings(composition: SongComposition, sectionId: string, trackId: string) {
  const track = composition.tracks.find((item) => item.id === trackId);
  if (!track || !["guitar", "ukulele", "bass"].includes(track.instrument)) return composition;
  const occurrence = composition.sections.find((item) => item.id === sectionId);
  if (!occurrence) return composition;
  const sourceId = occurrence.linkedTo ?? occurrence.id;
  const source = composition.sections.find((item) => item.id === sourceId);
  if (!source) return composition;
  let next = composition;
  let previous: Array<number | null> | undefined;
  const measures = source.measuresByTrack[trackId] ?? [];
  measures.forEach((measure, measureIndex) => {
    const updates = new Map<string, Array<number | null>>();
    for (const event of [...measure.events].sort((left, right) => left.startBeat - right.startBeat)) {
      if (event.kind !== "chord" || !event.chord) continue;
      const shape = suggestVoicings(track, event.chord, previous)[0];
      if (shape) { updates.set(event.id, shape); previous = shape; }
    }
    if (updates.size) next = editMeasure(next, sectionId, trackId, measureIndex, (current) => ({ ...current, events: current.events.map((event) => updates.has(event.id) ? { ...event, voicing: updates.get(event.id), midiPitches: undefined } : event) }));
  });
  return next;
}

/** Transpose every pitched part and key while keeping fretted notes playable where possible. */
export function transposeComposition(composition: SongComposition, semitones: number): SongComposition {
  const shift = Math.max(-24, Math.min(24, Math.round(semitones)));
  if (!shift) return composition;
  const sharpNames = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const flatNames = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const rootPitches: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
  const keyMatch = composition.key.match(/^([A-G](?:#|b)?)(m?)$/);
  const keyRoot = keyMatch ? rootPitches[keyMatch[1]] : undefined;
  const preferFlats = /b/.test(keyMatch?.[1] ?? "") || ["F", "Bb", "Eb", "Ab", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"].includes(composition.key);
  const key = keyRoot === undefined ? composition.key : `${(preferFlats ? flatNames : sharpNames)[(keyRoot + shift + 120) % 12]}${keyMatch?.[2] ?? ""}`;
  const tracksById = new Map(composition.tracks.map((track) => [track.id, track]));
  const sections = composition.sections.map((section) => ({
    ...section,
    measuresByTrack: Object.fromEntries(Object.entries(section.measuresByTrack).map(([trackId, measures]) => {
      const track = tracksById.get(trackId);
      if (!track || track.instrument === "percussion") return [trackId, measures];
      const fretted = ["guitar", "ukulele", "bass"].includes(track.instrument);
      return [trackId, measures.map((measure) => ({ ...measure, events: measure.events.map((event) => {
        if (event.kind === "rest") return event;
        const originalPitches = eventMidiPitches(track, event);
        const pitchShifted = originalPitches.map((pitch) => Math.max(0, Math.min(127, pitch + shift)));
        const transposed = { ...transposeEvent(event, shift), id: event.id };
        if (event.kind === "chord" && fretted && transposed.chord) {
          const shiftedShape = transposed.voicing;
          if (shiftedShape?.length && shiftedShape.every((fret) => fret === null || fret >= 0 && fret <= 24)) return { ...transposed, midiPitches: event.midiPitches?.map((pitch) => Math.max(0, Math.min(127, pitch + shift))) };
          const shape = suggestVoicings(track, transposed.chord, event.voicing)[0];
          if (shape) return { ...transposed, voicing: shape, midiPitches: undefined };
        }
        if (event.kind === "note" && fretted && pitchShifted.length) {
          const candidates = track.tuning.flatMap((open, index) => {
            const fret = pitchShifted[0] - open - track.capo;
            return fret >= 0 && fret <= 24 ? [{ string: track.tuning.length - index, fret }] : [];
          }).sort((left, right) => Math.abs(left.fret - (event.fret ?? 0)) - Math.abs(right.fret - (event.fret ?? 0)) || left.fret - right.fret);
          const position = candidates[0];
          return { ...transposed, midiPitches: pitchShifted, string: position?.string, fret: position?.fret };
        }
        return event.kind === "note" || event.midiPitches?.length ? { ...transposed, midiPitches: pitchShifted } : transposed;
      }) }))];
    })),
  }));
  return { ...composition, key, sections };
}

/** Transpose one section into a new key, detaching linked repeats so the original stays intact. */
export function transposeSectionToKey(composition: SongComposition, sectionId: string, targetKey: string): SongComposition {
  const section = composition.sections.find((item) => item.id === sectionId);
  if (!section) return composition;
  const source = resolveSection(composition, section);
  const keyPitch = (key: string) => {
    const root = key.match(/^([A-G](?:#|b)?)/)?.[1];
    if (!root) return undefined;
    return ({ C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 } as Record<string, number>)[root];
  };
  const from = keyPitch(section.key ?? composition.key);
  const to = keyPitch(targetKey);
  if (from === undefined || to === undefined) return composition;
  const shifted = transposeComposition({ ...composition, key: section.key ?? composition.key, sections: [{ ...source, linkedTo: undefined }] }, (to - from + 12) % 12 > 6 ? (to - from + 12) % 12 - 12 : (to - from + 12) % 12).sections[0];
  if (!shifted) return composition;
  const nextSection = { ...shifted, id: section.id, title: section.title, repeats: section.repeats, key: targetKey, linkedTo: undefined, pageBreak: section.pageBreak };
  return { ...composition, sections: composition.sections.map((item) => item.id === sectionId ? nextSection : item) };
}

export type HarmonicClash = { sectionId: string; sectionTitle: string; trackId: string; measureIndex: number; eventId: string; chord: string; pitch: number; suggestedPitch: number };

/** Find strong-beat melody notes a semitone or tone away from an active chord tone. */
export function findCompositionHarmonicClashes(composition: SongComposition): HarmonicClash[] {
  const clashes: HarmonicClash[] = [];
  for (const section of composition.sections) {
    const measureTotal = Math.max(0, ...Object.values(section.measuresByTrack).map((measures) => measures.length));
    for (let measureIndex = 0; measureIndex < measureTotal; measureIndex += 1) {
      const chordEvents = composition.tracks.filter((track) => track.instrument !== "percussion").flatMap((track) =>
        (section.measuresByTrack[track.id]?.[measureIndex]?.events ?? []).filter((event) => event.kind === "chord").map((event) => ({ trackId: track.id, event, pitches: eventMidiPitches(track, event) })));
      if (!chordEvents.length) continue;
      for (const track of composition.tracks.filter((item) => item.instrument !== "percussion")) {
        for (const event of section.measuresByTrack[track.id]?.[measureIndex]?.events ?? []) {
          if (event.kind !== "note" || Math.abs(event.startBeat - Math.round(event.startBeat)) > 0.001) continue;
          const activeChord = chordEvents.filter((chord) => chord.trackId !== track.id && chord.event.startBeat <= event.startBeat + 0.001 && chord.event.startBeat + chord.event.durationBeats > event.startBeat + 0.001).sort((left, right) => right.event.startBeat - left.event.startBeat)[0];
          if (!activeChord?.pitches.length) continue;
          for (const pitch of eventMidiPitches(track, event)) {
            if (activeChord.pitches.some((chordPitch) => chordPitch % 12 === pitch % 12)) continue;
            const suggestions = Array.from({ length: 5 }, (_, index) => index - 2).filter((delta) => delta !== 0 && activeChord.pitches.some((chordPitch) => (chordPitch + delta) % 12 === pitch % 12)).sort((left, right) => Math.abs(left) - Math.abs(right));
            const delta = suggestions[0];
            if (delta === undefined) continue;
            clashes.push({ sectionId: section.id, sectionTitle: section.title, trackId: track.id, measureIndex, eventId: event.id, chord: activeChord.event.chord ?? "chord", pitch, suggestedPitch: pitch - delta });
          }
        }
      }
    }
  }
  return clashes.slice(0, 200);
}

const CHORD_ROOTS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const SCALE_NOTES: Record<string, string[]> = {
  C: ["C", "D", "E", "F", "G", "A", "B"], G: ["G", "A", "B", "C", "D", "E", "F#"], D: ["D", "E", "F#", "G", "A", "B", "C#"], A: ["A", "B", "C#", "D", "E", "F#", "G#"], E: ["E", "F#", "G#", "A", "B", "C#", "D#"], B: ["B", "C#", "D#", "E", "F#", "G#", "A#"], "F#": ["F#", "G#", "A#", "B", "C#", "D#", "E#"], "C#": ["C#", "D#", "E#", "F#", "G#", "A#", "B#"],
  F: ["F", "G", "A", "Bb", "C", "D", "E"], Bb: ["Bb", "C", "D", "Eb", "F", "G", "A"], Eb: ["Eb", "F", "G", "Ab", "Bb", "C", "D"], Ab: ["Ab", "Bb", "C", "Db", "Eb", "F", "G"],
  Am: ["A", "B", "C", "D", "E", "F", "G"], Em: ["E", "F#", "G", "A", "B", "C", "D"], Bm: ["B", "C#", "D", "E", "F#", "G", "A"], "F#m": ["F#", "G#", "A", "B", "C#", "D", "E"], "C#m": ["C#", "D#", "E", "F#", "G#", "A", "B"], "G#m": ["G#", "A#", "B", "C#", "D#", "E", "F#"], Dm: ["D", "E", "F", "G", "A", "Bb", "C"], Gm: ["G", "A", "Bb", "C", "D", "Eb", "F"], Cm: ["C", "D", "Eb", "F", "G", "Ab", "Bb"], Fm: ["F", "G", "Ab", "Bb", "C", "Db", "Eb"], Bbm: ["Bb", "C", "Db", "Eb", "F", "Gb", "Ab"], Ebm: ["Eb", "F", "Gb", "Ab", "Bb", "Cb", "Db"],
};

/** Common diatonic, borrowed, and secondary-dominant colors ranked by bass-root distance. */
export function suggestHarmonicChords(key: string, current = "", previousChord = current) {
  const minor = /m$/.test(key);
  const scaleNotes = SCALE_NOTES[key];
  if (!scaleNotes) return [];
  const scale = scaleNotes.map((note) => CHORD_ROOTS[note]);
  const namesSharp = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const namesFlat = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const spell = (pitch: number) => (/[b]/.test(key) ? namesFlat : namesSharp)[((pitch % 12) + 12) % 12];
  const romanNumerals = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const describeRole = (index: number, quality: string) => {
    const role = index === 0 || index === 2 || minor && index === 5 ? "Tonic" : index === 1 || index === 3 ? "Predominant" : index === 4 ? "Dominant" : "Color";
    const numeral = romanNumerals[index];
    const roman = quality.includes("dim") ? `${numeral.toLowerCase()}°` : quality.startsWith("m") ? numeral.toLowerCase() : numeral;
    return { role, roman };
  };
  const options: Array<{ chord: string; roman: string; role: string; kind: string; explanation: string; root: number }> = [];
  const rootOf = (chord: string) => { const root = chord.match(/^([A-G](?:#|b)?)/)?.[1]; return root ? CHORD_ROOTS[root] : undefined; };
  const add = (chord: string, roman: string, role: string, kind: string, explanation: string, root: number) => {
    if (chord === current || options.some((item) => item.chord === chord)) return;
    options.push({ chord, roman, role, kind, explanation, root });
  };
  scale.forEach((degree, index) => {
    const third = (scale[(index + 2) % 7] + (index + 2 >= 7 ? 12 : 0)) - degree;
    const fifth = (scale[(index + 4) % 7] + (index + 4 >= 7 ? 12 : 0)) - degree;
    const seventh = (scale[(index + 6) % 7] + (index + 6 >= 7 ? 12 : 0)) - degree;
    const quality = third === 3 && fifth === 6 ? "dim" : third === 3 ? "m" : "";
    const triad = `${scaleNotes[index]}${quality}`;
    const { role, roman } = describeRole(index, quality);
    const explanation = role === "Tonic" ? "A stable home or resting color." : role === "Predominant" ? "Moves away from home and sets up a cadence." : role === "Dominant" ? minor ? "Natural-minor v is soft; raising its third to V7 creates a stronger pull to the tonic." : "Builds tension that commonly resolves to the tonic." : "A neighboring scale chord for a less settled phrase.";
    add(triad, roman, role, "Diatonic", explanation, degree);
    const seventhQuality = third === 4 ? seventh === 11 ? "maj7" : "7" : third === 3 ? fifth === 6 ? "m7b5" : "m7" : "";
    if (seventhQuality) add(`${scaleNotes[index]}${seventhQuality}`, `${roman}7`, role, "Diatonic 7th", "Adds a seventh for a smoother, more colored harmony.", degree);
  });
  const currentRoot = rootOf(previousChord);
  const borrowed = minor
    ? [{ pitch: scale[3], suffix: "", roman: "IV", role: "Predominant", why: "A brighter major subdominant that opens the minor-key phrase." }, { pitch: scale[4], suffix: "", roman: "V", role: "Dominant", why: "Raises the leading tone for a stronger cadence to the minor tonic." }, { pitch: (scale[1] + 11) % 12, suffix: "", roman: "♭II", role: "Predominant", why: "A borrowed Neapolitan color that can lead strongly to V." }]
    : [{ pitch: (scale[2] + 11) % 12, suffix: "", roman: "♭III", role: "Color", why: "Borrowed from the parallel minor for a darker lift." }, { pitch: scale[3], suffix: "m", roman: "iv", role: "Predominant", why: "The minor subdominant is a familiar borrowed cadence color." }, { pitch: (scale[5] + 11) % 12, suffix: "", roman: "♭VI", role: "Color", why: "Borrowed from the parallel minor for a wide, cinematic shift." }, { pitch: (scale[6] + 11) % 12, suffix: "", roman: "♭VII", role: "Color", why: "A relaxed borrowed chord that works well in repeated rock and folk loops." }];
  for (const item of borrowed) {
    const pitch = ((item.pitch % 12) + 12) % 12;
    const chord = `${spell(pitch)}${item.suffix}`;
    const motion = currentRoot === undefined ? "" : ` Bass root moves ${Math.min((pitch - currentRoot + 12) % 12, (currentRoot - pitch + 12) % 12)} semitone(s) from the previous chord.`;
    add(chord, item.roman, item.role, "Borrowed", `${item.why}${motion}`, pitch);
  }
  scale.forEach((targetRoot, index) => {
    if (index === 0) return;
    const dominantRoot = (targetRoot + 7) % 12;
    const targetRoman = romanNumerals[index].toLowerCase();
    const chord = `${spell(dominantRoot)}7`;
    add(chord, `V/${targetRoman}`, "Dominant", "Secondary dominant", `Temporarily points toward ${spell(targetRoot)}${targetRoman}.${currentRoot === undefined ? "" : ` Bass root moves ${Math.min((dominantRoot - currentRoot + 12) % 12, (currentRoot - dominantRoot + 12) % 12)} semitone(s) from the previous chord.`}`, dominantRoot);
  });
  return options.filter((item) => item.chord !== current).map(({ root, ...item }) => {
    const motion = currentRoot === undefined ? undefined : Math.min((root - currentRoot + 12) % 12, (currentRoot - root + 12) % 12);
    return { ...item, bassMotion: motion, explanation: motion === undefined || item.explanation.includes("Bass root moves") ? item.explanation : `${item.explanation} Bass root moves ${motion} semitone(s) from the previous chord.` };
  }).sort((left, right) => (left.kind === "Diatonic" ? 0 : left.kind === "Diatonic 7th" ? 1 : left.kind === "Borrowed" ? 2 : 3) - (right.kind === "Diatonic" ? 0 : right.kind === "Diatonic 7th" ? 1 : right.kind === "Borrowed" ? 2 : 3) || (left.bassMotion ?? 0) - (right.bassMotion ?? 0));
}

export function alignSectionLyrics(composition: SongComposition, sectionId: string, trackId: string) {
  const occurrence = composition.sections.find((item) => item.id === sectionId);
  if (!occurrence) return composition;
  const sourceId = occurrence.linkedTo ?? occurrence.id;
  const source = composition.sections.find((item) => item.id === sourceId);
  if (!source) return composition;
  const words = (source.lyrics ?? "").trim().split(/\s+/).filter(Boolean);
  const measures = source.measuresByTrack[trackId] ?? [];
  const notes = measures.flatMap((measure, measureIndex) => measure.events.filter((event) => event.kind === "note" && (Boolean(event.midiPitches?.length) || event.string !== undefined)).map((event) => ({ id: event.id, measureIndex, startBeat: event.startBeat })));
  const aligned = new Map<string, string>();
  if (words.length && notes.length) notes.forEach((note, index) => aligned.set(note.id, words[Math.min(words.length - 1, Math.floor(index * words.length / notes.length))]));
  if (!words.length || !notes.length) return composition;
  const next = { ...composition, sections: composition.sections.map((section) => section.id !== sourceId ? section : { ...section, measuresByTrack: { ...section.measuresByTrack, [trackId]: measures.map((measure) => ({ ...measure, events: measure.events.map((event) => aligned.has(event.id) ? { ...event, lyric: aligned.get(event.id) } : event) })) } }) };
  return syncLinkedSections(next);
}

export type CompositionIssue = { sectionId: string; trackId: string; measureIndex: number; message: string };
export function checkComposition(composition: SongComposition): CompositionIssue[] {
  const issues: CompositionIssue[] = [];
  const ranges: Record<SongCompositionTrack["instrument"], [number, number]> = { guitar: [40, 88], ukulele: [60, 88], bass: [28, 67], piano: [21, 108], vocals: [36, 84], percussion: [35, 81], violin: [55, 103], cello: [36, 81], flute: [60, 98], clarinet: [50, 94], trumpet: [54, 86], "alto-sax": [49, 81] };
  const firstSection = composition.sections[0];
  const segnoCount = composition.sections.filter((section) => section.navigationMark === "segno").length;
  const codaCount = composition.sections.filter((section) => section.navigationMark === "coda").length;
  if (segnoCount > 1) issues.push({ sectionId: firstSection?.id ?? "", trackId: composition.tracks[0]?.id ?? "", measureIndex: 0, message: "More than one Segno mark is set; D.S. jumps use the first one in the song." });
  if (codaCount > 1) issues.push({ sectionId: firstSection?.id ?? "", trackId: composition.tracks[0]?.id ?? "", measureIndex: 0, message: "More than one Coda mark is set; To Coda jumps use the first one in the song." });
  for (const section of composition.sections) {
    if (section.navigationJump === "dal-segno" && !segnoCount) issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex: 0, message: `${section.title}: D.S. has no Segno target.` });
    if (section.navigationJump === "to-coda" && !codaCount) issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex: 0, message: `${section.title}: To Coda has no Coda target.` });
    if (section.navigationJump === "fine" && !composition.sections.some((item) => item.navigationJump === "da-capo" || item.navigationJump === "dal-segno")) issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex: 0, message: `${section.title}: Fine is only reached after a D.C. or D.S. jump.` });
    let repeatDepth = 0;
    let repeatDepthWarned = false;
    const count = Math.max(0, ...composition.tracks.map((track) => section.measuresByTrack[track.id]?.length ?? 0));
    for (let measureIndex = 0; measureIndex < count; measureIndex += 1) {
      const markers = Object.values(section.measuresByTrack).map((measures) => measures[measureIndex]).find((measure) => measure?.repeatStart || measure?.repeatEnd);
      if (markers?.repeatStart) {
        repeatDepth += 1;
        if (repeatDepth > 8 && !repeatDepthWarned) {
          issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex, message: `${section.title}, bar ${measureIndex + 1}: nested repeats support at most eight levels.` });
          repeatDepthWarned = true;
        }
      }
      if (markers?.repeatEnd) {
        if (repeatDepth === 0) issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex, message: `${section.title}, bar ${measureIndex + 1}: end repeat has no earlier start repeat; playback will repeat from the section start.` });
        else repeatDepth -= 1;
      }
    }
    if (repeatDepth) issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex: Math.max(0, count - 1), message: `${section.title}: ${repeatDepth} start repeat mark${repeatDepth === 1 ? " is" : "s are"} missing an end repeat.` });
  }
  const routedTracks = new Map<number, SongCompositionTrack>();
  for (const track of composition.tracks) {
    const channel = songTrackMidiChannel(track, composition.tracks);
    const previous = routedTracks.get(channel);
    if (previous) issues.push({ sectionId: firstSection?.id ?? "", trackId: track.id, measureIndex: 0, message: `${track.name} and ${previous.name} share MIDI channel ${channel + 1}; devices use one sound and controller stream per channel, so assign separate channels for independent parts.` });
    else routedTracks.set(channel, track);
  }
  for (const section of composition.sections) {
    const measureTotal = Math.max(0, ...composition.tracks.map((track) => section.measuresByTrack[track.id]?.length ?? 0));
    for (let measureIndex = 0; measureIndex < measureTotal; measureIndex += 1) {
      const endingPasses = composition.tracks.map((track) => section.measuresByTrack[track.id]?.[measureIndex]?.endingPasses).find((passes) => passes?.length);
      if (endingPasses?.some((pass) => pass > section.repeats)) issues.push({ sectionId: section.id, trackId: composition.tracks[0]?.id ?? "", measureIndex, message: `${section.title}, bar ${measureIndex + 1}: an alternate ending uses repeat ${endingPasses.find((pass) => pass > section.repeats)}, but this section only repeats ${section.repeats} time${section.repeats === 1 ? "" : "s"}.` });
    }
  }
  for (const section of composition.sections) for (const track of composition.tracks) {
      const activeKey = section.key ?? composition.key;
      const keyRoot = CHORD_ROOTS[activeKey.replace(/m$/, "")];
      const minorKey = /m$/.test(activeKey);
      const keyScale = keyRoot === undefined ? [] : (minorKey ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((step) => (keyRoot + step) % 12);
    const beats = measureQuarterBeats(section.timeSignature ?? composition.timeSignature);
    const trackMeasures = section.measuresByTrack[track.id] ?? [];
    trackMeasures.forEach((measure, measureIndex) => {
      const length = measure.beats??beats;
      const report = (message: string) => issues.push({ sectionId: section.id, trackId: track.id, measureIndex, message: `${section.title}, ${track.name}, bar ${measureIndex + 1}: ${message}` });
      const events = [...measure.events].sort((a, b) => a.startBeat - b.startBeat);
      if (!events.length && track.instrument !== "percussion" && trackMeasures.some((bar) => bar.events.length)) report("bar is empty while this part contains other written events; add notes or a whole-bar rest if the silence is intentional.");
      if (track.instrument !== "percussion" && events.length) {
        let coveredUntil = 0;
        let coveredBeats = 0;
        for (const event of events) {
          const start = Math.max(0, event.startBeat);
          const end = Math.min(length, event.startBeat + event.durationBeats);
          coveredBeats += Math.max(0, end - Math.max(start, coveredUntil));
          coveredUntil = Math.max(coveredUntil, end);
        }
        const silentBeats = length - coveredBeats;
        if (silentBeats >= 1) report(`written events cover ${Number(coveredBeats.toFixed(2))} of ${Number(length.toFixed(2))} beats; add rests or extend events to notate the remaining ${Number(silentBeats.toFixed(2))} silent beats.`);
      }
      for (let i = 0; i < events.length; i++) {
        const event = events[i];
        if (event.startBeat < 0 || !event.grace && event.startBeat + event.durationBeats > length + 0.001) report("event extends outside the measure.");
        const fretted = ["guitar", "ukulele", "bass"].includes(track.instrument);
        if (events.slice(0, i).some((previous) => !event.grace && !previous.grace && previous.startBeat + previous.durationBeats > event.startBeat + 0.001 && (previous.kind === "rest" || event.kind === "rest" || fretted && (previous.kind === "chord" || event.kind === "chord" || previous.string === event.string)))) report("overlapping events on the same part.");
        const pitches = eventMidiPitches(track, event);
        if (pitches.some((pitch) => pitch < 0 || pitch > 127)) report("pitch is outside MIDI range (0–127).");
        if (event.kind !== "rest" && !pitches.length) report("event has no playable pitches.");
        const [low, high] = ranges[track.instrument];
        if (pitches.some((pitch) => pitch < low || pitch > high)) report(`pitch is outside the usual ${track.instrument} range (${low}–${high}).`);
        if (event.kind === "chord" && keyScale.length) {
          const root = event.chord?.match(/^([A-G](?:#|b)?)/)?.[1];
          const pitchClass = root ? CHORD_ROOTS[root] : undefined;
          if (pitchClass !== undefined && !keyScale.includes(pitchClass)) report(`review ${event.chord}: its root is outside the selected ${activeKey} scale.`);
        }
        const frets = event.voicing?.filter((fret): fret is number => fret !== null) ?? (event.fret === undefined ? [] : [event.fret]);
        if (["guitar", "ukulele", "bass"].includes(track.instrument) && frets.some((fret) => fret < 0 || fret > 24)) report("fret is outside the playable range (0–24).");
        const fingered = frets.filter((fret) => fret > 0);
        if (fingered.length > 1 && Math.max(...fingered) - Math.min(...fingered) > 4) report("chord requires a wide hand stretch.");
        if (fretted && event.kind === "note" && event.midiPitches?.length && (!event.string || event.midiPitches.length > 1)) report("imported pitches need a playable string assignment for complete tablature.");
        if (fretted && event.kind === "chord" && !event.voicing?.some((fret) => fret !== null)) report("choose a fretted chord voicing for complete tablature.");
        if (event.tie && !events[i + 1] && measureIndex === (section.measuresByTrack[track.id]?.length ?? 0) - 1) report("tie has no following event in this section.");
      }
    });
    if (["guitar", "ukulele", "bass"].includes(track.instrument)) {
      let previous: { center: number; chord: string } | undefined;
      for (let measureIndex = 0; measureIndex < (section.measuresByTrack[track.id] ?? []).length; measureIndex += 1) {
        const measure = section.measuresByTrack[track.id][measureIndex];
        for (const event of [...measure.events].sort((left, right) => left.startBeat - right.startBeat)) {
          if (event.kind !== "chord" || !event.chord || !event.voicing?.some((fret) => fret !== null)) continue;
          const frets = event.voicing.filter((fret): fret is number => fret !== null && fret > 0);
          const center = frets.length ? frets.reduce((sum, fret) => sum + fret, 0) / frets.length : 0;
          if (previous && center > 0 && previous.center > 0 && Math.abs(center - previous.center) >= 6) {
            issues.push({ sectionId: section.id, trackId: track.id, measureIndex, message: `${section.title}, ${track.name}, bar ${measureIndex + 1}: ${previous.chord} to ${event.chord} moves about ${Math.round(Math.abs(center - previous.center))} frets; try a closer voicing or section voice-leading.` });
          }
          previous = { center, chord: event.chord };
        }
      }
    }
    if (track.instrument !== "percussion") {
      let previousNote: { pitch: number; string?: number; fret?: number; measureIndex: number } | undefined;
      for (let measureIndex = 0; measureIndex < trackMeasures.length; measureIndex += 1) {
        for (const event of [...trackMeasures[measureIndex].events].sort((left, right) => left.startBeat - right.startBeat)) {
          if (event.kind === "rest") { previousNote = undefined; continue; }
          if (event.kind !== "note") continue;
          const pitch = eventMidiPitches(track, event)[0];
          if (!Number.isFinite(pitch)) continue;
          if (previousNote && Math.abs(pitch - previousNote.pitch) >= 12) {
            issues.push({ sectionId: section.id, trackId: track.id, measureIndex, message: `${section.title}, ${track.name}, bar ${measureIndex + 1}: ${Math.abs(pitch - previousNote.pitch)}-semitone melodic leap from the previous note; check the fingering and playability.` });
          }
          if (previousNote && event.string === previousNote.string && event.string !== undefined && previousNote.fret !== undefined && event.fret !== undefined && Math.abs(event.fret - previousNote.fret) >= 7) {
            issues.push({ sectionId: section.id, trackId: track.id, measureIndex, message: `${section.title}, ${track.name}, bar ${measureIndex + 1}: note fingering jumps ${Math.abs(event.fret - previousNote.fret)} frets on string ${event.string}. Consider a nearby position.` });
          }
          previousNote = { pitch, string: event.string, fret: event.fret, measureIndex };
        }
      }
    }
  }
  for (const section of composition.sections) for (const measureIndex of Array.from({ length: Math.max(1, ...composition.tracks.map((track) => section.measuresByTrack[track.id]?.length ?? 0)) }, (_, index) => index)) {
    const notes = composition.tracks.flatMap((track) => (section.measuresByTrack[track.id]?.[measureIndex]?.events ?? []).flatMap((event) => event.kind === "rest" || track.instrument === "percussion" ? [] : eventMidiPitches(track, event).map((pitch) => ({ track, event, pitch }))));
    const duplicate = notes.find((note, index) => notes.some((other, otherIndex) => otherIndex > index && other.track.id !== note.track.id && other.pitch === note.pitch && Math.abs(other.event.startBeat - note.event.startBeat) < 0.001));
    if (duplicate) issues.push({ sectionId: section.id, trackId: duplicate.track.id, measureIndex, message: `${section.title}, bar ${measureIndex + 1}: ${duplicate.track.name} shares a simultaneous pitch with another track.` });
  }
  return issues;
}

export function createTemplate(template: BuilderTemplate): SongComposition {
  if (["Folk acoustic", "Indie pop band", "Rock band", "R&B keys"].includes(template)) return createGenreTemplate(template);
  const composition = createSongComposition();
  if (template === "Blank") return composition;
  const track = composition.tracks[0];
  if (template === "Bass groove") Object.assign(track, { name: "Bass", instrument: "bass", tuning: [28, 33, 38, 43], tuningLabel: "Standard · E A D G" });
  const progression = template === "Twelve-bar blues" ? ["C7", "C7", "C7", "C7", "F7", "F7", "C7", "C7", "G7", "F7", "C7", "G7"] : ["C", "G", "Am", "F"];
  const measures = progression.map((chord) => ({ id: uid(), events: template === "Fingerpicking" || template === "Bass groove" ? Array.from({ length: 8 }, (_, i) => ({ id: uid(), kind: "note" as const, startBeat: i / 2, durationBeats: 0.5, string: template === "Bass groove" ? 4 : [6, 3, 2, 1, 4, 3, 2, 1][i], fret: template === "Bass groove" ? [0, 0, 3, 5, 0, 7, 5, 3][i] : 0 })) : [{ id: uid(), kind: "chord" as const, chord, voicing: suggestVoicings(track, chord)[0], startBeat: 0, durationBeats: 4 }] }));
  const source = { ...composition.sections[0], measuresByTrack: { [track.id]: measures } };
  composition.sections = template === "Pop song" ? [source, { ...source, id: uid(), title: "Chorus", kind: "chorus", measuresByTrack: { [track.id]: measures.map((measure) => ({ ...measure, id: uid(), events: measure.events.map((event) => ({ ...event, id: uid() })) })) } }, { ...source, id: uid(), title: "Verse reprise", linkedTo: source.id }] : [source];
  return composition;
}

function createGenreTemplate(template: BuilderTemplate): SongComposition {
  const isKeys = template === "R&B keys";
  let composition = createSongComposition(isKeys ? "Am" : template === "Rock band" ? "E" : template === "Folk acoustic" ? "G" : "C", isKeys ? 88 : template === "Rock band" ? 122 : template === "Folk acoustic" ? 98 : 108, "4/4");
  composition.subdivision = 8;
  const lead = composition.tracks[0];
  if (isKeys) {
    Object.assign(lead, { name: "Keys", instrument: "piano" as const, tuning: [36, 48, 60, 72, 84], tuningLabel: "MIDI range · C2–C6" });
  }
  if (template !== "Folk acoustic") {
    composition = addCompositionTrack(composition, "bass");
    composition = addCompositionTrack(composition, "percussion");
    if (template === "Indie pop band") composition = addCompositionTrack(composition, "piano");
  } else composition = addCompositionTrack(composition, "bass");

  const verse = template === "R&B keys" ? ["Am7", "Dm7", "G7", "Cmaj7"] : template === "Rock band" ? ["E", "A", "D", "A"] : template === "Folk acoustic" ? ["G", "D", "Em", "C"] : ["C", "G", "Am", "F"];
  const chorus = template === "Rock band" ? ["A", "E", "B", "E"] : template === "R&B keys" ? ["Fmaj7", "Em7", "Dm7", "E7"] : template === "Folk acoustic" ? ["C", "G", "D", "G"] : ["F", "C", "G", "Am"];
  const tracks = composition.tracks;
  const guitar = tracks.find((track) => track.instrument === "guitar" || track.instrument === "ukulele");
  const keyboard = tracks.find((track) => track.instrument === "piano");
  const bass = tracks.find((track) => track.instrument === "bass");
  const drums = tracks.find((track) => track.instrument === "percussion");
  const rootValue: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  const noteAt = (pitchClass: number, low: number, high: number) => { for (let pitch = low; pitch <= high; pitch += 1) if (pitch % 12 === pitchClass) return pitch; return low; };
  const buildPart = (chords: string[]) => Object.fromEntries(tracks.map((track) => [track.id, chords.map((chord) => {
    const root = chord.match(/^([A-G](?:#|b)?)/)?.[1] ?? "C";
    const rootPitchClass = rootValue[root] ?? 0;
    const events: SongCompositionEvent[] = [];
    if (guitar?.id === track.id) {
      const voicing = suggestVoicings(track, chord)[0];
      for (let step = 0; step < 8; step += 1) events.push({ id: uid(), kind: "chord", chord, voicing, startBeat: step / 2, durationBeats: 0.5, technique: step % 2 ? "strum-up" : "strum-down", accent: step % 4 === 0, strumSeconds: 0.018 });
    } else if (keyboard?.id === track.id) {
      const starts = template === "Indie pop band" ? [0.25, 2.25] : [0, 2];
      events.push({ id: uid(), kind: "chord", chord, startBeat: starts[0], durationBeats: template === "Indie pop band" ? 0.72 : 1.8, velocity: 0.78, accent: true });
      events.push({ id: uid(), kind: "chord", chord, startBeat: starts[1], durationBeats: template === "Indie pop band" ? 0.72 : 1.6, velocity: 0.64 });
    } else if (bass?.id === track.id) {
      const rootPitch = noteAt(rootPitchClass, 28, 40);
      const fifthPitch = noteAt((rootPitchClass + 7) % 12, 28, 40);
      const pattern = template === "Folk acoustic" ? [0, 2] : [0, 1, 2, 3];
      pattern.forEach((beat) => {
        const pitch = beat % 2 === 0 ? rootPitch : fifthPitch;
        const note: SongCompositionEvent = { id: uid(), kind: "note", startBeat: beat, durationBeats: beat === 2 ? 0.85 : 0.72 };
        const stringIndex = track.tuning.findIndex((open) => pitch - open - track.capo >= 0 && pitch - open - track.capo <= 24);
        events.push({ ...note, midiPitches: [pitch], ...(stringIndex >= 0 ? { string: track.tuning.length - stringIndex, fret: pitch - track.tuning[stringIndex] - track.capo } : {}) });
      });
    } else if (drums?.id === track.id) {
      const kick = template === "R&B keys" ? 36 : 36;
      const snare = template === "R&B keys" ? 39 : 38;
      const hatBeats = template === "R&B keys" ? [0.5, 1.5, 2.5, 3.5] : Array.from({ length: 8 }, (_, index) => index / 2);
      [0, 2].forEach((beat) => events.push({ id: uid(), kind: "note", startBeat: beat, durationBeats: 0.25, midiPitches: [kick], velocity: beat === 0 ? 0.95 : 0.8 }));
      [1, 3].forEach((beat) => events.push({ id: uid(), kind: "note", startBeat: beat, durationBeats: 0.25, midiPitches: [snare], velocity: 0.82, accent: beat === 3 }));
      hatBeats.forEach((beat) => events.push({ id: uid(), kind: "note", startBeat: beat, durationBeats: 0.2, midiPitches: [42], velocity: 0.42 }));
    }
    return { id: uid(), events: events.sort((left, right) => left.startBeat - right.startBeat) };
  })]));

  const makeSection = (title: string, kind: SongCompositionSection["kind"], chords: string[]): SongCompositionSection => ({ id: uid(), title, kind, repeats: 1, measuresByTrack: buildPart(chords), notes: template === "R&B keys" ? "Try a relaxed pocket; leave space between the keys and bass." : "Use the starter groove as a sketch and reshape it to fit your song.", lyrics: "" });
  composition.sections = [makeSection("Verse", "verse", verse), makeSection("Chorus", "chorus", chorus)];
  return composition;
}

export function eventLabel(event: SongCompositionEvent) {
  return event.kind === "rest" ? "Rest" : event.kind === "chord" ? event.chord ?? "Chord" : event.midiPitches?.join(", ") ?? `String ${event.string}, fret ${event.fret}`;
}

export function samePitches(track: SongCompositionTrack, left: SongCompositionEvent, right: SongCompositionEvent) {
  return eventMidiPitches(track, left).slice().sort().join() === eventMidiPitches(track, right).slice().sort().join();
}
