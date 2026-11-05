import assert from "node:assert/strict";
import test from "node:test";
import {
  audioOffsetForOccurrence,
  buildChartBackup,
  buildAudioEventOffsets,
  chartExportFidelity,
  correctChordProSourceLine,
  eventIndexForAudioTime,
  explainShapeRankingFactors,
  mergeImportedChartContent,
  inspectChartBackup,
  migrateChartV6Fields,
  normalizeChartAnchors,
  normalizeChartProfiles,
  normalizeSavedChartFilterViews,
  normalizeRhythmActions,
  parseChordProDocument,
  rankShapesWithPreference,
  rhythmActionsForOccurrence,
  summarizeChordProConcerns,
  summarizeChordProAlignment,
  summarizeTransitionTrend,
  validateChartAnchors,
  upsertSavedChartFilterView,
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

test("saved filter views are bounded, normalized, and upsert by id", () => {
  const many = Array.from({ length: 10 }, (_, index) => ({ id: `view-${index}`, name: `View ${index}`, filters: { search: "  G  ", functionKey: "D", essentialOnly: false } }));
  const normalized = normalizeSavedChartFilterViews(many);
  assert.equal(normalized.length, 8);
  assert.equal(normalized[0].filters.search, "G");
  assert.equal(normalized[0].filters.essentialOnly, false);
  const replaced = upsertSavedChartFilterView(normalized, { ...normalized[0], name: "Updated" });
  assert.equal(replaced.length, 8);
  assert.equal(replaced[0].name, "Updated");
  assert.equal(replaced.filter((item) => item.id === normalized[0].id).length, 1);
});

test("import merge keeps existing collisions and adds only non-conflicting chart content", () => {
  const existing = { id: "local", name: "My chart", selectedIds: ["a"], annotations: { student: "Ari", notes: "" }, cardAnnotations: { a: { pivot: "keep" } }, tags: ["lesson"], arrangement: { key: "G", sections: [{ id: "verse", title: "Verse", chords: ["G"] }] }, recognitionMisses: { a: 1 }, settings: { capo: 2 }, history: [{ savedAt: "old" }] };
  const incoming = { id: "imported", name: "My chart", selectedIds: ["a", "b"], annotations: { student: "Other", notes: "new note" }, cardAnnotations: { a: { pivot: "replace?" }, b: { pivot: "add" } }, tags: ["lesson", "gig"], arrangement: { key: "C", sections: [{ id: "verse", title: "Verse", chords: ["C"] }, { id: "chorus", title: "Chorus", chords: ["D"] }] }, recognitionMisses: { a: 4, b: 2 }, settings: { capo: 0 }, history: [{ savedAt: "new" }] };
  const merged = mergeImportedChartContent(existing, incoming);
  assert.deepEqual(merged.selectedIds, ["a", "b"]);
  assert.deepEqual(merged.annotations, { student: "Ari", notes: "new note" });
  assert.deepEqual(merged.cardAnnotations, { a: { pivot: "keep" }, b: { pivot: "add" } });
  assert.deepEqual(merged.tags, ["lesson", "gig"]);
  assert.deepEqual(merged.arrangement.sections.map((section) => section.title), ["Verse", "Chorus"]);
  assert.equal(merged.arrangement.key, "G");
  assert.equal(merged.recognitionMisses.a, 4);
  assert.equal(merged.settings.capo, 2);
  assert.deepEqual(merged.history, [{ savedAt: "old" }]);
});

test("v5 saved charts migrate workflow fields to v6 without losing legacy data", () => {
  const migrated = migrateChartV6Fields({ version: 5, id: "chart-1", selectedIds: ["shape-1"], timingAnchors: [{ sectionId: "verse", bar: 1, occurrence: 1, audioSeconds: 2 }], transitionHistory: [{ id: "t", from: "C", to: "G", outcome: "clean", tempo: 90, durationMs: 640, at: "2026-01-01T00:00:00Z" }] });
  assert.equal(migrated.version, 6);
  assert.deepEqual(migrated.selectedIds, ["shape-1"]);
  assert.equal(migrated.timingAnchors.length, 1);
  assert.equal(migrated.transitionHistory[0].durationMs, 640);
});

test("alignment diagnostics identify orphaned lyrics and preserve actionable lines", () => {
  const document = parseChordProDocument("lyrics only\n[C]hello [G]world", "4/4");
  const summary = summarizeChordProAlignment(document);
  assert.equal(summary.orphanedLyrics, 1);
  assert.deepEqual(summary.lines, [1]);
  assert.equal(document.lines[0].raw, "lyrics only", "orphan source text remains available for export");
  const corrected = correctChordProSourceLine("[C]Hello [G]world", parseChordProDocument("[C]Hello [G]world").occurrences, { 1: 1 });
  assert.equal(corrected, "H[C]ello [G]world");
  assert.equal(corrected.replace(/\[[^\]]*\]/g, ""), "Hello world");
});

test("anchor validation reports invalid, duplicate, and out-of-order raw anchors", () => {
  const result = validateChartAnchors([
    { sectionId: "verse", bar: 1, occurrence: 1, audioSeconds: 10 },
    { sectionId: "verse", bar: 1, occurrence: 1, audioSeconds: 9 },
    { sectionId: "verse", bar: 2, occurrence: 1, audioSeconds: 8 },
    { sectionId: "verse", bar: 0, occurrence: 1, audioSeconds: 2 },
  ]);
  assert.equal(result.valid, false);
  assert.equal(result.duplicates, 1);
  assert.equal(result.outOfOrder >= 1, true);
  assert.equal(result.invalid, 1);
  assert.equal(validateChartAnchors([
    { sectionId: "verse", bar: 2, occurrence: 1, audioSeconds: 2 },
    { sectionId: "verse", bar: 10, occurrence: 1, audioSeconds: 10 },
  ]).outOfOrder, 0, "numeric chart order accepts bar 2 before bar 10");
  assert.equal(validateChartAnchors([
    { sectionId: "verse", bar: 10, occurrence: 1, audioSeconds: 2 },
    { sectionId: "verse", bar: 2, occurrence: 1, audioSeconds: 10 },
  ]).outOfOrder, 1, "numeric chart order rejects bar 10 before bar 2");
});

test("export fidelity and backup helpers make omissions explicit and bounded", () => {
  assert.equal(chartExportFidelity("chordpro").omits.some((item) => item.includes("audio")), true);
  const generated = chartExportFidelity("chordpro", { hasArrangement: true, hasLyrics: false, hasSourcePositions: false });
  assert.equal(generated.preserves.includes("lyrics"), false);
  assert.equal(generated.omits.includes("lyrics"), true);
  const backup = buildChartBackup(Array.from({ length: 40 }, (_, index) => ({ id: String(index) })));
  assert.equal(backup.schema, "chord-hero.chart-backup.v1");
  assert.equal(backup.charts.length, 20);
  assert.equal(inspectChartBackup(backup).compatible, true);
  assert.deepEqual(explainShapeRankingFactors({ preferred: true, avoided: true, comfortRating: 4 }).map((factor) => factor.label), ["Preferred", "Avoided", "Comfort"]);
  assert.match(explainShapeRankingFactors({ comfortRating: 4 })[0].detail, /-40 ranking points/);
});
