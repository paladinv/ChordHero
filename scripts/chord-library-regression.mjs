import { createHash } from "node:crypto";

export const CHORD_LIBRARY_REGRESSION_SCHEMA_VERSION = 2;
export const CHORD_LIBRARY_REGRESSION_KIND = "canonical-chord-library-regression-snapshot";

const METRIC_KEYS = [
  "chartCount",
  "populatedRootQualityCells",
  "uncoveredRootQualityCells",
  "structuralIssues",
  "unreviewedPitchIssues",
  "slashBassIssues",
  "reviewRequiredHarmonicGaps"
];

const compareIDs = (left, right) => left < right ? -1 : left > right ? 1 : 0;

function stableSerialize(value) {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort(compareIDs).map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function fingerprintCanonicalChordChart(entry) {
  const { id: _id, ...canonicalContent } = entry;
  return createHash("sha256").update(stableSerialize(canonicalContent)).digest("hex");
}

export function buildChordLibraryRegressionSnapshot(chordsDocument, harmonicReport) {
  return {
    schemaVersion: CHORD_LIBRARY_REGRESSION_SCHEMA_VERSION,
    kind: CHORD_LIBRARY_REGRESSION_KIND,
    sourceSchemaVersion: chordsDocument.schemaVersion,
    chartSignatures: chordsDocument.chordLibrary
      .map((entry) => ({ id: entry.id, fingerprint: fingerprintCanonicalChordChart(entry) }))
      .sort((left, right) => compareIDs(left.id, right.id)),
    metrics: {
      chartCount: harmonicReport.total,
      populatedRootQualityCells: harmonicReport.coverage.length - harmonicReport.missingCombinations.length,
      uncoveredRootQualityCells: harmonicReport.missingCombinations.length,
      structuralIssues: harmonicReport.malformed.length,
      unreviewedPitchIssues: harmonicReport.unreviewedPartialNotes.length,
      slashBassIssues: harmonicReport.bassWarnings,
      reviewRequiredHarmonicGaps: harmonicReport.partial
    }
  };
}

export function validateChordLibraryRegressionSnapshot(snapshot) {
  if (!snapshot || snapshot.schemaVersion !== CHORD_LIBRARY_REGRESSION_SCHEMA_VERSION || snapshot.kind !== CHORD_LIBRARY_REGRESSION_KIND || !Number.isInteger(snapshot.sourceSchemaVersion) || snapshot.sourceSchemaVersion < 1 || !Array.isArray(snapshot.chartSignatures) || !snapshot.metrics || typeof snapshot.metrics !== "object") {
    throw new Error("Chord library regression snapshot must use the supported deterministic schema.");
  }
  for (const key of METRIC_KEYS) {
    if (!Number.isInteger(snapshot.metrics[key]) || snapshot.metrics[key] < 0) throw new Error(`Chord library regression snapshot has invalid metric: ${key}`);
  }
  let previousID = "";
  for (const signature of snapshot.chartSignatures) {
    if (!signature || typeof signature.id !== "string" || !signature.id || (previousID && compareIDs(previousID, signature.id) >= 0) || typeof signature.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(signature.fingerprint)) {
      throw new Error(`Chord library regression snapshot has invalid or unsorted chart signature: ${signature?.id}`);
    }
    previousID = signature.id;
  }
  if (snapshot.chartSignatures.length !== snapshot.metrics.chartCount) {
    throw new Error("Chord library regression snapshot chart signatures must match the chart count metric.");
  }
  return snapshot;
}

export function compareChordLibraryRegressionSnapshot(currentValue, baselineValue) {
  const current = validateChordLibraryRegressionSnapshot(currentValue);
  const baseline = validateChordLibraryRegressionSnapshot(baselineValue);
  if (current.sourceSchemaVersion !== baseline.sourceSchemaVersion) throw new Error("Chord library source schema changed; review and explicitly refresh the regression baseline.");

  const deltas = Object.fromEntries(METRIC_KEYS.map((key) => [key, current.metrics[key] - baseline.metrics[key]]));
  const currentSignatures = new Map(current.chartSignatures.map((entry) => [entry.id, entry.fingerprint]));
  const baselineSignatures = new Map(baseline.chartSignatures.map((entry) => [entry.id, entry.fingerprint]));
  const addedChartIds = [...currentSignatures.keys()].filter((id) => !baselineSignatures.has(id)).sort(compareIDs);
  const removedChartIds = [...baselineSignatures.keys()].filter((id) => !currentSignatures.has(id)).sort(compareIDs);
  const modifiedChartIds = [...currentSignatures.keys()].filter((id) => baselineSignatures.has(id) && currentSignatures.get(id) !== baselineSignatures.get(id)).sort(compareIDs);
  const regressions = [];
  if (deltas.chartCount < 0) regressions.push(`chart count decreased by ${Math.abs(deltas.chartCount)}`);
  if (deltas.populatedRootQualityCells < 0) regressions.push(`covered root-quality families decreased by ${Math.abs(deltas.populatedRootQualityCells)}`);
  if (deltas.uncoveredRootQualityCells > 0) regressions.push(`uncovered root-quality families increased by ${deltas.uncoveredRootQualityCells}`);
  if (deltas.structuralIssues > 0) regressions.push(`malformed chart issues increased by ${deltas.structuralIssues}`);
  if (deltas.unreviewedPitchIssues > 0) regressions.push(`unreviewed pitch issues increased by ${deltas.unreviewedPitchIssues}`);
  if (deltas.slashBassIssues > 0) regressions.push(`slash-bass issues increased by ${deltas.slashBassIssues}`);
  if (deltas.reviewRequiredHarmonicGaps > 0) regressions.push(`review-required harmonic gaps increased by ${deltas.reviewRequiredHarmonicGaps}`);
  if (removedChartIds.length) regressions.push(`removed chart IDs: ${removedChartIds.join(", ")}`);
  return { current, baseline, deltas, regressions, chartChanges: { addedChartIds, removedChartIds, modifiedChartIds } };
}
