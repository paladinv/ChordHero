"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeTrainerDamping, analyzeTrainerStringBalance, type TrainerDampingResult, type TrainerStringBalance } from "../lib/trainerSoundChecks";
import styles from "./TrainerGeographyDrills.module.css";

type Mode = "balance" | "damping";
type Phase = "idle" | "permission" | "countIn" | "playing" | "mute";

function average(values: number[]) { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0; }

export default function TrainerSoundQualityLab({ roundStatus }: { roundStatus: string }) {
  const [mode, setMode] = useState<Mode>("balance");
  const [phase, setPhase] = useState<Phase>("idle");
  const [activeString, setActiveString] = useState(6);
  const [balance, setBalance] = useState<TrainerStringBalance | null>(null);
  const [damping, setDamping] = useState<TrainerDampingResult | null>(null);
  const [message, setMessage] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const frameRef = useRef<number | null>(null);
  const runRef = useRef(0);
  const mountedRef = useRef(true);

  const cleanup = useCallback((update = true) => {
    runRef.current += 1;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    sourceRef.current?.disconnect(); sourceRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    const context = contextRef.current; contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => {});
    if (update && mountedRef.current) setPhase("idle");
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; cleanup(false); };
  }, [cleanup]);

  const start = async () => {
    if (phase !== "idle") return;
    const run = ++runRef.current;
    setBalance(null); setDamping(null); setMessage(""); setPhase("permission");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") throw new Error("Microphone analysis is unavailable in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || run !== runRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext(); contextRef.current = context;
      const source = context.createMediaStreamSource(stream); sourceRef.current = source;
      const analyser = context.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0; source.connect(analyser);
      await context.resume();
      if (!mountedRef.current || run !== runRef.current) { cleanup(false); return; }
      const samples = new Uint8Array(analyser.fftSize);
      const startedAt = context.currentTime + 1;
      const stringStepSeconds = 1.25;
      const endAt = startedAt + (mode === "balance" ? 6 * stringStepSeconds : 4.5);
      const noiseSamples: number[] = [];
      const stringPeaks = Array.from({ length: 6 }, () => 0);
      const activeSamples: number[] = [];
      const residualSamples: number[] = [];
      let shownString = -1;
      let shownPhase: Phase = "countIn";
      setPhase("countIn");

      const sample = () => {
        if (contextRef.current !== context || run !== runRef.current || !mountedRef.current) return;
        analyser.getByteTimeDomainData(samples);
        let energy = 0;
        for (let index = 0; index < samples.length; index += 1) {
          const centered = (samples[index] - 128) / 128;
          energy += centered * centered;
        }
        const rms = Math.sqrt(energy / samples.length);
        const now = context.currentTime;
        if (now < startedAt) noiseSamples.push(rms);
        else if (mode === "balance") {
          const elapsed = now - startedAt;
          const slot = Math.min(5, Math.floor(elapsed / stringStepSeconds));
          if (slot !== shownString) { shownString = slot; setActiveString(6 - slot); }
          if (shownPhase !== "playing") { shownPhase = "playing"; setPhase("playing"); }
          const withinSlot = elapsed - slot * stringStepSeconds;
          if (withinSlot >= 0.18 && withinSlot <= 1.1) stringPeaks[slot] = Math.max(stringPeaks[slot], rms);
        } else {
          const elapsed = now - startedAt;
          if (elapsed < 2.2) {
            if (shownPhase !== "playing") { shownPhase = "playing"; setPhase("playing"); }
            if (elapsed >= 0.3 && elapsed <= 2.1) activeSamples.push(rms);
          } else {
            if (shownPhase !== "mute") { shownPhase = "mute"; setPhase("mute"); }
            if (elapsed >= 3.1) residualSamples.push(rms);
          }
        }
        if (now >= endAt) {
          const noise = average(noiseSamples);
          if (mode === "balance") {
            const measured = analyzeTrainerStringBalance(stringPeaks.map((peak) => Math.max(0, peak - noise)));
            setBalance(measured);
            setMessage(measured ? "Relative attack levels are ready. Room, mic distance, and plucking position affect this estimate." : "The six string samples could not be summarized.");
          } else {
            const measured = analyzeTrainerDamping(average(activeSamples), average(residualSamples), noise);
            setDamping(measured);
            setMessage(measured ? "Local amplitude comparison only—not a judgment of fretting technique." : "The chord or mute event was too quiet to separate from room noise. Try closer to the instrument.");
          }
          cleanup();
          return;
        }
        frameRef.current = requestAnimationFrame(sample);
      };
      frameRef.current = requestAnimationFrame(sample);
    } catch (error) {
      if (run === runRef.current) {
        cleanup();
        setMessage(error instanceof Error ? error.message : "Could not start the optional microphone check.");
      }
    }
  };

  const cancel = () => { cleanup(); setMessage("Check stopped. No audio was saved."); };

  return <section className={styles.root} aria-labelledby="trainer-sound-quality-title">
    <h3 id="trainer-sound-quality-title">String balance &amp; damping checks</h3>
    <p>Optional microphone checks, started only on request. They compare short RMS levels locally; they do not record, save, or upload sound.</p>
    <div className={styles.actions}>
      <label>Check <select value={mode} onChange={(event) => { setMode(event.target.value as Mode); setBalance(null); setDamping(null); }} disabled={phase !== "idle"}><option value="balance">Sequential string balance</option><option value="damping">Mute after a chord</option></select></label>
      {phase === "idle" ? <button type="button" className="btn primary" onClick={() => void start()} disabled={roundStatus !== "idle" && roundStatus !== "complete"}>Start local mic check</button> : <button type="button" className="btn" onClick={cancel}>Cancel</button>}
    </div>
    {phase === "permission" && <p role="status">Requesting microphone permission…</p>}
    {phase === "countIn" && <p role="status">Quiet room check · get ready…</p>}
    {phase === "playing" && (mode === "balance" ? <p role="status" aria-live="polite">Pluck string {activeString} once, then prepare for the next string.</p> : <p role="status" aria-live="polite">Strum one chord and let it ring…</p>)}
    {phase === "mute" && <p role="status" aria-live="polite">Mute the strings now with your fretting or picking hand.</p>}
    {roundStatus !== "idle" && roundStatus !== "complete" && <small>Finish or pause the Trainer round before starting this optional microphone check.</small>}
    {balance && <article className={styles.question} aria-live="polite"><strong>Relative string attacks</strong>{balance.levelsDb.map((level, index) => <span key={index}>String {6 - index}: {level} dB · {level - balance.medianDb > 0 ? "+" : ""}{level - balance.medianDb} dB from median</span>)}<small>{balance.quietStrings.length ? "Quieter: strings " + balance.quietStrings.join(", ") + ". " : "No strings fell notably below the median. "}{balance.loudStrings.length ? "Louder: strings " + balance.loudStrings.join(", ") + "." : "No strings stood notably above the median."} Compare only if mic position stayed fixed.</small></article>}
    {damping && <article className={styles.question} aria-live="polite"><strong>{damping.label === "muted" ? "Fast decay detected" : damping.label === "lingering" ? "Sound still present after the mute cue" : "Result is inconclusive"}</strong><span>{damping.decayDb} dB drop · residual {damping.residualDb} dB vs active chord</span><small>The Trainer cannot distinguish finger muting, instrument resonance, or room reflections; use this only as a rough cue.</small></article>}
    {message && <small role="status">{message}</small>}
  </section>;
}
