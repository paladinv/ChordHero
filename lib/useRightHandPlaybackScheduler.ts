"use client";

import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { PracticeModeSettings, RightHandChallengeMode } from "../components/RightHandAdvancedTools";
import type { RightHandExercise } from "./rightHandExercises";
import { playRecordedBackingPulse, playRecordedClick, playRecordedGuitarStep } from "./recordedAudio";
import { describeRightHandStep, readPracticeAudioPreferences, rightHandDynamicsLevel, rightHandSubdivisionsPerBeat, shouldPlayStyleBacking } from "./rightHandPracticeRuntime";
import { rightHandMeterPosition, rightHandMeterPulseDurationMultiplier, rightHandMeterPulsePosition } from "./rightHandMeter";

type PracticeStatus = "idle" | "countin" | "running" | "paused" | "complete";
type AccentMode = "downbeat" | "two-four" | "pattern";

type Options = {
  accentMode: AccentMode;
  bpm: number;
  challengeMode: RightHandChallengeMode;
  chordProgression: string[];
  clickFeel: "straight" | "swing";
  elapsedTimerRef: MutableRefObject<number | null>;
  finishSession: () => void;
  liveMicRef: MutableRefObject<boolean>;
  meter: string;
  modes: PracticeModeSettings;
  roundSeconds: number;
  scheduleTimeout: (callback: () => void, delay: number) => number;
  schedulerRef: MutableRefObject<number | null>;
  setActiveStep: Dispatch<SetStateAction<number>>;
  setElapsedSeconds: Dispatch<SetStateAction<number>>;
  setLoopsCompleted: Dispatch<SetStateAction<number>>;
  setStatus: Dispatch<SetStateAction<PracticeStatus>>;
  setStatusMessage: Dispatch<SetStateAction<string>>;
  silentEvery: number;
  soundMode: "click" | "guitar" | "both" | "silent";
  sourcesGenerationRef: MutableRefObject<number>;
  spokenCount: boolean;
  statusRef: MutableRefObject<PracticeStatus>;
  stylePreset: string;
  troubleLoop: { start: number; end: number } | null;
};

export function speakRightHandPulse(pulse: number) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined" || window.speechSynthesis.speaking) return;
  const cue = new SpeechSynthesisUtterance(String(pulse)); cue.rate = 1.45; cue.volume = 0.65; window.speechSynthesis.speak(cue);
}

export function useRightHandPlaybackScheduler(options: Options) {
  const {
    accentMode, bpm, challengeMode, chordProgression, clickFeel, elapsedTimerRef, finishSession,
    liveMicRef, meter, modes, roundSeconds, scheduleTimeout, schedulerRef, setActiveStep,
    setElapsedSeconds, setLoopsCompleted, setStatus, setStatusMessage, silentEvery, soundMode,
    sourcesGenerationRef, spokenCount, statusRef, stylePreset, troubleLoop
  } = options;

  return useCallback((context: AudioContext, exercise: RightHandExercise, startAt: number, generation: number) => {
    const perBeat = rightHandSubdivisionsPerBeat(exercise.subdivision);
    const baseStepDuration = 60 / bpm / perBeat;
    const pulseMultiplier = rightHandMeterPulseDurationMultiplier(meter);
    const meterPulseDuration = 60 / bpm * pulseMultiplier;
    const patternIndexes = troubleLoop
      ? Array.from({ length: troubleLoop.end - troubleLoop.start + 1 }, (_, index) => index + troubleLoop.start)
      : exercise.pattern.map((_, index) => index);
    let nextStepTime = startAt;
    let scheduledIndex = 0;
    let nextMeterPulseTime = startAt;
    let meterPulseIndex = 0;
    const sessionStart = startAt;
    const preferences = readPracticeAudioPreferences();
    statusRef.current = "running";

    const scheduleAhead = () => {
      if (generation !== sourcesGenerationRef.current || !["countin", "running"].includes(statusRef.current)) return;
      const horizon = context.currentTime + 0.14;
      while (nextStepTime < horizon) {
        if (roundSeconds > 0 && nextStepTime - sessionStart >= roundSeconds) {
          scheduleTimeout(finishSession, (nextStepTime - context.currentTime) * 1000);
          if (schedulerRef.current !== null) window.clearInterval(schedulerRef.current);
          schedulerRef.current = null;
          return;
        }
        const stepOrdinal = scheduledIndex;
        const masterVolume = preferences.audioMuted || liveMicRef.current ? 0 : preferences.audioVolume;
        const patternIndex = patternIndexes[stepOrdinal % patternIndexes.length];
        const rawStep = exercise.pattern[patternIndex];
        const step = describeRightHandStep(rawStep, exercise.technique);
        const beatNumber = Math.floor(scheduledIndex / perBeat);
        const subdivisionIndex = scheduledIndex % perBeat;
        const meterPosition = rightHandMeterPosition(scheduledIndex, perBeat, meter);
        const isSilentGap = silentEvery > 0 && beatNumber > 0 && beatNumber % silentEvery === silentEvery - 1;
        const pulseSlot = (nextStepTime - startAt) / meterPulseDuration;
        const isMeterPulse = Math.abs(pulseSlot - Math.round(pulseSlot)) < 1e-6;
        const stepPulsePosition = isMeterPulse ? rightHandMeterPulsePosition(Math.round(pulseSlot), meter) : null;
        const metronomeAccent = challengeMode === "random" ? (beatNumber * 11 + stepOrdinal * 5 + patternIndexes.length) % 7 < 2 : step.accent;
        const level = rightHandDynamicsLevel(modes.dynamics, stepOrdinal, patternIndexes.length, beatNumber, step.accent);
        const when = nextStepTime;
        if (!isMeterPulse && !step.rest && !isSilentGap && masterVolume > 0 && (soundMode === "click" || soundMode === "both")) {
          void playRecordedClick(context, { accent: metronomeAccent, volume: 0.13 * masterVolume * modes.clickMix / 100, when });
        }
        if (!step.rest && !(modes.ghostStrum && exercise.technique === "strumming" && !metronomeAccent && subdivisionIndex > 0) && masterVolume > 0 && (soundMode === "guitar" || soundMode === "both")) {
          void playRecordedGuitarStep(context, {
            token: rawStep,
            technique: exercise.technique,
            accent: level >= .85,
            volume: (soundMode === "both" ? 0.15 : 0.22) * masterVolume * modes.guitarMix / 100 * level,
            targetSound: modes.targetSound,
            when
          });
        }
        if (chordProgression.length && masterVolume > 0 && shouldPlayStyleBacking(stylePreset, beatNumber, subdivisionIndex, perBeat) && stepPulsePosition?.pulse !== 0) {
          void playRecordedBackingPulse(context, chordProgression[meterPosition.absoluteBar % chordProgression.length], when, 0.07 * masterVolume * modes.contextMix / 100);
        }
        scheduleTimeout(() => {
          if (generation !== sourcesGenerationRef.current) return;
          setActiveStep(patternIndex);
          if (stepOrdinal > 0 && stepOrdinal % patternIndexes.length === 0) setLoopsCompleted((value) => value + 1);
        }, (when - context.currentTime) * 1000);
        scheduledIndex += 1;
        const swingable = clickFeel === "swing" && perBeat === 2 && pulseMultiplier === 1;
        nextStepTime += swingable ? (scheduledIndex % 2 === 1 ? baseStepDuration * 4 / 3 : baseStepDuration * 2 / 3) : baseStepDuration;
      }

      while (nextMeterPulseTime < horizon) {
        const pulse = rightHandMeterPulsePosition(meterPulseIndex, meter);
        const masterVolume = preferences.audioMuted || liveMicRef.current ? 0 : preferences.audioVolume;
        const quarterBeat = Math.floor((nextMeterPulseTime - startAt) / (60 / bpm) + 1e-7);
        const isSilentGap = silentEvery > 0 && quarterBeat > 0 && quarterBeat % silentEvery === silentEvery - 1;
        const nearestStep = Math.max(0, Math.round((nextMeterPulseTime - startAt) / baseStepDuration));
        const nearestIndex = patternIndexes[nearestStep % patternIndexes.length];
        const nearestStepAccent = describeRightHandStep(exercise.pattern[nearestIndex], exercise.technique).accent;
        const regularAccent = accentMode === "two-four"
          ? pulse.pulse % 4 === 1 || pulse.pulse % 4 === 3
          : accentMode === "downbeat" ? pulse.pulse === 0 : pulse.accent || nearestStepAccent;
        const metronomeAccent = challengeMode === "random" ? (meterPulseIndex * 11 + patternIndexes.length * 5) % 7 < 2 : regularAccent;
        if (pulse.pulse === 0 && chordProgression.length && masterVolume > 0) {
          void playRecordedBackingPulse(context, chordProgression[pulse.absoluteBar % chordProgression.length], nextMeterPulseTime, 0.07 * masterVolume * modes.contextMix / 100);
        }
        if (!isSilentGap && masterVolume > 0 && (soundMode === "click" || soundMode === "both")) {
          void playRecordedClick(context, { accent: metronomeAccent, volume: 0.13 * masterVolume * modes.clickMix / 100, when: nextMeterPulseTime });
        }
        const pulseDelay = (nextMeterPulseTime - context.currentTime) * 1000;
        scheduleTimeout(() => {
          if (generation !== sourcesGenerationRef.current) return;
          if (spokenCount) speakRightHandPulse(pulse.pulse + 1);
          if (preferences.haptics && !preferences.reducedMotion && "vibrate" in navigator) navigator.vibrate(metronomeAccent ? 18 : 9);
        }, pulseDelay);
        meterPulseIndex += 1;
        nextMeterPulseTime += meterPulseDuration;
      }
    };

    scheduleTimeout(() => {
      if (generation !== sourcesGenerationRef.current) return;
      window.dispatchEvent(new CustomEvent("chord-hero:right-hand-pattern-start", {
        detail: { startAt: performance.now(), bpm, subdivision: exercise.subdivision, technique: exercise.technique, pattern: patternIndexes.map((index) => exercise.pattern[index]) }
      }));
      statusRef.current = "running";
      setStatus("running");
      setStatusMessage("Playing");
      setElapsedSeconds(0);
      const startedAt = performance.now();
      elapsedTimerRef.current = window.setInterval(() => setElapsedSeconds(Math.floor((performance.now() - startedAt) / 1000)), 250);
    }, (startAt - context.currentTime) * 1000);
    scheduleAhead();
    schedulerRef.current = window.setInterval(scheduleAhead, 25);
  }, [accentMode, bpm, challengeMode, chordProgression, clickFeel, elapsedTimerRef, finishSession, liveMicRef, meter, modes, roundSeconds, scheduleTimeout, schedulerRef, setActiveStep, setElapsedSeconds, setLoopsCompleted, setStatus, setStatusMessage, silentEvery, soundMode, sourcesGenerationRef, spokenCount, statusRef, stylePreset, troubleLoop]);
}
