"use client";

import { useEffect, useRef, useState } from "react";
import type { Chord } from "./ChordDiagram";
import { estimateTrainerStringPitch, trainerMidiToNote, trainerNoteToMidi } from "../lib/trainerStringAudit";
import styles from "./TrainerStringAudit.module.css";

type Outcome = { label: string; status: "target" | "different" | "quiet" };
export default function TrainerStringAudit({ shape, openStrings, capo }: { shape: Chord; openStrings: string[]; capo: number }) {
  const [results, setResults] = useState<Record<number, Outcome>>({});
  const [checking, setChecking] = useState<number | null>(null);
  const [message, setMessage] = useState("Pluck one string at a time, then choose its Listen button.");
  const operationRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; operationRef.current += 1; }; }, []);

  const expectedFor = (index: number) => {
    const openMidi = trainerNoteToMidi(openStrings[index] ?? "");
    const fret = shape.frets[index] ?? -1;
    return openMidi === null || fret < 0 ? null : openMidi + capo + fret;
  };

  const listen = async (index: number) => {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") { setMessage("A microphone-enabled browser is required for this optional check."); return; }
    const expectedMidi = expectedFor(index);
    if (expectedMidi === null) return;
    const operation = ++operationRef.current;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    setChecking(index); setMessage(`Pluck string ${index + 1} once and let it ring.`);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (!mountedRef.current || operation !== operationRef.current) return;
      context = new AudioContext();
      if (context.state === "suspended") await context.resume();
      if (!mountedRef.current || operation !== operationRef.current) return;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser(); analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.25; source.connect(analyser);
      await new Promise((resolve) => window.setTimeout(resolve, 850));
      if (!mountedRef.current || operation !== operationRef.current) return;
      const bins = new Float32Array(analyser.frequencyBinCount); analyser.getFloatFrequencyData(bins);
      const estimate = estimateTrainerStringPitch(bins, context.sampleRate, analyser.fftSize, expectedMidi);
      if (!estimate) throw new Error("The string sample could not be analyzed.");
      const label = estimate.status === "quiet" ? `No clear tone · expected ${trainerMidiToNote(expectedMidi)}` : `${trainerMidiToNote(estimate.detectedMidi ?? expectedMidi)} detected · expected ${trainerMidiToNote(expectedMidi)}`;
      setResults((current) => ({ ...current, [index]: { label, status: estimate.status } }));
      setMessage("Rough local pitch estimate only; room noise and harmonics can affect it. No audio was saved or uploaded.");
    } catch (error) {
      if (mountedRef.current && operation === operationRef.current) setMessage(error instanceof Error ? error.message : "Microphone permission was unavailable.");
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== "closed") void context.close().catch(() => {});
      if (mountedRef.current && operation === operationRef.current) setChecking(null);
    }
  };

  return <div className={styles.root}>
    <p>Check each sounding string against this shape and your tuning. Muted strings are intentional. This approximate pitch check does not diagnose fret buzz or assess chord quality.</p>
    {shape.frets.map((fret, index) => {
      const expected = expectedFor(index);
      const result = results[index];
      return <div className={styles.row} key={index}><strong>String {index + 1}</strong><span>{fret < 0 ? "Muted" : expected === null ? "Tuning unavailable" : `Target ${trainerMidiToNote(expected)}`}</span>{fret >= 0 && expected !== null && <button className="btn" type="button" onClick={() => void listen(index)} disabled={checking !== null}>{checking === index ? "Listening…" : "Listen"}</button>}{result && <small className={result.status === "target" ? "" : styles.muted}>{result.label}</small>}</div>;
    })}
    <small role="status">{message}</small>
  </div>;
}
