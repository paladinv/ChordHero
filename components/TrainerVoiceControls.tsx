"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "../lib/localeClient";
import { trainerGuidanceCopy } from "../lib/trainerGuidanceCopy";

type Alternative = { transcript: string; confidence: number };
type ResultEvent = Event & { results: ArrayLike<ArrayLike<Alternative>>; resultIndex: number };
type ErrorEvent = Event & { error?: string };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: ResultEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionConstructor = new () => Recognition;
type Props = { active: boolean; onNext: () => void; onRepeat: () => void; onClean: () => void; onPause: () => void };

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const browserWindow = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition ?? null;
}

export default function TrainerVoiceControls({ active, onNext, onRepeat, onClean, onPause }: Props) {
  const { language, t } = useLocale();
  const copy = trainerGuidanceCopy(language);
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState("");
  const recognitionRef = useRef<Recognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const shouldListenRef = useRef(false);
  const callbacksRef = useRef({ onNext, onRepeat, onClean, onPause });
  useEffect(() => { callbacksRef.current = { onNext, onRepeat, onClean, onPause }; }, [onClean, onNext, onPause, onRepeat]);

  useEffect(() => {
    if (!enabled || !active) {
      shouldListenRef.current = false;
      if (!enabled) setStatus(copy.voiceOff);
      if (enabled && !active) {
        setEnabled(false);
        setStatus(copy.voiceStopped);
      }
      return;
    }
    const RecognitionApi = recognitionConstructor();
    if (!RecognitionApi) {
      setEnabled(false);
      setStatus(copy.voiceUnsupported);
      return;
    }
    shouldListenRef.current = true;
    const normalizeCommand = (value: string) => value.trim().toLocaleLowerCase(language).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.!?]/g, "").replace(/\s+/g, " ");
    try {
      const recognition = new RecognitionApi();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.lang = language;
      recognition.onresult = (event) => {
        const result = event.results[event.resultIndex];
        const alternative = result?.[0];
        if (!alternative) return;
        const command = normalizeCommand(alternative.transcript);
        const nextCommand = normalizeCommand(t("next"));
        const repeatCommand = normalizeCommand(t("repeat"));
        const cleanCommand = normalizeCommand(t("markClean"));
        const pauseCommand = normalizeCommand(t("pause"));
        if (alternative.confidence > 0 && alternative.confidence < 0.6) { setStatus(copy.voiceUnclear); return; }
        if (!shouldListenRef.current) return;
        if (command === nextCommand || (language === "en" && command === "next chord")) { callbacksRef.current.onNext(); setStatus(copy.voiceHeard(t("next"))); }
        else if (command === repeatCommand || (language === "en" && ["repeat chord", "again"].includes(command))) { callbacksRef.current.onRepeat(); setStatus(copy.voiceHeard(t("repeat"))); }
        else if (command === cleanCommand || (language === "en" && command === "mark as clean")) { callbacksRef.current.onClean(); setStatus(copy.voiceHeard(t("markClean"))); }
        else if (command === pauseCommand || (language === "en" && command === "pause round")) { callbacksRef.current.onPause(); setStatus(copy.voiceHeard(t("pause"))); }
        else setStatus(copy.voiceNoAction(command.slice(0, 48)));
      };
      recognition.onerror = (event) => {
        if (event.error === "no-speech") return;
        shouldListenRef.current = false;
        setEnabled(false);
        setStatus(event.error === "not-allowed" ? copy.voicePermissionDenied : copy.voiceStartError);
      };
      recognition.onend = () => {
        if (!shouldListenRef.current) return;
        if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          try { if (shouldListenRef.current) recognition.start(); }
          catch { setStatus(copy.voiceStartError); }
        }, 250);
      };
      recognition.start();
      setStatus(copy.voiceListeningFor({ next: t("next"), repeat: t("repeat"), clean: t("markClean"), pause: t("pause") }));
    } catch {
      shouldListenRef.current = false;
      setEnabled(false);
      setStatus(copy.voiceStartError);
    }
    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) { recognition.onend = null; recognition.onresult = null; try { recognition.abort(); } catch { /* The browser may already have stopped it. */ } }
    };
  }, [active, copy, enabled, language, t]);

  return <div className="trainer-growth-box" aria-label={copy.voiceTitle}>
    <strong>{copy.voiceTitle}</strong>
    <p>{copy.voiceListeningFor({ next: t("next"), repeat: t("repeat"), clean: t("markClean"), pause: t("pause") })} {copy.voiceNotice}</p>
    <button className="btn" type="button" onClick={() => setEnabled((value) => !value)} disabled={!active && !enabled}>{enabled ? t("stop") : t("start")}</button>
    <small role="status">{status || copy.voiceOff}</small>
  </div>;
}
