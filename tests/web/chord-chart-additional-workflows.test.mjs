import assert from "node:assert/strict";
import test from "node:test";
import { buildChordChartMidi, chordSymbolMidiNotes } from "../../lib/chordChartMidi.ts";
import { analyzeInstrumentPartFit, normalizeSavedInstrumentParts, savedPartVoicingMidiNotes } from "../../lib/chordChartParts.ts";
import { editAudioSegment, mergeAudioSegmentWithNext, splitAudioSegment } from "../../lib/chordChartAudioEdits.ts";
import { compositionTrackToChordChartDraft, inferChordSymbolFromPitches } from "../../lib/chordChartScoreDraft.ts";
import { extractTextLayerFromPdf } from "../../lib/chordChartPdfText.ts";
import { mergeHistoryAdditions } from "../../lib/chordChartHistoryMerge.ts";
import { compareTakeToChart } from "../../lib/chordChartTakeReview.ts";
import { estimateMonophonicPitch, nearestMidiForPitchClass, notePitchClass } from "../../lib/chordChartTuner.ts";
import { optimizeVoicingSequence } from "../../lib/chordChartVoiceLeading.ts";
import { checkMelodyNoteFit, keyRootShift, normalizePickingPattern, parseChartVoiceCommand, selectOccurrencePhrase } from "../../lib/chordChartWorkflowPlus.ts";

function containsSequence(bytes, sequence) {
  return bytes.some((_, index) => sequence.every((byte, offset) => bytes[index + offset] === byte));
}

test("local section-key, melody-fit, picking-cue, phrase-loop, and voice-command helpers are bounded", () => {
  assert.equal(keyRootShift("G", "Bb"), 3);
  assert.equal(keyRootShift("not a key", "D"), null);
  assert.deepEqual(checkMelodyNoteFit("C", "G"), { status: "chord-tone", interval: 7, note: "G" });
  assert.equal(checkMelodyNoteFit("C", "F").status, "non-chord-tone");
  assert.equal(checkMelodyNoteFit("C13", "E").status, "unknown", "unsupported formulas are not guessed");
  assert.deepEqual(normalizePickingPattern("6 3 2 1 x 5 invalid"), ["6", "3", "2", "1", "rest", "5"]);
  assert.deepEqual(normalizePickingPattern(Array(20).fill("1")).length, 16);
  assert.deepEqual(selectOccurrencePhrase(["a", "b", "c", "d"], 2, 99), ["c", "d"]);
  assert.deepEqual(selectOccurrencePhrase(["a", "b", "c"], -5, 1), ["a", "b"]);
  assert.equal(parseChartVoiceCommand("Next chord!"), "next");
  assert.equal(parseChartVoiceCommand("repeat section"), "repeat-section");
  assert.equal(parseChartVoiceCommand("sing louder"), null);
});

test("MIDI export makes bounded type-1 files with chord tones, meter, and tempo map", () => {
  assert.deepEqual(chordSymbolMidiNotes("C"), [48, 52, 55]);
  assert.deepEqual(chordSymbolMidiNotes("Bb"), [58, 62, 65]);
  assert.deepEqual(chordSymbolMidiNotes("G/B"), [47, 55, 59, 62]);
  assert.deepEqual(chordSymbolMidiNotes("B"), [59, 63, 66]);
  assert.deepEqual(chordSymbolMidiNotes("Cmaj13"), [48, 52, 55, 59, 62, 65, 69]);
  assert.deepEqual(chordSymbolMidiNotes("C7b13"), [48, 52, 55, 58, 68]);
  assert.deepEqual(chordSymbolMidiNotes("not-a-chord"), []);
  const midi = buildChordChartMidi([
    { chord: "G", startMs: 0, endMs: 1000, bpm: 120, meter: "4/4" },
    { chord: "D7", startMs: 1000, endMs: 2000, bpm: 120, tempoUnit: "eighth", meter: "6/8" },
  ], "Test chart");
  assert.equal(String.fromCharCode(...midi.slice(0, 4)), "MThd");
  assert.equal(midi[9], 1);
  assert.equal(midi[11], 2);
  assert.ok(containsSequence(midi, [0xff, 0x51, 0x03]));
  assert.ok(containsSequence(midi, [0xff, 0x58, 0x04]));
  assert.ok(midi.includes(0x90));
  assert.ok(midi.includes(0x80));
  assert.throws(() => buildChordChartMidi([]), /no supported timed chord events/i);
});

test("local tuner estimates an isolated pitch and reports its target offset", () => {
  const sampleRate = 11_025;
  const samples = Float32Array.from({ length: 4096 }, (_, index) => 0.4 * Math.sin(2 * Math.PI * 440 * index / sampleRate));
  const estimate = estimateMonophonicPitch(samples, sampleRate, "A", 69);
  assert.ok(estimate);
  assert.ok(Math.abs(estimate.hz - 440) < 8);
  assert.equal(notePitchClass("E♭"), 3);
  assert.equal(nearestMidiForPitchClass(4, 64), 64);
  assert.ok(Math.abs(estimate.centsFromTarget ?? 100) < 40);
  assert.equal(estimateMonophonicPitch(new Float32Array(4096), sampleRate), null);
});

test("tuner accepts A4 calibration and a bounded periodicity threshold", () => {
  const sampleRate = 11_025;
  const samples = Float32Array.from({ length: 4096 }, (_, index) => 0.4 * Math.sin(2 * Math.PI * 442 * index / sampleRate));
  const calibrated = estimateMonophonicPitch(samples, sampleRate, "A", 69, 442, 0.54);
  assert.ok(calibrated);
  assert.ok(Math.abs(calibrated.hz - 442) < 8);
  assert.ok(Math.abs(calibrated.centsFromTarget ?? 100) < 35);
  const strictClamped = estimateMonophonicPitch(samples, sampleRate, "A", 69, 442, 2);
  assert.ok(strictClamped && strictClamped.confidence >= 95);
});

test("take alignment reports matched, missed, extra, and approximate timing without a score", () => {
  const review = compareTakeToChart([
    { chord: "G", startSeconds: 0, endSeconds: 2 },
    { chord: "D", startSeconds: 2, endSeconds: 4 },
    { chord: "C", startSeconds: 4, endSeconds: 6 },
  ], [
    { symbol: "G", fromSeconds: 0.1, toSeconds: 1.7, score: 83 },
    { symbol: "D", fromSeconds: 2.8, toSeconds: 3.8, score: 70 },
    { symbol: "Em", fromSeconds: 5.1, toSeconds: 5.8, score: 61 },
  ]);
  assert.equal(review.matched, 2);
  assert.equal(review.different, 1);
  assert.equal(review.missed, 0);
  assert.equal(review.rows[1].timing, "late");
  assert.ok(Math.abs((review.meanAbsoluteDriftSeconds ?? 0) - 0.6667) < 0.01);
  assert.equal(review.rows.some((row) => "grade" in row), false);
});

test("historical merge adds missing chart details but preserves current fields", () => {
  const current = {
    selectedIds: ["g"],
    annotations: { student: "Current student", notes: "" },
    cardAnnotations: { g: { pivot: "keep this", troublesome: "", substitute: "" } },
    arrangement: { songTitle: "Current", sections: [{ id: "verse", title: "Verse", chords: ["G"] }] },
    instrumentParts: [{ id: "rhythm", name: "Current rhythm" }],
    chartTags: ["lesson"],
    sectionCues: { verse: { cue: "keep cue" } },
    timingAnchors: [{ sectionId: "verse", bar: 1, occurrence: 1, seconds: 0 }],
    occurrenceRhythm: [],
  };
  const historical = {
    selectedIds: ["g", "d"],
    annotations: { student: "Old student", notes: "remember the cutoff" },
    cardAnnotations: { g: { pivot: "old pivot", troublesome: "B string" }, d: { substitute: "try Dsus4" } },
    arrangement: { songTitle: "Historical", sections: [{ id: "verse", title: "Verse", chords: ["G"] }, { id: "chorus", title: "Chorus", chords: ["D"] }] },
    instrumentParts: [{ id: "rhythm", name: "Old rhythm" }, { id: "lead", name: "Lead" }],
    tags: ["lesson", "gig"],
    sectionCues: { verse: { cue: "old cue", lyrics: "new lyric" }, chorus: { cue: "enter" } },
    timingAnchors: [{ sectionId: "verse", bar: 1, occurrence: 1, seconds: 99 }, { sectionId: "chorus", bar: 1, occurrence: 1, seconds: 3 }],
    occurrenceRhythm: [{ sectionId: "chorus", bar: 1, occurrence: 1, actions: ["down"] }],
  };
  const result = mergeHistoryAdditions(current, historical);
  assert.deepEqual(result.value.selectedIds, ["g", "d"]);
  assert.equal(result.value.annotations.student, "Current student");
  assert.equal(result.value.annotations.notes, "remember the cutoff");
  assert.equal(result.value.cardAnnotations.g.pivot, "keep this");
  assert.equal(result.value.cardAnnotations.g.troublesome, "B string");
  assert.deepEqual(result.value.arrangement.sections.map((section) => section.title), ["Verse", "Chorus"]);
  assert.deepEqual(result.value.instrumentParts.map((part) => part.id), ["rhythm", "lead"]);
  assert.deepEqual(result.value.chartTags, ["lesson", "gig"]);
  assert.equal(result.value.timingAnchors.length, 2);
  assert.ok(result.total >= 7);
});

test("history merge previews field conflicts and honors a per-field historical choice", () => {
  const current = { selectedIds: [], annotations: { notes: "current" }, practiceBpm: 88, rhythmPattern: "D U", sectionTiming: { verse: { meter: "4/4", bpm: 88, repeats: 1 } }, occurrenceBeats: { "verse:0": 2 } };
  const historical = { selectedIds: [], annotations: { notes: "historical" }, practiceBpm: 112, rhythmPattern: "D D U", sectionTiming: { verse: { meter: "3/4", bpm: 112, repeats: 2 } }, occurrenceBeats: { "verse:0": 3 } };
  const preview = mergeHistoryAdditions(current, historical);
  assert.ok(preview.conflicts.some((item) => item.path === "annotations.notes"));
  assert.ok(preview.conflicts.some((item) => item.path === "practice.practiceBpm"));
  assert.ok(preview.conflicts.some((item) => item.path === "sectionTiming.verse.meter"));
  assert.equal(preview.value.practiceBpm, 88);
  const resolved = mergeHistoryAdditions(current, historical, { resolutions: { "annotations.notes": "historical", "practice.practiceBpm": "historical", "sectionTiming.verse.meter": "historical" } });
  assert.equal(resolved.value.annotations.notes, "historical");
  assert.equal(resolved.value.practiceBpm, 112);
  assert.equal(resolved.value.sectionTiming.verse.meter, "3/4");
});

test("band part fit flags unresolved shapes and missing tones conservatively", () => {
  const guitar = {
    id: "guitar",
    name: "Rhythm",
    instrument: "guitar",
    tuning: ["E", "A", "D", "G", "B", "E"],
    capo: 0,
    section: "",
    chords: "G",
    voicings: [{ chord: "G", frets: [-1, -1, -1, -1, -1, 3], notes: ["×", "×", "×", "×", "×", "G"], intervals: ["×", "×", "×", "×", "×", "R"], baseFret: 3, score: 20, likelyBarre: false }],
  };
  const bass = { id: "bass", name: "Bass", instrument: "ukulele", tuning: ["G", "C", "E", "A"], capo: 0, section: "", chords: "G", voicings: [] };
  const report = analyzeInstrumentPartFit([guitar, bass]);
  assert.equal(report.state, "ready");
  assert.ok(report.issues.some((issue) => issue.kind === "unvoiced" && issue.parts.includes("Bass")));
  assert.ok(report.issues.some((issue) => issue.kind === "missing-tone" && issue.chord === "G"));
  assert.equal(analyzeInstrumentPartFit([guitar]).state, "needs-parts");
});

test("saved band parts retain mix, rhythm, and timing; conflicts are surfaced as advisory checks", () => {
  const base = { instrument: "guitar", tuning: ["E", "A", "D", "G", "B", "E"], capo: 0, section: "Chorus", chords: "G C", meter: "4/4", barCount: 4, entryBeat: 0, rhythmActions: ["down", "up", "down", "up"], volume: 0.7 };
  const parts = normalizeSavedInstrumentParts([
    { ...base, id: "rhythm", name: "Rhythm" },
    { ...base, id: "bass", name: "Bass", meter: "3/4", barCount: 5, entryBeat: 1, rhythmActions: ["down", "up", "rest"] },
  ]);
  assert.equal(parts[0].volume, 0.7);
  assert.equal(parts[1].entryBeat, 1);
  assert.ok(parts[0].rhythmActions.includes("up"));
  const report = analyzeInstrumentPartFit(parts);
  assert.ok(report.issues.some((issue) => issue.kind === "timing-conflict"));
  assert.ok(report.issues.some((issue) => issue.kind === "rhythm-conflict"));
  const midi = savedPartVoicingMidiNotes(parts[0], { chord: "E", frets: [0, -1, -1, -1, -1, -1], notes: ["E", "×", "×", "×", "×", "×"], intervals: ["R", "×", "×", "×", "×", "×"], baseFret: 1, score: 0, likelyBarre: false });
  assert.equal(midi[0], 40);
});

test("score-to-chart conversion honors track selection, quantization, meter units, and pitch ambiguity", () => {
  const composition = {
    version: 1, key: "G", bpm: 120, timeSignature: "3/4", subdivision: 4,
    tracks: [{ id: "harmony", name: "Harmony", instrument: "piano", tuning: [], tuningLabel: "", capo: 0 }, { id: "empty", name: "Empty", instrument: "piano", tuning: [], tuningLabel: "", capo: 0 }],
    sections: [{ id: "verse", title: "Verse", kind: "verse", repeats: 1, timeSignature: "3/4", measuresByTrack: { harmony: [{ id: "bar-1", beats: 3, events: [
      { id: "c1", kind: "chord", chord: "C", startBeat: 0.02, durationBeats: 1 },
      { id: "c2", kind: "chord", chord: "G", startBeat: 1.03, durationBeats: 1 },
    ] }], empty: [{ id: "bar-2", beats: 3, events: [] }] } }],
  };
  assert.equal(inferChordSymbolFromPitches([60, 64, 67]), "C");
  assert.equal(inferChordSymbolFromPitches([60, 61]), null);
  const draft = compositionTrackToChordChartDraft(composition, "harmony", 0.25);
  assert.deepEqual(draft.sections[0].chords, ["C", "G"]);
  assert.equal(draft.sections[0].meter, "3/4");
  assert.equal(draft.sections[0].beatDurations[0], 1);
  assert.throws(() => compositionTrackToChordChartDraft(composition, "empty"), /No chord symbols/);
  assert.throws(() => compositionTrackToChordChartDraft(composition, "missing"), /valid track/);
});

test("audio segment editing preserves order while supporting edit, split, and merge", () => {
  const source = [
    { root: "C", quality: "major", symbol: "C", score: 80, supportedTones: 3, fromSeconds: 0, toSeconds: 2 },
    { root: "G", quality: "major", symbol: "G", score: 70, supportedTones: 3, fromSeconds: 2, toSeconds: 4 },
  ];
  const edited = editAudioSegment(source, 0, { symbol: "Am", toSeconds: 3 });
  assert.equal(edited[0].symbol, "Am");
  assert.equal(edited[0].toSeconds, 2);
  const split = splitAudioSegment(edited, 1);
  assert.equal(split.length, 3);
  assert.equal(split[1].toSeconds, split[2].fromSeconds);
  const merged = mergeAudioSegmentWithNext(split, 1);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].symbol, "G");
  assert.equal(mergeAudioSegmentWithNext(merged, 1).length, 2);
});

test("progression optimizer chooses a bounded low-motion voicing path", () => {
  const path = optimizeVoicingSequence([
    [{ frets: [0, 1], effort: 8 }, { frets: [7, 8], effort: 40 }],
    [{ frets: [1, 2], effort: 8 }, { frets: [9, 9], effort: 40 }],
    [{ frets: [2, 3], effort: 8 }, { frets: [10, 11], effort: 40 }],
  ]);
  assert.deepEqual(path?.candidateIndexes, [0, 0, 0]);
  assert.equal(optimizeVoicingSequence([[{ frets: [] }], []]), null);
  assert.equal(optimizeVoicingSequence([]), null);
});

test("PDF text-layer extraction reads searchable chord lines locally and rejects non-PDF input", async () => {
  const content = "%PDF-1.4\n1 0 obj\n<< /Length 27 >>\nstream\nBT /F1 12 Tf (C G Am) Tj ET\nendstream\nendobj\n%%EOF";
  const extracted = await extractTextLayerFromPdf(new Blob([content], { type: "application/pdf" }));
  assert.match(extracted, /C G Am/);
  await assert.rejects(() => extractTextLayerFromPdf(new Blob(["not a pdf"])), /valid PDF/i);
});
