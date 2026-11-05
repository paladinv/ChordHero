import { difficulties as sharedDifficulties, exercises as sharedExercises, techniques as sharedTechniques } from "../shared/content/v1/right-hand.json";

export type RightHandTechnique = "strumming" | "plectrum" | "fingerpicking";
export type RightHandDifficulty = "beginner" | "intermediate" | "expert";

export type RightHandExercise = {
  id: string;
  technique: RightHandTechnique;
  difficulty: RightHandDifficulty;
  title: string;
  focus: string;
  coaching: string;
  bpm: number;
  subdivision: "Quarter notes" | "Eighth notes" | "Triplets" | "Sixteenth notes";
  pattern: string[];
};

type TechniqueDetail = { label: string; shortLabel: string; description: string; symbol: string };
type DifficultyDetail = { label: string; description: string };

export const TECHNIQUE_DETAILS = sharedTechniques as Record<
  RightHandTechnique,
  TechniqueDetail
>;

export const DIFFICULTY_DETAILS = sharedDifficulties as Record<
  RightHandDifficulty,
  DifficultyDetail
>;

export const RIGHT_HAND_EXERCISES = sharedExercises as RightHandExercise[];
