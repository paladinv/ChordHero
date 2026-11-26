"use client";

import { useEffect, useState } from "react";
import { useRightHandCapture } from "../lib/rightHandCapture";
import { inspectRightHandMicrophoneSamples, type RightHandMicrophonePreflight as PreflightResult } from "../lib/rightHandMicrophonePreflight";
import { readRightHandMicrophoneDevice, rightHandMicrophoneConstraints, writeRightHandMicrophoneDevice } from "../lib/rightHandMicrophonePreferences";

type Props = { disabled?: boolean; profileId?: string; onBeforeRecord?: () => void | Promise<void>; onStatusChange?: (status: "idle" | "requesting") => void };

export default function RightHandMicrophonePreflight({ disabled = false, profileId = "default", onBeforeRecord, onStatusChange }: Props) {
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<PreflightResult | null>(null);
  const [message, setMessage] = useState("A short ambient check is advisory only and is never scored.");
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [inputs, setInputs] = useState<Array<{ deviceId: string; label: string }>>([]);
  const capture = useRightHandCapture("microphone-preflight", profileId);
  const deviceChecks = [
    { label: "Secure page for microphone access", available: typeof window !== "undefined" && window.isSecureContext },
    { label: "Browser microphone input API", available: typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) },
    { label: "Browser audio recording API", available: typeof MediaRecorder !== "undefined" },
    { label: "Web Audio analysis API", available: typeof AudioContext !== "undefined" },
  ];

  useEffect(() => {
    try { setSelectedDeviceId(readRightHandMicrophoneDevice(localStorage, profileId)); }
    catch { setSelectedDeviceId(""); }
  }, [profileId]);

  const findInputs = async () => {
    if (disabled || busy || scanning || !navigator.mediaDevices?.getUserMedia) return;
    let stream: MediaStream | null = null;
    setScanning(true); setMessage("Requesting microphone access so the browser can reveal input names…");
    try {
      await onBeforeRecord?.();
      stream = await navigator.mediaDevices.getUserMedia({ audio: rightHandMicrophoneConstraints() });
      stream.getTracks().forEach((track) => track.stop()); stream = null;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const available = devices.filter((item) => item.kind === "audioinput").map((item, index) => ({ deviceId: item.deviceId, label: item.label.trim() || `Microphone ${index + 1}` }));
      setInputs(available);
      setMessage(available.length ? `${available.length} microphone input${available.length === 1 ? "" : "s"} found. The selection is saved only on this device.` : "No microphone inputs were found.");
    } catch (error) {
      setMessage(error instanceof Error && error.name === "NotAllowedError" ? "Microphone permission was declined. Practice remains available." : "Could not list microphones. Check browser permission and try again.");
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      setScanning(false);
    }
  };

  const selectInput = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    const saved = writeRightHandMicrophoneDevice(localStorage, profileId, deviceId);
    setMessage(saved ? deviceId ? "Microphone saved for this guitar setup." : "Using the browser’s default microphone for this setup." : "Could not save the input choice; the browser default remains available.");
    setResult(null);
  };

  const check = async () => {
    if (disabled || busy || scanning || !navigator.mediaDevices?.getUserMedia) { if (!navigator.mediaDevices?.getUserMedia) setMessage("Microphone preflight is not supported in this browser."); return; }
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
    } catch (error) { if (capture.valid(token)) setMessage(error instanceof Error && ["NotFoundError", "OverconstrainedError"].includes(error.name) ? "The saved microphone is no longer available. Choose the browser default or refresh the input list." : "Microphone preflight could not complete. Check permission and try again."); }
    finally { capture.cleanup(); samples = []; setBusy(false); onStatusChange?.("idle"); }
  };
  return <div className="microphone-preflight"><details className="device-compatibility"><summary>Microphone input & browser check</summary><div className="microphone-input-controls"><label>Input for this guitar setup<select value={selectedDeviceId} disabled={disabled || busy || scanning} onChange={(event) => selectInput(event.target.value)}><option value="">System default</option>{selectedDeviceId && !inputs.some((item) => item.deviceId === selectedDeviceId) ? <option value={selectedDeviceId}>Saved input · refresh to check availability</option> : null}{inputs.map((item) => <option key={item.deviceId || item.label} value={item.deviceId}>{item.label}</option>)}</select></label><button type="button" onClick={() => void findInputs()} disabled={disabled || busy || scanning}>{scanning ? "Finding inputs…" : "Find microphones"}</button></div><ul>{deviceChecks.map((item) => <li key={item.label}><span aria-hidden="true">{item.available ? "✓" : "!"}</span><span>{item.label}</span><strong>{item.available ? "Available" : "Not available"}</strong></li>)}</ul><p>Input names appear only after microphone permission. The device ID is stored per guitar setup on this device; names and audio samples are not stored. Choose “System default” to clear a saved input.</p></details><button type="button" onClick={() => void check()} disabled={disabled || busy || scanning}>{busy ? "Checking microphone…" : "Check microphone readiness"}</button><small>{message} One short sample checks RMS, peak, clipping and ambient noise; it is discarded immediately.</small>{result ? <small role="status">{result.readiness.replace("-", " ")} · RMS {Math.round(result.rms * 1000) / 1000} · ambient noise RMS {Math.round(result.noiseRms * 1000) / 1000} · peak {Math.round(result.peak * 100)}% · clipping {Math.round(result.clippingRatio * 100)}%</small> : null}</div>;
}
