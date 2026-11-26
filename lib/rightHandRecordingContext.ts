import { DEFAULT_RIGHT_HAND_TUNING } from "./rightHandCalibrationProfiles";

export function createRightHandRecordingContext(bpm: number, pattern: string[] | undefined, chordProgression: string[], tuning: string | undefined, profileId: string | undefined, subdivisionsPerBeat: number, technique?: "strumming" | "plectrum" | "fingerpicking", targetSound?: "acoustic-strum" | "muted-funk" | "fingerstyle" | "clean-electric", meter = "4/4") {
  return { bpm, pattern: [...(pattern ?? [])], chordProgression: [...chordProgression], tuning: tuning?.trim() || DEFAULT_RIGHT_HAND_TUNING, profileId: profileId ?? "", subdivisionsPerBeat, technique: technique ?? "strumming" as const, targetSound: targetSound ?? "clean-electric" as const, meter };
}
