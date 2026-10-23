"use client";

import { useEffect, useRef, useState } from "react";

export default function TrainerLatencyEstimate() {
  const [status, setStatus] = useState("Optional browser-reported estimate; no microphone or MIDI permission is requested.");
  const contextRef = useRef<AudioContext | null>(null);
  const check = async () => {
    setStatus("Checking browser-reported audio latency…");
    try {
      if (typeof AudioContext === "undefined") { setStatus("Audio latency APIs are unavailable in this browser."); return; }
      const context = new AudioContext();
      contextRef.current = context;
      const values = [context.baseLatency, context.outputLatency]
        .filter((value) => typeof value === "number" && Number.isFinite(value) && value >= 0)
        .map((value) => `${Math.round(value * 1000)} ms`);
      setStatus(values.length ? `Browser-reported base/output latency estimate: ${values.join(" / ")}. This is not end-to-end calibration.` : "Browser-reported audio latency is unavailable. No value was inferred.");
      await context.close();
      contextRef.current = null;
    } catch {
      await contextRef.current?.close().catch(() => {});
      contextRef.current = null;
      setStatus("Browser-reported audio latency is unavailable in this context.");
    }
  };
  useEffect(() => () => { void contextRef.current?.close().catch(() => {}); }, []);
  return <aside className="trainer-growth-box" aria-label="Optional pre-round latency estimate"><strong>Optional rhythm latency estimate</strong><p>{status}</p><button className="btn" type="button" onClick={() => void check()}>Check browser-reported latency</button><small>Output/browser estimate only; not microphone-to-speaker or end-to-end calibration.</small></aside>;
}
