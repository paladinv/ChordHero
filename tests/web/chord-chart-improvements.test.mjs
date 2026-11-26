import assert from "node:assert/strict";
import test from "node:test";
import {
  buildNextPracticeChecklist,
  detectAudioOnsets,
  formatLyricSyllables,
  parseLyricSyllables,
  rehearsalDelayMs,
  restoreArrangementSection,
  restoreInstrumentPart,
  reviewChartHarmony,
  suggestAudioAnchorsFromOnsets,
} from "../../lib/chordChartImprovements.ts";
import { migrateChartV6Fields, migrateChartV7Fields } from "../../lib/chordChartWorkflow.ts";
import { normalizeSavedPartVoicings } from "../../lib/chordChartParts.ts";

test("lyric syllable helpers normalize authored chunks without guessing", () => {
  assert.deepEqual(parseLyricSyllables("  sing | a  · song "), ["sing", "a", "song"]);
  assert.equal(formatLyricSyllables(["sing", "a", "song"]), "sing | a | song");
  assert.deepEqual(parseLyricSyllables(" |  "), []);
});

test("rehearsal delay respects per-occurrence tempo and quarter-note duration", () => {
  assert.equal(rehearsalDelayMs(4, 80), 3_000);
  assert.equal(rehearsalDelayMs(3, 120), 1_500);
  assert.equal(rehearsalDelayMs(0.01, 600), 250);
});

test("local audio onset analysis and anchor fitting are bounded and proposal-only", () => {
  const sampleRate = 8_000;
  const samples = new Float32Array(sampleRate);
  for (const start of [1_600, 4_000, 6_400]) samples.fill(0.7, start, start + 240);
  const onsets = detectAudioOnsets([samples], sampleRate);
  assert.equal(onsets.length, 3);
  assert.ok(Math.abs(onsets[0] - 0.2) <= 0.02);
  const suggestions = suggestAudioAnchorsFromOnsets([1, 3, 5], [
    { sectionId: "verse", bar: 1, occurrence: 1, expectedSeconds: 0 },
    { sectionId: "verse", bar: 1, occurrence: 2, expectedSeconds: 2 },
    { sectionId: "chorus", bar: 1, occurrence: 1, expectedSeconds: 4 },
  ]);
  assert.deepEqual(suggestions.map((item) => item.anchor.audioSeconds), [1, 3, 5]);
  assert.equal(suggestions.every((item) => item.confidence === "high"), true);
  assert.deepEqual(suggestAudioAnchorsFromOnsets([], []), []);
});

test("selective history restore changes only one section or part", () => {
  const current = { title: "Song", sections: [{ id: "verse", title: "Verse", chords: ["C"] }, { id: "chorus", title: "Chorus", chords: ["G"] }] };
  const historical = { title: "Old song", sections: [{ id: "verse", title: "Verse", chords: ["Am"] }] };
  const restored = restoreArrangementSection(current, historical, current.sections[0]);
  assert.deepEqual(restored.sections.map((section) => section.chords), [["Am"], ["G"]]);
  const parts = restoreInstrumentPart([{ id: "a", name: "A" }, { id: "b", name: "B-new" }], [{ id: "b", name: "B-old" }], "b");
  assert.deepEqual(parts, [{ id: "a", name: "A" }, { id: "b", name: "B-old" }]);
});

test("harmony review identifies secondary dominants, intentional exceptions, and minor diatonic chords", () => {
  const sections = [{ id: "verse", title: "Verse", chords: ["C", "G", "a7", "Dm", "F#m"] }];
  const items = reviewChartHarmony("c", "major", sections);
  assert.equal(items.some((item) => item.symbol === "a7" && item.kind === "secondary-dominant"), true);
  assert.equal(items.some((item) => item.symbol === "F#m" && item.kind === "chromatic"), true);
  const marked = reviewChartHarmony("C", "major", sections, ["verse:2"]);
  assert.equal(marked.find((item) => item.key === "verse:2")?.intentional, true);
  assert.deepEqual(reviewChartHarmony("A", "minor", [{ title: "Minor", chords: ["Am", "Dm", "E7"] }]), []);
});

test("next-practice checklist uses recorded evidence and has a low-data state", () => {
  const sparse = buildNextPracticeChecklist({ cardsAdvanced: 0 }, []);
  assert.match(sparse[0].reason, /not enough explicit/i);
  const tasks = buildNextPracticeChecklist({ manualMiss: 1, recoveryLoops: 1 }, [
    { from: "C", to: "F", outcome: "missed", durationMs: 2_100 },
  ], [{ partId: "bass", chord: "F", outcome: "missed" }]);
  assert.equal(tasks[0].title, "Loop C → F");
  assert.equal(tasks.some((task) => task.title.includes("part bass")), true);
});

test("v5-to-v7 migration preserves legacy chart data and normalizes new exceptions", () => {
  const version6 = migrateChartV6Fields({ version: 5, id: "chart-1", selectedIds: ["shape-1"], arrangement: { sections: [] } });
  const migrated = migrateChartV7Fields({ ...version6, intentionalHarmonyKeys: [" verse:1 ", "verse:1", "", "chorus:2"] });
  assert.equal(migrated.version, 7);
  assert.deepEqual(migrated.selectedIds, ["shape-1"]);
  assert.deepEqual(migrated.intentionalHarmonyKeys, ["verse:1", "chorus:2"]);
});

test("saved instrument voicings keep a strict maximum of 64 alternatives", () => {
  const voicing = { chord: "C", frets: [0, 3, 2, 0, 1, 0], notes: ["E", "C", "E", "G", "C", "E"], intervals: ["3", "1", "3", "5", "1", "3"], baseFret: 1, score: 5, likelyBarre: false };
  assert.equal(normalizeSavedPartVoicings(Array.from({ length: 70 }, () => voicing), 6).length, 64);
});
