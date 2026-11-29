import { explainPracticePriority, songChords, type LibrarySong, type SongCompositionMeasure, type SongInstrument, type SongPracticeProgress, type SongRecommendationFocus, type SongSection, type SongSectionBookmark } from "./songLibrary";

export type RepertoireCoverageDimension = { label: string; songs: number; percent: number };
export type RepertoireCoverage = { songCount: number; dimensions: Record<"keys" | "meters" | "techniques" | "instruments", RepertoireCoverageDimension[]> };

/** Summarize repertoire breadth in one bounded pass; counts each song once per category. */
export function deriveRepertoireCoverage(songs: LibrarySong[]): RepertoireCoverage {
  const totals = {
    keys: new Map<string, Set<string>>(),
    meters: new Map<string, Set<string>>(),
    techniques: new Map<string, Set<string>>(),
    instruments: new Map<string, Set<string>>(),
  };
  for (const song of songs.slice(0, 500)) {
    const add = (dimension: keyof typeof totals, label: string) => {
      const normalized = label.trim();
      if (!normalized) return;
      const bucket = totals[dimension].get(normalized) ?? new Set<string>();
      bucket.add(song.id);
      totals[dimension].set(normalized, bucket);
    };
    add("keys", song.key);
    add("meters", song.timeSignature);
    for (const variation of song.variations.slice(0, 16)) {
      add("keys", variation.key);
      add("meters", variation.timeSignature);
      add("techniques", variation.technique);
      add("instruments", variation.instrument ?? "guitar");
    }
  }
  const songCount = Math.min(500, songs.length);
  const dimensions = Object.fromEntries(Object.entries(totals).map(([dimension, buckets]) => [dimension, [...buckets].map(([label, ids]) => ({ label, songs: ids.size, percent: songCount ? Math.round(ids.size / songCount * 100) : 0 })).sort((left, right) => right.songs - left.songs || left.label.localeCompare(right.label)).slice(0, 12)])) as RepertoireCoverage["dimensions"];
  return { songCount, dimensions };
}

export type QuickPracticePick = { songId: string; title: string; variationId: string; sectionId: string; tuningId: string; minutes: number; score: number; reason: string };
export type QuickPracticeSetup = { minutes: 5 | 15 | 30 | 60; instrument: SongInstrument; tuningId?: string; focus: SongRecommendationFocus };

/** Pick a time-bounded set that fits the current instrument and gently favors a matching setup. */
export function recommendQuickPractice(progress: SongPracticeProgress[], songs: LibrarySong[], setup: QuickPracticeSetup, now = Date.now()): { picks: QuickPracticePick[]; totalMinutes: number } {
  const progressBySong = new Map(progress.map((item) => [item.songId, item]));
  const candidates = songs.slice(0, 500).flatMap((song) => {
    const instrumentVariations = song.variations.filter((item) => (item.instrument ?? "guitar") === setup.instrument);
    const variation = instrumentVariations.find((item) => setup.tuningId && item.tuningId === setup.tuningId) ?? instrumentVariations[0];
    if (!variation) return [];
    const history = progressBySong.get(song.id);
    const sectionsById = new Map(song.sections.map((section) => [section.id, section]));
    let weakestSectionId: string | undefined;
    let weakestMastery = Number.POSITIVE_INFINITY;
    for (const [sectionId, mastery] of Object.entries(history?.sectionMastery ?? {})) if (sectionsById.has(sectionId) && mastery < weakestMastery) { weakestSectionId = sectionId; weakestMastery = mastery; }
    let overdueSectionId: string | undefined;
    let earliestReview = Number.POSITIVE_INFINITY;
    for (const review of Object.values(history?.sectionReviews ?? {})) {
      const dueAt = Date.parse(review.dueAt);
      if (sectionsById.has(review.sectionId) && dueAt <= now && dueAt < earliestReview) { overdueSectionId = review.sectionId; earliestReview = dueAt; }
    }
    const focusSection = (weakestSectionId && sectionsById.get(weakestSectionId)) ?? (overdueSectionId && sectionsById.get(overdueSectionId)) ?? song.sections[0];
    if (!focusSection) return [];
    const minutes = Math.min(setup.minutes, Math.max(3, Math.min(8, 2 + Math.ceil(song.sections.length / 2))));
    const tuningMatches = !setup.tuningId || variation.tuningId === setup.tuningId;
    return [{ song, variation, sectionId: focusSection.id, minutes, tuningMatches }];
  });
  const priority = new Map(explainPracticePriority(progress, candidates.map((item) => item.song), now, 500, setup.focus).map((item) => [item.songId, item]));
  const ranked = candidates.sort((left, right) => {
    const leftScore = (priority.get(left.song.id)?.score ?? 0) + (left.tuningMatches ? 12 : 0);
    const rightScore = (priority.get(right.song.id)?.score ?? 0) + (right.tuningMatches ? 12 : 0);
    return rightScore - leftScore || left.song.title.localeCompare(right.song.title);
  });
  const picks: QuickPracticePick[] = [];
  let totalMinutes = 0;
  for (const item of ranked) {
    if (picks.length >= 10 || totalMinutes + item.minutes > setup.minutes) continue;
    const reasons = priority.get(item.song.id)?.reasons ?? [];
    const reason = [reasons[0], item.tuningMatches ? `${item.variation.tuningLabel ?? item.variation.tuningId} setup` : `switch to ${item.variation.tuningLabel ?? item.variation.tuningId}`].filter(Boolean).join(" · ");
    picks.push({ songId: item.song.id, title: item.song.title, variationId: item.variation.id, sectionId: item.sectionId, tuningId: item.variation.tuningId, minutes: item.minutes, score: (priority.get(item.song.id)?.score ?? 0) + (item.tuningMatches ? 12 : 0), reason });
    totalMinutes += item.minutes;
  }
  return { picks, totalMinutes };
}

const PITCH: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const chordRoot = (value: string) => value.match(/^([A-G](?:#|b)?)/)?.[1];
const keyParts = (value: string) => {
  const match = value.trim().match(/^([A-G](?:#|b)?)(?:m|min)?$/i);
  const root = match?.[1];
  return root && PITCH[root] !== undefined ? { tonic: PITCH[root], minor: /(?:m|min)$/i.test(value.trim()) } : undefined;
};
function degree(pitch: number, tonic: number, scale: number[]) {
  const delta = (pitch - tonic + 12) % 12;
  let nearest = 0;
  let distance = 12;
  for (let index = 0; index < scale.length; index++) {
    const signed = ((delta - scale[index] + 18) % 12) - 6;
    if (Math.abs(signed) < Math.abs(distance)) { nearest = index; distance = signed; }
  }
  return { index: nearest, accidental: distance === 1 ? "#" : distance === -1 ? "b" : "" };
}

/** Convert one chord symbol to movable number and Roman-numeral notation. */
export function chordFunctionLabels(chord: string, key: string) {
  const keyInfo = keyParts(key);
  const match = chord.trim().match(/^([A-G](?:#|b)?)(.*)$/);
  if (!keyInfo || !match || PITCH[match[1]] === undefined) return { nashville: chord, roman: chord, inKey: false, explanation: "Could not determine this chord or key spelling." };
  const scale = keyInfo.minor ? MINOR : MAJOR;
  const inKey = scale.includes((PITCH[match[1]] - keyInfo.tonic + 12) % 12);
  const root = degree(PITCH[match[1]], keyInfo.tonic, scale);
  const quality = match[2].split("/")[0];
  const isMinor = /^(?:m(?!aj)|min)/i.test(quality);
  const isDiminished = /(?:dim|°)/i.test(quality);
  const isAugmented = /(?:aug|\+)/i.test(quality);
  const extension = quality.replace(/^(?:m|min)(?!aj)/i, "").replace(/(?:dim|°|aug|\+)/ig, "");
  const base = ROMAN[root.index];
  const numeral = root.accidental + (isMinor || isDiminished ? base.toLowerCase() : base);
  const number = String(root.index + 1);
  const qualityMark = isDiminished ? "°" : isAugmented ? "+" : isMinor ? "m" : "";
  const slashBass = chord.trim().split("/")[1];
  const bassRoot = slashBass && chordRoot(slashBass);
  const bassDegree = bassRoot && PITCH[bassRoot] !== undefined ? degree(PITCH[bassRoot], keyInfo.tonic, scale) : undefined;
  const nashville = `${root.accidental}${number}${qualityMark}${extension}${bassDegree ? `/${bassDegree.accidental}${bassDegree.index + 1}` : ""}`;
  const roman = `${numeral}${isDiminished ? "°" : isAugmented ? "+" : ""}${extension}${bassDegree ? `/${bassDegree.accidental}${ROMAN[bassDegree.index]}` : ""}`;
  return { nashville, roman, inKey, explanation: inKey ? `The root fits the ${keyInfo.minor ? "minor" : "major"} scale for ${key}.` : `The root is chromatic relative to the ${keyInfo.minor ? "minor" : "major"} scale for ${key}; the label uses its nearest scale degree.` };
}

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/** Spell chord roots consistently without changing quality, extensions, or slash-bass structure. */
export function spellChordName(chord: string, spelling: "key" | "sharps" | "flats", key: string): string {
  const useFlats = spelling === "flats" || spelling === "key" && /b/.test(keyParts(key) ? key.trim() : "");
  const names = useFlats ? FLAT_NAMES : SHARP_NAMES;
  return chord.replace(/(^|\/)([A-G](?:#|b)?)/g, (whole, boundary: string, note: string) => PITCH[note] === undefined ? whole : `${boundary}${names[PITCH[note]]}`);
}

/** Convert an audio tap series in media seconds to a robust median BPM estimate. */
export function estimateTempoFromTaps(mediaSeconds: number[]): number | undefined {
  const taps = mediaSeconds.filter(Number.isFinite).slice(-8);
  if (taps.length < 3) return undefined;
  const gaps = taps.slice(1).map((time, index) => time - taps[index]).filter((gap) => gap >= 0.25 && gap <= 2);
  if (gaps.length < 2) return undefined;
  gaps.sort((left, right) => left - right);
  const middle = Math.floor(gaps.length / 2);
  const median = gaps.length % 2 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2;
  const bpm = Math.round(60 / median);
  return bpm >= 30 && bpm <= 240 ? bpm : undefined;
}

/** Song-clock position for a composition bookmark, used to align a local audio stem. */
export function songSecondsAtBookmark(song: LibrarySong, bookmark: SongSectionBookmark, bpm: number): number | undefined {
  const composition = song.composition;
  if (!composition || !Number.isFinite(bpm) || bpm < 30 || bpm > 240 || !bookmark.marker?.measure) return undefined;
  const targetIndex = composition.sections.findIndex((section) => section.id === bookmark.sectionId);
  if (targetIndex < 0) return undefined;
  const beatsPerBar = (signature: string | undefined) => Math.max(1, Math.min(32, Number(signature?.split("/")[0]) || 4));
  let totalBeats = 0;
  for (let index = 0; index <= targetIndex; index++) {
    const section = composition.sections[index];
    const measures = Math.max(0, ...Object.values(section.measuresByTrack).map((items) => items.length));
    const beats = beatsPerBar(section.timeSignature ?? composition.timeSignature);
    if (index === targetIndex) totalBeats += Math.max(0, bookmark.marker.measure - 1) * beats + Math.max(0, (bookmark.marker.beat ?? 1) - 1);
    else totalBeats += measures * beats * Math.max(1, section.repeats || 1);
  }
  return totalBeats * 60 / bpm;
}

/** Deterministic content checks. These flag review items; they never rewrite a song. */
export function auditSongArrangement(song: LibrarySong, variation?: LibrarySong["variations"][number]): string[] {
  const issues: string[] = [];
  if (!song.title.trim()) issues.push("Add a song title.");
  if (!song.artist.trim()) issues.push("Add an artist or mark it as traditional.");
  if (!/^[A-G](?:#|b)?(?:m|min|maj|major|minor)?$/i.test(song.key.trim())) issues.push("Review the key; use a note name such as C, F#, or Am.");
  const [meterTop, meterBottom, ...extraMeter] = song.timeSignature.split("/").map(Number);
  if (extraMeter.length || !Number.isInteger(meterTop) || meterTop < 1 || meterTop > 16 || ![2, 4, 8, 16].includes(meterBottom)) issues.push("Review the time signature; use a valid meter such as 4/4 or 6/8.");
  if (!Number.isFinite(song.bpm) || song.bpm < 30 || song.bpm > 240) issues.push("Review the tempo; practice tempo must be between 30 and 240 BPM.");
  const sections = song.sections ?? [];
  if (!sections.length) issues.push("Add at least one named section.");
  else if (sections.some((section) => !section.title.trim())) issues.push("One or more sections are missing a name.");
  const ids = sections.map((section) => section.id);
  if (new Set(ids).size !== ids.length) issues.push("Section IDs repeat; bookmarks may point to the wrong section.");
  const tabTunings = ({ standard: ["e", "b", "g", "d", "a", "e"], "drop-d": ["e", "b", "g", "d", "a", "d"], "open-g": ["d", "b", "g", "d", "g", "d"], "open-d": ["d", "a", "f#", "d", "a", "d"], ukulele: ["a", "e", "c", "g"], bass: ["g", "d", "a", "e"] } as Record<string, string[]>);
  const candidateVariations = variation ? [variation] : song.variations;
  const expectedTabTunings = [...new Map(candidateVariations.flatMap((item) => {
    const instrument = item.instrument ?? "guitar";
    const tuning = instrument === "ukulele" ? tabTunings.ukulele : instrument === "bass" ? tabTunings.bass : instrument === "guitar" ? tabTunings[item.tuningId] : undefined;
    return tuning ? [[tuning.join(" "), { tuning, label: item.tuningLabel ?? item.tuningId, instrument }] as const] : [];
  })).values()];
  sections.forEach((section) => {
    const meaningful = section.blocks.some((block) => Boolean(block.text?.trim() || block.lines?.some((line) => line.trim()) || block.chords?.some((chord) => chord.trim())));
    if (!meaningful) issues.push(`${section.title}: section has no lyric, chord, tab, or note content.`);
    if (section.blocks.some((block) => block.type === "tab" && (!block.lines?.length && !block.text?.trim() || (block.lines ?? [block.text ?? ""]).some((line) => line.length > 500 || /\b(?:25|[3-9]\d|\d{3,})\b/.test(line))))) issues.push(`${section.title}: review tab formatting or fret numbers; empty lines, very long lines, and frets above 24 are flagged.`);
    if (expectedTabTunings.length) for (const block of section.blocks.filter((item) => item.type === "tab")) {
      const lines = block.lines ?? block.text?.split(/\r?\n/) ?? [];
      const labels = lines.flatMap((line) => { const match = line.match(/^\s*([A-Ga-g](?:#|b)?)\s*[|:]/); return match ? [match[1].toLowerCase()] : []; });
      if (!labels.length) continue;
      const countMatches = expectedTabTunings.filter((candidate) => candidate.tuning.length === labels.length);
      if (!countMatches.length) issues.push(`${section.title}: tab has ${labels.length} labeled strings, which matches none of the stored variation tunings (${[...new Set(expectedTabTunings.map((candidate) => candidate.tuning.length))].join(", ")} strings).`);
      else if (!countMatches.some((candidate) => candidate.tuning.every((label, index) => label === labels[index]))) issues.push(`${section.title}: labeled tab strings (${labels.join(" ")}) do not match any stored variation tuning (${countMatches.map((candidate) => `${candidate.label} · ${candidate.tuning.join(" ")}`).join("; ")}).`);
    }
    const chords = section.blocks.flatMap((block) => block.chords ?? (block.type === "chords" ? block.text?.split(/[\s|]+/) ?? [] : []));
    if (chords.some((chord) => !/^[A-G](?:#|b)?(?:(?:maj|min|m|dim|aug|sus|add|no|omit)?[0-9+#b°()]*)?(?:\/[A-G](?:#|b)?)?$/.test(chord.trim()))) issues.push(`${section.title}: review a chord symbol the validator could not recognize.`);
  });
  const composition = song.composition;
  if (composition) composition.sections.forEach((section) => {
    const counts = Object.values(section.measuresByTrack).map((measures) => measures.length);
    if (counts.length > 1 && counts.some((count) => count !== counts[0])) issues.push(`${section.title}: tracks have different measure counts.`);
    if (!sections.some((item) => item.id === section.id)) issues.push(`${section.title}: composition section is not linked to a song section.`);
    const meter = section.timeSignature || composition.timeSignature;
    const [meterTop, meterBottom] = meter.split("/").map(Number);
    if (!Number.isInteger(meterTop) || ![2, 4, 8, 16].includes(meterBottom)) issues.push(`${section.title}: review the score meter before rehearsal.`);
    const expectedBeats = Number.isFinite(meterTop) && Number.isFinite(meterBottom) && meterBottom > 0 ? meterTop * 4 / meterBottom : 4;
    for (const [trackId, measures] of Object.entries(section.measuresByTrack)) {
      let repeatDepth = 0;
      measures.forEach((measure, index) => {
        if (measure.repeatStart) repeatDepth += 1;
        if (measure.repeatEnd && repeatDepth > 0) repeatDepth -= 1;
        const measureBeats = Math.max(0.25, Math.min(64, measure.beats ?? expectedBeats));
        for (const event of measure.events) if (event.startBeat < 0 || event.durationBeats <= 0 || event.startBeat + event.durationBeats > measureBeats + 0.001) {
          issues.push(`${section.title}: ${trackId} measure ${index + 1} has an event outside its ${Number(measureBeats.toFixed(2))}-beat bar.`);
          break;
        }
      });
      if (repeatDepth > 0) issues.push(`${section.title}: ${trackId} has a repeat start with no matching repeat end.`);
    }
    if (!counts.some((count) => count > 0)) issues.push(`${section.title}: add score measures or mark this section as text-only before shared playback.`);
  });
  if (!song.variations.length) issues.push("Add at least one practice variation.");
  const variationIds = song.variations.map((variation) => variation.id);
  if (new Set(variationIds).size !== variationIds.length) issues.push("Practice variation IDs repeat; selection may open the wrong arrangement.");
  for (const variation of song.variations) {
    if (!/^[A-G](?:#|b)?(?:m|min|maj|major|minor)?$/i.test(variation.key.trim())) issues.push(`${variation.name}: review the variation key.`);
    const [top, bottom, ...extra] = variation.timeSignature.split("/").map(Number);
    if (extra.length || !Number.isInteger(top) || top < 1 || top > 16 || ![2, 4, 8, 16].includes(bottom)) issues.push(`${variation.name}: review the variation time signature.`);
    if (!Number.isFinite(variation.bpm) || variation.bpm < 30 || variation.bpm > 240) issues.push(`${variation.name}: review the tempo; use 30–240 BPM.`);
    if (!Number.isInteger(variation.capo) || variation.capo < 0 || variation.capo > 12) issues.push(`${variation.name}: capo must be between 0 and 12.`);
  }
  const variationKeys = song.variations.map((variation) => `${variation.technique}:${variation.key}:${variation.timeSignature}:${variation.bpm}`);
  if (new Set(variationKeys).size < variationKeys.length) issues.push("Two variations share the same technique, key, meter, and tempo metadata.");
  return issues;
}

export type SongChordVocabularyInsights = {
  totalChords: number;
  familiarChords: number;
  coveragePercent: number;
  suggestions: Array<{ songId: string; title: string; familiar: string[]; newChords: string[]; score: number }>;
};

/** Recommend songs that reuse known chord shapes while introducing only a few new ones. */
export function deriveChordVocabularyInsights(songs: LibrarySong[], familiarChords: string[], limit = 5): SongChordVocabularyInsights {
  const key = (chord: string) => chord.trim().toLocaleLowerCase();
  const familiar = new Set(familiarChords.map(key).filter(Boolean));
  const allChords = [...new Set(songs.flatMap(songChords).map((chord) => chord.trim()).filter(Boolean))];
  const familiarInLibrary = allChords.filter((chord) => familiar.has(key(chord)));
  const suggestions = songs.flatMap((song) => {
    const chords = [...new Set(songChords(song).map((chord) => chord.trim()).filter(Boolean))];
    const known = chords.filter((chord) => familiar.has(key(chord)));
    const novel = chords.filter((chord) => !familiar.has(key(chord)));
    if (!novel.length || novel.length > 4) return [];
    const score = Math.max(0, 100 - Math.abs(novel.length - 2) * 18 + Math.min(known.length, 6) * 4 + Math.min(chords.length, 8));
    return [{ songId: song.id, title: song.title, familiar: known.slice(0, 8), newChords: novel.slice(0, 8), score }];
  }).sort((left, right) => right.score - left.score || left.title.localeCompare(right.title)).slice(0, Math.max(0, Math.min(20, limit)));
  return { totalChords: allChords.length, familiarChords: familiarInLibrary.length, coveragePercent: allChords.length ? Math.round(familiarInLibrary.length / allChords.length * 100) : 0, suggestions };
}

export type SongVoicingCompatibility = { status: "verified" | "reference-only" | "unavailable"; message: string };
/** Chord diagrams contain no per-tuning metadata, so only standard guitar shapes can be called verified. */
export function assessSongVoicingCompatibility(variation: LibrarySong["variations"][number] | undefined, shapes: readonly { frets: readonly number[] }[]): SongVoicingCompatibility {
  if (!shapes.length) return { status: "unavailable", message: "No authored chord-shape data is available for this voicing mode." };
  if (!variation) return { status: "reference-only", message: "Choose a variation to check these shapes against its instrument and tuning." };
  const instrument = variation.instrument ?? "guitar";
  if (instrument === "guitar" && variation.tuningId === "standard" && shapes.every((shape) => shape.frets.length === 6)) return { status: "verified", message: "Known six-string shapes match standard guitar tuning. Capo is treated as the movable nut." };
  return { status: "reference-only", message: `These chord diagrams are references only: ${instrument} in ${variation.tuningLabel ?? variation.tuningId} has no matching authored voicing metadata. Verify each shape before playing.` };
}

export type ScoreFollowerMeasure = { id: string; number: number; beats: number; chords: string[]; chordEvents: Array<{ chord: string; startBeat: number }>; lyrics: string[]; approximate: boolean };

/** Build a small, bounded score-following view from composition measures or an explicitly approximate chord sequence. */
export function buildScoreFollowerMeasures(song: LibrarySong, sectionId: string): ScoreFollowerMeasure[] {
  const section = song.sections.find((item) => item.id === sectionId);
  if (!section) return [];
  const compositionSection = song.composition?.sections.find((item) => item.id === sectionId);
  const composition = song.composition;
  if (composition && compositionSection) {
    const tracks = composition.tracks.filter((track) => !track.muted && track.instrument !== "vocals");
    const measuresByTrack = compositionSection.measuresByTrack;
    const baseCount = Math.max(0, ...tracks.map((track) => measuresByTrack[track.id]?.length ?? 0));
    const count = Math.min(128, baseCount * Math.max(1, compositionSection.repeats || 1));
    const beatCount = (measure: SongCompositionMeasure | undefined) => Math.max(1, Math.min(16, Math.round(measure?.beats || Number(compositionSection.timeSignature?.split("/")[0]) || Number(composition.timeSignature.split("/")[0]) || 4)));
    return Array.from({ length: count }, (_, index) => {
      const measureIndex = baseCount ? index % baseCount : index;
      const measures = tracks.flatMap((track) => measuresByTrack[track.id]?.[measureIndex] ? [measuresByTrack[track.id][measureIndex]] : []);
      const events = measures.flatMap((measure) => measure.events).sort((left, right) => left.startBeat - right.startBeat);
      const chordEvents = [...new Map(events.flatMap((event) => event.kind === "chord" && event.chord ? [[`${event.chord}:${event.startBeat}`, { chord: event.chord, startBeat: event.startBeat }] as const] : [])).values()];
      return {
        id: `${sectionId}-${index + 1}`,
        number: index + 1,
        beats: beatCount(measures[0]),
        chords: [...new Set(chordEvents.map((event) => event.chord))],
        chordEvents,
        lyrics: events.flatMap((event) => event.lyric?.trim() ? [event.lyric.trim()] : []).slice(0, 12),
        approximate: false,
      };
    });
  }
  const chordBlock = section.blocks.find((block) => block.type === "chords");
  const chords = (chordBlock?.chords ?? chordBlock?.text?.split(/[\s|]+/) ?? []).map((chord) => chord.trim()).filter(Boolean).slice(0, 128);
  const lyrics = section.blocks.filter((block) => block.type === "lyrics").flatMap((block) => block.lines ?? block.text?.split(/\r?\n/) ?? []).map((line) => line.trim()).filter(Boolean);
  const count = Math.max(chords.length, lyrics.length, 1);
  const beatCount = Math.max(1, Math.min(16, Number(song.timeSignature.split("/")[0]) || 4));
  return Array.from({ length: Math.min(128, count) }, (_, index) => ({ id: `${sectionId}-${index + 1}`, number: index + 1, beats: beatCount, chords: chords[index] ? [chords[index]] : [], chordEvents: chords[index] ? [{ chord: chords[index], startBeat: 0 }] : [], lyrics: lyrics[index] ? [lyrics[index]] : [], approximate: true }));
}

export type RecallPrompt = { sectionId: string; sectionTitle: string; question: string; answer: string };
export function buildSongRecallPrompts(song: LibrarySong, sectionId: string, kind: "lyrics" | "chords"): RecallPrompt[] {
  const section = song.sections.find((item) => item.id === sectionId);
  if (!section) return [];
  const answers = kind === "lyrics" ? lyricLines(section) : chordSequence(section);
  return answers.map((answer, index) => ({
    sectionId,
    sectionTitle: section.title,
    question: kind === "lyrics" ? `Recall lyric line ${index + 1} from ${section.title}.` : `Recall chord ${index + 1} in ${section.title}.`,
    answer,
  }));
}
function lyricLines(section: SongSection) {
  return section.blocks.flatMap((block) => block.type === "lyrics" ? (block.lines ?? block.text?.split(/\r?\n/) ?? []).map((line) => line.trim()).filter(Boolean) : []).slice(0, 100);
}
function chordSequence(section: SongSection) {
  const blockChords = section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? block.text?.split(/[\s|]+/) ?? [] : []);
  return [...new Set(blockChords.concat(section.blocks.flatMap((block) => block.type === "tab" ? block.chords ?? [] : [])).map((chord) => chord.trim()).filter(Boolean))].slice(0, 64);
}

