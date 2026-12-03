"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Chord } from "./ChordDiagram";
import { chordTemplate } from "../lib/rightHandPitchAnalysis";

const LazyTrainerStringAudit = dynamic(() => import("./TrainerStringAudit"), { ssr: false });

const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
type Result = { source: string; notes: string[]; coverage: number; confidence: "low" | "medium" | "high"; detail: string };

function micCoverage(analyser: AnalyserNode, chord: string) {
  const template = chordTemplate(chord);
  if (!template) return { notes: [], coverage: 0 };
  const bins = new Float32Array(analyser.frequencyBinCount);
  analyser.getFloatFrequencyData(bins);
  const sampleRate = analyser.context.sampleRate;
  const energy = Array.from({ length: 12 }, (_, pitchClass) => {
    let strongest = -120;
    for (let midi = 40; midi <= 88; midi += 1) if (midi % 12 === pitchClass) {
      const frequency = 440 * 2 ** ((midi - 69) / 12);
      const bin = Math.round(frequency * analyser.fftSize / sampleRate);
      strongest = Math.max(strongest, bins[bin] ?? -120, bins[bin - 1] ?? -120, bins[bin + 1] ?? -120);
    }
    return strongest;
  });
  const floor = Math.max(...energy) - 22;
  const present = template.tones.filter((tone) => energy[tone] >= floor && energy[tone] > -85);
  return { notes: present.map((tone) => NOTE_NAMES[tone]), coverage: Math.round(100 * present.length / template.tones.length) };
}

export default function TrainerChordInputCheck({ chord, shape, openStrings, capo }: { chord: string; shape: Chord; openStrings: string[]; capo: number }) {
  const [busy, setBusy] = useState<"mic" | "midi" | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [midiAvailable, setMidiAvailable] = useState(false);
  const [stringAuditOpen, setStringAuditOpen] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const midiRef = useRef<{ ports: MIDIPort[]; handler: (event: Event) => void } | null>(null);
  const operationRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => { setMidiAvailable(typeof navigator !== "undefined" && "requestMIDIAccess" in navigator); }, []);
  const stop = (updateState = true) => {
    operationRef.current += 1;
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    midiRef.current?.ports.forEach((port) => { port.removeEventListener("midimessage", midiRef.current!.handler); });
    midiRef.current = null;
    sourceRef.current?.disconnect(); sourceRef.current = null;
    analyserRef.current?.disconnect(); analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    void contextRef.current?.close().catch(() => {}); contextRef.current = null;
    if (updateState && mountedRef.current) setBusy(null);
  };
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; stop(false); }; }, []);
  const startMic = async () => {
    const operation = ++operationRef.current;
    setResult(null); setMessage(""); setBusy("mic");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") throw new Error("Microphone analysis is unavailable in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || operation !== operationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext(); contextRef.current = context;
      const source = context.createMediaStreamSource(stream); sourceRef.current = source;
      const analyser = context.createAnalyser(); analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.55; analyserRef.current = analyser; source.connect(analyser);
      const latency = [context.baseLatency, context.outputLatency].filter((value) => Number.isFinite(value) && value >= 0).map((value) => `${Math.round(value * 1000)} ms`).join(" / ");
      timeoutRef.current = window.setTimeout(() => {
        const coverage = micCoverage(analyser, chord);
        setResult({ source: "Microphone template estimate", ...coverage, confidence: coverage.coverage >= 75 ? "medium" : "low", detail: "Polyphonic mic/template estimate; room noise, tuning, harmonics, and overlapping notes can change it." });
        setMessage(latency ? `Browser-reported audio base/output latency estimate: ${latency}. Not end-to-end calibration.` : "Browser-reported audio latency: unavailable. Not end-to-end calibration.");
        stop();
      }, 1600);
    } catch (error) { stop(); if (mountedRef.current) setMessage(error instanceof Error ? error.message : "Microphone permission was unavailable or declined."); }
  };
  const startMidi = async () => {
    const operation = ++operationRef.current;
    setResult(null); setMessage(""); setBusy("midi");
    try {
      const request = (navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> }).requestMIDIAccess;
      if (!request) throw new Error("Web MIDI is unavailable in this browser.");
      const access = await request.call(navigator);
      if (!mountedRef.current || operation !== operationRef.current) return;
      const pressed = new Set<number>(); let events = 0; let lastDelay: number | null = null;
      const handler = (rawEvent: Event) => {
        const event = rawEvent as MIDIMessageEvent;
        const data = event.data; if (!data || data.length < 3) return;
        const statusByte = data[0] & 0xf0; const note = data[1] % 12;
        if (statusByte === 0x90 && data[2] > 0) {
          pressed.add(note); events += 1;
          const delay = performance.now() - event.timeStamp;
          if (Number.isFinite(delay) && delay >= 0 && delay <= 5000) lastDelay = delay;
        }
      };
      const ports = Array.from(access.inputs.values());
      ports.forEach((port) => { port.addEventListener("midimessage", handler); }); midiRef.current = { ports, handler };
      timeoutRef.current = window.setTimeout(() => {
        const expected = new Set(chordTemplate(chord)?.tones ?? []); const matched = [...pressed].filter((note) => expected.has(note));
        const coverage = expected.size ? Math.round(100 * new Set([...pressed].filter((note) => expected.has(note))).size / expected.size) : 0;
        setResult({ source: "MIDI pitch-class coverage", notes: [...new Set(matched)].map((note) => NOTE_NAMES[note]), coverage, confidence: events >= 3 ? "medium" : "low", detail: "Pitch classes only: MIDI does not verify guitar strings, voicing, fingering, or acoustic sound." });
        setMessage(events ? lastDelay === null ? `Observed ${events} MIDI note-on events. Event timestamp unavailable for latency estimate; not end-to-end calibration.` : `MIDI event-handler scheduling delay estimate: ${Math.round(lastDelay)} ms (observed ${events} note-on events); not end-to-end latency.` : "No MIDI note-on event received during the short listening window."); stop();
      }, 3000);
    } catch (error) { stop(); if (mountedRef.current) setMessage(error instanceof Error ? error.message : "Web MIDI permission was unavailable or declined."); }
  };
  return <section className="trainer-growth-box" aria-label="Optional chord input check">
    <strong>Chord input check · {chord}</strong><p>Optional, short, and started only when you choose. Results are approximate and never change Clean / Needs work / Missed ratings.</p>
    <div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => void startMic()} disabled={busy !== null}>{busy === "mic" ? "Listening…" : "Check briefly with microphone"}</button><button className="btn" type="button" onClick={() => void startMidi()} disabled={busy !== null || !midiAvailable}>{busy === "midi" ? "Listening…" : "Check briefly with Web MIDI"}</button>{busy && <button className="btn ghost" type="button" onClick={() => stop()}>Stop now</button>}</div>
    {result && <p role="status"><strong>{result.source} · {result.coverage}% template-tone coverage · {result.confidence} confidence.</strong> {result.notes.length ? `Detected pitch classes: ${result.notes.join(", ")}.` : "No target tones confidently detected."} {result.detail}</p>}
    {message && <small role="status">{message}</small>}
    <small>Only the live microphone stream or incoming MIDI events are held briefly in memory. Nothing is recorded, saved, or uploaded. Alternate guidance remains textual; this check does not assess fingering.</small>
    <details onToggle={(event) => setStringAuditOpen(event.currentTarget.open)}><summary>Check sounding strings one by one</summary>{stringAuditOpen && <LazyTrainerStringAudit shape={shape} openStrings={openStrings} capo={capo} />}</details>
  </section>;
}
