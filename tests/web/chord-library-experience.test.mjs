import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const scratch = path.join(root, ".test-artifacts", `chord-library-experience-${process.pid}`);
const compiled = path.join(scratch, "compiled");
mkdirSync(scratch, { recursive: true });

try {
  const require = createRequire(import.meta.url);
  const result = spawnSync(process.execPath, [
    require.resolve("typescript/bin/tsc"), "--outDir", compiled, "--noEmit", "false", "--noEmitOnError", "false", "--incremental", "false",
    "--module", "nodenext", "--moduleResolution", "nodenext", "--rewriteRelativeImportExtensions", "true", "--resolveJsonModule", "true", "--jsx", "react-jsx", "--esModuleInterop", "true",
    "--skipLibCheck", "true", "--target", "es2022", "lib/chordLibraryExperience.ts", "lib/progressionPackExchange.ts", "lib/studentProfile.ts", "lib/chordLab.ts", "lib/chordLibraryInsights.ts", "lib/chordLibrarySetup.ts", "lib/chordLibraryEnhancements.ts",
  ], { cwd: root, encoding: "utf8" });
  const diagnostics = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  const knownJsonImportDiagnostic = result.status === 2 && /^lib\/chordQualities\.ts\(1,\d+\): error TS2856: Import attributes are not allowed on statements that compile to CommonJS 'require' calls\.?$/.test(diagnostics);
  if (result.status !== 0 && !knownJsonImportDiagnostic) process.stderr.write(diagnostics);
  assert.ok(result.status === 0 || knownJsonImportDiagnostic, "focused transpilation emits modules without unexpected diagnostics");

  const experience = require(path.join(compiled, "lib/chordLibraryExperience.js"));
  const packs = require(path.join(compiled, "lib/progressionPackExchange.js"));
  const spelling = require(path.join(compiled, "lib/noteSpelling.js"));
  const profile = require(path.join(compiled, "lib/studentProfile.js"));
  const chordLab = require(path.join(compiled, "lib/chordLab.js"));
  const chordInsights = require(path.join(compiled, "lib/chordLibraryInsights.js"));
  const setupTools = require(path.join(compiled, "lib/chordLibrarySetup.js"));
  const arrangement = require(path.join(compiled, "lib/progressionArrangement.js"));
  const enhancements = require(path.join(compiled, "lib/chordLibraryEnhancements.js"));
  const catalog = JSON.parse(readFileSync("shared/content/v1/chords.json", "utf8")).chordLibrary;
  const standard = { label: "Standard", strings: ["E", "A", "D", "G", "B", "E"], semitoneOffsets: [0, 0, 0, 0, 0, 0] };
  const sevenString = { label: "7-string Standard", strings: ["B", "E", "A", "D", "G", "B", "E"], semitoneOffsets: [0, 0, 0, 0, 0, 0, 0], openMidi: [35, 40, 45, 50, 55, 59, 64] };
  const base = {
    id: "c-major-open", root: "C", quality: "major", qualityLabel: "Major", inversion: "standard",
    chord: { name: "C", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null] },
  };

  const clear = experience.analyzeFingeringFeasibility(base.chord);
  assert.equal(clear.status, "clear", "a clean, fully fingered open shape has no chart conflict");
  assert.equal(clear.metadataComplete, true);
  const conflict = experience.analyzeFingeringFeasibility({
    frets: [3, 4, 2, 0, 1, 0], fingers: [1, 1, 2, null, 3, null],
  });
  assert.equal(conflict.status, "conflict", "one finger assigned to different frets is called out as a definite chart conflict");
  assert.match(conflict.issues[0].message, /different frets/);
  const barre = experience.analyzeFingeringFeasibility({
    frets: [1, 1, 1, 1, 1, 1], fingers: [1, 1, 1, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 },
  });
  assert.equal(barre.status, "caution", "a wide declared barre is a caution, not a false definite conflict");
  assert.equal(experience.analyzeFingeringFeasibility({ frets: [-1, 3, 2, 0, 1, 0] }).status, "review", "missing finger metadata remains reviewable");
  assert.equal(experience.analyzeFingeringFeasibility({ ...base.chord, fingers: [null, 3, 2, 4, 1, null] }).metadataComplete, false, "open strings cannot carry fretting-finger assignments");

  const higherRegister = { ...base, id: "c-major-high-g", chord: { ...base.chord, name: "C high G", frets: [-1, 3, 2, 0, 1, 3] } };
  const exactDuplicate = { ...base, id: "c-major-exact-copy" };
  const otherChord = { ...base, id: "g-major", root: "G", chord: { ...base.chord, name: "G", frets: [3, 2, 0, 0, 0, 3] } };
  const near = experience.findNearEquivalentVoicings(base, [exactDuplicate, higherRegister, otherChord], standard);
  assert.deepEqual(near.map(item => item.entry.id), [higherRegister.id], "nearby alternatives exclude exact copies and unrelated roots without removing choices");
  assert.ok(near[0].differences.some(item => item.includes("top note higher")), "nearby alternatives explain the audible register difference");

  const cFirstInversion = { ...base, chord: { ...base.chord, name: "C/E", frets: [0, 3, 2, 0, 1, 0] } };
  assert.equal(experience.chordInversionLabel(cFirstInversion, standard), "1st inversion (3 in bass)", "the sounding lowest string identifies first inversion");
  assert.equal(experience.chordInversionLabel(cFirstInversion, standard, 2), "1st inversion (3 in bass)", "capo transposition preserves the inversion interval");
  assert.equal(experience.inversionLabelForBass(base, 7), "2nd inversion (5 in bass)", "MIDI bass pitch class maps to the chord's fifth inversion");
  assert.deepEqual(experience.chordInversionOptions("major"), ["Root position", "1st inversion (3 in bass)", "2nd inversion (5 in bass)"], "inversion quiz distractors reflect the actual chord quality");

  let ear = experience.recordEarEvidence({}, base.id, "chord", true);
  ear = experience.recordEarEvidence(ear, base.id, "chord", false);
  ear = experience.recordEarEvidence(ear, base.id, "function", true);
  ear = experience.recordEarEvidence(ear, base.id, "inversion", true);
  assert.deepEqual(ear[base.id], { chordAttempts: 2, chordCorrect: 1, functionAttempts: 1, functionCorrect: 1, inversionAttempts: 1, inversionCorrect: 1 }, "ear outcomes remain separated by quiz objective");
  const clampedEar = experience.normalizeEarEvidence({ [base.id]: { chordAttempts: 2, chordCorrect: 9, functionAttempts: -1, functionCorrect: 3 } });
  assert.deepEqual(clampedEar[base.id], { chordAttempts: 2, chordCorrect: 2, functionAttempts: 0, functionCorrect: 0, inversionAttempts: 0, inversionCorrect: 0 }, "legacy ear evidence is bounded and receives safe inversion defaults");
  const evidence = experience.skillEvidenceForChord(base.id,
    { reps: 8, trackedAttempts: 3, cleanReps: 2 }, ear[base.id], [
      { id: "t1", fromId: base.id, toId: "g-major", outcome: "clean", tempo: 80, timestamp: "2026-01-01T00:00:00.000Z" },
      { id: "t2", fromId: "g-major", toId: base.id, outcome: "missed", tempo: 70, timestamp: "2026-01-02T00:00:00.000Z" },
      { id: "t3", fromId: "elsewhere", toId: "elsewhere2", outcome: "clean", tempo: 90, timestamp: "2026-01-03T00:00:00.000Z" },
    ]);
  assert.deepEqual(evidence.practice, { cleanReps: 2, trackedAttempts: 3, legacyReps: 5 }, "legacy repetitions are not silently counted as clean");
  assert.deepEqual(evidence.transitions, { clean: 1, missed: 1 }, "transition evidence is scoped to the selected chord");
  const normalizedProfile = profile.normalizeStudentProfile({ id: "student", practiceStats: { [base.id]: { reps: 4, trackedAttempts: 2, cleanReps: 1 } }, earEvidence: ear });
  assert.equal(normalizedProfile.practiceStats[base.id].cleanReps, 1, "new skill evidence survives profile normalization");
  assert.equal(normalizedProfile.earEvidence[base.id].chordCorrect, 1, "ear evidence survives profile normalization");
  assert.equal(normalizedProfile.instrumentProfile.stringGauge, "light", "older profile documents receive a safe gauge default");
  assert.equal(normalizedProfile.instrumentProfile.courseLayout, "single", "older profiles remain backward-compatible with single strings");
  assert.deepEqual(setupTools.normalizePartialCapoOffsets([2, 15, -1, "2"], 6), [2, 12, 0, 0, 0, 0], "partial-capo inputs clamp to a safe fret per string");
  const capotuned = setupTools.tuningWithPartialCapo(standard, [2, 0, 0, 0, 0, 1]);
  assert.deepEqual(capotuned.semitoneOffsets, [2, 0, 0, 0, 0, 1], "partial capo offsets compose with base tuning offsets");
  const lightFit = enhancements.scoreVoicing(base, 19, 25.5, "medium", undefined, standard.semitoneOffsets, 0, undefined, { stringGauge: "extra-light", courseLayout: "single" });
  const courseFit = enhancements.scoreVoicing(base, 19, 25.5, "medium", undefined, standard.semitoneOffsets, 0, undefined, { stringGauge: "heavy", courseLayout: "paired-octave" });
  assert.ok(courseFit.score < lightFit.score, "heavy paired courses modestly affect the practical-fit estimate");

  assert.equal(spelling.resolveNoteSpelling("current", "Bb"), "flats", "key context selects flat spelling");
  assert.equal(spelling.spellPitchClass(1, spelling.resolveNoteSpelling("current", "Bb")), "Db");
  assert.equal(spelling.resolveNoteSpelling("current", "G"), "sharps", "key context selects sharp spelling");
  assert.equal(spelling.spellPitchClass(11, "german"), "H", "explicit German spelling is retained");
  assert.equal(spelling.spellPitchClass(5, "current", { tonic: "F#", mode: "major" }), "E#", "key spelling uses the correct diatonic letter in F-sharp major");
  assert.equal(spelling.spellPitchClass(3, "current", { tonic: "Db", mode: "major" }), "Eb", "key spelling follows the D-flat major scale");
  assert.equal(spelling.spellPitchClass(9, "current", { tonic: "C", mode: "major", chordRoot: "C", chordQuality: "diminished7" }), "Bbb", "diminished-seventh chord tones keep their theoretical interval spelling");
  assert.equal(spelling.spellPitchClass(8, "current", { tonic: "C", mode: "major", chordRoot: "Ab", chordQuality: "major" }), "Ab", "chord roots retain their selected enharmonic spelling");
  assert.equal(spelling.spellPitchClass(8, "current", { tonic: "G", mode: "major" }), "G#", "out-of-scale pitches follow the key's accidental direction");
  const cSharpMajor = catalog.find((entry) => entry.id === "csharp-e-shape-major-generated");
  const cSharpSummary = chordLab.soundingSummary(cSharpMajor, standard, 0, "current", { tonic: "F#", mode: "major" });
  assert.ok(cSharpSummary.pitches.includes("E#"), "actual guitar chart notes use key-aware spelling");
  const cSharpRows = chordInsights.perStringPitchRows(cSharpMajor, standard, 0, "current", { tonic: "F#", mode: "major" });
  assert.ok(cSharpRows.rows.some((row) => row.note?.startsWith("E#")), "the per-string fretboard inspector uses the same key-aware spelling");
  const sevenShape = { ...base, chord: { name: "C seven string", frets: [1, -1, 3, 2, 0, 1, 0], fingers: [1, null, 3, 2, null, 1, null] } };
  const sevenRows = chordInsights.perStringPitchRows(sevenShape, sevenString);
  assert.equal(sevenRows.supported, true, "per-string pitch inspection supports seven-string charts");
  assert.equal(sevenRows.rows.length, 7);
  assert.deepEqual([sevenRows.rows[0].string, sevenRows.rows[0].note], [7, "C2"], "the low-B string uses its actual low register and number");
  assert.equal(enhancements.scoreVoicing(sevenShape, 19, 25.5, "medium", undefined, sevenString.semitoneOffsets).completeness, 100, "voicing fit scoring validates seven-string chord coverage");
  const aFlatMajor = catalog.find((entry) => entry.id === "ab-e-shape-major-generated");
  assert.equal(chordLab.actualChordName(aFlatMajor, standard, 0, "current", { tonic: "C", mode: "major" }), "Ab", "display chord names preserve the chord's contextual root spelling");

  const pack = {
    id: "lesson", title: "C lesson", description: "Open chords", keyCenter: "C", focus: "I-IV-V",
    chordIds: [base.id, "retired-shape"], progression: ["C", "Retired shape"], rightHandPattern: "Down strums", custom: true,
  };
  const exported = packs.createProgressionPackExport([pack], [base], "2026-01-01T00:00:00.000Z");
  assert.equal(exported.schemaVersion, packs.PROGRESSION_PACK_SCHEMA_VERSION, "exports have an explicit schema version");
  assert.equal(exported.catalogVersion, packs.CHORD_CATALOG_VERSION, "exports record the chord catalog version");
  const migrated = packs.importProgressionPacks(exported, [base]);
  assert.equal(migrated.packs[0].chordIds[0], base.id, "current chord IDs remain mapped");
  assert.equal(migrated.unresolvedCount, 1, "unknown IDs are reported rather than discarded");
  assert.equal(migrated.packs[0].unresolvedChordReferences[0].id, "retired-shape", "unknown references retain their original ID");
  const legacy = packs.importProgressionPacks([{ ...pack, chordIds: ["old-c-id"], progression: ["C"] }], [base]);
  assert.equal(legacy.migratedLegacy, true, "legacy array exports remain importable");
  assert.deepEqual(legacy.packs[0].chordIds, [base.id], "legacy chord names migrate to an unambiguous current ID");
  const audioDraft = { ...pack, id: "audio-draft", chordIds: ["", base.id, ""], progression: ["X9", "C", "D/A"], progressionReferences: [{ id: "", name: "X9" }, { id: base.id, name: "C", root: "C", quality: "major" }, { id: "", name: "D/A", root: "D", quality: "major" }] };
  const audioRoundTrip = packs.importProgressionPacks(packs.createProgressionPackExport([audioDraft], [base]), [base]);
  assert.deepEqual(audioRoundTrip.packs[0].progression, ["X9", "C", "D/A"], "audio-derived progression order and unmatched names survive export/import");
  assert.deepEqual(audioRoundTrip.packs[0].chordIds, [base.id], "only the matched step is linked to a local voicing");
  assert.equal(audioRoundTrip.unresolvedCount, 2, "unmatched audio estimates remain reviewable as unresolved references");
  const repeatedPack = { ...pack, id: "repeat", chordIds: [base.id, base.id], progression: ["C", "C"], timeline: { bpm: 104, beatsPerBar: 3, countInBars: 2, repeatCount: 3, steps: [{ chordId: base.id, section: "Verse", beats: 3 }, { chordId: base.id, section: "Chorus", beats: 6 }] } };
  const repeatedRoundTrip = packs.importProgressionPacks(packs.createProgressionPackExport([repeatedPack], [base]), [base]);
  assert.deepEqual(repeatedRoundTrip.packs[0].chordIds, [base.id, base.id], "pack transport preserves repeated chord changes in their original positions");
  assert.deepEqual(repeatedRoundTrip.packs[0].timeline.steps.map((step) => step.section), ["Verse", "Chorus"], "progression section metadata survives export and import");
  const timeline = arrangement.normalizeProgressionTimeline(repeatedRoundTrip.packs[0].timeline, repeatedRoundTrip.packs[0]);
  assert.deepEqual([timeline.bpm, timeline.beatsPerBar, timeline.countInBars, timeline.repeatCount], [104, 3, 2, 3], "tempo, meter, count-in, and repeat settings are retained");
  assert.equal(arrangement.progressionTimelineEvents(timeline).length, 6, "timeline emits bounded chord events for each repeat");
  assert.equal(arrangement.progressionTimelineEvents(timeline)[0].beat, 6, "events include the two-bar count-in before the repeated progression");
  assert.equal(packs.importProgressionPacks({ schemaVersion: 999, packs: [] }, [base]).error !== undefined, true, "unknown future schemas are rejected safely");

  console.log("Chord library experience and progression-pack migration tests passed.");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
