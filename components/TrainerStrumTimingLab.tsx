"use client";

import { useEffect, useRef, useState } from "react";
import { analyzeTrainerStrumTiming, type TrainerStrumTimingResult } from "../lib/trainerStrumTiming";
import styles from "./TrainerGeographyDrills.module.css";

type Setup = { bpm?: unknown };
type CaptureState = "idle" | "permission" | "countIn" | "recording";
const BEAT_COUNT = 8;

function boundedBpm(value: unknown) {
  const bpm = Number(value);
  return Number.isFinite(bpm) ? Math.max(40, Math.min(180, Math.round(bpm))) : 60;
}

export default function TrainerStrumTimingLab({ setup, roundStatus }: { setup: object; roundStatus: string }) {
  const initialBpm = boundedBpm((setup as Setup).bpm);
  const [bpm, setBpm] = useState(initialBpm);
  const [sensitivity, setSensitivity] = useState(0.035);
  const [status, setStatus] = useState<CaptureState>("idle");
  const [countInBeat, setCountInBeat] = useState(2);
  const [activeBeat, setActiveBeat] = useState(1);
  const [result, setResult] = useState<TrainerStrumTimingResult | null>(null);
  const [message, setMessage] = useState("");
  const contextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const captureAttemptRef = useRef(0);

  useEffect(() => {
    if (status === "idle") setBpm(initialBpm);
  }, [initialBpm, status]);

  const stopCapture = () => {
    captureAttemptRef.current += 1;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    sourceRef.current?.disconnect();
    sourceRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => {});
    setStatus("idle");
  };

  useEffect(() => () => {
    captureAttemptRef.current += 1;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    sourceRef.current?.disconnect();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => {});
  }, []);

  const start = async () => {
    if (status !== "idle" || (roundStatus !== "idle" && roundStatus !== "complete")) return;
    const attempt = ++captureAttemptRef.current;
    setResult(null);
    setMessage("");
    setStatus("permission");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone capture is not available in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (attempt !== captureAttemptRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();
      if (attempt !== captureAttemptRef.current) { stream.getTracks().forEach((track) => track.stop()); void context.close().catch(() => {}); return; }
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);
      sourceRef.current = source;
      const samples = new Uint8Array(analyser.fftSize);
      const beatSeconds = 60 / bpm;
      const startsAt = context.currentTime + beatSeconds * 2;
      const endsAt = startsAt + beatSeconds * (BEAT_COUNT + 0.5);
      const onsets: number[] = [];
      let noiseFloor = 0.008;
      let lastOnset = -Infinity;
      let shownBeat = 0;
      let recordingShown = false;
      setCountInBeat(2);
      setActiveBeat(1);
      setStatus("countIn");

      const sample = () => {
        if (contextRef.current !== context) return;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let index = 0; index < samples.length; index += 1) {
          const centered = (samples[index] - 128) / 128;
          sum += centered * centered;
        }
        const rms = Math.sqrt(sum / samples.length);
        const now = context.currentTime;

        if (now < startsAt) {
          const beats = Math.max(1, Math.ceil((startsAt - now) / beatSeconds));
          setCountInBeat((previous) => previous === beats ? previous : beats);
          noiseFloor = noiseFloor * 0.92 + rms * 0.08;
        } else if (now < endsAt) {
          if (!recordingShown) { recordingShown = true; setStatus("recording"); }
          const beat = Math.min(BEAT_COUNT, Math.floor((now - startsAt) / beatSeconds) + 1);
          if (beat !== shownBeat) { shownBeat = beat; setActiveBeat(beat); }
          const threshold = Math.max(sensitivity, noiseFloor * 2.6);
          if (rms > threshold && now - lastOnset >= 0.13) {
            const onsetMs = (now - startsAt) * 1000;
            if (onsetMs < beatSeconds * BEAT_COUNT * 1000) onsets.push(onsetMs);
            lastOnset = now;
          } else if (rms < threshold * 0.8) noiseFloor = noiseFloor * 0.96 + rms * 0.04;
        } else {
          setResult(analyzeTrainerStrumTiming(onsets, bpm, BEAT_COUNT));
          setMessage("Timing was analyzed on this device. No audio was recorded, saved, or uploaded.");
          stopCapture();
          return;
        }
        animationRef.current = requestAnimationFrame(sample);
      };
      animationRef.current = requestAnimationFrame(sample);
    } catch (error) {
      if (attempt === captureAttemptRef.current) {
        stopCapture();
        setMessage(error instanceof Error ? error.message : "Could not start the optional microphone timing check.");
      }
    }
  };

  const signedOffset = result?.meanSignedOffsetMs;
  const offsetText = signedOffset === null || signedOffset === undefined ? "No beat onsets detected" : signedOffset > 0 ? `Average ${signedOffset} ms late` : signedOffset < 0 ? `Average ${Math.abs(signedOffset)} ms early` : "Average onset on the beat";

  return <section className={styles.root} aria-labelledby="trainer-strum-timing-title">
    <h3 id="trainer-strum-timing-title">Strum-onset timing check</h3>
    <p>Play eight steady strums after the visual count-in. The microphone measures attack timing only—not chord quality—and audio is processed locally without being recorded.</p>
    <div className={styles.actions}>
      <label>Tempo <input type="number" min={40} max={180} step={1} value={bpm} onChange={(event) => setBpm(boundedBpm(event.target.value))} disabled={status !== "idle"} /> BPM</label>
      <label>Mic sensitivity <select value={sensitivity} onChange={(event) => setSensitivity(Number(event.target.value))} disabled={status !== "idle"}><option value={0.025}>High</option><option value={0.035}>Normal</option><option value={0.055}>Low</option></select></label>
      {status === "idle" ? <button className="btn primary" type="button" onClick={() => void start()} disabled={roundStatus !== "idle" && roundStatus !== "complete"}>Start local check</button> : <button className="btn" type="button" onClick={() => { stopCapture(); setMessage("Timing check cancelled. No audio was saved."); }}>Cancel</button>}
    </div>
    {roundStatus !== "idle" && roundStatus !== "complete" && <small>Finish or pause the Trainer round before starting this optional microphone check.</small>}
    {status === "permission" && <p role="status">Requesting microphone access…</p>}
    {status === "countIn" && <p role="status" aria-live="polite">Settle your hand · count-in {countInBeat}</p>}
    {status === "recording" && <p role="status" aria-live="polite">Strum now · beat {activeBeat} of {BEAT_COUNT}</p>}
    {result && <article className={styles.question} aria-live="polite"><strong>{result.consistencyScore === null ? "No timing score yet" : `${result.consistencyScore}/100 timing consistency`}</strong><span>{offsetText} · {result.detectedBeats}/{result.expectedBeats} beats detected</span><small>{result.missedBeats.length ? `No onset matched beats ${result.missedBeats.join(", ")}. ` : "Every beat had a detected onset. "}{result.extraOnsets ? `${result.extraOnsets} extra onset${result.extraOnsets === 1 ? "" : "s"} detected.` : "No extra onsets detected."} Room sound and microphone placement can affect this estimate.</small></article>}
    {message && <small role="status">{message}</small>}
  </section>;
}
