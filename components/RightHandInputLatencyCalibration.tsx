"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { summarizeRightHandInputLatency } from "../lib/rightHandLatencyCalibration";
import { readRightHandMicrophoneDevice, rightHandMicrophoneConstraints } from "../lib/rightHandMicrophonePreferences";

type Props = { disabled: boolean; profileId?: string; value?: number; onChange: (latencyMs?: number) => void; onBeforeStart?: () => void | Promise<void>; onBusyChange?: (busy: boolean) => void };

const PULSE_COUNT = 7;
const PULSE_INTERVAL_MS = 700;

/**
 * Estimates the complete speaker-to-microphone loopback path. Room distance,
 * speaker output, input buffering and browser processing are included; it is
 * deliberately not described as a pure microphone hardware latency value.
 */
export default function RightHandInputLatencyCalibration({ disabled, profileId = "default", value, onChange, onBeforeStart, onBusyChange }: Props) {
  const contextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const stoppedRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("This estimates the speaker-to-mic path; use the same output and mic you use for scoring.");

  const cleanup = useCallback(() => {
    stoppedRef.current = true;
    finishRef.current?.(); finishRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    const context = contextRef.current; contextRef.current = null;
    if (context && context.state !== "closed") void context.close();
    setBusy(false); onBusyChange?.(false);
  }, [onBusyChange]);

  useEffect(() => () => {
    stoppedRef.current = true;
    finishRef.current?.(); finishRef.current = null;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    const context = contextRef.current;
    if (context && context.state !== "closed") void context.close();
  }, []);

  const measure = async () => {
    if (busy || disabled) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") { setMessage("Capture-path calibration is unavailable in this browser."); return; }
    stoppedRef.current = false; setBusy(true); onBusyChange?.(true); setMessage("Allow mic access, then keep the room quiet while seven soft test clicks play through speakers.");
    try {
      await onBeforeStart?.();
      const deviceId = readRightHandMicrophoneDevice(localStorage, profileId);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: rightHandMicrophoneConstraints(deviceId) });
      if (stoppedRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext(); contextRef.current = context;
      if (context.state === "suspended") await context.resume();
      const analyser = context.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      const anchorAudio = context.currentTime + 0.75;
      const anchorPerf = performance.now() + 750;
      const targets = Array.from({ length: PULSE_COUNT }, (_, index) => anchorPerf + index * PULSE_INTERVAL_MS);
      targets.forEach((target, index) => {
        const at = anchorAudio + index * PULSE_INTERVAL_MS / 1000;
        const oscillator = context.createOscillator(); const gain = context.createGain();
        oscillator.type = "sine"; oscillator.frequency.value = 1250;
        gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.08, at + 0.003); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
        oscillator.connect(gain).connect(context.destination); oscillator.start(at); oscillator.stop(at + 0.05);
      });

      const baseline: number[] = []; const candidates: Array<{ at: number; rms: number }> = [];
      await new Promise<void>((resolve) => {
        const finish = () => { finishRef.current = null; resolve(); };
        finishRef.current = finish;
        const sample = (now: number) => {
          if (stoppedRef.current) { finish(); return; }
          analyser.getFloatTimeDomainData(data);
          let energy = 0; for (let index = 0; index < data.length; index += 1) energy += data[index] * data[index];
          const rms = Math.sqrt(energy / data.length);
          const targetIndex = targets.findIndex((target) => now >= target - 120 && now <= target + 360);
          if (now < targets[0] - 120) baseline.push(rms);
          else if (targetIndex >= 0) candidates.push({ at: now, rms });
          if (now > targets.at(-1)! + 450) { finish(); return; }
          frameRef.current = requestAnimationFrame(sample);
        };
        frameRef.current = requestAnimationFrame(sample);
      });
      if (stoppedRef.current) return;
      const baselineSorted = baseline.sort((a, b) => a - b);
      const floor = baselineSorted[Math.floor(baselineSorted.length * 0.8)] ?? 0;
      const threshold = Math.max(0.012, floor * 2.6);
      const samples: number[] = [];
      for (let index = 0; index < targets.length; index += 1) {
        const inWindow = candidates.filter((item) => item.at >= targets[index] - 120 && item.at <= targets[index] + 360 && item.rms >= threshold);
        const first = inWindow.sort((a, b) => a.at - b.at)[0];
        if (first) samples.push(first.at - targets[index]);
      }
      const result = summarizeRightHandInputLatency(samples);
      if (!result.usable) {
        setMessage(`Unstable loopback (${result.acceptedSamples}/${PULSE_COUNT} clicks detected${result.acceptedSamples ? `, ${result.spreadMs} ms spread` : ""}). Use speakers, lower room noise, and retry. No correction was saved.`);
      } else {
        onChange(result.medianMs);
        setMessage(`Saved ${result.medianMs} ms speaker-to-mic loopback estimate (${result.spreadMs} ms spread). This includes speaker, room, mic and browser delay; it is not pure mic latency.`);
      }
    } catch (error) {
      setMessage(error instanceof Error && error.name === "NotAllowedError" ? "Microphone access was declined. No calibration was saved." : error instanceof Error && ["NotFoundError", "OverconstrainedError"].includes(error.name) ? "The microphone selected for this guitar setup is unavailable. Reset the mic choice or select another input, then calibrate again." : "Could not measure the capture path. Use speakers, check mic permission, and try again.");
    } finally { cleanup(); }
  };

  return <div className="right-hand-input-latency">
    <button type="button" disabled={disabled || busy} onClick={() => void measure()}>{busy ? "Measuring speaker-to-mic path…" : value === undefined ? "Calibrate capture path" : `Capture-path correction · ${value} ms`}</button>
    {value !== undefined ? <button type="button" disabled={disabled || busy} onClick={() => { onChange(undefined); setMessage("Capture-path correction cleared."); }}>Clear correction</button> : null}
    <small>Use speakers at a comfortable low volume; headphones will not loop the test tone into the mic. Save only if the same setup will be used to record practice.</small>
    <small role="status">{message}</small>
  </div>;
}
