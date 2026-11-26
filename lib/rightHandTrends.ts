import { RIGHT_HAND_EXERCISES, type RightHandTechnique } from "./rightHandExercises";
import type { PracticeResult } from "./practicePlatform";

const DAY = 86_400_000;
const RIGHT_HAND_TAKE_HISTORY_KEY = "chord-hero:right-hand:recording-history:v2";
const techniqueById = new Map(RIGHT_HAND_EXERCISES.map((exercise) => [exercise.id, exercise.technique]));
const exerciseById = new Map(RIGHT_HAND_EXERCISES.map((exercise) => [exercise.id, exercise]));
type RightHandContext = NonNullable<PracticeResult["rightHandContext"]>;
type StoredTakeAnalysis = {
  reviewAccepted?: unknown;
  scoreReliability?: unknown;
  harmonicEvidence?: unknown;
  chordAccuracyScore?: unknown;
  calibrationConfidence?: unknown;
  dynamics?: { consistency?: unknown; deliberateAccentScore?: unknown; attackRms?: unknown; confidence?: unknown };
};
type AcceptedEvent = PracticeResult & { retainedAnalysis?: StoredTakeAnalysis };

export type RightHandTrendCohort = RightHandContext & {
  key: string;
  exerciseId: string;
  exerciseTitle: string;
  technique: RightHandTechnique;
  count: number;
  latestAt: string;
};

export type RightHandTrendMetric = "timing" | "chordAccuracy" | "dynamicsConsistency" | "deliberateAccentMatch";
export const RIGHT_HAND_TREND_METRICS: ReadonlyArray<{ id: RightHandTrendMetric; label: string; caveat: string }> = [
  { id: "timing", label: "Timing", caveat: "Full-pattern score from matched attacks." },
  { id: "chordAccuracy", label: "Chord evidence", caveat: "Template confidence, not transcription or fingering." },
  { id: "dynamicsConsistency", label: "Dynamics consistency", caveat: "Attack-volume evenness; mic gain can affect it." },
  { id: "deliberateAccentMatch", label: "Accent match", caveat: "Attack-volume shape against the written accent target." }
];

function retainedRecordingTakes(): Map<string, StoredTakeAnalysis | undefined> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RIGHT_HAND_TAKE_HISTORY_KEY);
    // Strict browser-side trend evidence fails closed when retained-take state is unavailable.
    if (raw === null) return new Map();
    const history = JSON.parse(raw) as unknown;
    if (!history || typeof history !== "object" || Array.isArray(history)) return new Map();
    const takesById = new Map<string, StoredTakeAnalysis | undefined>();
    for (const takes of Object.values(history as Record<string, unknown>)) {
      if (!Array.isArray(takes)) return new Map();
      for (const take of takes) {
        if (!take || typeof take !== "object") return new Map();
        const entry = take as { id?: unknown; reviewAccepted?: unknown; analysis?: StoredTakeAnalysis };
        if (typeof entry.id === "string" && entry.reviewAccepted !== false && entry.analysis?.reviewAccepted !== false) takesById.set(entry.id, entry.analysis);
      }
    }
    return takesById;
  } catch {
    return new Map();
  }
}

export function rightHandTrendCohortKey(event: Pick<PracticeResult, "itemId" | "rightHandContext">) {
  const context = event.rightHandContext;
  if (!context) return null;
  return [event.itemId, context.tempo, JSON.stringify(context.pattern), JSON.stringify(context.chordProgression), context.scoringMode, context.instrumentProfile, context.meter ?? "4/4"].join("|");
}

export function isValidRightHandTrendEvidence(event: PracticeResult): event is PracticeResult & { recordingId: string; score: number; scoreReliability: "reliable"; rightHandContext: RightHandContext } {
  const context = event.rightHandContext;
  if (event.area !== "rightHand" || typeof event.recordingId !== "string" || !event.recordingId.trim() || event.reviewAccepted !== true || event.scoreReliability !== "reliable" || typeof event.score !== "number" || !Number.isFinite(event.score) || event.score < 0 || event.score > 100 || !context || !Number.isFinite(context.tempo) || context.tempo < 20 || context.tempo > 300 || !Array.isArray(context.pattern) || !context.pattern.length || !context.pattern.every((token) => typeof token === "string") || !Array.isArray(context.chordProgression) || !context.chordProgression.every((chord) => typeof chord === "string") || !["timing", "root", "quality"].includes(context.scoringMode) || !["acoustic", "electric"].includes(context.instrumentProfile) || context.retained !== true) return false;
  // Reliable means full-pattern evidence for historical comparison, not merely a partial usable score.
  if (event.timingEvidenceCount === undefined || event.expectedTimingCount === undefined || event.expectedTimingCount < 1 || event.timingEvidenceCount !== event.expectedTimingCount) return false;
  return true;
}

function retainedAcceptedEvents(events: readonly PracticeResult[], now: number) {
  const start = now - 28 * DAY;
  const retainedTakes = retainedRecordingTakes();
  const unique = new Map<string, AcceptedEvent>();
  for (const event of events) {
    const timestamp = Date.parse(event.practisedAt);
    if (!isValidRightHandTrendEvidence(event) || (retainedTakes !== null && !retainedTakes.has(event.recordingId)) || !exerciseById.has(event.itemId) || !Number.isFinite(timestamp) || timestamp < start || timestamp > now) continue;
    const previous = unique.get(event.recordingId);
    if (!previous || timestamp >= Date.parse(previous.practisedAt)) unique.set(event.recordingId, { ...event, retainedAnalysis: retainedTakes?.get(event.recordingId) });
  }
  return [...unique.values()];
}

function measured(score: unknown, evidenceCount: number, confidence: unknown) {
  if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100 || !Number.isInteger(evidenceCount) || evidenceCount < 1 || evidenceCount > 128 || typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 100) return null;
  return { score: Math.round(score), evidenceCount, confidence: Math.round(confidence) };
}

function metricFromAnalysis(analysis: StoredTakeAnalysis | undefined, metric: RightHandTrendMetric) {
  if (!analysis || typeof analysis !== "object" || analysis.reviewAccepted !== true || analysis.scoreReliability !== "reliable") return null;
  if (metric === "chordAccuracy") {
    const evidenceCount = Array.isArray(analysis.harmonicEvidence) ? analysis.harmonicEvidence.length : 0;
    return measured(analysis.chordAccuracyScore, evidenceCount, analysis.calibrationConfidence);
  }
  const dynamics = analysis.dynamics;
  const evidenceCount = dynamics && Array.isArray(dynamics.attackRms) ? dynamics.attackRms.length : 0;
  return measured(metric === "dynamicsConsistency" ? dynamics?.consistency : dynamics?.deliberateAccentScore, evidenceCount, dynamics?.confidence);
}

function measuredMetric(event: AcceptedEvent, metric: RightHandTrendMetric) {
  if (metric === "timing") return typeof event.score === "number" && Number.isFinite(event.score) && event.score >= 0 && event.score <= 100 && Number.isInteger(event.timingEvidenceCount) && (event.timingEvidenceCount ?? 0) > 0 ? { score: event.score, evidenceCount: event.timingEvidenceCount!, confidence: null } : null;
  return metricFromAnalysis(event.retainedAnalysis, metric);
}

export function rightHandSkillEvidenceSummary(events: readonly PracticeResult[], now = Date.now()) {
  const accepted = retainedAcceptedEvents(events, Number.isFinite(now) ? now : Date.now());
  const summarize = (metric: RightHandTrendMetric) => {
    const samples = accepted.flatMap((event) => { const evidence = measuredMetric(event, metric); return evidence ? [evidence] : []; });
    const confidence = samples.flatMap((sample) => sample.confidence === null ? [] : [sample.confidence]);
    return {
      score: samples.length ? Math.round(samples.reduce((sum, sample) => sum + sample.score, 0) / samples.length) : null,
      sampleCount: samples.length,
      observationCount: samples.reduce((sum, sample) => sum + sample.evidenceCount, 0),
      averageConfidence: confidence.length ? Math.round(confidence.reduce((sum, value) => sum + value, 0) / confidence.length) : null
    };
  };
  return {
    rhythm: summarize("timing"),
    dynamics: summarize("dynamicsConsistency"),
    stringAccuracy: { score: null, sampleCount: 0, observationCount: 0, averageConfidence: null },
    muting: { score: null, sampleCount: 0, observationCount: 0, averageConfidence: null },
    thumbIndependence: { score: null, sampleCount: 0, observationCount: 0, averageConfidence: null }
  };
}

export function rightHandTrendMetricAvailability(events: readonly PracticeResult[], now = Date.now(), selectedCohortKey?: string) {
  const end = Number.isFinite(now) ? now : Date.now();
  const cohortKey = selectedCohortKey ?? rightHandTrendCohorts(events, end)[0]?.key;
  const accepted = retainedAcceptedEvents(events, end).filter((event) => !cohortKey || rightHandTrendCohortKey(event) === cohortKey);
  return Object.fromEntries(RIGHT_HAND_TREND_METRICS.map(({ id }) => {
    const samples = accepted.flatMap((event) => { const evidence = measuredMetric(event, id); return evidence ? [evidence] : []; });
    const confidences = samples.flatMap((sample) => typeof sample.confidence === "number" ? [sample.confidence] : []);
    return [id, { sampleCount: samples.length, evidenceCount: samples.reduce((sum, sample) => sum + sample.evidenceCount, 0), averageConfidence: confidences.length ? Math.round(confidences.reduce((sum, value) => sum + value, 0) / confidences.length) : null }];
  })) as Record<RightHandTrendMetric, { sampleCount: number; evidenceCount: number; averageConfidence: number | null }>;
}

export function rightHandTrendCohorts(events: readonly PracticeResult[], now = Date.now()): RightHandTrendCohort[] {
  const end = Number.isFinite(now) ? now : Date.now();
  const grouped = new Map<string, RightHandTrendCohort>();
  retainedAcceptedEvents(events, end).forEach((event) => {
    const context = event.rightHandContext;
    const key = rightHandTrendCohortKey(event);
    const exercise = exerciseById.get(event.itemId);
    if (!context || !key || !exercise) return;
    const current = grouped.get(key);
    grouped.set(key, current ? { ...current, count: current.count + 1, latestAt: event.practisedAt > current.latestAt ? event.practisedAt : current.latestAt } : { key, exerciseId: event.itemId, exerciseTitle: exercise.title, technique: exercise.technique, ...context, count: 1, latestAt: event.practisedAt });
  });
  return [...grouped.values()].sort((left, right) => right.count - left.count || right.latestAt.localeCompare(left.latestAt));
}

export function rightHandFourWeekTrend(events: readonly PracticeResult[], now = Date.now(), selectedCohortKey?: string, metric: RightHandTrendMetric = "timing") {
  const end = Number.isFinite(now) ? now : Date.now();
  const start = end - 28 * DAY;
  const cohortKey = selectedCohortKey ?? rightHandTrendCohorts(events, end)[0]?.key;
  const accepted = retainedAcceptedEvents(events, end).filter((event) => !cohortKey || rightHandTrendCohortKey(event) === cohortKey);
  return Array.from({ length: 4 }, (_, index) => {
    const from = start + index * 7 * DAY, to = from + 7 * DAY;
    const selectedTechnique = accepted.length ? techniqueById.get(accepted[0].itemId) ?? null : null;
    const samples = selectedTechnique ? accepted.filter((event) => techniqueById.get(event.itemId) === selectedTechnique && Date.parse(event.practisedAt) >= from && (index === 3 ? Date.parse(event.practisedAt) <= to : Date.parse(event.practisedAt) < to)).flatMap((event) => { const evidence = measuredMetric(event, metric); return evidence ? [evidence] : []; }) : [];
    const techniques = selectedTechnique ? { [selectedTechnique]: { count: samples.length, average: samples.length ? Math.round(samples.reduce((sum, sample) => sum + sample.score, 0) / samples.length) : null } } as Partial<Record<RightHandTechnique, { count: number; average: number | null }>> : {};
    return { from, to, selectedTechnique, techniques };
  });
}
