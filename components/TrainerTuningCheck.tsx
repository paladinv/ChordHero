"use client";

import { useEffect, useRef, useState } from "react";

type Props = { notes: string[] };

function noteFrequency(note: string) {
  const match = /^([A-G])([#b♯♭]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;
  const semitones: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let midi = (Number(match[3]) + 1) * 12 + semitones[match[1]] + (match[2] === "#" || match[2] === "♯" ? 1 : match[2] === "b" || match[2] === "♭" ? -1 : 0);
  return midi >= 0 && midi <= 127 ? 440 * 2 ** ((midi - 69) / 12) : null;
}

function nearestNote(frequency: number) {
  const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
  const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const target = 440 * 2 ** ((midi - 69) / 12);
  return { name: `${names[(midi % 12 + 12) % 12]}${Math.floor(midi / 12) - 1}`, cents: Math.round(1200 * Math.log2(frequency / target)) };
}

function detectPitch(samples: Float32Array, sampleRate: number) {
  let energy = 0;
  for (let i = 0; i < samples.length; i += 1) energy += samples[i] * samples[i];
  if (Math.sqrt(energy / samples.length) < 0.012) return null;
  const minLag = Math.floor(sampleRate / 450);
  const maxLag = Math.min(Math.floor(sampleRate / 60), Math.floor(samples.length / 2));
  let bestLag = 0;
  let bestCorrelation = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let correlation = 0;
    const limit = samples.length - lag;
    for (let i = 0; i < limit; i += 1) correlation += samples[i] * samples[i + lag];
    const normalized = correlation / limit;
    if (normalized > bestCorrelation) { bestCorrelation = normalized; bestLag = lag; }
  }
  if (!bestLag) return null;
  const frequency = sampleRate / bestLag;
  return frequency >= 60 && frequency <= 450 ? frequency : null;
}

export default function TrainerTuningCheck({ notes }: Props) {
  const [selected, setSelected] = useState(0);
  const [message, setMessage] = useState("Reference tones and microphone checks start only when you choose them.");
  const [pitch, setPitch] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const disposedRef = useRef(false);
  const notesCount = Math.max(1, notes.length);
  const targetNote = notes[selected] ?? notes[0] ?? "E2";
  const expectedFrequency = noteFrequency(targetNote);
  const result = pitch ? nearestNote(pitch) : null;

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      if (frameRef.current !== null) window.clearTimeout(frameRef.current);
      try { oscillatorRef.current?.stop(); } catch {}
      streamRef.current?.getTracks().forEach((track) => track.stop());
      void audioRef.current?.close();
    };
  }, []);

  const playReference = async () => {
    if (!expectedFrequency) { setMessage("That custom string label needs a note and octave, such as D2 or F♯3."); return; }
    try {
      const context = audioRef.current ?? new AudioContext();
      audioRef.current = context;
      if (context.state === "suspended") await context.resume();
      oscillatorRef.current?.stop();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = expectedFrequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.05);
      oscillator.connect(gain).connect(context.destination);
      oscillator.onended = () => { if (oscillatorRef.current === oscillator) oscillatorRef.current = null; };
      oscillator.start();
      oscillator.stop(context.currentTime + 1.08);
      oscillatorRef.current = oscillator;
      setMessage(`Playing String ${selected + 1} reference: ${targetNote}.`);
    } catch {
      setMessage("Audio playback is unavailable here. Use the manual string checklist instead.");
    }
  };

  const stopListening = () => {
    if (frameRef.current !== null) window.clearTimeout(frameRef.current);
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    frameRef.current = null;
    timeoutRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setListening(false);
  };

  const checkMicrophone = async () => {
    if (listening) { stopListening(); setMessage("Microphone check stopped."); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setMessage("Microphone input is unavailable. Compare the reference tone with your usual tuner."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (disposedRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = audioRef.current ?? new AudioContext();
      audioRef.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let active = true;
      setListening(true);
      setMessage(`Listening for String ${selected + 1} (${targetNote}). Pluck one string at a time.`);
      const sample = () => {
        if (!active) return;
        analyser.getFloatTimeDomainData(samples);
        const detected = detectPitch(samples, context.sampleRate);
        setPitch(detected);
        frameRef.current = window.setTimeout(sample, 250);
      };
      sample();
      const stop = stopListening;
      timeoutRef.current = window.setTimeout(() => { active = false; stop(); setMessage("Microphone check ended after 12 seconds. Use a dedicated tuner for fine adjustment."); }, 12_000);
    } catch {
      setMessage("Microphone permission was not granted or could not be opened. The reference tone remains available.");
      stopListening();
    }
  };

  const centsFromTarget = pitch && expectedFrequency ? Math.round(1200 * Math.log2(pitch / expectedFrequency)) : null;
  const centsText = result && centsFromTarget !== null ? `${result.name} · ${centsFromTarget > 0 ? "+" : ""}${centsFromTarget}¢ vs ${targetNote}` : "Waiting for a clear pluck…";
  return <section className="trainer-tuning-check" aria-label="Optional tuning reference and microphone check">
    <label>String to check<select value={selected} onChange={(event) => { setSelected(Number(event.target.value)); setPitch(null); }}>
      {Array.from({ length: notesCount }, (_, index) => <option key={index} value={index}>String {index + 1} · {notes[index] ?? "Set a note name"}</option>)}
    </select></label>
    <div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => void playReference()} disabled={!expectedFrequency}>Play 1-second reference tone</button><button className="btn" type="button" onClick={() => void checkMicrophone()}>{listening ? "Stop mic check" : "Check with microphone"}</button></div>
    {listening && <p className="trainer-tuning-meter" aria-live="polite"><strong>{centsText}</strong><span>Target {targetNote}{expectedFrequency ? ` · ${expectedFrequency.toFixed(1)} Hz` : ""}</span></p>}
    <small role="status">{message}</small>
    <small>This is a rough, local reference check—not a calibrated tuner. Audio stays in this tab and is not recorded or uploaded.</small>
  </section>;
}
