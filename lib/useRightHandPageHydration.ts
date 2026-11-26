"use client";

import { useEffect, type Dispatch, type SetStateAction } from "react";
import type { RightHandChallengeMode } from "../components/RightHandAdvancedTools";
import { RIGHT_HAND_EXERCISES, type RightHandDifficulty, type RightHandTechnique } from "./rightHandExercises";
import { RIGHT_HAND_PROGRESSIONS } from "./rightHandPracticePresets";
import { rightHandExerciseById as exerciseById, type ExerciseProgress } from "./rightHandPracticeRuntime";
import { normalizeRightHandMeter } from "./rightHandMeter";
import { readRightHandSession, type ActiveRightHandRoutine, type RightHandSession } from "./rightHandSessionContinuity";

type SoundMode = "click" | "guitar" | "both" | "silent";
type ClickFeel = "straight" | "swing";
type AccentMode = "downbeat" | "two-four" | "pattern";
type Loop = { start: number; end: number } | null;

type HydrationProps = {
  hydrated: boolean;
  setHydrated: Dispatch<SetStateAction<boolean>>;
  setProgress: Dispatch<SetStateAction<Record<string, ExerciseProgress>>>;
  setRoundSeconds: Dispatch<SetStateAction<number>>;
  setSoundMode: Dispatch<SetStateAction<SoundMode>>;
  setProgressionId: Dispatch<SetStateAction<string>>;
  setCustomProgression: Dispatch<SetStateAction<string>>;
  setStylePreset: Dispatch<SetStateAction<string>>;
  setAutoRamp: Dispatch<SetStateAction<boolean>>;
  setRampAmount: Dispatch<SetStateAction<number>>;
  setClickFeel: Dispatch<SetStateAction<ClickFeel>>;
  setAccentMode: Dispatch<SetStateAction<AccentMode>>;
  setSilentEvery: Dispatch<SetStateAction<number>>;
  setMeter: Dispatch<SetStateAction<string>>;
  setSpokenCount: Dispatch<SetStateAction<boolean>>;
  setLadderRequiredRounds: Dispatch<SetStateAction<number>>;
  setChallengeMode: Dispatch<SetStateAction<RightHandChallengeMode>>;
  setTechnique: Dispatch<SetStateAction<RightHandTechnique>>;
  setDifficulty: Dispatch<SetStateAction<RightHandDifficulty>>;
  setSelectedId: Dispatch<SetStateAction<string>>;
  setBpm: Dispatch<SetStateAction<number>>;
  setTroubleLoop: Dispatch<SetStateAction<Loop>>;
  setActiveRoutine: Dispatch<SetStateAction<ActiveRightHandRoutine | null>>;
  setResumePrompt: Dispatch<SetStateAction<RightHandSession | null>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
};

/** Hydrate the Right Hand route once without coupling restore work to audio startup. */
export function useRightHandPageHydration({
  hydrated, setHydrated, setProgress, setRoundSeconds, setSoundMode, setProgressionId,
  setCustomProgression, setStylePreset, setAutoRamp, setRampAmount, setClickFeel,
  setAccentMode, setSilentEvery, setMeter, setSpokenCount, setLadderRequiredRounds, setChallengeMode, setTechnique,
  setDifficulty, setSelectedId, setBpm, setTroubleLoop, setActiveRoutine, setResumePrompt,
  setStatusMessage
}: HydrationProps) {
  useEffect(() => {
    if (hydrated) return;
    const savedProgress = window.localStorage.getItem("chord-hero:right-hand:progress");
    const savedSettings = window.localStorage.getItem("chord-hero:right-hand:settings");
    const params = new URLSearchParams(window.location.search);
    if (savedProgress) {
      try { setProgress(JSON.parse(savedProgress)); } catch { }
    }
    if (savedSettings) {
      try {
        const settings = JSON.parse(savedSettings);
        if ([0, 30, 60, 120, 180].includes(settings.roundSeconds)) setRoundSeconds(settings.roundSeconds);
        if (["click", "guitar", "both", "silent"].includes(settings.soundMode)) setSoundMode(settings.soundMode);
        if (RIGHT_HAND_PROGRESSIONS.some((item) => item.id === settings.progressionId)) setProgressionId(settings.progressionId);
        else if (settings.backing === "G") setProgressionId("gcd");
        else if (settings.backing === "C") setProgressionId("pop-c");
        if (typeof settings.customProgression === "string") setCustomProgression(settings.customProgression);
        if (typeof settings.stylePreset === "string") setStylePreset(settings.stylePreset);
        if (typeof settings.autoRamp === "boolean") setAutoRamp(settings.autoRamp);
        if ([2, 4, 6].includes(settings.rampAmount)) setRampAmount(settings.rampAmount);
        if (["straight", "swing"].includes(settings.clickFeel)) setClickFeel(settings.clickFeel);
        if (["downbeat", "two-four", "pattern"].includes(settings.accentMode)) setAccentMode(settings.accentMode);
        if ([0, 4, 8].includes(settings.silentEvery)) setSilentEvery(settings.silentEvery);
        if (typeof settings.meter === "string") { const meter = normalizeRightHandMeter(settings.meter); if (meter) setMeter(meter); }
        if (typeof settings.spokenCount === "boolean") setSpokenCount(settings.spokenCount);
        if ([2, 3, 4].includes(settings.ladderRequiredRounds)) setLadderRequiredRounds(settings.ladderRequiredRounds);
        if (["standard", "sustain", "ladder", "silent", "random"].includes(settings.challengeMode)) setChallengeMode(settings.challengeMode);
      } catch { }
    }
    const linkedExercise = exerciseById(params.get("exercise"));
    const fallbackTechnique = (window.localStorage.getItem("chord-hero:right-hand:technique") as RightHandTechnique) || "strumming";
    const fallbackDifficulty = (window.localStorage.getItem("chord-hero:right-hand:difficulty") as RightHandDifficulty) || "beginner";
    const remembered = exerciseById(window.localStorage.getItem(`chord-hero:right-hand:last:${fallbackTechnique}:${fallbackDifficulty}`));
    const session = readRightHandSession(RIGHT_HAND_EXERCISES);
    const initial = linkedExercise ?? exerciseById(session?.exerciseId ?? null) ?? remembered;
    if (initial) {
      setTechnique(initial.technique);
      setDifficulty(initial.difficulty);
      setSelectedId(initial.id);
      const savedTempo = Number(window.localStorage.getItem(`chord-hero:right-hand:tempo:${initial.id}`));
      const queryOverridesSession = Boolean(linkedExercise && session && linkedExercise.id !== session.exerciseId);
      const resume = session?.exerciseId === initial.id && !queryOverridesSession;
      setBpm(resume ? session.bpm : Number.isFinite(savedTempo) && savedTempo >= 40 && savedTempo <= 180 ? savedTempo : initial.bpm);
      if (resume) {
        const restoredRoutine = session.activeRoutine
          ? { routineId: session.activeRoutine.routineId, baseExerciseId: session.activeRoutine.baseExerciseId, title: session.activeRoutine.title, pattern: [...session.activeRoutine.pattern] }
          : null;
        setActiveRoutine(restoredRoutine);
        setTroubleLoop(session.loop);
        setResumePrompt(session);
        setStatusMessage("Previous drill restored. Choose Continue when you are ready; audio has not started.");
      }
    }
    try { window.sessionStorage.removeItem("chord-hero:right-hand:restore-pending"); } catch { }
    setHydrated(true);
    // This is intentionally a one-time browser hydration pass; React setters are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);
}
