import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { performance } from "node:perf_hooks";
import path from "node:path";

const root = process.cwd();
const compiled = path.join(root, ".test-artifacts/library-insights/compiled");
mkdirSync(path.dirname(compiled), { recursive: true });
rmSync(compiled, { recursive: true, force: true });

try {
  const require = createRequire(import.meta.url);
  const compile = spawnSync(process.execPath, [
    require.resolve("typescript/bin/tsc"), "--outDir", compiled, "--noEmit", "false", "--incremental", "false",
    "--noEmitOnError", "false", "--module", "nodenext", "--moduleResolution", "nodenext", "--rewriteRelativeImportExtensions", "true", "--resolveJsonModule", "true", "--jsx", "react-jsx",
    "--esModuleInterop", "true", "--skipLibCheck", "true", "--target", "es2022", "lib/chordLibraryInsights.ts", "lib/chordLibraryEnhancements.ts", "lib/librarySearchSafety.ts",
  ], { cwd: root, encoding: "utf8" });
  const diagnostics = `${compile.stdout ?? ""}${compile.stderr ?? ""}`.trim();
  const knownJsonImportDiagnostic = compile.status === 2 && /^lib\/chordQualities\.ts\(1,\d+\): error TS2856: Import attributes are not allowed on statements that compile to CommonJS 'require' calls\.?$/.test(diagnostics);
  if (compile.status !== 0 && !knownJsonImportDiagnostic) process.stderr.write(diagnostics);
  assert.ok(compile.status === 0 || knownJsonImportDiagnostic, "focused transpilation emits modules without unexpected diagnostics");

  const { addChartFeedback, addChartIssueReport, chordSearchSuggestions, coverageRoadmap, frettedFretSpan, matchesShapeConstraints, normalizeChartFeedback, normalizeChartIssueReports, normalizePersonalShapeRatings, perStringPitchRows, voicingCoverage } = require(path.join(compiled, "lib/chordLibraryInsights.js"));
  const { buildLibraryCoverageGapReport } = require(path.join(compiled, "lib/chordLibraryInsights.js"));
  const { normalizePersonalChordAliases, personalChordLabel, resolvePersonalChordAlias, setPersonalChordAlias } = require(path.join(compiled, "lib/chordLibraryWorkflow.js"));
  const { chordFunctionCoverage, chordLibraryCoverage, rankVoicings } = require(path.join(compiled, "lib/chordLibraryEnhancements.js"));
  const { searchLibraryEntries } = require(path.join(compiled, "lib/librarySearchSafety.js"));
  const chordLibrary = JSON.parse(readFileSync("shared/content/v1/chords.json", "utf8")).chordLibrary;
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
  const sevenStringUpperSix = perStringPitchRows(base, { ...standard, strings: ["B", ...standard.strings], semitoneOffsets: [-5, ...standard.semitoneOffsets] });
  assert.equal(sevenStringUpperSix.supported, true, "standard six-string shapes remain playable on a seven-string profile");
  assert.equal(sevenStringUpperSix.rows[0].string, 6, "upper-six-string shapes retain their physical string numbers on seven-string instruments");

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

  const issueReport = { id: "issue-c1", chordId: base.id, category: "soundsWrong", note: "Low E sounds unlike the root.", tuning: "Standard", capo: 0, createdAt: "2026-10-26T12:00:00.000Z" };
  const issueQueue = addChartIssueReport([], issueReport, known);
  assert.deepEqual(issueQueue, [issueReport], "actionable chart reports retain their chart, issue, tuning, and capo context");
  assert.deepEqual(addChartIssueReport(issueQueue, issueReport, known), issueQueue, "duplicate issue report IDs are ignored");
  assert.deepEqual(normalizeChartIssueReports([{ ...issueReport, chordId: "unknown" }, { ...issueReport, note: "short" }], known), [], "invalid chart reports are discarded before local persistence or export");

  const functionRows = chordFunctionCoverage(chordLibrary, "C", "major", standard, 0);
  const tonicCoverage = functionRows.find((row) => row.role === "I");
  assert.ok(tonicCoverage?.shapeCount > 0 && tonicCoverage.passingShapes > 0, "function coverage reports verified tonic identities and shapes");
  assert.ok(functionRows.some((row) => row.role === "vii°"), "function coverage includes the full diatonic function set, including vii°");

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

  const aliasIds = new Set([base.id, shell.id]);
  const aliases = setPersonalChordAlias({}, base.id, "home C", aliasIds);
  assert.equal(personalChordLabel(base.chord.name, base.id, aliases, aliasIds), "home C · C");
  assert.equal(resolvePersonalChordAlias("HOME C", aliases, aliasIds), base.id, "personal aliases resolve case-insensitively");
  assert.deepEqual(normalizePersonalChordAliases({ unknown: "ignore", [base.id]: "  home C  " }, aliasIds), { [base.id]: "home C" });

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

  const gaps = buildLibraryCoverageGapReport([
    { symbol: "C", key: "C", tuning: standard, instrument: "guitar" },
    { symbol: "H", key: "C", tuning: standard, instrument: "guitar" },
  ], [base], 10);
  assert.equal(gaps[0].status, "covered", "coverage report distinguishes a verified tuning match");
  assert.equal(gaps[1].status, "missing-identity", "coverage report identifies unsupported requested symbols");
  const alternateInstrumentGap = buildLibraryCoverageGapReport([{ symbol: "C", key: "C", tuning: standard, instrument: "Ukulele" }], [base], 10)[0];
  assert.equal(alternateInstrumentGap.status, "unverified", "alternate instruments do not inherit six-string guitar validation");
  assert.match(alternateInstrumentGap.action, /six-string guitar shapes were checked/i, "alternate-instrument copy names the validation boundary");

  const explorerSource = readFileSync("components/ChordLibraryExplorer.tsx", "utf8");
  assert.match(explorerSource, /<table className="library-pitch-table" aria-label="Per-string sounding pitches">/, "pitch inspector exposes a native labeled table");
  assert.match(explorerSource, /<th scope="col">String<\/th>/, "pitch inspector exposes audible column headers");
  assert.match(explorerSource, /id="library-top-note" value=\{topNoteFilter\}/, "shape search can constrain the highest sounding note");
  assert.match(explorerSource, /topNote:topNoteFilter/, "saved searches preserve the highest-note constraint");
  assert.match(explorerSource, /contactLabels=\{selectedChartContacts\} onContactSelect=/, "fretboard dots expose per-note role labels and audition controls");
  assert.match(explorerSource, /<th scope="row">\{row\.string\}<\/th>/, "pitch inspector associates each value row with its string header");
  assert.match(explorerSource, /<datalist id="library-search-suggestions">/, "shape search exposes native autocomplete suggestions");
  assert.match(explorerSource, /Personal fit for this voicing/, "the selected voicing exposes a visible personal fit control");
  assert.match(explorerSource, /className="library-coverage-table"/, "the lazy coverage roadmap exposes a compact root coverage table");
  assert.match(explorerSource, /<h3>Review chart candidates<\/h3>/, "the open coverage report exposes its bounded chart-review queue");
  assert.match(explorerSource, /Harmonic-function coverage in \{activeHarmonyKey\}/, "the lazy coverage report exposes computed function gaps");
  assert.match(explorerSource, /Identify bass inversion/, "ear training exposes an inversion-recognition prompt");
  assert.match(explorerSource, /Download review packet/, "chart feedback can be exported with actionable notes and instrument context");
  assert.match(explorerSource, /Copy share link/, "current chart search and voicing settings can be shared by URL");
  assert.match(explorerSource, /Playable voice leading/, "progression analysis surfaces optimized playable voicing routes");
  assert.match(explorerSource, /Find nearby alternatives/, "empty results offer one-click role-preserving alternatives");
  assert.match(explorerSource, /candidate\.status === "invalid" \? `Invalid:/, "invalid and unverified review statuses remain visibly distinct");
  assert.match(explorerSource, /jumpToChord\(candidate\.id\)/, "coverage review candidates can be selected through the safe browse flow");

  const expandedLibrary = Array.from({ length: 2000 }, (_, index) => {
    const entry = chordLibrary[index % chordLibrary.length];
    return { ...entry, id: `${entry.id}-perf-${index}` };
  });
  const rankingContext = { handSpanCm: 19, scaleLengthInches: 25.5, action: "medium", tuningOffsets: standard.semitoneOffsets, capo: 0, selected: chordLibrary[0] };
  let performanceSink = 0;
  const measureMedian = (label, workload, ceilingMs) => {
    for (let index = 0; index < 2; index++) performanceSink += workload();
    const samples = [];
    for (let index = 0; index < 5; index++) {
      const started = performance.now();
      performanceSink += workload();
      samples.push(performance.now() - started);
    }
    samples.sort((left, right) => left - right);
    const median = samples[Math.floor(samples.length / 2)];
    console.log(`PERF ${label}: median ${median.toFixed(2)} ms (${samples.map((sample) => sample.toFixed(2)).join(", ")}); ceiling ${ceilingMs} ms`);
    assert.ok(median <= ceilingMs, `${label} median ${median.toFixed(2)} ms exceeded the generous ${ceilingMs} ms smoke ceiling`);
  };
  const searchQueries = ["C major", "m7", "D/A", "root:G quality:major", "no-match-perf-query"];
  const searchWorkload = (entries) => () => searchQueries.reduce((count, query) => count + searchLibraryEntries(entries, query, { capo: 0, tuning: standard }).length, 0);
  const rankingWorkload = (entries) => () => rankVoicings(entries, "easier", rankingContext).length;
  const coverageWorkload = (entries) => () => chordLibraryCoverage(entries, standard).cells.length;
  const functionCoverageWorkload = (entries) => () => chordFunctionCoverage(entries, "G", "major", standard).length;
  measureMedian("catalog search computation", searchWorkload(chordLibrary), 500);
  measureMedian("2,000-entry search computation", searchWorkload(expandedLibrary), 1200);
  measureMedian("catalog ranking computation", rankingWorkload(chordLibrary), 500);
  measureMedian("2,000-entry bounded ranking computation", rankingWorkload(expandedLibrary), 1200);
  measureMedian("catalog coverage computation", coverageWorkload(chordLibrary), 1200);
  measureMedian("2,000-entry bounded coverage computation", coverageWorkload(expandedLibrary), 3000);
  measureMedian("catalog function-coverage computation", functionCoverageWorkload(chordLibrary), 1200);
  measureMedian("2,000-entry bounded function coverage", functionCoverageWorkload(expandedLibrary), 3000);
  assert.ok(performanceSink > 0, "performance workloads produce observable bounded results");
  console.log("Performance scope: search, ranking, and coverage computation. Catalog chart SSR is measured in the chord-workflow suite; browser paint/interaction frames are not measured.");

  console.log("Chord library insight tests passed.");
} finally {
  rmSync(path.join(root, ".test-artifacts/library-insights"), { recursive: true, force: true });
}
