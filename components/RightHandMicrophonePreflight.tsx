"use client";

import { useState } from "react";
import { useRightHandCapture } from "../lib/rightHandCapture";
import { inspectRightHandMicrophoneSamples, type RightHandMicrophonePreflight as PreflightResult } from "../lib/rightHandMicrophonePreflight";

type Props = { disabled?: boolean; onBeforeRecord?: () => void | Promise<void>; onStatusChange?: (status: "idle" | "requesting") => void };

export default function RightHandMicrophonePreflight({ disabled = false, onBeforeRecord, onStatusChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PreflightResult | null>(null);
  const [message, setMessage] = useState("A short ambient check is advisory only and is never scored.");
  const capture = useRightHandCapture("microphone-preflight");
  const deviceChecks = [
    { label: "Secure page for microphone access", available: typeof window !== "undefined" && window.isSecureContext },
    { label: "Browser microphone input API", available: typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) },
    { label: "Browser audio recording API", available: typeof MediaRecorder !== "undefined" },
    { label: "Web Audio analysis API", available: typeof AudioContext !== "undefined" },
  ];

  const check = async () => {
    if (disabled || busy || !navigator.mediaDevices?.getUserMedia) { if (!navigator.mediaDevices?.getUserMedia) setMessage("Microphone preflight is not supported in this browser."); return; }
    const token = capture.begin(); if (token === null) return;
    let samples: number[] = [];
    setBusy(true); onStatusChange?.("requesting"); setResult(null); setMessage("Stay quiet while Chord Hero checks the microphone. This sample is discarded and never scored.");
    try {
      await onBeforeRecord?.(); if (!capture.valid(token)) return;
      const stream = await capture.microphone(token); if (!stream) return;
      const context = new AudioContext(); capture.context.current = context;
      const source = context.createMediaStreamSource(stream); const analyser = context.createAnalyser(); analyser.fftSize = 2048; source.connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      await new Promise<void>((resolve) => {
        const sample = () => {
          if (!capture.valid(token)) { resolve(); return; }
          analyser.getFloatTimeDomainData(data); samples.push(...data);
          if (samples.length >= analyser.fftSize * 24) resolve(); else capture.later(token, sample, 50);
        };
        sample();
      });
      if (!capture.valid(token)) return;
      const next = inspectRightHandMicrophoneSamples(samples); setResult(next); setMessage(next.guidance);
    } catch { if (capture.valid(token)) setMessage("Microphone preflight could not complete. Check permission and try again."); }
    finally { capture.cleanup(); samples = []; setBusy(false); onStatusChange?.("idle"); }
  };
  return <div className="microphone-preflight"><details className="device-compatibility"><summary>Check browser compatibility before recording</summary><ul>{deviceChecks.map((item) => <li key={item.label}><span aria-hidden="true">{item.available ? "✓" : "!"}</span><span>{item.label}</span><strong>{item.available ? "Available" : "Not available"}</strong></li>)}</ul><p>These checks report browser API support, not permission or scoring accuracy. Microphone permission is requested only when you choose the readiness check or record a take.</p></details><button type="button" onClick={() => void check()} disabled={disabled || busy}>{busy ? "Checking microphone…" : "Check microphone readiness"}</button><small>{message} One short sample checks RMS, peak, clipping and ambient noise; it is discarded immediately.</small>{result ? <small role="status">{result.readiness.replace("-", " ")} · RMS {Math.round(result.rms * 1000) / 1000} · ambient noise RMS {Math.round(result.noiseRms * 1000) / 1000} · peak {Math.round(result.peak * 100)}% · clipping {Math.round(result.clippingRatio * 100)}%</small> : null}</div>;
}
