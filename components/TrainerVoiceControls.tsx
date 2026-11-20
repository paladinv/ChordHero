"use client";

import { useEffect, useRef, useState } from "react";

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
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState("Voice controls are off.");
  const recognitionRef = useRef<Recognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const shouldListenRef = useRef(false);
  const callbacksRef = useRef({ onNext, onRepeat, onClean, onPause });
  useEffect(() => { callbacksRef.current = { onNext, onRepeat, onClean, onPause }; }, [onClean, onNext, onPause, onRepeat]);

  useEffect(() => {
    if (!enabled || !active) {
      shouldListenRef.current = false;
      if (enabled && !active) {
        setEnabled(false);
        setStatus("Voice listening stopped because the round is not running.");
      }
      return;
    }
    const RecognitionApi = recognitionConstructor();
    if (!RecognitionApi) {
      setEnabled(false);
      setStatus("Speech recognition is not supported in this browser.");
      return;
    }
    shouldListenRef.current = true;
    try {
      const recognition = new RecognitionApi();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        const result = event.results[event.resultIndex];
        const alternative = result?.[0];
        if (!alternative) return;
        const command = alternative.transcript.trim().toLowerCase().replace(/[.!?]/g, "").replace(/\s+/g, " ");
        if (alternative.confidence > 0 && alternative.confidence < 0.6) { setStatus("Command unclear; try again."); return; }
        if (!shouldListenRef.current) return;
        if (command === "next" || command === "next chord") { callbacksRef.current.onNext(); setStatus("Heard: next."); }
        else if (command === "repeat" || command === "repeat chord" || command === "again") { callbacksRef.current.onRepeat(); setStatus("Heard: repeat."); }
        else if (command === "mark clean" || command === "mark as clean") { callbacksRef.current.onClean(); setStatus("Heard: mark clean."); }
        else if (command === "pause" || command === "pause round") { callbacksRef.current.onPause(); setStatus("Heard: pause."); }
        else setStatus(`No action for “${command.slice(0, 48)}”.`);
      };
      recognition.onerror = (event) => {
        if (event.error === "no-speech") return;
        shouldListenRef.current = false;
        setEnabled(false);
        setStatus(event.error === "not-allowed" ? "Microphone or speech-recognition permission was declined." : `Voice controls stopped (${event.error ?? "recognition error"}).`);
      };
      recognition.onend = () => {
        if (!shouldListenRef.current) return;
        if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          try { if (shouldListenRef.current) recognition.start(); }
          catch { setStatus("Voice recognition ended. Turn it off and on to reconnect."); }
        }, 250);
      };
      recognition.start();
      setStatus("Listening for next, repeat, mark clean, or pause.");
    } catch {
      shouldListenRef.current = false;
      setEnabled(false);
      setStatus("Voice recognition could not start. Check browser permissions and try again.");
    }
    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) { recognition.onend = null; recognition.onresult = null; try { recognition.abort(); } catch { /* The browser may already have stopped it. */ } }
    };
  }, [active, enabled]);

  return <div className="trainer-growth-box" aria-label="Optional voice controls">
    <strong>Spoken round controls</strong>
    <p>Say “next,” “repeat,” “mark clean,” or “pause.” Commands act only during a running round; they never infer whether a chord sounds clean.</p>
    <button className="btn" type="button" onClick={() => setEnabled((value) => !value)} disabled={!active && !enabled}>{enabled ? "Turn off voice controls" : "Enable voice controls"}</button>
    <small role="status">{status}</small>
    <small>Started only after you enable it. Speech may be processed by the browser or its recognition provider; this app does not save voice audio or transcripts. Recognition is English-only in this version.</small>
  </div>;
}
