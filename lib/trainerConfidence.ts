export type TrainerConfidenceInputs = {
  transition: number | null;
  rhythm: number | null;
  tension: number | null;
  readiness: number | null;
};

export const TRAINER_CONFIDENCE_WEIGHTS: Record<keyof TrainerConfidenceInputs, number> = {
  transition: 0.35,
  rhythm: 0.25,
  tension: 0.15,
  readiness: 0.25
};

/** Unknown evidence is omitted; available dimensions are proportionally weighted to 100%. */
export function combineTrainerConfidence(inputs: TrainerConfidenceInputs) {
  const entries = Object.entries(inputs) as Array<[keyof TrainerConfidenceInputs, number | null]>;
  const available = entries.filter(([, value]) => typeof value === "number" && Number.isFinite(value));
  const weight = available.reduce((sum, [key]) => sum + TRAINER_CONFIDENCE_WEIGHTS[key], 0);
  const score = weight
    ? Math.round(available.reduce((sum, [key, value]) => sum + Math.max(0, Math.min(100, value!)) * TRAINER_CONFIDENCE_WEIGHTS[key], 0) / weight)
    : null;
  const appliedWeights = Object.fromEntries(available.map(([key]) => [key, Math.round(TRAINER_CONFIDENCE_WEIGHTS[key] / weight * 100)])) as Partial<Record<keyof TrainerConfidenceInputs, number>>;
  return { score, hasEvidence: available.length > 0, appliedWeights };
}
