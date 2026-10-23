import fs from "node:fs";
import path from "node:path";
import { buildChordLibraryRegressionSnapshot, compareChordLibraryRegressionSnapshot } from "./chord-library-regression.mjs";
import { validateHarmonicNotes } from "./validate-harmonic-notes.mjs";

if (!process.argv.includes("--confirm-chord-library-baseline")) {
  throw new Error("Refusing to refresh without --confirm-chord-library-baseline. Normal validation never overwrites this baseline.");
}

const root = process.cwd();
const directory = path.join(root, "shared/content/v1");
const read = (name) => JSON.parse(fs.readFileSync(path.join(directory, name), "utf8"));
const chords = read("chords.json");
const reviewBaseline = read("harmonic-review-baseline.json");
const regressionBaseline = read("chord-library-regression-baseline.json");
const report = validateHarmonicNotes(chords.chordLibrary, chords.qualityDefinitions, () => {}, reviewBaseline);
const snapshot = buildChordLibraryRegressionSnapshot(chords, report);

if (snapshot.metrics.structuralIssues || snapshot.metrics.unreviewedPitchIssues || snapshot.metrics.slashBassIssues) {
  throw new Error("Refusing to baseline malformed charts, unreviewed pitch issues, or slash-bass issues.");
}

const comparison = compareChordLibraryRegressionSnapshot(snapshot, regressionBaseline);
if (comparison.regressions.length) {
  throw new Error(`Refusing to baseline chord-library regressions: ${comparison.regressions.join("; ")}`);
}

const output = path.join(directory, "chord-library-regression-baseline.json");
fs.writeFileSync(output, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`Wrote reviewed chord-library regression baseline to ${path.relative(root, output)}.`);
