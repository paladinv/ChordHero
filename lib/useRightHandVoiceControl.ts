"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LanguageCode } from "./localeClient";
import type { RightHandVoiceCommand } from "./rightHandVoiceCommands";

type Props = {
  language: LanguageCode;
  setTempo: (update: (value: number) => number) => void;
  isRunning: () => boolean;
  onStart: () => void;
  onPause: () => void;
  onRepeatLoop: () => boolean;
  onMarkStep: () => string;
};
type RecognitionResult = ArrayLike<{ transcript: string; isFinal?: boolean }>;
type Recognition = {
  continuous: boolean;
  interimResults?: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex?: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onend: (() => void) | null;
  onerror?: (() => void) | null;
};
type RecognitionConstructor = new () => Recognition;

export function useRightHandVoiceControl({ language, setTempo, isRunning, onStart, onPause, onRepeatLoop, onMarkStep }: Props) {
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Voice control is off.");
  const recognitionRef = useRef<Recognition | null>(null);
  const requestGenerationRef = useRef(0);
  const lastCommandRef = useRef({ command: "" as RightHandVoiceCommand | "", at: 0 });
  const callbacksRef = useRef({ setTempo, isRunning, onStart, onPause, onRepeatLoop, onMarkStep });
  callbacksRef.current = { setTempo, isRunning, onStart, onPause, onRepeatLoop, onMarkStep };

  const disableVoiceControl = useCallback(() => {
    requestGenerationRef.current++;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) { recognition.onend = null; recognition.onerror = null; try { recognition.stop(); } catch { /* Already stopped. */ } }
    setVoiceEnabled(false); setVoiceStatus("Voice control is off.");
  }, []);

  const enableVoiceControl = useCallback(async () => {
    if (recognitionRef.current) { setVoiceStatus("Voice control is already listening."); return true; }
    const voiceWindow = window as Window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
    const Constructor = voiceWindow.SpeechRecognition ?? voiceWindow.webkitSpeechRecognition;
    if (!Constructor) { setVoiceStatus("Speech recognition is unavailable in this browser."); return false; }
    const request = ++requestGenerationRef.current;
    setVoiceStatus("Preparing language-specific voice commands…");
    try {
      const commands = await import("./rightHandVoiceCommands");
      if (request !== requestGenerationRef.current) return false;
      const recognition = new Constructor();
      recognition.continuous = true; recognition.interimResults = false; recognition.lang = commands.RIGHT_HAND_VOICE_LOCALE_TAG[language];
      recognition.onresult = (event) => {
        const start = Math.max(0, event.resultIndex ?? event.results.length - 1);
        const transcript = Array.from(event.results).slice(start).map((result) => result[0]?.transcript ?? "").join(" ");
        const command = commands.matchRightHandVoiceCommand(transcript, language);
        if (!command) return;
        const now = performance.now();
        if (lastCommandRef.current.command === command && now - lastCommandRef.current.at < 650) return;
        lastCommandRef.current = { command, at: now };
        const callbacks = callbacksRef.current;
        if (command === "start") { if (!callbacks.isRunning()) callbacks.onStart(); setVoiceStatus("Start command heard."); }
        else if (command === "pause") { if (callbacks.isRunning()) callbacks.onPause(); setVoiceStatus("Pause command heard."); }
        else if (command === "faster") { callbacks.setTempo((value) => Math.min(180, value + 2)); setVoiceStatus("Tempo raised by 2 BPM."); }
        else if (command === "slower") { callbacks.setTempo((value) => Math.max(40, value - 2)); setVoiceStatus("Tempo lowered by 2 BPM."); }
        else if (command === "repeat") setVoiceStatus(callbacks.onRepeatLoop() ? "Repeating the marked trouble loop." : "Mark a trouble loop before asking to repeat it.");
        else setVoiceStatus(callbacks.onMarkStep());
      };
      recognition.onerror = () => { if (recognitionRef.current === recognition) { setVoiceEnabled(false); setVoiceStatus("Speech recognition was interrupted or denied."); recognitionRef.current = null; } };
      recognition.onend = () => { if (recognitionRef.current === recognition) { recognitionRef.current = null; setVoiceEnabled(false); setVoiceStatus("Voice session ended. Enable it again when ready."); } };
      recognitionRef.current = recognition;
      recognition.start(); setVoiceEnabled(true); setVoiceStatus(`Listening in ${commands.RIGHT_HAND_VOICE_LOCALE_TAG[language]}. Available phrases: ${commands.rightHandVoiceCommandExamples(language).join(" · ")}.`); return true;
    } catch {
      const recognition = recognitionRef.current; recognitionRef.current = null;
      if (recognition) { recognition.onend = null; recognition.onerror = null; try { recognition.stop(); } catch { /* Recognition did not start. */ } }
      setVoiceEnabled(false); setVoiceStatus("Could not start speech recognition. Check browser permission."); return false;
    }
  }, [language]);

  useEffect(() => () => {
    requestGenerationRef.current++;
    const recognition = recognitionRef.current; recognitionRef.current = null;
    if (recognition) { recognition.onend = null; recognition.onerror = null; try { recognition.stop(); } catch { /* Already stopped. */ } }
  }, []);
  return { voiceEnabled, voiceStatus, enableVoiceControl, disableVoiceControl };
}
