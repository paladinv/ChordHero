import assert from "node:assert/strict";
import test from "node:test";
import {
  audioOffsetForOccurrence,
  buildAudioEventOffsets,
  eventIndexForAudioTime,
  migrateChartV6Fields,
  normalizeChartAnchors,
  normalizeChartProfiles,
  normalizeRhythmActions,
  parseChordProDocument,
  rankShapesWithPreference,
  rhythmActionsForOccurrence,
  summarizeChordProConcerns,
  summarizeTransitionTrend,
} from "../../lib/chordChartWorkflow.ts";

test("ChordPro keeps lyrics, source positions, and grouped concerns", () => {
  const document = parseChordProDocument("[C]Hello [G]world [Am]again\nplain", "4/4");
  assert.equal(document.occurrences[0].lyricAfter, "Hello");
  assert.equal(document.occurrences[1].column > document.occurrences[0].column, true);
  assert.equal(document.lines[0].raw, "[C]Hello [G]world [Am]again");
  assert.equal(summarizeChordProConcerns(document).ambiguous, 3);
});

test("anchors interpolate within one section and never contain audio", () => {
  const anchors = normalizeChartAnchors([{ sectionId: "verse", bar: 1, occurrence: 1, audioSeconds: 10 }, { sectionId: "verse", bar: 3, occurrence: 1, audioSeconds: 20 }]);
  assert.equal(audioOffsetForOccurrence({ sectionId: "verse", bar: 2, occurrence: 1 }, anchors), 15);
  const offsets = buildAudioEventOffsets([{ sectionId: "verse", bar: 1, occurrence: 1 }, { sectionId: "verse", bar: 2, occurrence: 1 }, { sectionId: "verse", bar: 3, occurrence: 1 }], anchors);
  assert.deepEqual(offsets, [10, 15, 20]);
  assert.equal(eventIndexForAudioTime(offsets, 16), 1);
  assert.deepEqual(Object.keys(anchors[0]).sort(), ["audioSeconds", "bar", "occurrence", "sectionId"]);
});

test("per-occurrence rhythm repeats and falls back to the global pattern", () => {
  const override = [{ sectionId: "chorus", bar: 1, occurrence: 1, actions: ["accented-down", "rest"] }];
  assert.deepEqual(rhythmActionsForOccurrence({ sectionId: "chorus", bar: 1, occurrence: 1, durationBeats: 2 }, override), ["accented-down", "rest", "accented-down", "rest"]);
  assert.deepEqual(normalizeRhythmActions(["bad", "up"]), ["up"]);
});

test("shape preferences rank without removing avoided entries", () => {
  const ranked = rankShapesWithPreference([{ id: "avoid" }, { id: "prefer" }, { id: "other" }], { prefer: ["prefer"], avoid: ["avoid"] });
  assert.deepEqual(ranked.map((item) => item.id), ["prefer", "other", "avoid"]);
});

test("transition trend reports low-data state and bounded profiles", () => {
  assert.equal(summarizeTransitionTrend([]).state, "low-data");
  assert.equal(normalizeChartProfiles(Array.from({ length: 20 }, (_, index) => ({ id: String(index), name: String(index) }))).length, 8);
});

test("v5 saved charts migrate workflow fields to v6 without losing legacy data", () => {
  const migrated = migrateChartV6Fields({ version: 5, id: "chart-1", selectedIds: ["shape-1"], timingAnchors: [{ sectionId: "verse", bar: 1, occurrence: 1, audioSeconds: 2 }], transitionHistory: [{ id: "t", from: "C", to: "G", outcome: "clean", tempo: 90, durationMs: 640, at: "2026-01-01T00:00:00Z" }] });
  assert.equal(migrated.version, 6);
  assert.deepEqual(migrated.selectedIds, ["shape-1"]);
  assert.equal(migrated.timingAnchors.length, 1);
  assert.equal(migrated.transitionHistory[0].durationMs, 640);
});
