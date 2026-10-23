import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const compiled = path.join(root, ".test-artifacts/library-insights/compiled");
mkdirSync(path.dirname(compiled), { recursive: true });
rmSync(compiled, { recursive: true, force: true });

try {
  const require = createRequire(import.meta.url);
  execFileSync(process.execPath, [
    require.resolve("typescript/bin/tsc"), "--outDir", compiled, "--noEmit", "false", "--incremental", "false",
    "--module", "commonjs", "--moduleResolution", "node", "--resolveJsonModule", "true", "--jsx", "react-jsx",
    "--esModuleInterop", "true", "--skipLibCheck", "true", "--target", "es2022", "lib/chordLibraryInsights.ts",
  ], { cwd: root, stdio: "inherit" });

  const { addChartFeedback, chordSearchSuggestions, coverageRoadmap, frettedFretSpan, matchesShapeConstraints, normalizeChartFeedback, normalizePersonalShapeRatings, perStringPitchRows, voicingCoverage } = require(path.join(compiled, "lib/chordLibraryInsights.js"));
  const standard = { label: "Standard", strings: ["E", "A", "D", "G", "B", "E"], semitoneOffsets: [0, 0, 0, 0, 0, 0] };
  const dropD = { label: "Drop D", strings: ["D", "A", "D", "G", "B", "E"], semitoneOffsets: [-2, 0, 0, 0, 0, 0] };
  const base = {
    id: "c-major-open", root: "C", quality: "major", qualityLabel: "Major", inversion: "standard", difficultyTags: ["beginner"],
    chord: { name: "C", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null] },
  };

  assert.equal(frettedFretSpan(base), 2, "open strings are excluded from fretted span");
  assert.equal(matchesShapeConstraints(base, { noBarre: true, maxFrettedSpan: 2 }), true);
  assert.equal(matchesShapeConstraints(base, { noBarre: false, maxFrettedSpan: 1 }), false);
  assert.equal(matchesShapeConstraints({ ...base, difficultyTags: ["barre"] }, { noBarre: true, maxFrettedSpan: null }), false);

  assert.equal(voicingCoverage(base, standard).state, "full", "complete major voicing is identified transparently");
  const shell = { ...base, id: "c7-shell", quality: "dominant7", difficultyTags: ["partial"], chord: { ...base.chord, name: "C7 shell", frets: [8, 7, 8, 9, -1, -1] } };
  assert.equal(voicingCoverage(shell, standard).state, "partial", "valid shell with an optional omission is partial rather than incorrect");
  const mismatch = { ...base, chord: { ...base.chord, frets: [-1, 3, 2, 0, 1, 2] } };
  assert.equal(voicingCoverage(mismatch, standard).state, "mismatch", "unexpected pitches are not described as valid partial voicings");

  const dDrop = { ...base, id: "d-drop", root: "D", chord: { ...base.chord, name: "D", frets: [0, -1, 0, 2, 3, 2] } };
  const pitchRows = perStringPitchRows(dDrop, dropD, 2, "flats");
  assert.equal(pitchRows.supported, true);
  assert.deepEqual(pitchRows.rows[0], { string: 6, fret: 0, state: "Open", midi: 40, note: "E2", role: "Root" }, "tuning offset and capo are reflected in actual octave and chord role");
  assert.equal(perStringPitchRows(base, { ...standard, strings: ["B", ...standard.strings], semitoneOffsets: [-5, ...standard.semitoneOffsets] }).supported, false, "adapted seven-string profiles are not mislabeled as six-string pitch rows");

  const known = new Set([base.id, shell.id]);
  const normalized = normalizeChartFeedback({
    [base.id]: { hardToFret: 2.9, unclearChart: -3, soundsWrong: 50_000, injected: 8 },
    unknown: { hardToFret: 99, unclearChart: 99, soundsWrong: 99 },
  }, known);
  assert.deepEqual(normalized, { [base.id]: { hardToFret: 2, unclearChart: 0, soundsWrong: 9999 } }, "feedback import is bounded, normalized, and limited to known charts");
  const injectedPrefix = Object.fromEntries(Array.from({ length: 501 }, (_, index) => [`unknown-${index}`, { hardToFret: 1 }]));
  injectedPrefix[base.id] = { hardToFret: 7, unclearChart: 0, soundsWrong: 0 };
  assert.equal(normalizeChartFeedback(injectedPrefix, known)[base.id].hardToFret, 7, "unknown IDs are discarded before the valid-entry cap is applied");
  assert.equal(addChartFeedback(normalized, base.id, "hardToFret", known)[base.id].hardToFret, 3);
  assert.deepEqual(addChartFeedback(normalized, "unknown", "hardToFret", known), normalized, "unknown chart IDs cannot be persisted through the increment helper");

  const ratingKnownIds = new Set(Array.from({ length: 501 }, (_, index) => `known-${index}`));
  const normalizedRatings = normalizePersonalShapeRatings({
    unknown: "comfortable",
    "known-0": "comfortable",
    "known-1": "instrument-specific",
    "known-2": "awkward",
    "known-3": "unsafe-value",
    ...Object.fromEntries(Array.from({ length: 497 }, (_, index) => [`known-${index + 4}`, "comfortable"])),
  }, ratingKnownIds);
  assert.equal(Object.keys(normalizedRatings).length, 500, "personal shape ratings are capped to 500 known chord IDs");
  assert.deepEqual([normalizedRatings["known-0"], normalizedRatings["known-1"], normalizedRatings["known-2"]], ["comfortable", "instrument-specific", "awkward"], "supported personal fit values survive validation");
  assert.equal(normalizedRatings.unknown, undefined, "unknown chord IDs cannot enter local personal fit storage");
  assert.equal(normalizedRatings["known-3"], undefined, "unsupported personal fit values are discarded");

  const suggestions = chordSearchSuggestions([
    base,
    { ...base, id: "g-over-b", root: "G", qualityLabel: "Major", chord: { ...base.chord, name: "G/B" } },
    { ...base, id: "c-major-other", chord: { ...base.chord, name: "C" } },
  ], "g", 10);
  assert.ok(suggestions.includes("G/B"), "autocomplete includes stored slash-chord names");
  assert.ok(suggestions.includes("G Major"), "autocomplete includes root and chord-quality wording");
  assert.equal(new Set(suggestions).size, suggestions.length, "autocomplete suggestions are deduplicated");
  assert.deepEqual(chordSearchSuggestions([base], "root:C quality:major", 10), [], "structured searches do not receive misleading plain-name suggestions");
  assert.ok(chordSearchSuggestions(Array.from({ length: 20 }, (_, index) => ({ ...base, id: `shape-${index}`, chord: { ...base.chord, name: `C shape ${index}` } })), "c", 99).length <= 10, "autocomplete output remains capped at ten options");

  const roadmap = coverageRoadmap([
    { root: "C", quality: "major", count: 1 },
    { root: "C", quality: "minor", count: 0 },
    { root: "D", quality: "dominant7", count: 0 },
  ], [base, shell], [shell.id], [base.id], 1);
  assert.equal(roadmap.length, 1, "roadmap output remains capped");
  assert.deepEqual([roadmap[0].root, roadmap[0].quality, roadmap[0].count], ["C", "minor", 0], "local root and quality interest ranks uncovered families without claiming global popularity");

  const explorerSource = readFileSync("components/ChordLibraryExplorer.tsx", "utf8");
  assert.match(explorerSource, /<table className="library-pitch-table" aria-label="Per-string sounding pitches">/, "pitch inspector exposes a native labeled table");
  assert.match(explorerSource, /<th scope="col">String<\/th>/, "pitch inspector exposes audible column headers");
  assert.match(explorerSource, /<th scope="row">\{row\.string\}<\/th>/, "pitch inspector associates each value row with its string header");
  assert.match(explorerSource, /<datalist id="library-search-suggestions">/, "shape search exposes native autocomplete suggestions");
  assert.match(explorerSource, /Personal fit for this voicing/, "the selected voicing exposes a visible personal fit control");
  assert.match(explorerSource, /className="library-coverage-table"/, "the lazy coverage roadmap exposes a compact root coverage table");

  console.log("Chord library insight tests passed.");
} finally {
  rmSync(path.join(root, ".test-artifacts/library-insights"), { recursive: true, force: true });
}
