import { rightHandExerciseById as exerciseById } from "./rightHandPracticeRuntime";
import type { RightHandExercise } from "./rightHandExercises";

export type RightHandRecordingReferenceDetail = { recordingId: string; timestampSeconds?: number; forwarded?: boolean };

type OpenReferenceOptions = {
  onSelectExercise: (exercise: RightHandExercise) => void;
  onOpenRecording: () => void;
};

export function openRightHandRecordingReference(detail: RightHandRecordingReferenceDetail, options: OpenReferenceOptions) {
  const referencedExercise = detail.recordingId.startsWith("right-hand:") ? exerciseById(detail.recordingId.split(":")[1]) : undefined;
  if (referencedExercise) options.onSelectExercise(referencedExercise);
  const pending = window as Window & { __chordHeroRightHandReference?: RightHandRecordingReferenceDetail };
  pending.__chordHeroRightHandReference = detail;
  window.setTimeout(() => { if (pending.__chordHeroRightHandReference === detail) delete pending.__chordHeroRightHandReference; }, 10_000);
  options.onOpenRecording();
  window.setTimeout(() => window.dispatchEvent(new CustomEvent("chord-hero:right-hand-recording-reference", { detail: { ...detail, forwarded: true } })), 100);
}
