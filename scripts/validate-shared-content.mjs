import fs from "node:fs";
import path from "node:path";
import { validateChordQualityDefinitions, validateHarmonicNotes, validateHarmonicReviewBaseline } from "./validate-harmonic-notes.mjs";
import { buildChordLibraryRegressionSnapshot, compareChordLibraryRegressionSnapshot } from "./chord-library-regression.mjs";

const directory = path.join(process.cwd(), "shared/content/v1");
const read = (name) => JSON.parse(fs.readFileSync(path.join(directory, name), "utf8"));
const chords = read("chords.json");
const rightHand = read("right-hand.json");
const songs = read("songs.json");
const settings = read("settings.json");
const harmonicReviewBaseline = read("harmonic-review-baseline.json");
const chordLibraryRegressionBaseline = read("chord-library-regression-baseline.json");
const fail = (message) => { throw new Error(message); };

for (const document of [chords, rightHand, settings]) {
  if (document.schemaVersion !== 1) fail("Chord, right-hand, and settings documents must use schemaVersion 1");
}
if (songs.schemaVersion !== 2) fail("The songs document must use schemaVersion 2");

const chordIDs = new Set();
const chordFamilies = new Map();
for (const entry of chords.chordLibrary) {
  if (!entry.id || chordIDs.has(entry.id)) fail(`Duplicate or missing chord id: ${entry.id}`);
  chordIDs.add(entry.id);
  if (entry.chord.frets.length !== 6 || entry.chord.fingers.length !== 6) fail(`${entry.id} must define six strings`);
  if (!entry.chord.name || !entry.position || !entry.quality) fail(`${entry.id} is missing chord naming metadata`);
  if (entry.chord.frets.some((fret) => !Number.isInteger(fret) || fret < -1)) fail(`${entry.id} has an invalid fret`);
  if (entry.chord.fingers.some((finger) => finger !== null && ![1, 2, 3, 4].includes(finger))) fail(`${entry.id} has an invalid finger`);
  if (entry.chord.barre && (entry.chord.barre.from < 0 || entry.chord.barre.to > 5 || entry.chord.barre.from > entry.chord.barre.to)) fail(`${entry.id} has an invalid barre`);
  if (entry.inversion === "inverted" && !entry.chord.name.includes("/")) fail(`${entry.id} must identify its slash bass`);
  const familyKey = `${entry.root}:${entry.quality}`;
  const family = chordFamilies.get(familyKey) ?? { standard: 0, inverted: 0 };
  family[entry.inversion] += 1;
  chordFamilies.set(familyKey, family);
}
for (const [familyKey, family] of chordFamilies) {
  if (family.standard === 0 || family.inverted === 0) {
    console.warn(`Coverage note: ${familyKey} has ${family.standard} standard and ${family.inverted} inverted voicings`);
  }
}
for (const level of chords.levels) for (const id of level.chordIds) if (!chordIDs.has(id)) fail(`Unknown level chord ${id}`);
for (const pack of chords.progressionPacks) for (const id of pack.chordIds) if (!chordIDs.has(id)) fail(`Unknown pack chord ${id}`);
if (chords.levels.length !== 4) fail("Expected four trainer levels");
if (chords.progressionPacks.length !== 4) fail("Expected four built-in progression packs");

const exerciseIDs = new Set(rightHand.exercises.map((exercise) => exercise.id));
if (!rightHand.contentProvenance?.source || !rightHand.contentProvenance?.attribution || !rightHand.contentProvenance?.licenseScope) fail("Right-hand content needs source, attribution, and license scope metadata");
for (const difficulty of ["beginner", "intermediate", "expert"]) if (!rightHand.difficultyEntryCriteria?.[difficulty]) fail(`Right-hand ${difficulty} needs explicit entry criteria`);
if (exerciseIDs.size !== 36) fail(`Expected 36 unique right-hand exercises, found ${exerciseIDs.size}`);
for (const exercise of rightHand.exercises) {
  if (!["strumming", "plectrum", "fingerpicking"].includes(exercise.technique)) fail(`Unsupported right-hand technique ${exercise.technique}`);
  if (!["beginner", "intermediate", "expert"].includes(exercise.difficulty)) fail(`Unsupported right-hand difficulty ${exercise.difficulty}`);
  if (!exercise.pattern?.length || exercise.bpm < 40 || exercise.bpm > 180) fail(`Invalid right-hand exercise ${exercise.id}`);
}
const songIDs = new Set();
const techniques = new Set(["strumming", "fingerpicking", "plectrum"]);
for (const song of songs.songs) {
  if (!song.id || songIDs.has(song.id)) fail(`Duplicate or missing song id: ${song.id}`);
  songIDs.add(song.id);
  if (!song.title || !song.artist || !song.license || !song.sections?.length) fail(`Song ${song.id} is missing required metadata or sections`);
  if (!Array.isArray(song.variations) || song.variations.length < 3) fail(`Song ${song.id} needs at least three variations`);
  const variationIDs = new Set();
  for (const variation of song.variations) {
    if (!variation.id || variationIDs.has(variation.id)) fail(`Duplicate variation in ${song.id}`);
    variationIDs.add(variation.id);
    if (!techniques.has(variation.technique)) fail(`Unsupported technique ${variation.technique} in ${song.id}`);
  }
}
if (songs.songs.length !== 50) fail(`Expected 50 songs, found ${songs.songs.length}`);
if (settings.tunings.length !== 5) fail("Expected five tunings, including seven-string standard adaptation");
const sevenString = settings.tunings.find((tuning) => tuning.id === "standard-7");
if (!sevenString || sevenString.strings.length !== 7 || sevenString.semitoneOffsets.length !== 7) fail("The seven-string tuning must define seven strings and offsets");

validateChordQualityDefinitions(chords.qualityDefinitions);
validateHarmonicReviewBaseline(harmonicReviewBaseline);
const harmonicReport = validateHarmonicNotes(chords.chordLibrary, chords.qualityDefinitions, undefined, harmonicReviewBaseline);
if (harmonicReport.malformed.length) fail(`Malformed chord charts: ${harmonicReport.malformed.join(", ")}`);
if (harmonicReport.bassWarnings) fail(`Incorrect slash-bass labels: ${harmonicReport.slashBassWarnings.join(", ")}`);
if (harmonicReport.unreviewedPartialNotes.length) fail(`New or worsened unreviewed partial-tone charts: ${harmonicReport.unreviewedPartialNotes.map((item) => `${item.id} missing ${item.newIntervals.join(",")}`).join("; ")}`);
const regressionReport = compareChordLibraryRegressionSnapshot(buildChordLibraryRegressionSnapshot(chords, harmonicReport), chordLibraryRegressionBaseline);
if (regressionReport.regressions.length) fail(`Chord library release regression: ${regressionReport.regressions.join("; ")}`);
if (regressionReport.chartChanges.addedChartIds.length || regressionReport.chartChanges.modifiedChartIds.length) {
  console.log(`Chord chart changes: added [${regressionReport.chartChanges.addedChartIds.join(", ")}]; modified [${regressionReport.chartChanges.modifiedChartIds.join(", ")}].`);
}

console.log(`Shared content is valid: ${chordIDs.size} chords, 4 levels, 4 packs, 36 exercises, 50 songs, 5 tunings. Harmonic coverage: ${harmonicReport.complete} complete; ${harmonicReport.partial} review-required legacy gaps unresolved (${harmonicReport.partialNotes.filter((item) => item.essentialMissing.length).length} with essential-tone gaps, ${harmonicReport.partialNotes.filter((item) => item.optionalMissing.length).length} with optional-color omissions).`);
console.log(`Coverage roadmap: ${harmonicReport.coverage.length} root/quality combinations across 12 roots x ${chords.qualityDefinitions.length} canonical qualities; ${harmonicReport.missingCombinations.length} combinations currently have no curated chart.`);
console.log(`Release snapshot deltas: charts ${regressionReport.deltas.chartCount >= 0 ? "+" : ""}${regressionReport.deltas.chartCount}; covered families ${regressionReport.deltas.populatedRootQualityCells >= 0 ? "+" : ""}${regressionReport.deltas.populatedRootQualityCells}; uncovered families ${regressionReport.deltas.uncoveredRootQualityCells >= 0 ? "+" : ""}${regressionReport.deltas.uncoveredRootQualityCells}; structural ${regressionReport.deltas.structuralIssues >= 0 ? "+" : ""}${regressionReport.deltas.structuralIssues}; unreviewed pitch ${regressionReport.deltas.unreviewedPitchIssues >= 0 ? "+" : ""}${regressionReport.deltas.unreviewedPitchIssues}; slash bass ${regressionReport.deltas.slashBassIssues >= 0 ? "+" : ""}${regressionReport.deltas.slashBassIssues}; review-required gaps ${regressionReport.deltas.reviewRequiredHarmonicGaps >= 0 ? "+" : ""}${regressionReport.deltas.reviewRequiredHarmonicGaps}.`);
for (const root of ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]) {
  const cells = harmonicReport.coverage.filter((cell) => cell.root === root);
  console.log(`  ${root}: ${cells.map((cell) => `${cell.quality}=${cell.missing ? "missing" : cell.count}`).join(" ")}`);
}
