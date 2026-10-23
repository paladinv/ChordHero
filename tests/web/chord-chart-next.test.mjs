import assert from "node:assert/strict";
import test from "node:test";
import { composeChordFormula, parseNoteMidi, rankVocalShifts, parseChordProOccurrences, updateLocalReviewQueue, normalizeLocalReviewQueue, formatLocalReviewQueue, confidenceEvidence, buildChordQualityChoices, chooseChordQualityDrill, midiToFrequency, buildFingerPlacementSteps, explainVoicingTradeoff, normalizeLocalCardStatuses, summarizeChartCoverage } from "../../lib/chordChartNext.ts";

test("formula composer accepts altered extensions and rejects duplicate pitch classes", () => {
  const result = composeChordFormula("C", "1 b3 5 b7 9");
  assert.equal(result.valid, true); assert.deepEqual(result.notes, ["C", "D#", "G", "A#", "D"]);
  assert.equal(composeChordFormula("C", "1 #2 b3").valid, false);
  assert.equal(composeChordFormula("H", "1 3 5").valid, false);
  assert.equal(composeChordFormula("C", "1 3 5 7 9 11 13 b9 1").errors.length > 0, true);
});

test("vocal range ranking parses notes and prioritizes fitting minimal shifts", () => {
  assert.equal(parseNoteMidi("C4"), 60);
  assert.equal(parseNoteMidi("H4"), null);
  const ranked = rankVocalShifts("C3", "G4", "A2", "E4");
  assert(ranked[0].fits); assert.equal(ranked[0].semitones, 3);
  assert.equal(rankVocalShifts("bad", "G4", "A2", "E4").length, 0);
});

test("ChordPro parser retains repeated positions and marks alignment as estimated", () => {
  const occurrences = parseChordProOccurrences("[C]word [G]more\n[Am]end", "4/4");
  assert.equal(occurrences.length, 3); assert.equal(occurrences[0].line, 1); assert.equal(occurrences[1].column > occurrences[0].column, true);
  assert.equal(occurrences[2].line, 2); assert.equal(occurrences[0].confidence, "ambiguous");
  assert.equal(occurrences[0].bar, 1);
  const directives = parseChordProOccurrences("{title: Verse}\n[Verse] [C] [G]", "4/4");
  assert.deepEqual(directives.map((item) => [item.symbol, item.beat]), [["C", 1], ["G", 2]]);
});

test("local review queue remains bounded, editable by entry, and explicitly exportable", () => {
  let queue = [];
  for (let i = 0; i < 44; i++) queue = updateLocalReviewQueue(queue, { entryId: `id-${i}`, source: "library", libraryVersion: "v1", note: "check", updatedAt: "now" });
  queue = updateLocalReviewQueue(queue, { entryId: "id-43", source: "library", libraryVersion: "v2", note: "corrected", updatedAt: "later" });
  assert.equal(queue.length, 40); assert.equal(queue.at(-1).libraryVersion, "v2");
  assert.match(formatLocalReviewQueue(queue), /localOnly/);
  assert.deepEqual(normalizeLocalReviewQueue([{ entryId: "ok", note: "x".repeat(900), source: null }, null, { bad: true }]).map((item) => [item.entryId, item.note.length, item.source]), [["ok", 500, "unknown"]]);
});

test("confidence evidence labels sparse samples and chord quiz choices are bounded", () => {
  assert.equal(confidenceEvidence(2, 2, 0, "manual").sparse, true);
  assert.equal(confidenceEvidence(9, 6, 3, "MIDI").sparse, false);
  const choices = buildChordQualityChoices("minor7", 1, 4);
  assert.equal(choices.length, 4); assert(choices.includes("minor7")); assert.deepEqual(choices, buildChordQualityChoices("minor7", 1, 4));
  const target = chooseChordQualityDrill(() => 0);
  assert.equal(target.root, "C"); assert.equal(target.quality, "major"); assert(target.choices.includes(target.quality));
});

test("MIDI frequency mapping uses concert pitch with C4 = MIDI 60", () => {
  assert(Math.abs(midiToFrequency(60) - 261.6256) < 0.01);
  assert.equal(midiToFrequency(69), 440);
  assert(Math.abs(midiToFrequency(61) / midiToFrequency(60) - 2 ** (1 / 12)) < 1e-10);
});

test("guided placement exposes fretted, open, and muted string directions", () => {
  assert.deepEqual(buildFingerPlacementSteps([-1, 0, 2], [null, null, 1], ["E", "A", "D"]), [
    { string: "E", stringIndex: 0, fret: -1, finger: null, instruction: "Mute E" },
    { string: "A", stringIndex: 1, fret: 0, finger: null, instruction: "Play A open" },
    { string: "D", stringIndex: 2, fret: 2, finger: 1, instruction: "Place finger 1 on D, fret 2" },
  ]);
});

test("coverage, comparison trade-offs, and local statuses remain explicit and bounded", () => {
  const coverage = summarizeChartCoverage([{ symbol: "C", status: "exact" }, { symbol: "F", status: "fallback" }, { symbol: "H", status: "unavailable" }]);
  assert.deepEqual([coverage.exact, coverage.fallback, coverage.unavailable], [1, 1, 1]);
  assert.match(explainVoicingTradeoff({ fretSpan: 1, bass: "C", tones: ["C", "G"] }, { fretSpan: 4, bass: "E", tones: ["C", "E", "G"] }), /easier shape.*bass changes.*omits chord tone/);
  const statuses = normalizeLocalCardStatuses({ one: "learning", two: "comfortable", bad: "unknown", notAllowed: "comfortable" }, new Set(["one", "two", "bad"]));
  assert.deepEqual(statuses, { one: "learning", two: "comfortable" });
});
