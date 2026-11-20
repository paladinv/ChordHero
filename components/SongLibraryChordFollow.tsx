"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectChordFromSpectrum, sameChordQuality } from "../lib/songLibraryChordDetection";

export default function SongLibraryChordFollow({ chords }: { chords: string[] }) {
  const [active, setActive] = useState(false);
  const [detected, setDetected] = useState("");
  const [confidence, setConfidence] = useState(0);
  const [expectedIndex, setExpectedIndex] = useState(0);
  const [message, setMessage] = useState("Microphone is off.");
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const stableRef = useRef({ chord: "", count: 0 });
  const indexRef = useRef(0);
  const generationRef = useRef(0);

  const stop = useCallback(() => {
    generationRef.current += 1;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null; analyserRef.current?.disconnect(); analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    const context = contextRef.current; contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
    stableRef.current = { chord: "", count: 0 }; setActive(false); setMessage("Microphone is off.");
  }, []);

  useEffect(() => () => {
    generationRef.current += 1;
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => undefined);
  }, []);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setMessage("Microphone analysis is unavailable in this browser."); return; }
    const requestId = ++generationRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (requestId !== generationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) { stream.getTracks().forEach((track) => track.stop()); setMessage("Web Audio analysis is unsupported here."); return; }
      const context = new AudioContextClass(); const analyser = context.createAnalyser(); analyser.fftSize = 4096; analyser.smoothingTimeConstant = 0.65;
      context.createMediaStreamSource(stream).connect(analyser); streamRef.current = stream; contextRef.current = context; analyserRef.current = analyser;
      await context.resume();
      if (requestId !== generationRef.current) { stream.getTracks().forEach((track) => track.stop()); void context.close(); return; }
      setActive(true); setMessage("Listening on this device only. Audio is not recorded or uploaded.");
      const spectrum = new Float32Array(analyser.frequencyBinCount);
      timerRef.current = window.setInterval(() => {
        const source = analyserRef.current; if (!source || !contextRef.current) return;
        source.getFloatFrequencyData(spectrum);
        const result = detectChordFromSpectrum(spectrum, contextRef.current.sampleRate, source.fftSize);
        if (!result || result.confidence < 0.12) { setConfidence(0); return; }
        setDetected((current) => current === result.chord ? current : result.chord);
        setConfidence((current) => Math.abs(current - result.confidence) < 0.02 ? current : result.confidence);
        if (stableRef.current.chord === result.chord) stableRef.current.count += 1;
        else stableRef.current = { chord: result.chord, count: 1 };
        const expected = chords[indexRef.current];
        if (expected && stableRef.current.count === 3 && sameChordQuality(result.chord, expected)) {
          const next = Math.min(indexRef.current + 1, Math.max(0, chords.length - 1));
          if (next !== indexRef.current) { indexRef.current = next; setExpectedIndex(next); stableRef.current.count = 0; setMessage("Matched " + expected + ". Listening for the next chord."); }
          else setMessage("Detected the last expected chord. Reset the sequence to practice again.");
        }
      }, 160);
    } catch (error) {
      if (requestId !== generationRef.current) return;
      stop(); setMessage(error instanceof Error && error.name === "NotAllowedError" ? "Microphone permission was declined." : "Could not start microphone analysis.");
    }
  };
  const expected = chords[expectedIndex] ?? "No chord symbols";
  const match = detected && sameChordQuality(detected, expected);
  return <section className="library-management-card chord-follow-panel" aria-label="Live chord follow">
    <span className="label">Live chord follow · experimental</span>
    <h3>{active ? detected || "Listening…" : "Microphone analysis is off"}</h3>
    <p className="muted">Expected: <strong>{expected}</strong>{active && detected ? " · " + (match ? "match" : "different chord") : ""}</p>
    <progress max="100" value={Math.round(confidence * 100)} aria-label="Chord estimate confidence">{Math.round(confidence * 100)}%</progress>
    <p className="muted" role="status" aria-live="polite">{message}</p>
    <p className="muted">On-device spectrum estimate; it follows chord vocabulary, not beat timing. No audio recording, storage, or upload.</p>
    <div className="chip-row"><button className="btn" type="button" onClick={() => active ? stop() : void start()}>{active ? "Stop listening" : "Allow microphone and start"}</button><button className="text-button" type="button" onClick={() => { indexRef.current = 0; setExpectedIndex(0); stableRef.current = { chord: "", count: 0 }; }}>Reset expected chord</button></div>
  </section>;
}
