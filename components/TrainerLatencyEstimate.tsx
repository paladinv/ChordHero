"use client";

import { useEffect, useRef, useState } from "react";
import { estimateTrainerLoopback } from "../lib/trainerLatency";

type LoopbackMessage = MessageEvent & { data?: { timeMs?: unknown; peak?: unknown } };

export default function TrainerLatencyEstimate({ onApplyOffset }: { onApplyOffset?: (milliseconds: number) => void }) {
  const [status, setStatus] = useState("Optional browser-reported estimate; no microphone or MIDI permission is requested.");
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<{ offset: number; measured: number; samples: number } | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<AudioWorkletNode | null>(null);
  const mutedSinkRef = useRef<GainNode | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const runRef = useRef(0);
  const mountedRef = useRef(true);

  const cleanupLoopback = (updateState = true) => {
    runRef.current += 1;
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    if (processorRef.current) { processorRef.current.port.onmessage = null; processorRef.current.disconnect(); processorRef.current = null; }
    sourceRef.current?.disconnect(); sourceRef.current = null;
    mutedSinkRef.current?.disconnect(); mutedSinkRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    const context = contextRef.current; contextRef.current = null;
    void context?.close().catch(() => {});
    if (updateState && mountedRef.current) setBusy(false);
  };

  const checkBrowserEstimate = async () => {
    setStatus("Checking browser-reported audio latency…");
    try {
      if (typeof AudioContext === "undefined") { setStatus("Audio latency APIs are unavailable in this browser."); return; }
      const context = new AudioContext();
      contextRef.current = context;
      const values = [context.baseLatency, context.outputLatency]
        .filter((value) => typeof value === "number" && Number.isFinite(value) && value >= 0)
        .map((value) => `${Math.round(value * 1000)} ms`);
      setStatus(values.length ? `Browser-reported base/output latency estimate: ${values.join(" / ")}. This is not an acoustic loopback measurement.` : "Browser-reported audio latency is unavailable. No value was inferred.");
      await context.close(); contextRef.current = null;
    } catch {
      await contextRef.current?.close().catch(() => {}); contextRef.current = null;
      setStatus("Browser-reported audio latency is unavailable in this context.");
    }
  };

  const checkSpeakerLoopback = async () => {
    cleanupLoopback(false);
    const run = ++runRef.current;
    setSuggestion(null); setBusy(true);
    setStatus("Requesting microphone permission for a brief speaker-to-microphone loopback test…");
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined" || typeof AudioWorkletNode === "undefined") throw new Error("Acoustic loopback calibration is unavailable in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (!mountedRef.current || run !== runRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext({ latencyHint: "interactive" }); contextRef.current = context;
      await context.audioWorklet.addModule("/trainer-loopback-worklet.js");
      await context.resume();
      if (!mountedRef.current || run !== runRef.current) { cleanupLoopback(); return; }
      const source = context.createMediaStreamSource(stream); sourceRef.current = source;
      const processor = new AudioWorkletNode(context, "trainer-loopback-onset", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); processorRef.current = processor;
      const mutedSink = context.createGain(); mutedSink.gain.value = 0; mutedSinkRef.current = mutedSink;
      source.connect(processor); processor.connect(mutedSink); mutedSink.connect(context.destination);
      const scheduled = Array.from({ length: 6 }, (_, index) => context.currentTime + 0.9 + index * 0.7);
      const hits: Array<number | null> = Array.from({ length: scheduled.length }, () => null);
      processor.port.onmessage = (event: LoopbackMessage) => {
        if (run !== runRef.current || !mountedRef.current) return;
        const timeMs = Number(event.data?.timeMs);
        const peak = Number(event.data?.peak);
        if (!Number.isFinite(timeMs) || peak < 0.022) return;
        const index = scheduled.findIndex((at, sampleIndex) => hits[sampleIndex] === null && timeMs >= at * 1000 - 15 && timeMs <= at * 1000 + 350);
        if (index >= 0) hits[index] = timeMs - scheduled[index] * 1000;
      };
      scheduled.forEach((at, index) => {
        const oscillator = context.createOscillator(); const gain = context.createGain();
        oscillator.type = "sine"; oscillator.frequency.value = 920;
        gain.gain.setValueAtTime(0.0001, at); gain.gain.linearRampToValueAtTime(0.11, at + 0.006); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(at); oscillator.stop(at + 0.06);
        if (index === scheduled.length - 1) oscillator.onended = () => undefined;
      });
      setStatus("Playing six quiet clicks. Keep speakers on, place the microphone nearby, and stay in a quiet room.");
      timeoutRef.current = window.setTimeout(() => {
        if (run !== runRef.current || !mountedRef.current) return;
        const samples = hits.filter((value): value is number => value !== null && value >= 0 && value <= 350);
        const estimate = estimateTrainerLoopback(samples);
        if (!estimate) {
          setStatus(`Only ${samples.length}/6 clicks were detected. Use speakers (not headphones), raise playback slightly, reduce room noise, then retry. No adjustment was applied.`);
          cleanupLoopback();
          return;
        }
        setSuggestion({ offset: estimate.suggestedOffsetMs, measured: estimate.medianMs, samples: estimate.samples });
        setStatus(`Speaker-to-microphone loopback: median ${estimate.medianMs} ms from ${estimate.samples} detected clicks. Suggested metronome phase: ${estimate.suggestedOffsetMs > 0 ? "+" : ""}${estimate.suggestedOffsetMs} ms.`);
        cleanupLoopback();
      }, (scheduled.at(-1)! - context.currentTime) * 1000 + 650);
    } catch (error) {
      cleanupLoopback();
      if (mountedRef.current) setStatus(error instanceof Error ? error.message : "Loopback calibration could not start. Check microphone permission and try again.");
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; cleanupLoopback(false); };
  }, []);

  return <aside className="trainer-growth-box" aria-label="Optional rhythm latency calibration">
    <strong>Optional rhythm latency calibration</strong>
    <p>{status}</p>
    <div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => void checkBrowserEstimate()} disabled={busy}>Check browser estimate</button><button className="btn" type="button" onClick={() => void checkSpeakerLoopback()} disabled={busy}>{busy ? "Listening for clicks…" : "Calibrate speakers + mic"}</button>{busy && <button className="btn ghost" type="button" onClick={() => { cleanupLoopback(); setStatus("Loopback calibration stopped. No offset was applied."); }}>Stop</button>}</div>
    {suggestion && <div className="trainer-inline-actions"><button className="btn primary" type="button" onClick={() => { onApplyOffset?.(suggestion.offset); setStatus(`Applied ${suggestion.offset > 0 ? "+" : ""}${suggestion.offset} ms. You can still adjust it manually.`); }}>Apply suggested {suggestion.offset > 0 ? "+" : ""}{suggestion.offset} ms</button><small>Estimate includes speaker, room, microphone, and browser capture path; it is an optional starting point, not a precision measurement.</small></div>}
    <small>Loopback requests microphone access only after you press Calibrate. Six short local clicks are analyzed in memory; no audio is recorded or saved. For a reliable reading, use speakers instead of headphones.</small>
  </aside>;
}
