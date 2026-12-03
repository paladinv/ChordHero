import { buildSongTimeline } from "./songBuilder";
import { transposeChord, type LibrarySong, type SongRecordingChordFeedback, type SongRecordingMeasureFeedback, type SongRehearsalOutcome, type SongSetlist, type SongSetlistEntry, type SongSetlistRunReview, type SongVariation } from "./songLibrary";
import { auditSongArrangement } from "./songLibraryLearning";

const PITCH_CLASS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const PITCH_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

function pitchForChord(chord: string) {
  const match = chord.trim().match(/^([A-G](?:#|b)?)/i);
  return match ? PITCH_CLASS[match[1][0].toUpperCase() + match[1].slice(1)] : undefined;
}

function pitchForKey(key: string) {
  const match = key.trim().match(/^([A-G](?:#|b)?)/i);
  return match ? PITCH_CLASS[match[1][0].toUpperCase() + match[1].slice(1)] : undefined;
}

function resolveVariation(song: LibrarySong, entry?: SongSetlistEntry): SongVariation | undefined {
  return song.variations.find((variation) => variation.id === entry?.variationId) ?? song.variations[0];
}

function chordsAtMeasure(song: LibrarySong, sectionId: string, measureNumber: number): string[] {
  const compositionSection = song.composition?.sections.find((section) => section.id === sectionId);
  if (compositionSection) {
    const index = Math.max(0, measureNumber - 1);
    return song.composition!.tracks.flatMap((track) => compositionSection.measuresByTrack[track.id]?.[index]?.events
      .filter((event) => event.kind === "chord" && event.chord)
      .sort((left, right) => left.startBeat - right.startBeat)
      .map((event) => event.chord!) ?? []);
  }
  const section = song.sections.find((item) => item.id === sectionId);
  const chords = section?.blocks.filter((block) => block.type === "chords").flatMap((block) => block.chords ?? []) ?? [];
  const index = Math.max(0, measureNumber - 1);
  return chords.slice(index, index + 1);
}

export type MedleySeamPlan = {
  fromSongId: string;
  toSongId: string;
  fromTitle: string;
  toTitle: string;
  fromSectionId: string;
  fromSectionTitle: string;
  fromMeasure: number;
  toSectionId: string;
  toSectionTitle: string;
  toMeasure: number;
  fromChord?: string;
  toChord?: string;
  fromBpm: number;
  toBpm: number;
  rootMotion?: number;
  sharedChordTones: number;
  note: string;
};

/** Expected chord per bar for opt-in local harmonic review. Text-only charts are marked as estimates. */
export function expectedChordProgressionForSection(song: LibrarySong, sectionId: string | undefined, maxMeasures = 16): { chords: string[]; source: "score-bars" | "text-progression" | "unavailable" } {
  const limit = Math.max(1, Math.min(16, Math.round(maxMeasures) || 16));
  if (song.composition && sectionId && song.composition.sections.some((section) => section.id === sectionId)) {
    const timeline = buildSongTimeline(song, sectionId, 1, limit);
    const chords = timeline.bars.slice(0, limit).map((bar) => bar.events
      .filter((event) => event.event.kind === "chord" && event.event.chord)
      .sort((left, right) => left.at - right.at)[0]?.event.chord ?? "").filter(Boolean);
    return { chords, source: chords.length ? "score-bars" : "unavailable" };
  }
  const section = song.sections.find((item) => item.id === sectionId);
  const chords = (section?.blocks ?? []).filter((block) => block.type === "chords").flatMap((block) => block.chords ?? []).map((chord) => chord.trim()).filter(Boolean).slice(0, limit);
  return { chords, source: chords.length ? "text-progression" : "unavailable" };
}

/** Performs a user-requested, bounded local harmonic estimate; no raw audio leaves this browser. */
export async function analyzeRecordingChordFeedback(song: LibrarySong, sectionId: string | undefined, tempoBpm: number, meter: string, blob: Blob): Promise<{ analysis: import("./songRecordingAnalysis").RecordingAnalysis; evidence: SongRecordingChordFeedback[]; score?: number; note: string } | undefined> {
  const expected = expectedChordProgressionForSection(song, sectionId, 16);
  if (!expected.chords.length || blob.size > 25 * 1024 * 1024) return undefined;
  const { analyzePracticeRecording } = await import("./songRecordingAnalysis");
  const analysis = await analyzePracticeRecording(blob, { referenceBpm: Math.max(40, Math.min(240, tempoBpm)), expectedChordProgression: expected.chords, subdivisionsPerBeat: 1, pitchScoringMode: "quality", meter, maxDurationMs: 120_000 }, 96);
  const match = meter.match(/^(\d{1,2})\/(\d{1,2})$/);
  const beatsPerMeasure = Math.max(1, Math.min(16, Number(match?.[1]) || 4));
  const evidence = analysis.harmonicEvidence.slice(0, 16).map((item) => ({ measureIndex: Math.floor(item.step / beatsPerMeasure) + 1, beatIndex: item.step % beatsPerMeasure + 1, expectedChord: item.expectedChord, detectedChord: item.detectedChord, confidence: Math.max(0, Math.min(100, Math.round(item.confidence))), signatureMatch: item.signatureMatch }));
  if (!evidence.length) return { analysis, evidence: [], note: "No sufficiently clear chord sample was available. Try a quieter room or a closer microphone; this is only a harmonic-template estimate." };
  const sourceNote = expected.source === "text-progression" ? " Plain-text chord lists are provisionally treated as one chord per bar." : " Score bars supply the expected chord.";
  const reliability = analysis.scoreReliability === "reliable" && analysis.chordAccuracyScore !== null;
  return { analysis, evidence, score: reliability ? analysis.chordAccuracyScore ?? undefined : undefined, note: `Local harmonic-template estimates sampled at most 16 beats. ${reliability ? "Signal quality was adequate for a rough score." : "Signal quality or timing coverage was too limited for an aggregate score."} These estimates are not guaranteed polyphonic chord recognition; listen back to verify.${sourceNote}` };
}

/** Analyze the selected written bars; this reports musical candidates, not an automatic arrangement edit. */
export function createMedleySeamPlan(fromSong: LibrarySong, fromEntry: SongSetlistEntry, fromSectionId: string, fromMeasure: number, toSong: LibrarySong, toEntry: SongSetlistEntry, toSectionId: string, toMeasure: number): MedleySeamPlan {
  const fromSection = fromSong.sections.find((section) => section.id === fromSectionId);
  const toSection = toSong.sections.find((section) => section.id === toSectionId);
  const fromVariation = resolveVariation(fromSong, fromEntry);
  const toVariation = resolveVariation(toSong, toEntry);
  let fromChord = chordsAtMeasure(fromSong, fromSectionId, fromMeasure).at(-1);
  let toChord = chordsAtMeasure(toSong, toSectionId, toMeasure)[0];
  const fromShift = fromVariation && pitchForKey(fromSong.key) !== undefined && pitchForKey(fromVariation.key) !== undefined ? pitchForKey(fromVariation.key)! - pitchForKey(fromSong.key)! : 0;
  const toShift = toVariation && pitchForKey(toSong.key) !== undefined && pitchForKey(toVariation.key) !== undefined ? pitchForKey(toVariation.key)! - pitchForKey(toSong.key)! : 0;
  if (fromChord && fromShift) fromChord = transposeChord(fromChord, fromShift);
  if (toChord && toShift) toChord = transposeChord(toChord, toShift);
  const fromBpm = Math.max(40, Math.min(240, Math.round(fromEntry.performance?.tempo ?? fromVariation?.bpm ?? fromSong.bpm)));
  const toBpm = Math.max(40, Math.min(240, Math.round(toEntry.performance?.tempo ?? toVariation?.bpm ?? toSong.bpm)));
  let rootMotion: number | undefined;
  let sharedChordTones = 0;
  if (fromChord && toChord) {
    const fromRoot = pitchForChord(fromChord);
    const toRoot = pitchForChord(toChord);
    if (fromRoot !== undefined && toRoot !== undefined) rootMotion = (toRoot - fromRoot + 12) % 12;
    const tones = (chord: string) => {
      const root = pitchForChord(chord);
      if (root === undefined) return new Set<number>();
      const quality = chord.slice(chord.match(/^([A-G](?:#|b)?)/i)?.[0].length ?? 0).toLowerCase();
      const intervals = quality.startsWith("dim") ? [0, 3, 6] : quality.startsWith("m7") ? [0, 3, 7, 10] : quality.startsWith("maj7") ? [0, 4, 7, 11] : quality.startsWith("7") ? [0, 4, 7, 10] : quality.startsWith("m") && !quality.startsWith("maj") ? [0, 3, 7] : quality.startsWith("sus2") ? [0, 2, 7] : quality.startsWith("sus4") ? [0, 5, 7] : [0, 4, 7];
      return new Set(intervals.map((interval) => (root + interval) % 12));
    };
    const toTones = tones(toChord);
    sharedChordTones = [...tones(fromChord)].filter((pitch) => toTones.has(pitch)).length;
  }
  const motionLabel = rootMotion === undefined ? "review the chord connection by ear" : rootMotion === 0 ? "same-root pivot" : rootMotion === 1 || rootMotion === 11 ? "semitone voice-leading candidate" : rootMotion === 2 || rootMotion === 10 ? "whole-step root motion" : rootMotion === 5 || rootMotion === 7 ? "fourth/fifth root motion" : `${Math.min(rootMotion, 12 - rootMotion)}-semitone root motion`;
  const tempoNote = fromBpm === toBpm ? `Keep the pulse at ${fromBpm} BPM` : `Bridge ${fromBpm} → ${toBpm} BPM with a short vamp or count-in`;
  const note = `Medley seam: ${fromSection?.title ?? "ending"} bar ${Math.max(1, fromMeasure)}${fromChord ? ` (${fromChord})` : ""} → ${toSection?.title ?? "intro"} bar ${Math.max(1, toMeasure)}${toChord ? ` (${toChord})` : ""}; ${motionLabel}${sharedChordTones ? ` · ${sharedChordTones} shared triad tone(s)` : ""}. ${tempoNote}.`;
  return { fromSongId: fromSong.id, toSongId: toSong.id, fromTitle: fromSong.title, toTitle: toSong.title, fromSectionId, fromSectionTitle: fromSection?.title ?? "Section", fromMeasure: Math.max(1, Math.min(512, Math.round(fromMeasure) || 1)), toSectionId, toSectionTitle: toSection?.title ?? "Section", toMeasure: Math.max(1, Math.min(512, Math.round(toMeasure) || 1)), fromChord, toChord, fromBpm, toBpm, rootMotion, sharedChordTones, note };
}

export function saveMedleySeamNote(state: import("./songLibrary").SongLibraryState, setlistId: string, nextEntryIndex: number, note: string) {
  return { ...state, setlists: state.setlists.map((setlist) => {
    if (setlist.id !== setlistId || !setlist.entries[nextEntryIndex]) return setlist;
    const marker = "Medley seam:";
    const prior = setlist.entries[nextEntryIndex].changeNotes?.split(/\r?\n/).filter((line) => !line.trim().startsWith(marker)) ?? [];
    const changeNotes = [...prior.filter((line) => line.trim()), note.slice(0, 400)].join("\n").slice(0, 600);
    return { ...setlist, entries: setlist.entries.map((entry, index) => index === nextEntryIndex ? { ...entry, changeNotes } : entry), updatedAt: new Date().toISOString() };
  }) };
}

function buildCoachStepRanges(song: LibrarySong) {
  const ranges = new Map<string, { start: number; end: number }>();
  if (!song.composition) return ranges;
  let cursor = 0;
  for (const section of song.composition.sections) {
    const count = Math.max(0, ...Object.values(section.measuresByTrack).map((items) => items.length));
    for (let measureIndex = 0; measureIndex < count; measureIndex += 1) {
      const chords = song.composition.tracks.reduce((total, track) => total + (section.measuresByTrack[track.id]?.[measureIndex]?.events.filter((event) => event.kind === "chord").length ?? 0), 0);
      if (chords) ranges.set(`${section.id}:${measureIndex}`, { start: cursor, end: cursor + chords - 1 });
      cursor += chords;
    }
  }
  return ranges;
}

function barActivity(waveform: readonly number[], startMs: number, durationMs: number, recordingDurationMs: number) {
  if (!waveform.length || recordingDurationMs <= 0 || durationMs <= 0) return 0;
  const first = Math.max(0, Math.floor(startMs / recordingDurationMs * waveform.length));
  const last = Math.min(waveform.length, Math.max(first + 1, Math.ceil((startMs + durationMs) / recordingDurationMs * waveform.length)));
  let total = 0;
  for (let index = first; index < last; index += 1) total += Math.max(0, Math.min(1, waveform[index] || 0));
  return Math.round(total / Math.max(1, last - first) * 100);
}

/** Maps onsets to score bars locally. Activity-only mode avoids inventing missed notes for songs without a score. */
export function reviewRecordingByMeasure(song: LibrarySong, sectionId: string | undefined, onsetTimesMs: readonly number[], durationMs: number, waveform: readonly number[], tempoBpm?: number): SongRecordingMeasureFeedback[] {
  const duration = Math.max(0, Math.min(86_400_000, Number(durationMs) || 0));
  if (!duration) return [];
  const onsets = onsetTimesMs.filter((time) => Number.isFinite(time) && time >= 0 && time <= duration).slice(0, 20_000).sort((left, right) => left - right);
  const composition = song.composition;
  if (!composition) {
    const section = song.sections.find((item) => item.id === sectionId);
    const variation = song.variations.find((item) => item.bpm === tempoBpm) ?? song.variations[0];
    const bpm = Math.max(30, Math.min(240, Number(tempoBpm) || variation?.bpm || song.bpm || 90));
    const meter = variation?.timeSignature ?? song.timeSignature;
    const [top = 4, bottom = 4] = meter.split("/").map(Number);
    const barMs = Math.max(250, Math.min(12_000, top * (4 / (bottom || 4)) * 60_000 / bpm));
    const title = section?.title ?? "Whole song";
    const id = section?.id ?? "whole-song";
    const count = Math.min(256, Math.max(1, Math.ceil(duration / barMs)));
    let onsetIndex = 0;
    return Array.from({ length: count }, (_, index) => {
      const startMs = index * barMs;
      const endMs = Math.min(duration, startMs + barMs);
      while (onsetIndex < onsets.length && onsets[onsetIndex] < startMs) onsetIndex += 1;
      let observed = 0;
      while (onsetIndex < onsets.length && onsets[onsetIndex] < endMs) { observed += 1; onsetIndex += 1; }
      return { sectionId: id, sectionTitle: title, measureIndex: index + 1, repeat: 1, startMs: Math.round(startMs), durationMs: Math.max(1, Math.round(endMs - startMs)), mode: "activity-only" as const, expectedAttacks: 0, matchedAttacks: observed, missedAttacks: 0, earlyAttacks: 0, lateAttacks: 0, chordChanges: 0, matchedChordChanges: 0, activityPercent: barActivity(waveform, startMs, endMs - startMs, duration) };
    });
  }
  const scale = Math.max(0.25, Math.min(4, (Number(tempoBpm) || composition.bpm) / Math.max(1, composition.bpm)));
  const timeline = buildSongTimeline(song, sectionId, scale, 256);
  const bars = timeline.bars.slice(0, 256).filter((bar) => bar.startsAt * 1000 < duration);
  const hasWrittenAttacks = bars.some((bar) => bar.events.some((event) => event.event.kind !== "rest" && event.event.durationBeats > 0));
  if (!hasWrittenAttacks) return reviewRecordingByMeasure({ ...song, composition: undefined }, sectionId, onsets, duration, waveform, tempoBpm);
  const stepRanges = buildCoachStepRanges(song);
  let onsetCursor = 0;
  return bars.map((bar) => {
    const startMs = Math.max(0, Math.round(bar.startsAt * 1000));
    const durationBarMs = Math.max(1, Math.round(bar.duration * 1000));
    const relevant = bar.events.filter((event) => event.event.kind !== "rest" && event.event.durationBeats > 0 && event.at * 1000 < duration);
    const targets: Array<{ at: number; chord: boolean }> = [];
    for (const event of relevant.sort((left, right) => left.at - right.at)) {
      const previous = targets.at(-1);
      if (previous && event.at - previous.at <= 0.075) previous.chord ||= event.event.kind === "chord";
      else targets.push({ at: event.at, chord: event.event.kind === "chord" });
    }
    const offsets: number[] = [];
    let matched = 0;
    let early = 0;
    let late = 0;
    let chordChanges = 0;
    let matchedChordChanges = 0;
    const toleranceMs = Math.max(90, Math.min(240, (60_000 / Math.max(30, bar.bpm)) * 0.33));
    for (const target of targets) {
      const isChord = target.chord;
      if (isChord) chordChanges += 1;
      const targetMs = target.at * 1000;
      while (onsetCursor < onsets.length && onsets[onsetCursor] < targetMs - toleranceMs) onsetCursor += 1;
      let selected = -1;
      if (onsetCursor < onsets.length && onsets[onsetCursor] <= targetMs + toleranceMs) selected = onsetCursor;
      if (onsetCursor > 0 && onsetCursor - 1 < onsets.length && Math.abs(onsets[onsetCursor - 1] - targetMs) <= toleranceMs && (selected < 0 || Math.abs(onsets[onsetCursor - 1] - targetMs) < Math.abs(onsets[selected] - targetMs))) selected = onsetCursor - 1;
      if (selected < 0) continue;
      const offset = Math.round(onsets[selected] - targetMs);
      offsets.push(offset);
      matched += 1;
      if (isChord) matchedChordChanges += 1;
      if (offset < -35) early += 1;
      else if (offset > 35) late += 1;
      onsetCursor = selected + 1;
    }
    const range = stepRanges.get(`${bar.sectionId}:${bar.measureIndex}`);
    return { sectionId: bar.sectionId, sectionTitle: bar.sectionTitle, measureIndex: bar.measureIndex + 1, repeat: bar.repeat, startMs, durationMs: Math.max(1, Math.min(durationBarMs, duration - startMs)), mode: "score-aligned" as const, expectedAttacks: targets.length, matchedAttacks: matched, missedAttacks: Math.max(0, targets.length - matched), earlyAttacks: early, lateAttacks: late, chordChanges, matchedChordChanges, meanOffsetMs: offsets.length ? Math.round(offsets.reduce((total, value) => total + value, 0) / offsets.length) : undefined, activityPercent: barActivity(waveform, startMs, durationBarMs, duration), ...(range ? { coachStepStart: range.start, coachStepEnd: range.end } : {}) };
  });
}

export function buildArrangementReadiness(song: LibrarySong) {
  return auditSongArrangement(song).map((detail, index) => ({ id: `${song.id}-readiness-${index}`, detail, sectionId: song.sections.find((section) => detail.startsWith(`${section.title}:`))?.id, measureIndex: Number(detail.match(/\bmeasure\s+(\d+)/i)?.[1]) || undefined }));
}

export function setlistRunResult(plannedSeconds: number, actualSeconds: number): SongRehearsalOutcome["result"] {
  if (!(plannedSeconds > 0) || !(actualSeconds > 0)) return "mixed";
  const variance = Math.abs(actualSeconds - plannedSeconds) / plannedSeconds;
  return variance <= 0.1 ? "smooth" : variance <= 0.25 ? "mixed" : "rough";
}

export function createSetlistRunReview(plannedSeconds: number, actualSeconds: number, transitionDurationsSeconds: number[], stops: number, restarts: number, completedSongs: number): SongSetlistRunReview {
  return { plannedDurationSeconds: Math.max(0, Math.min(86_400, Math.round(plannedSeconds))), actualDurationSeconds: Math.max(0, Math.min(86_400, Math.round(actualSeconds))), transitionDurationsSeconds: transitionDurationsSeconds.slice(0, 100).map((value) => Math.max(0, Math.min(3600, Math.round(value)))), stops: Math.max(0, Math.min(100, Math.round(stops))), restarts: Math.max(0, Math.min(100, Math.round(restarts))), completedSongs: Math.max(0, Math.min(100, Math.round(completedSongs))) };
}

export function summarizeSetlistRunReviews(outcomes: readonly SongRehearsalOutcome[]): { count: number; plannedSeconds: number; actualSeconds: number; averageVariancePercent: number; averageTransitionSeconds: number; stops: number } | undefined {
  const runs = outcomes.filter((item) => item.runReview).slice(0, 24);
  if (!runs.length) return undefined;
  const plannedSeconds = runs.reduce((sum, item) => sum + (item.runReview?.plannedDurationSeconds ?? 0), 0);
  const actualSeconds = runs.reduce((sum, item) => sum + (item.runReview?.actualDurationSeconds ?? 0), 0);
  const variance = runs.reduce((sum, item) => {
    const review = item.runReview!;
    return sum + (review.plannedDurationSeconds ? Math.abs(review.actualDurationSeconds - review.plannedDurationSeconds) / review.plannedDurationSeconds : 0);
  }, 0) / runs.length;
  const transitions = runs.flatMap((item) => item.runReview?.transitionDurationsSeconds ?? []);
  return { count: runs.length, plannedSeconds: Math.round(plannedSeconds / runs.length), actualSeconds: Math.round(actualSeconds / runs.length), averageVariancePercent: Math.round(variance * 100), averageTransitionSeconds: transitions.length ? Math.round(transitions.reduce((sum, value) => sum + value, 0) / transitions.length) : 0, stops: Math.round(runs.reduce((sum, item) => sum + (item.runReview?.stops ?? 0), 0) / runs.length) };
}

export function entryTempo(song: LibrarySong | undefined, entry?: SongSetlistEntry) {
  if (!song) return 90;
  return Math.max(40, Math.min(240, Math.round(entry?.performance?.tempo ?? resolveVariation(song, entry)?.bpm ?? song.bpm)));
}

export function sectionMeasureCount(song: LibrarySong | undefined, sectionId: string | undefined) {
  if (!song || !sectionId) return 1;
  const composition = song.composition?.sections.find((section) => section.id === sectionId);
  return Math.max(1, Math.min(512, composition ? Math.max(0, ...Object.values(composition.measuresByTrack).map((items) => items.length)) : song.sections.find((section) => section.id === sectionId)?.blocks.filter((block) => block.type === "chords").reduce((sum, block) => sum + (block.chords?.length ?? 0), 0) || 1));
}

export function previewPitchForChord(chord: string | undefined) {
  const pitch = chord ? pitchForChord(chord) : undefined;
  return pitch === undefined ? PITCH_NAMES[0] : PITCH_NAMES[pitch];
}

