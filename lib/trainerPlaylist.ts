export type TrainerPlaylistStage<T> = {
  label: string;
  estimatedSeconds: number;
  value: T;
};

export type TrainerPlaylistSelection<T> = {
  stage: TrainerPlaylistStage<T> | null;
  index: number;
  skipped: string[];
};

/** Selects the next complete stage that fits the remaining time, never starting a stage that cannot fit. */
export function selectNextTrainerPlaylistStage<T>(
  stages: TrainerPlaylistStage<T>[],
  startIndex: number,
  remainingSeconds: number,
): TrainerPlaylistSelection<T> {
  const skipped: string[] = [];
  const remaining = Math.max(0, Number.isFinite(remainingSeconds) ? remainingSeconds : 0);
  for (let index = Math.max(0, Math.floor(startIndex)); index < stages.length; index += 1) {
    const stage = stages[index];
    const estimate = Math.max(0, Number.isFinite(stage.estimatedSeconds) ? stage.estimatedSeconds : Infinity);
    if (estimate <= remaining) return { stage, index, skipped };
    skipped.push(stage.label);
  }
  return { stage: null, index: stages.length, skipped };
}
