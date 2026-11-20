import type { SongComposition, SongCompositionTrack } from "./songLibrary";
import { measureQuarterBeats } from "./songBuilder";

export type LyricProsodyWord = {
  word: string;
  estimatedSyllables: number;
  measure: number;
  beat: number;
  stress: "likely stressed" | "usually light";
  noteId?: string;
  suggestion?: string;
};

const LIGHT_WORDS = new Set("a an and as at but by for from in into is it of on or the to was we you your i he she they them our their this that with so if no not do does be are am".split(" "));

/** A transparent heuristic for English lyric fit; it never rewrites a user's lyric. */
export function reviewLyricProsody(composition: SongComposition, sectionId: string, track: SongCompositionTrack) {
  const section = composition.sections.find((item) => item.id === sectionId);
  if (!section) return { words: [] as LyricProsodyWord[], syllables: 0, notes: 0, summary: "Select a section to review lyric timing." };
  const text = (section.lyrics ?? "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const noteEvents = (section.measuresByTrack[track.id] ?? []).flatMap((measure, measureIndex) => measure.events
    .filter((event) => event.kind === "note" && (event.midiPitches?.length || event.string !== undefined))
    .sort((left, right) => left.startBeat - right.startBeat)
    .map((event) => ({ event, measureIndex })));
  if (!words.length) return { words: [] as LyricProsodyWord[], syllables: 0, notes: noteEvents.length, summary: "Add section lyrics to review syllable fit and word stress." };
  const estimated = words.map((word) => ({ word, count: countSyllables(word) }));
  const syllables = estimated.reduce((total, item) => total + item.count, 0);
  const meter = section.timeSignature ?? composition.timeSignature;
  const barBeats = measureQuarterBeats(meter);
  const beatIsStrong = (beat: number) => {
    const within = ((beat % barBeats) + barBeats) % barBeats;
    if (within < 0.12) return true;
    if (meter === "4/4" && Math.abs(within - 2) < 0.12) return true;
    if (meter === "6/8" && Math.abs(within - 1.5) < 0.12) return true;
    return false;
  };
  const review = estimated.map(({ word, count }, index): LyricProsodyWord => {
    const noteIndex = noteEvents.length ? Math.min(noteEvents.length - 1, Math.floor((index + 0.25) * noteEvents.length / words.length)) : -1;
    const note = noteEvents[noteIndex];
    const beat = note?.event.startBeat ?? index * barBeats / Math.max(1, words.length);
    const measure = note ? note.measureIndex + 1 : 1;
    const stress: LyricProsodyWord["stress"] = LIGHT_WORDS.has(word.toLowerCase().replace(/[^a-z']/g, "")) ? "usually light" : "likely stressed";
    const strong = beatIsStrong(beat);
    const suggestion = count > 1 && note ? `${count} estimated syllables share one note; split or sustain them deliberately.`
      : stress === "likely stressed" && !strong && note ? `Likely stressed word begins on a weak beat; try moving it toward beat 1${meter === "4/4" ? " or 3" : ""}.`
      : undefined;
    return { word, estimatedSyllables: count, measure, beat: Number((beat + 1).toFixed(2)), stress, noteId: note?.event.id, suggestion };
  });
  const density = noteEvents.length ? `${syllables} estimated syllables across ${noteEvents.length} melody notes` : `${syllables} estimated syllables; add melody notes to compare them with the beat`;
  const warningCount = review.filter((item) => item.suggestion).length;
  return { words: review, syllables, notes: noteEvents.length, summary: `${density}. ${warningCount ? `${warningCount} phrasing point${warningCount === 1 ? "" : "s"} to review.` : "No obvious stress conflicts in this rough pass."}` };
}

function countSyllables(raw: string) {
  const word = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (!word) return 1;
  const groups = word.match(/[aeiouy]+/g) ?? [];
  let count = Math.max(1, groups.length);
  if (word.length > 3 && /e$/.test(word) && !/(?:le|ye)$/.test(word) && count > 1) count -= 1;
  if (/ed$/.test(word) && !/(?:ted|ded)$/.test(word) && count > 1) count -= 1;
  return count;
}
