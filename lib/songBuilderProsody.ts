import type { SongComposition, SongCompositionTrack } from "./songLibrary";
import { measureQuarterBeats } from "./songBuilder";

export type LyricProsodyWord = {
  word: string;
  estimatedSyllables: number;
  measure: number;
  beat: number;
  stress: "likely stressed" | "usually light";
  stressValue: "light" | "stressed";
  rhymeKey?: string;
  rhymeSuggestions: string[];
  noteId?: string;
  suggestion?: string;
};

export type LyricRhymeLine = { line: number; ending: string; rhymeKey?: string; rhymesWith: number[]; suggestions: string[] };

const LIGHT_WORDS = new Set("a an and as at but by for from in into is it of on or the to was we you your i he she they them our their this that with so if no not do does be are am".split(" "));
const RHYME_FAMILIES: Record<string, string[]> = {
  "ight": ["light", "night", "bright", "sight", "right", "write", "flight", "tonight", "alright"],
  "ay": ["day", "away", "say", "stay", "way", "play", "gray", "away", "today"],
  "ove": ["love", "above", "dove", "glove"],
  "ame": ["name", "flame", "same", "game", "frame", "came"],
  "ore": ["more", "door", "before", "shore", "floor", "four"],
  "air": ["air", "care", "there", "share", "where", "prayer"],
  "own": ["down", "town", "sound", "around", "found", "ground"],
  "ee": ["me", "free", "see", "be", "key", "believe", "sea"],
  "ain": ["rain", "again", "remain", "pain", "chain", "train"],
  "old": ["old", "gold", "hold", "cold", "told", "fold"],
  "end": ["end", "bend", "friend", "send", "pretend", "defend"],
  "art": ["heart", "start", "part", "apart", "dark"],
  "oon": ["moon", "soon", "tune", "June", "room"],
  "ayt": ["wait", "late", "fate", "gate", "straight", "create"],
  "ore2": ["more", "door", "shore", "floor", "before"],
  "ace": ["face", "place", "grace", "space", "trace"],
  "oom": ["room", "bloom", "tomb", "gloom", "assume"],
  "and": ["hand", "land", "stand", "understand", "planned"],
  "ell": ["well", "tell", "fell", "spell", "dwell"],
  "ue": ["true", "blue", "through", "you", "new"]
};
const RHYME_INDEX = new Map(Object.entries(RHYME_FAMILIES).flatMap(([key, words]) => words.map((word) => [word.toLowerCase(), key] as const)));
const cleanWord = (word: string) => word.toLowerCase().replace(/[^a-z']/g, "");

/** A transparent heuristic for English lyric fit; it never rewrites a user's lyric. */
export function reviewLyricProsody(composition: SongComposition, sectionId: string, track: SongCompositionTrack) {
  const section = composition.sections.find((item) => item.id === sectionId);
  if (!section) return { words: [] as LyricProsodyWord[], syllables: 0, notes: 0, rhymeLines: [] as LyricRhymeLine[], summary: "Select a section to review lyric timing." };
  const text = (section.lyrics ?? "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const overrides = new Map((composition.lyricPronunciations ?? []).map((item) => [cleanWord(item.word), item]));
  const noteEvents = (section.measuresByTrack[track.id] ?? []).flatMap((measure, measureIndex) => measure.events
    .filter((event) => event.kind === "note" && (event.midiPitches?.length || event.string !== undefined))
    .sort((left, right) => left.startBeat - right.startBeat)
    .map((event) => ({ event, measureIndex })));
  if (!words.length) return { words: [] as LyricProsodyWord[], syllables: 0, notes: noteEvents.length, rhymeLines: [] as LyricRhymeLine[], summary: "Add section lyrics to review syllable fit and word stress." };
  const estimated = words.map((word) => {
    const key = cleanWord(word);
    const override = overrides.get(key);
    return { word, count: override?.syllables ?? countSyllables(word), override, rhymeKey: override?.rhymeKey || RHYME_INDEX.get(key) };
  });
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
  const review = estimated.map(({ word, count, override, rhymeKey }, index): LyricProsodyWord => {
    const noteIndex = noteEvents.length ? Math.min(noteEvents.length - 1, Math.floor((index + 0.25) * noteEvents.length / words.length)) : -1;
    const note = noteEvents[noteIndex];
    const beat = note?.event.startBeat ?? index * barBeats / Math.max(1, words.length);
    const measure = note ? note.measureIndex + 1 : 1;
    const stressValue: LyricProsodyWord["stressValue"] = override?.stress ?? (LIGHT_WORDS.has(cleanWord(word)) ? "light" : "stressed");
    const stress: LyricProsodyWord["stress"] = stressValue === "light" ? "usually light" : "likely stressed";
    const strong = beatIsStrong(beat);
    const suggestion = count > 1 && note ? `${count} estimated syllables share one note; split or sustain them deliberately.`
      : stress === "likely stressed" && !strong && note ? `Likely stressed word begins on a weak beat; try moving it toward beat 1${meter === "4/4" ? " or 3" : ""}.`
      : undefined;
    const rhymeSuggestions = rhymeKey ? (RHYME_FAMILIES[rhymeKey] ?? []).filter((candidate) => candidate.toLowerCase() !== cleanWord(word)).slice(0, 5) : [];
    return { word, estimatedSyllables: count, measure, beat: Number((beat + 1).toFixed(2)), stress, stressValue, rhymeKey, rhymeSuggestions, noteId: note?.event.id, suggestion };
  });
  const rhymeLines = (section.lyrics ?? "").split(/\r?\n/).flatMap((line, index): LyricRhymeLine[] => {
    const ending = line.trim().split(/\s+/).at(-1)?.replace(/[^a-z']/gi, "") ?? "";
    if (!ending) return [];
    const key = overrides.get(cleanWord(ending))?.rhymeKey || RHYME_INDEX.get(cleanWord(ending));
    return [{ line: index + 1, ending, rhymeKey: key, rhymesWith: key ? (section.lyrics ?? "").split(/\r?\n/).flatMap((other, otherIndex) => {
      const otherEnding = other.trim().split(/\s+/).at(-1)?.replace(/[^a-z']/gi, "") ?? "";
      const otherKey = overrides.get(cleanWord(otherEnding))?.rhymeKey || RHYME_INDEX.get(cleanWord(otherEnding));
      return otherIndex !== index && otherKey === key ? [otherIndex + 1] : [];
    }) : [], suggestions: key ? (RHYME_FAMILIES[key] ?? []).filter((word) => word.toLowerCase() !== cleanWord(ending)).slice(0, 6) : [] }];
  });
  const density = noteEvents.length ? `${syllables} estimated syllables across ${noteEvents.length} melody notes` : `${syllables} estimated syllables; add melody notes to compare them with the beat`;
  const warningCount = review.filter((item) => item.suggestion).length;
  const rhymeCount = rhymeLines.filter((line) => line.rhymesWith.length).length;
  return { words: review, syllables, notes: noteEvents.length, rhymeLines, summary: `${density}. ${warningCount ? `${warningCount} phrasing point${warningCount === 1 ? "" : "s"} to review.` : "No obvious stress conflicts in this rough pass."} ${rhymeCount ? `${rhymeCount} line ending${rhymeCount === 1 ? "" : "s"} match another line in the rough rhyme guide.` : "Rhyme suggestions are approximate; say them aloud before choosing."}` };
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
