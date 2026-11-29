import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { performance } from "node:perf_hooks";
import path from "node:path";

const root = process.cwd();
const compiled = path.join(root, ".test-artifacts", `chord-workflow-${process.pid}`, "compiled");
mkdirSync(path.dirname(compiled), { recursive: true });
rmSync(compiled, { recursive: true, force: true });
try {
  const require = createRequire(import.meta.url);
  const compile = spawnSync(process.execPath, [
    require.resolve("typescript/bin/tsc"), "--outDir", compiled, "--noEmit", "false", "--incremental", "false",
    "--noEmitOnError", "false",
    "--module", "nodenext", "--moduleResolution", "nodenext", "--rewriteRelativeImportExtensions", "true", "--resolveJsonModule", "true", "--jsx", "react-jsx", "--esModuleInterop", "true",
    "--skipLibCheck", "true", "--target", "es2022", "lib/chordLibraryWorkflow.ts", "lib/chordLab.ts", "lib/chordLibraryEnhancements.ts", "lib/chordLibraryExperience.ts", "lib/progressionPackExchange.ts", "lib/noteSpelling.ts",
    "lib/chordAcousticAnalysis.ts",
    "components/ChordDiagram.tsx",
  ], { cwd: root, encoding: "utf8" });
  const diagnostics = `${compile.stdout ?? ""}${compile.stderr ?? ""}`.trim();
  const knownJsonImportDiagnostic = compile.status === 2 && /^lib\/chordQualities\.ts\(1,\d+\): error TS2856: Import attributes are not allowed on statements that compile to CommonJS 'require' calls\.?$/.test(diagnostics);
  if (compile.status !== 0 && !knownJsonImportDiagnostic) process.stderr.write(diagnostics);
  assert.ok(compile.status === 0 || knownJsonImportDiagnostic, "focused transpilation emits modules without unexpected diagnostics");
  assert.ok(require("node:fs").existsSync(path.join(compiled, "lib/chordLibraryWorkflow.js")), "workflow test compilation emitted runnable JavaScript");
  const workflow = require(path.join(compiled, "lib/chordLibraryWorkflow.js"));
  const { reviewQueue, completenessAudit, inversionBassDegree } = require(path.join(compiled, "lib/chordLab.js"));
  const { buildChordQualityReport, chordLibraryCoverage, rankVoicings, scoreVoicing } = require(path.join(compiled, "lib/chordLibraryEnhancements.js"));
  const { analyzeFingeringFeasibility, findNearEquivalentVoicings, normalizeEarEvidence, recordEarEvidence, skillEvidenceForChord } = require(path.join(compiled, "lib/chordLibraryExperience.js"));
  const { createProgressionPackExport, importProgressionPacks, PROGRESSION_PACK_SCHEMA_VERSION } = require(path.join(compiled, "lib/progressionPackExchange.js"));
  const { resolveNoteSpelling, spellPitchClass } = require(path.join(compiled, "lib/noteSpelling.js"));
  const { analyzeAcousticTexture, expectedChordMidi } = require(path.join(compiled, "lib/chordAcousticAnalysis.js"));
  const { CHORD_QUALITIES } = require(path.join(compiled, "lib/chordQualities.js"));
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const ChordDiagram = require(path.join(compiled, "components/ChordDiagram.js")).default;
  const chordLibrary = JSON.parse(readFileSync("shared/content/v1/chords.json", "utf8")).chordLibrary;
  const {
    buildLocalShapeReviewPacket, findCatalogChordMatches, generatePlayableVoicings, identifyChordFromPitchClasses, importLocalShapeReviewPacket, parseChordIdentity, provenanceConfidence,
    recordHumanShapeReview, validateLibraryBackup, validateLocalChordShapes, validateLocalShapeReviewPacket, validatePendingShapeReviews, validateSoundingHarmony, validateTransitionLog,
    classifyFingerMovements, suggestVoicingCorrections,
  } = workflow;

const standard = { label: "Standard", strings: ["E", "A", "D", "G", "B", "E"], semitoneOffsets: [0, 0, 0, 0, 0, 0] };
const dropD = { label: "Drop D", strings: ["D", "A", "D", "G", "B", "E"], semitoneOffsets: [-2, 0, 0, 0, 0, 0] };
const sevenString = { label: "7-string Standard", strings: ["B", "E", "A", "D", "G", "B", "E"], semitoneOffsets: [0, 0, 0, 0, 0, 0, 0], openMidi: [35, 40, 45, 50, 55, 59, 64] };
const find = (id) => chordLibrary.find((entry) => entry.id === id);
const cMajor = find("c-major-open");
assert.ok(cMajor, "curated C major fixture exists");

const chartMarkup = renderToStaticMarkup(React.createElement(ChordDiagram, { chord: cMajor.chord, onContactSelect: () => {} }));
assert.match(chartMarkup, /String 6: muted; String 5: fret 3, finger 3; String 4: fret 2, finger 2; String 3: open; String 2: fret 1, finger 1; String 1: open\./, "the accessible chart summary follows standard guitar string numbering and includes fingering");
assert.match(chartMarkup, /<desc>6-string instrument chart\. String 6: muted;/, "the SVG description includes the string-by-string summary");
assert.match(chartMarkup, /aria-label="String 6, muted"/, "the low-E position is announced as string 6");
assert.match(chartMarkup, /aria-label="String 1, open"/, "the high-E position is announced as string 1");
const sevenStringChart = { name: "C 7-string", frets: [-1, 3, 2, 0, 1, 0, 0], fingers: [null, 3, 2, null, 1, null, null] };
const sevenStringMarkup = renderToStaticMarkup(React.createElement(ChordDiagram, { chord: sevenStringChart }));
assert.match(sevenStringMarkup, /7-string instrument chart/, "seven-string diagrams identify their string count");
assert.match(sevenStringMarkup, /String 7: muted/, "seven-string accessibility starts at the low B string");
assert.deepEqual(expectedChordMidi(Array(7).fill(0), sevenString.strings, 0, Array(7).fill(0)), sevenString.openMidi, "acoustic pitch targets map the low B through high E correctly");
const texture = analyzeAcousticTexture(Float32Array.from({ length: 1024 }, (_, index) => index % 2 ? 0.05 : -0.05), new Float32Array(1024).fill(-40), 48_000);
assert.equal(texture.possibleBroadbandNoise, true, "mic texture flags only a possible broadband-noise condition");
assert.equal(analyzeAcousticTexture([], [], 48_000).possibleBroadbandNoise, false, "empty mic data is never classified as noisy");

const walkElements = (node) => Array.isArray(node) ? node.flatMap(walkElements) : node && typeof node === "object" && node.props ? [node, ...walkElements(node.props.children)] : [];
const editorEvents = [];
const editorTree = ChordDiagram({
  chord: cMajor.chord,
  interactiveEditor: {
    baseFret: 1,
    onFretSelect: (string, fret) => editorEvents.push(["fret", string, fret]),
    onOpenSelect: (string) => editorEvents.push(["open", string]),
    onMuteSelect: (string) => editorEvents.push(["mute", string]),
  },
});
const editorElements = walkElements(editorTree);
const lowEFirstFret = editorElements.find((element) => element.props["aria-label"] === "String 6, fret 1");
const highEOpen = editorElements.find((element) => element.props["aria-label"] === "String 1, open");
const lowEMute = editorElements.find((element) => element.props["aria-label"] === "String 6, muted");
assert.equal(lowEFirstFret?.props.tabIndex, 0, "interactive fret cells remain keyboard focusable");
lowEFirstFret.props.onKeyDown({ key: "Enter", preventDefault() {} });
highEOpen.props.onKeyDown({ key: " ", preventDefault() {} });
lowEMute.props.onKeyDown({ key: " ", preventDefault() {} });
lowEFirstFret.props.onKeyDown({ key: "Tab", preventDefault() { throw new Error("Tab must not be cancelled"); } });
assert.deepEqual(editorEvents, [["fret", 0, 1], ["open", 5], ["mute", 0]], "Enter and Space retain low-E-first callback indices while Tab only moves focus");

const selectedContacts = [];
const contactElements = walkElements(ChordDiagram({ chord: cMajor.chord, onContactSelect: (contact) => selectedContacts.push(contact) }));
const fifthStringContact = contactElements.find((element) => element.props["aria-label"] === "String 5, fret 3, finger 3");
fifthStringContact.props.onKeyDown({ key: " ", preventDefault() {} });
assert.deepEqual(selectedContacts, [{ string: 1, fret: 3 }], "selectable contact labels change without changing callback indexing");

const renderChartBatch = () => chordLibrary.reduce((bytes, entry) => bytes + renderToStaticMarkup(React.createElement(ChordDiagram, { chord: entry.chord })).length, 0);
let renderedBytes = renderChartBatch();
const chartRenderSamples = [];
for (let sample = 0; sample < 3; sample++) {
  const started = performance.now();
  renderedBytes = renderChartBatch();
  chartRenderSamples.push(performance.now() - started);
}
chartRenderSamples.sort((left, right) => left - right);
const chartRenderMedian = chartRenderSamples[1];
console.log(`PERF catalog chord-chart SSR: ${chordLibrary.length} diagrams, median ${chartRenderMedian.toFixed(2)} ms; ceiling 3000 ms`);
assert.ok(renderedBytes > 0 && chartRenderMedian <= 3000, "large catalog chord-chart SSR remains within its generous rendering smoke budget");
console.log("Performance scope: server-side SVG serialization of the complete catalog; browser paint/interaction frames are not measured.");

for (const [query, expected] of [["D/A", ["D", "major", "A"]], ["C/B", ["C", "major", "B"]], ["F#m7", ["F#", "minor7", null]], ["Bb7", ["Bb", "dominant7", null]], ["Cdim", ["C", "diminished", null]]]) {
  const parsed = parseChordIdentity(query);
  assert.ok(parsed, `${query} parses`);
  assert.deepEqual([parsed.root, parsed.quality, parsed.bass], expected, `${query} identity is correct`);
}
assert.deepEqual(CHORD_QUALITIES, JSON.parse(readFileSync("shared/content/v1/chord-qualities.json", "utf8")), "web chord formulas are consumed from the shared registry");
const registeredRoots = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const generatedByRoot = new Map(registeredRoots.map((root) => [root, 0]));
const generatedByQuality = new Map(CHORD_QUALITIES.map((quality) => [quality.id, 0]));
for (const quality of CHORD_QUALITIES) {
  assert.ok(quality.intervals.includes(0), `${quality.id} formula includes its root`);
  assert.equal(new Set(quality.intervals).size, quality.intervals.length, `${quality.id} formula has no duplicate intervals`);
  assert.ok(quality.intervals.every((interval) => Number.isInteger(interval) && interval >= 0 && interval < 12), `${quality.id} intervals are pitch classes`);
  assert.ok(quality.essential.length > 0 && quality.essential.every((interval) => quality.intervals.includes(interval)), `${quality.id} essential tones belong to its formula`);
  assert.ok(quality.optional.every((interval) => quality.intervals.includes(interval) && !quality.essential.includes(interval)), `${quality.id} optional tones are formula members distinct from essential tones`);
  assert.deepEqual(new Set([...quality.essential, ...quality.optional]), new Set(quality.intervals), `${quality.id} essential and optional tones account for the full formula`);
  for (const rootName of registeredRoots) {
    const identity = parseChordIdentity(`${rootName}${quality.suffix}`);
    assert.equal(identity?.quality, quality.id, `${rootName} ${quality.id} parses through the registered suffix`);
    const generated = generatePlayableVoicings(identity, standard);
    generatedByRoot.set(rootName, generatedByRoot.get(rootName) + generated.length);
    generatedByQuality.set(quality.id, generatedByQuality.get(quality.id) + generated.length);
    for (const candidate of generated) assert.equal(validateSoundingHarmony(candidate, standard).status, "pass", `${candidate.chord.name} passes standard-tuning harmony validation`);
  }
}
for (const [rootName, count] of generatedByRoot) assert.ok(count > 0, `${rootName} generated at least one validated voicing across registered qualities`);
for (const [quality, count] of generatedByQuality) assert.ok(count > 0, `${quality} generated at least one validated voicing across registered roots`);
const capoGenerated = generatePlayableVoicings(parseChordIdentity("Cmaj7"), standard, 2);
assert.ok(capoGenerated.length > 0 && capoGenerated.every((candidate) => validateSoundingHarmony(candidate, standard, 2).status === "pass"), "capo-aware generation and validation agree for representative extended voicings");
const dropDGenerated = generatePlayableVoicings(parseChordIdentity("D"), dropD);
assert.ok(dropDGenerated.length > 0 && dropDGenerated.every((candidate) => validateSoundingHarmony(candidate, dropD).status === "pass"), "Drop D generation and validation agree for representative voicings");
for (const query of ["C+", "Caug", "Cm7b5", "Cm7♭5", "Cø7", "C half-diminished", "Cdim7", "C°7", "C6", "Cm6", "C-6", "C-7", "C9", "Cm9", "Cmaj9", "C11", "Cm11", "Cmaj11", "C13", "Cm13", "Cmaj13", "C♯maj7", "C♭/E♭"]) assert.ok(parseChordIdentity(query), `${query} parses using the shared chord quality registry`);
for (const query of ["", "H", "C/E/G", "C".repeat(49), "C/Hz"]) assert.equal(parseChordIdentity(query), null, `${query} is rejected safely`);

const dOverA = generatePlayableVoicings(parseChordIdentity("D/A"), standard);
assert.ok(dOverA.length > 0 && dOverA.length <= 6, "generator returns a small bounded result set");
for (const shape of dOverA) {
  assert.equal(shape.provenance, "generated");
  assert.equal(shape.inversion, "inverted");
  assert.equal(shape.chord.frets.length, 6);
  assert.ok(shape.chord.frets.every((fret) => Number.isInteger(fret) && fret >= -1 && fret <= 7), "generated frets remain in search bounds");
  const sounding = shape.chord.frets.flatMap((fret, i) => fret < 0 ? [] : [{ midi: [40, 45, 50, 55, 59, 64][i] + fret, pitch: ([40, 45, 50, 55, 59, 64][i] + fret) % 12 }]);
  assert.equal(sounding.reduce((lowest, note) => note.midi < lowest.midi ? note : lowest).pitch, 9, "slash chord bass is the requested A");
  assert.ok(sounding.every(({ pitch }) => [2, 6, 9].includes(pitch)), "generated notes belong to D major");
}
assert.ok(dOverA.some(shape => shape.chord.frets[0] < 0), "slash bass generation can place A above a muted low E string");

const cOverBGenerated = generatePlayableVoicings(parseChordIdentity("C/B"), standard);
assert.ok(cOverBGenerated.length > 0, "non-chord slash bass generation returns feasible C/B shapes");
for (const shape of cOverBGenerated) {
  const sounding = shape.chord.frets.flatMap((fret, i) => fret < 0 ? [] : [{ midi: [40, 45, 50, 55, 59, 64][i] + fret, pitch: ([40, 45, 50, 55, 59, 64][i] + fret) % 12 }]);
  const lowest = sounding.reduce((current, note) => note.midi < current.midi ? note : current);
  assert.equal(lowest.pitch, 11, "C/B uses B as its actual lowest sounding pitch");
  assert.ok(sounding.every(({ pitch }) => [0, 4, 7, 11].includes(pitch)), "C/B contains only C-major tones plus the requested B bass");
}
assert.ok(cOverBGenerated.some(shape => shape.chord.frets[0] < 0 && shape.chord.frets[1] >= 0), "C/B can place its requested bass on the A string");

const unreachableTuning = { label: "Unison E", strings: ["E", "E", "E", "E", "E", "E"], semitoneOffsets: [24, 19, 14, 9, 5, 0] };
assert.deepEqual(generatePlayableVoicings(parseChordIdentity("C/C"), unreachableTuning), [], "an unreachable slash bass still returns no generated candidates");
assert.ok(generatePlayableVoicings(parseChordIdentity("C"), dropD).length <= 6, "alternate tuning is accepted");
const sevenStringCandidates = generatePlayableVoicings(parseChordIdentity("C"), sevenString);
assert.ok(sevenStringCandidates.length > 0 && sevenStringCandidates.every((shape) => shape.chord.frets.length === 7), "voicing generation emits full seven-string shapes");
assert.ok(sevenStringCandidates.every((shape) => validateSoundingHarmony(shape, sevenString).status === "pass"), "seven-string harmonic validation uses low-B pitch math");
assert.deepEqual(generatePlayableVoicings(parseChordIdentity("C"), { ...standard, semitoneOffsets: [0, 0] }), [], "invalid tuning shape is rejected");

const persistedShapes = validateLocalChordShapes([...dOverA, dOverA[0], { ...dOverA[0], id: "bad-id" }]);
assert.equal(persistedShapes.length, dOverA.length, "duplicate and malformed local shape records are discarded");
const tamperedShape = validateLocalChordShapes([{ ...dOverA[0], chord: { ...dOverA[0].chord, frets: [0, 0] } }]);
assert.deepEqual(tamperedShape, [], "malformed fret arrays cannot be imported");
const attributedShape = validateLocalChordShapes([{ ...dOverA[0], contributor: "Player A", source: "https://example.test/chart", license: "CC BY 4.0", tuningNotes: ["D", "A", "D", "G", "B", "E"], capo: 2 }])[0];
assert.equal(attributedShape.contributor, "Player A", "local contribution attribution survives validation");
assert.equal(attributedShape.license, "CC BY 4.0", "license metadata is retained with the local chart");
assert.deepEqual(attributedShape.tuningNotes, ["D", "A", "D", "G", "B", "E"], "chart-specific tuning is retained for review");
assert.equal(attributedShape.capo, 2, "chart-specific capo is retained for review");
const unsafeSourceUrl = validateLocalChordShapes([{ ...dOverA[0], source: "Practice notebook", sourceUrl: "javascript:alert(1)" }])[0];
assert.equal(unsafeSourceUrl.source, "Practice notebook", "plain source attribution is retained as text");
assert.equal(unsafeSourceUrl.sourceUrl, undefined, "unsafe source URL schemes are discarded");

assert.equal(validateSoundingHarmony(cMajor, standard).status, "pass", "curated C major passes standard tuning theory validation");
const wrongQuality = { ...cMajor, quality: "minor" };
assert.equal(validateSoundingHarmony(wrongQuality, standard).status, "invalid", "mismatched chord quality is flagged");
assert.equal(validateSoundingHarmony(cMajor, standard, 1).status, "pass", "capo shifts both expected and sounding pitches");
assert.equal(validateSoundingHarmony(cMajor, dropD).status, "pass", "alternate tuning is included in sounding-note validation");
const unsupported = { ...cMajor, quality: "not-a-real-quality" };
assert.equal(validateSoundingHarmony(unsupported, standard).status, "unverified", "unsupported formulas do not claim validation");
assert.equal(provenanceConfidence(cMajor, "generated", validateSoundingHarmony(cMajor, standard)).score, 63, "passing generated candidate confidence remains below curated confidence");
assert.equal(provenanceConfidence(cMajor, "generated", validateSoundingHarmony(wrongQuality, standard)).score, 15, "failed validation lowers confidence");

const c7NoFifth = { ...cMajor, quality:"dominant7", chord:{...cMajor.chord,frets:[8,7,8,9,-1,-1]} };
assert.equal(validateSoundingHarmony(c7NoFifth,standard).status,"pass","a voicing with all essential C7 tones may omit its optional fifth");
assert.deepEqual(completenessAudit(c7NoFifth,standard).optionalMissing,["G"],"omitted optional fifth is reported separately");
assert.deepEqual(completenessAudit(c7NoFifth,standard).missing,[],"optional fifth omission is not classified as an essential-tone failure");
const cOverE = { ...cMajor, inversion:"inverted", chord:{...cMajor.chord,name:"C/E",frets:[-1,7,5,5,5,-1]} };
assert.match(inversionBassDegree(cOverE,standard).label,/3rd in bass · E/,"inversion label uses actual bass degree and note");
assert.match(inversionBassDegree(cOverE,standard,1,"flats").label,/3rd in bass · F/ ,"capo flows through bass-degree labels");
assert.match(inversionBassDegree(cOverE,standard,9,"flats").label,/3rd in bass · Db/ ,"enharmonic bass labels honor the flat spelling preference");
const invalidNearby = {...cMajor,chord:{...cMajor.chord,frets:[-1,3,2,0,1,1]}};
const fixes = suggestVoicingCorrections(invalidNearby,standard);
assert.ok(fixes.length > 0 && fixes.length <= 5,"nearby single-string corrections are deterministic and bounded");
assert.equal(suggestVoicingCorrections(cMajor,standard).length,0,"valid charts do not compute correction options");
assert.ok(validateSoundingHarmony(invalidNearby,standard).stringIssues.length>0,"theory report identifies offending string and fret");
const coverage=chordLibraryCoverage([cMajor,cOverE],standard);
assert.equal(coverage.scanned,2);
const cMajorCoverage=coverage.cells.find(cell=>cell.root==="C"&&cell.quality==="major");
assert.ok(cMajorCoverage.byDegree["3rd in bass"]>0,"coverage groups actual inversion degrees");
assert.deepEqual(cMajorCoverage.validation,{pass:2,invalid:0,unverified:0},"coverage exposes family-level validation buckets");
assert.deepEqual(cMajorCoverage.byDegreeValidation["3rd in bass"],{total:1,validated:1,pass:1,invalid:0,unverified:0},"each bass degree exposes total and passing chart counts");
const coverageInvalid={...cMajor,id:"coverage-invalid",chord:{...cMajor.chord,frets:[-1,3,2,0,1,1]}};
const coverageUnverified={...cMajor,id:"coverage-unverified",chord:{...cMajor.chord,frets:[-1,3,2]}};
const mixedCoverage=chordLibraryCoverage([cMajor,coverageInvalid,coverageUnverified],standard).cells.find(cell=>cell.root==="C"&&cell.quality==="major");
assert.deepEqual(mixedCoverage.validation,{pass:1,invalid:1,unverified:1},"coverage separates passing, invalid, and unverified charts within a family");
assert.equal(Object.values(mixedCoverage.byDegreeValidation).reduce((sum,degree)=>sum+degree.total,0),3,"bass-position totals account for every stored family shape");
const mixedCoverageReport=chordLibraryCoverage([cMajor,coverageInvalid,coverageUnverified],standard);
assert.deepEqual(mixedCoverageReport.reviewCandidates.map(candidate=>candidate.status),["invalid","unverified"],"the existing coverage pass exposes invalid and unverified review candidates distinctly");
assert.ok(mixedCoverageReport.reviewCandidates.every(candidate=>candidate.reason.length>0),"coverage review candidates include the validator reason");
assert.ok(chordLibraryCoverage(Array.from({length:25},(_,index)=>({...coverageInvalid,id:`coverage-invalid-${index}`})),standard).reviewCandidates.length<=20,"coverage review candidates remain capped at twenty");
const lowPriorityInvalid={...coverageInvalid,id:"coverage-invalid-low-priority"}, highPriorityInvalid={...coverageInvalid,id:"coverage-invalid-high-priority"};
const prioritizedCoverage=chordLibraryCoverage([lowPriorityInvalid,highPriorityInvalid],standard,0,{favoriteIds:[highPriorityInvalid.id],practiceStats:{[lowPriorityInvalid.id]:{misses:2}},chartFeedback:{[lowPriorityInvalid.id]:{soundsWrong:3}}});
assert.equal(prioritizedCoverage.reviewCandidates[0].id,lowPriorityInvalid.id,"review candidates prioritize repeated misses and reported sound issues ahead of favorites alone");
const capoCoverage=chordLibraryCoverage([cMajor],standard,2);
const capoCMajor=capoCoverage.cells.find(cell=>cell.root==="C"&&cell.quality==="major");
assert.equal(capoCMajor.byDegree["root position"],1,"capo coverage compares the bass with the capo-transposed root");
assert.equal(capoCMajor.byDegree["other / slash bass"],0,"capo root-position shapes are not mislabeled as slash bass voicings");
const report=buildChordQualityReport([cMajor,wrongQuality,unsupported],standard);
assert.deepEqual(report.counts.theory,{pass:1,invalid:1,unverified:1},"export report totals pass, invalid, and unverified separately");
assert.ok(report.coverage.cells.length<=12*23,"coverage export is bounded by root and supported quality sets");
const legacyLocal=validateLocalChordShapes([{...dOverA[0],reviewStatus:undefined,reviewedAt:undefined}]);
assert.equal(legacyLocal[0].reviewStatus,"unreviewed","legacy local shapes remain import-compatible and default to review");
const approved=validateLocalChordShapes([{...dOverA[0],reviewStatus:"user-verified",reviewedAt:"2026-10-21T12:00:00Z"}]);
assert.equal(approved[0].reviewStatus,"user-verified","approved status stays local and survives validation");
const manualReviewShape = {...approved[0],id:"local-manual-review-fixture",root:cMajor.root,quality:cMajor.quality,inversion:"standard",chord:cMajor.chord,provenance:"manual",reviewStatus:"unreviewed",contributor:"Player A",source:"https://example.test/chart",license:"CC BY 4.0",tuningNotes:dropD.strings,capo:2};
const reviewPacket = buildLocalShapeReviewPacket([manualReviewShape, approved[0], ...dOverA], standard, 0, { submittedBy:"A. Reviewer", note:"Check the bass movement." });
assert.equal(reviewPacket.kind,"local-chord-shape-review-packet");
assert.equal(reviewPacket.schemaVersion,2);
assert.equal(reviewPacket.canonicalPromotion,false,"review export never promotes local shapes to canonical content");
assert.equal(reviewPacket.attribution.submittedBy,"A. Reviewer");
assert.equal(reviewPacket.entries[0].provenance,"manual");
assert.equal(reviewPacket.entries[0].reviewStatus,"unreviewed");
assert.equal(reviewPacket.entries[0].shape.source,"https://example.test/chart","review exports preserve contributor source links");
assert.equal(reviewPacket.entries[0].shape.license,"CC BY 4.0","review exports preserve licensing details");
assert.equal(reviewPacket.entries[0].shape.capo,2,"review exports preserve chart-specific capo data");
assert.equal(reviewPacket.entries[0].pitchValidation.status,"pass","review pitch validation uses the chart's own tuning and capo, not the surrounding UI defaults");
assert.equal(reviewPacket.entries[1].provenance,"generated");
assert.equal(reviewPacket.entries[1].reviewStatus,"user-verified");
assert.equal(reviewPacket.entries[0].formula.qualityId,"major");
assert.ok(["pass","invalid","unverified"].includes(reviewPacket.entries[0].pitchValidation.status));
assert.ok(!JSON.stringify(reviewPacket).toLowerCase().includes("teacher verified"),"review packet makes no teacher endorsement claim");
const boundedPacket = buildLocalShapeReviewPacket(Array.from({length:205},(_,i)=>({...dOverA[0],id:`local-generated-review-${i}`})),standard);
assert.equal(boundedPacket.entries.length,200,"review export is capped at the local-shape import bound");
assert.equal(boundedPacket.scope.capped,true);
assert.equal(validateLocalShapeReviewPacket(reviewPacket).ok,true,"attributed review packets pass the bounded packet validator");
assert.equal(validateLocalShapeReviewPacket({...reviewPacket,canonicalPromotion:true}).ok,false,"review imports reject any canonical-promotion claim");
assert.equal(validateLocalShapeReviewPacket({...reviewPacket,entries:[{shape:{id:"bad"}}]}).ok,false,"malformed review shapes are rejected before queue import");
const importedReviews=importLocalShapeReviewPacket(reviewPacket,[],"2026-10-22T12:00:00Z");
assert.equal(importedReviews.ok,true);
assert.equal(importedReviews.importedCount,reviewPacket.entries.length,"every validated packet entry enters the pending local queue");
assert.equal(importedReviews.data[0].attributedBy,"A. Reviewer");
assert.equal(importedReviews.data[0].history.length,0,"automated packet validation does not create a human decision");
const duplicateImport=importLocalShapeReviewPacket(reviewPacket,importedReviews.data,"2026-10-22T12:05:00Z");
assert.equal(duplicateImport.importedCount,0,"re-importing the same packet does not duplicate pending reviews");
const reviewedQueue=recordHumanShapeReview(importedReviews.data,importedReviews.data[0].id,"changes-requested","Morgan","Bass string buzzes","2026-10-22T13:00:00Z");
assert.deepEqual(reviewedQueue[0].history[0],{reviewer:"Morgan",decision:"changes-requested",note:"Bass string buzzes",timestamp:"2026-10-22T13:00:00.000Z",source:"human"},"explicit human decisions retain reviewer, note, and timestamp");
assert.equal(reviewedQueue[0].shape.reviewStatus,"unreviewed","queue decisions do not silently promote the local shape");
assert.equal(recordHumanShapeReview(reviewedQueue,reviewedQueue[0].id,"approved","","", "2026-10-22T14:00:00Z")[0].history.length,1,"blank reviewer names cannot create human verification");
assert.ok(validatePendingShapeReviews(Array.from({length:210},(_,index)=>({...reviewedQueue[0],id:`review-local-manual-bounded-${index}`}))).length<=200,"pending review storage is bounded");
const baseScore=scoreVoicing(cMajor,19,25.5,"medium"), unseenScore=scoreVoicing(cMajor,19,25.5,"medium",undefined,[0,0,0,0,0,0],0,{reps:0,clean:0,misses:0});
assert.equal(baseScore.score,unseenScore.score,"unpracticed voicings have no hidden score penalty");
const practiceScore=scoreVoicing(cMajor,19,25.5,"medium",undefined,[0,0,0,0,0,0],0,{reps:10,clean:9,misses:1});
assert.ok(practiceScore.score>=baseScore.score-6&&practiceScore.score<=baseScore.score+4,"practice score remains conservatively bounded");
assert.ok(practiceScore.reasons.some(reason=>reason.includes("Practice signal")),"practice score explains the measured adjustment");
assert.ok(baseScore.reasons.some(reason=>reason.includes("No practice penalty")),"unpracticed score rationale is explicit");
const rankingContext={handSpanCm:19,scaleLengthInches:25.5,action:"medium",tuningOffsets:[0,0,0,0,0,0],capo:0,selected:cMajor};
const highFret={...cMajor,id:"high-fret",chord:{...cMajor.chord,frets:cMajor.chord.frets.map(fret=>fret>0?fret+5:fret)}};
const rankingInput=[highFret,cMajor];
assert.equal(rankVoicings(rankingInput,"default",rankingContext),rankingInput,"default ranking returns the original list without changing order");
assert.equal(rankVoicings(rankingInput,"lower",rankingContext)[0].id,cMajor.id,"lower-fret preference moves the lower-position shape first");
assert.equal(rankVoicings(rankingInput,"easier",rankingContext).length,rankingInput.length,"easier-grip ranking retains all matching shapes");
const instrumentFit={...cMajor,id:"instrument-fit"}, unratedFit={...cMajor,id:"unrated-fit"}, awkwardFit={...cMajor,id:"awkward-fit"};
const personalRanking=rankVoicings([awkwardFit,unratedFit,instrumentFit,cMajor],"personal",{...rankingContext,personalRatings:{[cMajor.id]:"comfortable",[instrumentFit.id]:"instrument-specific",[awkwardFit.id]:"awkward"}});
assert.deepEqual(personalRanking.map(entry=>entry.id),[cMajor.id,instrumentFit.id,unratedFit.id,awkwardFit.id],"personal fit ranks comfortable, instrument-specific, unrated, then awkward while preserving ties");
const customPitches=cMajor.chord.frets.flatMap((fret,index)=>fret<0?[]:[([40,45,50,55,59,64][index]+fret)%12]);
const customMatches=findCatalogChordMatches(customPitches,[cMajor],standard,0,5);
assert.equal(customMatches[0]?.entry.id,cMajor.id,"custom sounding notes match a stored chart");
assert.equal(customMatches[0]?.match,"exact");
assert.equal(findCatalogChordMatches(customPitches,[cMajor],standard,0,99).length,1,"catalog matching returns only available bounded entries");
assert.deepEqual(findCatalogChordMatches([],chordLibrary,standard),[],"empty custom shapes do not trigger guessed catalog matches");
const capoCustomPitches=cMajor.chord.frets.flatMap((fret,index)=>fret<0?[]:[([40,45,50,55,59,64][index]+2+fret)%12]);
assert.equal(findCatalogChordMatches(capoCustomPitches,[cMajor],standard,2)[0]?.match,"exact","custom chart comparison includes capo and tuning offsets");
const capoNearMatch = { ...cMajor, chord: { ...cMajor.chord, frets: cMajor.chord.frets.map((fret, index) => index === 3 ? 1 : fret) } };
assert.equal(findCatalogChordMatches(capoCustomPitches,[capoNearMatch],standard,2)[0]?.match,"close","nearby custom matches compare the capo-transposed chord identity");

const edgeFailures = [];
const edgeCase = (name, run) => {
  try { run(); console.log(`PASS edge case: ${name}`); }
  catch (error) { edgeFailures.push({ name, error }); console.error(`FAIL edge case: ${name}: ${error.message}`); }
};
edgeCase("C/B retains the non-chord slash bass and can produce a candidate", () => {
  const identity = parseChordIdentity("C/B");
  assert.equal(identity.bass, "B");
  const shapes = generatePlayableVoicings(identity, standard);
  assert.ok(shapes.length > 0, "non-chord slash bass should not be silently treated as a C-triad tone");
  for (const shape of shapes) {
    const first = shape.chord.frets.findIndex((fret) => fret >= 0);
    assert.notEqual(first, -1);
    assert.equal(([40, 45, 50, 55, 59, 64][first] + shape.chord.frets[first]) % 12, 11);
  }
});
edgeCase("inverted validation rejects a root-position bass but accepts C/E", () => {
  const rootBassMarkedInverted = { ...cMajor, inversion: "inverted" };
  assert.equal(validateSoundingHarmony(rootBassMarkedInverted, standard).status, "invalid");
  const firstInversion = { ...cMajor, inversion: "inverted", chord: { ...cMajor.chord, name: "C/E", frets: [-1, 7, 5, 5, 5, -1] } };
  assert.equal(validateSoundingHarmony(firstInversion, standard).status, "pass");
});
edgeCase("Drop D selects the lowered sixth string as the actual bass", () => {
  const dShape = { ...cMajor, root: "D", quality: "major", inversion: "standard", chord: { ...cMajor.chord, name: "D", frets: [0, -1, 0, 2, 3, 2] } };
  assert.equal(validateSoundingHarmony(dShape, dropD).status, "pass");
  assert.equal(validateSoundingHarmony(dShape, standard).status, "invalid", "the same shape must not be treated as Drop D under standard tuning");
});
edgeCase("MIDI note-off preserves a shared pitch class while another octave remains held", () => {
  const source = readFileSync("components/ChordLabPanel.tsx", "utf8");
  assert.doesNotMatch(source, /old\.filter\(n\s*=>\s*n\s*!==\s*note\s*%\s*12\)/, "MIDI state must retain active note numbers, not remove a pitch class on any octave's note-off");
  assert.match(source, /identifyChordFromPitchClasses\([^\n]*map\([^\n]*%\s*12/, "active MIDI note numbers should be reduced to pitch classes only for chord identification");
});
assert.deepEqual(identifyChordFromPitchClasses([0, 4, 7]), { root: "C", quality: "major" }, "pitch-class input identifies a major triad");
assert.deepEqual(identifyChordFromPitchClasses([9, 0, 4]), { root: "A", quality: "minor" }, "input order does not affect minor-chord recognition");
assert.deepEqual(identifyChordFromPitchClasses([0, 4, 10]), { root: "C", quality: "dominant7" }, "pitch-set matching uses the central dominant seventh formula with its optional fifth omitted");
assert.equal(identifyChordFromPitchClasses([0, 3, 6, 10]), null, "enharmonic half-diminished/minor-sixth equivalence is not guessed");
assert.equal(identifyChordFromPitchClasses([0, 4, 8]), null, "symmetrical augmented pitch sets remain unlabelled when the root is ambiguous");
assert.equal(identifyChordFromPitchClasses([]), null, "empty MIDI input has no chord identity");
assert.equal(identifyChordFromPitchClasses([0, 1, 6]), null, "unsupported pitch collections do not receive a guessed identity");

const backup = { version: 1, data: { overrides: {}, history: {}, collections: [], shapes: dOverA, transitions: [] } };
assert.equal(validateLibraryBackup(backup).ok, true, "valid local backup is accepted");
assert.equal(validateLibraryBackup({ ...backup, version: 99 }).ok, false, "unknown backup versions are rejected");
assert.equal(validateLibraryBackup({ ...backup, data: { ...backup.data, shapes: "bad" } }).ok, false, "malformed backup sections are rejected");
assert.equal(validateLibraryBackup({ version: 1, data: { ...backup.data, shapes: [...dOverA, ...dOverA] } }).data.shapes.length, dOverA.length, "backup shape imports are deduplicated and validated");
assert.equal(validateLibraryBackup({ version: 1, data: { ...backup.data, shapes: [], transitions: [] }, padding: "x".repeat(256_100) }).ok, false, "oversized backups are rejected");
const labSource = readFileSync("components/ChordLabPanel.tsx", "utf8");
assert.match(labSource, /Keep local conflicts and merge/, "import UI exposes a local-wins merge choice");
assert.match(labSource, /Use imported records/, "import UI exposes an explicit replace choice");
assert.match(labSource, /const merged=\{\.\.\.safeOverrides,\.\.\.overrides\}/, "merge policy retains local override values on ID conflicts");
assert.match(labSource, /!current\.some\(c=>c\.id===x\.id\)/, "merge policy retains existing collection, shape, and transition IDs");
assert.match(labSource,/Export JSON quality report/,"quality export is an accessible named control in the maintenance panel");
assert.match(labSource,/Suggest nearby fret or mute corrections/,"correction computation requires an explicit accessible action");
assert.match(readFileSync("components/ChordSearchFallback.tsx","utf8"),/Approve as user-verified local shape/,"generated candidate approval is explicit and local");

const moves = classifyFingerMovements(
  { name: "A", frets: [-1, 0, 2, 2, 2, 0], fingers: [null, null, 2, 3, 4, null] },
  { name: "B", frets: [-1, 2, 4, 4, 4, 2], fingers: [null, 1, 3, 3, 3, 1] },
);
assert.equal(moves.length, 6, "movement inspector describes all six strings");
assert.equal(moves[0].state, "muted both");
assert.equal(moves[2].state, "re-finger");
assert.equal(moves[4].state, "re-finger");
assert.equal(moves[5].state, "move");

const log = validateTransitionLog([
  { id: "clean", fromId: "a", toId: "b", outcome: "clean", tempo: 80.4, timestamp: "2026-10-20T12:00:00Z" },
  { id: "bad-tempo", fromId: "a", toId: "b", outcome: "missed", tempo: 999, timestamp: "2026-10-20T12:00:00Z" },
  { id: "bad-date", fromId: "a", toId: "b", outcome: "clean", tempo: 80, timestamp: "invalid" },
]);
assert.equal(log.length, 1, "invalid observed transition events are dropped");
assert.equal(log[0].tempo, 80, "observed tempo is normalized to an integer");
assert.equal(validateTransitionLog(Array.from({ length: 510 }, (_, i) => ({ id: `e${i}`, fromId: "a", toId: "b", outcome: "clean", tempo: 80, timestamp: "2026-10-20T12:00:00Z" }))).length, 500, "transition history is bounded");

const due = { ...cMajor, id: "due" }, unpracticed = { ...cMajor, id: "new" };
const queue = reviewQueue([unpracticed, due], { due: { reps: 3, misses: 2, nextReviewAt: "2026-10-20T00:00:00Z" } }, Date.parse("2026-10-21T00:00:00Z"));
assert.equal(queue[0].entry.id, "due", "due and weak items are prioritized ahead of new shapes");
assert.equal(queue[0].due, true);
assert.ok(queue.find((item) => item.entry.id === "new").reason.includes("No repetitions"), "unpracticed entries are explicitly identified");

if (edgeFailures.length) {
  throw new AggregateError(edgeFailures.map(({ name, error }) => new Error(`${name}: ${error.message}`)), `${edgeFailures.length} requested edge case(s) failed`);
}

  console.log("Chord library workflow acceptance tests passed.");
} finally {
  rmSync(path.dirname(compiled), { recursive: true, force: true });
}
