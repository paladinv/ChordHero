import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import {
  buildChordLibraryRegressionSnapshot,
  compareChordLibraryRegressionSnapshot,
  fingerprintCanonicalChordChart,
  validateChordLibraryRegressionSnapshot
} from "../../scripts/chord-library-regression.mjs";
import { validateHarmonicNotes } from "../../scripts/validate-harmonic-notes.mjs";

const read = (name) => JSON.parse(readFileSync(`shared/content/v1/${name}`, "utf8"));
const chords = read("chords.json");
const harmonicBaseline = read("harmonic-review-baseline.json");
const regressionBaseline = read("chord-library-regression-baseline.json");
const report = validateHarmonicNotes(chords.chordLibrary, chords.qualityDefinitions, () => {}, harmonicBaseline);
const current = buildChordLibraryRegressionSnapshot(chords, report);

assert.deepEqual(current, regressionBaseline, "checked-in canonical chord metrics match the deterministic baseline");
assert.deepEqual(compareChordLibraryRegressionSnapshot(current, regressionBaseline).regressions, [], "the current canonical library has no release-over-release regressions");
assert.equal(current.metrics.reviewRequiredHarmonicGaps, report.partial, "legacy review-required harmonic gaps remain visible in the snapshot");
assert.deepEqual(current.chartSignatures.map(({ id }) => id), current.chartSignatures.map(({ id }) => id).toSorted(), "chart signatures are sorted by stable ID");
assert.deepEqual(buildChordLibraryRegressionSnapshot({ ...chords, chordLibrary: [...chords.chordLibrary].reverse() }, report), current, "chart signatures are independent of source ordering");
assert.notEqual(fingerprintCanonicalChordChart(chords.chordLibrary[0]), fingerprintCanonicalChordChart({ ...chords.chordLibrary[0], position: `${chords.chordLibrary[0].position} revised` }), "canonical chart content changes its fingerprint");

const changed = (metrics) => ({ ...current, metrics: { ...current.metrics, ...metrics } });
for (const [metrics, expected] of [
  [{ populatedRootQualityCells: current.metrics.populatedRootQualityCells - 1 }, "covered root-quality families decreased"],
  [{ uncoveredRootQualityCells: current.metrics.uncoveredRootQualityCells + 1 }, "uncovered root-quality families increased"],
  [{ structuralIssues: current.metrics.structuralIssues + 1 }, "malformed chart issues increased"],
  [{ unreviewedPitchIssues: current.metrics.unreviewedPitchIssues + 1 }, "unreviewed pitch issues increased"],
  [{ slashBassIssues: current.metrics.slashBassIssues + 1 }, "slash-bass issues increased"],
  [{ reviewRequiredHarmonicGaps: current.metrics.reviewRequiredHarmonicGaps + 1 }, "review-required harmonic gaps increased"]
]) {
  assert.ok(compareChordLibraryRegressionSnapshot(changed(metrics), regressionBaseline).regressions.some((message) => message.includes(expected)), `${expected} is release-blocking`);
}

const reducedChartSnapshot = {
  ...current,
  chartSignatures: current.chartSignatures.slice(0, -1),
  metrics: { ...current.metrics, chartCount: current.metrics.chartCount - 1 }
};
assert.ok(compareChordLibraryRegressionSnapshot(reducedChartSnapshot, regressionBaseline).regressions.some((message) => message.includes("chart count decreased")), "chart count decreases are release-blocking");

const reviewGapChange = compareChordLibraryRegressionSnapshot(changed({ reviewRequiredHarmonicGaps: current.metrics.reviewRequiredHarmonicGaps + 1 }), regressionBaseline);
assert.equal(reviewGapChange.deltas.reviewRequiredHarmonicGaps, 1, "review-required harmonic gap deltas are reported");
assert.ok(reviewGapChange.regressions.some((message) => message.includes("review-required harmonic gaps increased")), "new review-required gaps are release-blocking");

const [firstSignature, ...remainingSignatures] = current.chartSignatures;
const replacementSignature = { id: "zz-test-replacement", fingerprint: "0".repeat(64) };
const identitySwap = { ...current, chartSignatures: [...remainingSignatures, replacementSignature] };
const identitySwapReport = compareChordLibraryRegressionSnapshot(identitySwap, regressionBaseline);
assert.deepEqual(identitySwapReport.chartChanges.removedChartIds, [firstSignature.id], "removed IDs are reported even when chart count is unchanged");
assert.deepEqual(identitySwapReport.chartChanges.addedChartIds, [replacementSignature.id], "replacement additions remain visible");
assert.ok(identitySwapReport.regressions.some((message) => message.includes(`removed chart IDs: ${firstSignature.id}`)), "removing a stable chart ID is release-blocking");

const modifiedSignature = { ...firstSignature, fingerprint: firstSignature.fingerprint === "f".repeat(64) ? "e".repeat(64) : "f".repeat(64) };
const modifiedSnapshot = { ...current, chartSignatures: [modifiedSignature, ...remainingSignatures] };
const modifiedReport = compareChordLibraryRegressionSnapshot(modifiedSnapshot, regressionBaseline);
assert.deepEqual(modifiedReport.chartChanges.modifiedChartIds, [firstSignature.id], "modified chart IDs are review-visible");
assert.deepEqual(modifiedReport.regressions, [], "a modified chart is visible but remains governed by pitch and structural gates");

const addedSignature = { id: "zz-test-addition", fingerprint: "1".repeat(64) };
const additionSnapshot = {
  ...current,
  chartSignatures: [...current.chartSignatures, addedSignature],
  metrics: { ...current.metrics, chartCount: current.metrics.chartCount + 1 }
};
const additionReport = compareChordLibraryRegressionSnapshot(additionSnapshot, regressionBaseline);
assert.deepEqual(additionReport.chartChanges.addedChartIds, [addedSignature.id], "new chart IDs are reported");
assert.deepEqual(additionReport.regressions, [], "chart additions are allowed");
assert.throws(() => validateChordLibraryRegressionSnapshot({ ...current, schemaVersion: 99 }), /supported deterministic schema/);

const guardedRefresh = spawnSync(process.execPath, ["scripts/refresh-chord-library-regression-baseline.mjs"], { encoding: "utf8" });
assert.notEqual(guardedRefresh.status, 0, "baseline refresh requires an explicit confirmation flag");
assert.match(`${guardedRefresh.stdout}${guardedRefresh.stderr}`, /--confirm-chord-library-baseline/);

console.log("Chord library regression snapshot checks passed.");
