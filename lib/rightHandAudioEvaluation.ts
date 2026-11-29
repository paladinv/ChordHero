export type EvaluationSample = { file: string; device: string; browser?: string; pickup?: string; noise?: string; instrument: "acoustic" | "electric"; expectedTempoBpm: number; expectedOnsetsMs: number[]; expectedChords?: string[]; consent: { granted: true; scope: "local-evaluation"; source: string; date: string } };
export function parseEvaluationManifest(value: unknown): EvaluationSample[] {
  const manifest = value as { version?: number; samples?: EvaluationSample[] };
  if (manifest?.version !== 1 || !Array.isArray(manifest.samples) || !manifest.samples.length || manifest.samples.length > 12) throw new Error("Manifest version 1 must contain 1–12 samples.");
  for (const sample of manifest.samples) {
    if (!sample || typeof sample.file !== "string" || !sample.file || typeof sample.device !== "string" || !sample.device.trim() || !["acoustic", "electric"].includes(sample.instrument)) throw new Error("Each sample needs a filename, device label and acoustic/electric instrument label.");
    for (const key of ["browser", "pickup", "noise"] as const) if (sample[key] !== undefined && (typeof sample[key] !== "string" || !sample[key]!.trim() || sample[key]!.length > 120)) throw new Error(`${key} must be a nonempty label of at most 120 characters when supplied.`);
    if (!Number.isFinite(sample.expectedTempoBpm) || sample.expectedTempoBpm < 20 || sample.expectedTempoBpm > 300 || !Array.isArray(sample.expectedOnsetsMs) || sample.expectedOnsetsMs.length < 2 || sample.expectedOnsetsMs.length > 256 || sample.expectedOnsetsMs.some((ms, i, all) => !Number.isFinite(ms) || ms < 0 || (i > 0 && ms <= all[i - 1]))) throw new Error("Provide tempo 20–300 and 2–256 strictly increasing, nonnegative reference onset times in milliseconds.");
    if (sample.expectedChords !== undefined && (!Array.isArray(sample.expectedChords) || sample.expectedChords.some((chord) => typeof chord !== "string"))) throw new Error("expectedChords must be an array of chord labels.");
    if (sample.consent?.granted !== true || sample.consent.scope !== "local-evaluation" || typeof sample.consent.source !== "string" || !sample.consent.source.trim() || !Number.isFinite(Date.parse(sample.consent.date))) throw new Error("Every sample needs explicit local-evaluation consent with source and date. Do not import recordings without permission.");
  }
  if (new Set(manifest.samples.map((sample) => sample.file)).size !== manifest.samples.length) throw new Error("Sample filenames must be unique.");
  return manifest.samples;
}
export function compareReferenceOnsets(expected: number[], observed: number[], toleranceMs = 150) {
  const used = new Set<number>(); const offsets: number[] = [];
  for (const target of expected) {
    let closest = -1, distance = toleranceMs + 1;
    observed.forEach((actual, index) => { if (!used.has(index) && Math.abs(actual - target) < distance) { closest = index; distance = Math.abs(actual - target); } });
    if (closest >= 0 && distance <= toleranceMs) { used.add(closest); offsets.push(observed[closest] - target); }
  }
  return { toleranceMs, matched: offsets.length, expected: expected.length, observed: observed.length, absoluteErrorSumMs: offsets.reduce((sum, n) => sum + Math.abs(n), 0), signedErrorSumMs: offsets.reduce((sum, n) => sum + n, 0), coveragePercent: expected.length ? Math.round(offsets.length / expected.length * 100) : 0, precisionPercent: observed.length ? Math.round(offsets.length / observed.length * 100) : 0, meanAbsoluteErrorMs: offsets.length ? Math.round(offsets.reduce((sum, n) => sum + Math.abs(n), 0) / offsets.length) : null, signedBiasMs: offsets.length ? Math.round(offsets.reduce((sum, n) => sum + n, 0) / offsets.length) : null };
}

type CohortResult = Pick<EvaluationSample, "device" | "browser" | "pickup" | "noise" | "instrument"> & { onsetMetrics: ReturnType<typeof compareReferenceOnsets>; chordEvidenceCount: number; chordAgreementCount: number };
export function aggregateEvaluationCohorts(results: CohortResult[]) {
  const summarize = (items: CohortResult[]) => {
    const sums = items.reduce((total, item) => ({ matched: total.matched + item.onsetMetrics.matched, expected: total.expected + item.onsetMetrics.expected, observed: total.observed + item.onsetMetrics.observed, absolute: total.absolute + item.onsetMetrics.absoluteErrorSumMs, signed: total.signed + item.onsetMetrics.signedErrorSumMs, chords: total.chords + item.chordEvidenceCount, agreements: total.agreements + item.chordAgreementCount }), { matched: 0, expected: 0, observed: 0, absolute: 0, signed: 0, chords: 0, agreements: 0 });
    return { samples: items.length, matched: sums.matched, expected: sums.expected, observed: sums.observed, coveragePercent: sums.expected ? Math.round(sums.matched / sums.expected * 100) : null, precisionPercent: sums.observed ? Math.round(sums.matched / sums.observed * 100) : null, meanAbsoluteErrorMs: sums.matched ? Math.round(sums.absolute / sums.matched) : null, signedBiasMs: sums.matched ? Math.round(sums.signed / sums.matched) : null, chordEvidenceCount: sums.chords, retainedChordAgreementPercent: sums.chords ? Math.round(sums.agreements / sums.chords * 100) : null };
  };
  return { overall: summarize(results), cohorts: (["device", "browser", "instrument", "pickup", "noise"] as const).flatMap((dimension) => [...new Set(results.map((item) => item[dimension] ?? "not supplied"))].map((label) => ({ dimension, label, ...summarize(results.filter((item) => (item[dimension] ?? "not supplied") === label)) }))) };
}

export type EvaluationBenchmarkSnapshot = {
  version: 1;
  overall: ReturnType<typeof aggregateEvaluationCohorts>["overall"];
  cohorts: ReturnType<typeof aggregateEvaluationCohorts>["cohorts"];
};

/** Validate a previously exported report before using it as a local baseline. */
export function parseEvaluationBenchmarkSnapshot(value: unknown): EvaluationBenchmarkSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Choose an exported Right-hand evaluation report.");
  const source = value as Partial<EvaluationBenchmarkSnapshot>;
  const metric = (entry: unknown) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
    const row = entry as Record<string, unknown>;
    const countsValid = ["samples", "matched", "expected", "observed"].every((key) => Number.isInteger(row[key]) && (row[key] as number) >= 0);
    const valuesValid = ["coveragePercent", "precisionPercent", "meanAbsoluteErrorMs", "signedBiasMs", "chordEvidenceCount", "retainedChordAgreementPercent"].every((key) => {
      const value = row[key];
      if (value === null) return true;
      if (typeof value !== "number" || !Number.isFinite(value)) return false;
      if (key.endsWith("Percent")) return value >= 0 && value <= 100;
      return key === "signedBiasMs" || value >= 0;
    });
    return countsValid && valuesValid;
  };
  if (source.version !== 1 || !metric(source.overall) || !Array.isArray(source.cohorts) || source.cohorts.length > 300) throw new Error("Evaluation baseline must be a version 1 report with bounded cohort metrics.");
  const cohorts = source.cohorts.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Evaluation baseline contains a malformed cohort.");
    const row = entry as Record<string, unknown>;
    if (!["device", "browser", "instrument", "pickup", "noise"].includes(String(row.dimension)) || typeof row.label !== "string" || !row.label || row.label.length > 120 || !metric(row)) throw new Error("Evaluation baseline contains an invalid cohort label or metric.");
    return row as EvaluationBenchmarkSnapshot["cohorts"][number];
  });
  return { version: 1, overall: source.overall!, cohorts };
}

export function compareEvaluationBenchmark(currentValue: unknown, baseline: EvaluationBenchmarkSnapshot) {
  const current = parseEvaluationBenchmarkSnapshot(currentValue);
  const difference = (now: number | null, before: number | null) => now === null || before === null ? null : Math.round((now - before) * 10) / 10;
  const compare = (now: EvaluationBenchmarkSnapshot["overall"], before: EvaluationBenchmarkSnapshot["overall"]) => ({
    coverageDelta: difference(now.coveragePercent, before.coveragePercent),
    precisionDelta: difference(now.precisionPercent, before.precisionPercent),
    meanAbsoluteErrorDeltaMs: difference(now.meanAbsoluteErrorMs, before.meanAbsoluteErrorMs),
    chordAgreementDelta: difference(now.retainedChordAgreementPercent, before.retainedChordAgreementPercent)
  });
  const baselineCohorts = new Map(baseline.cohorts.map((cohort) => [`${cohort.dimension}:${cohort.label}`, cohort]));
  const cohorts = current.cohorts.flatMap((cohort) => {
    const previous = baselineCohorts.get(`${cohort.dimension}:${cohort.label}`);
    return previous ? [{ dimension: cohort.dimension, label: cohort.label, currentSamples: cohort.samples, baselineSamples: previous.samples, ...compare(cohort, previous) }] : [];
  });
  return { overall: compare(current.overall, baseline.overall), matchedCohorts: cohorts.length, cohorts };
}

export type ReliabilityCalibrationSample = {
  scoreReliability?: "reliable" | "limited" | "insufficient";
  onsetMetrics: ReturnType<typeof compareReferenceOnsets>;
};

/**
 * Compare the app's own signal-quality labels with manually annotated timing.
 * This is a descriptive local benchmark, not a probability calibration or a
 * claim that a small user-supplied sample represents other devices.
 */
export function summarizeReliabilityCalibration(results: readonly ReliabilityCalibrationSample[]) {
  const levels = ["reliable", "limited", "insufficient"] as const;
  return levels.map((label) => {
    const samples = results.filter((result) => result.scoreReliability === label);
    const timing = samples.filter((sample) => sample.onsetMetrics.meanAbsoluteErrorMs !== null);
    const expected = samples.reduce((sum, sample) => sum + sample.onsetMetrics.expected, 0);
    const observed = samples.reduce((sum, sample) => sum + sample.onsetMetrics.observed, 0);
    const matched = samples.reduce((sum, sample) => sum + sample.onsetMetrics.matched, 0);
    const errorTotal = timing.reduce((sum, sample) => sum + (sample.onsetMetrics.meanAbsoluteErrorMs ?? 0) * sample.onsetMetrics.matched, 0);
    return {
      label,
      sampleCount: samples.length,
      meanAbsoluteErrorMs: matched ? Math.round(errorTotal / matched) : null,
      coveragePercent: expected ? Math.round(matched / expected * 100) : null,
      precisionPercent: observed ? Math.round(matched / observed * 100) : null
    };
  });
}
