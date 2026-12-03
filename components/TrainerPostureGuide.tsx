"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./TrainerPostureGuide.module.css";

const CHECKS = ["Wrist stays close to neutral instead of sharply bent.", "Thumb stays relaxed; avoid squeezing the neck.", "Shoulders remain low and the instrument is supported comfortably.", "Fingers lift only as far as needed between changes."];

export default function TrainerPostureGuide() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [checks, setChecks] = useState<boolean[]>([false, false, false, false]);
  const [message, setMessage] = useState("Camera is off. Open it only if a live mirror helps your setup check.");
  const operationRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (active && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [active]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  const stop = () => {
    operationRef.current += 1;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setStarting(false);
    setMessage("Camera stopped. No image was saved or analyzed.");
  };

  const start = async () => {
    if (starting || active) return;
    const operation = ++operationRef.current;
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access is unavailable in this browser.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } });
      if (!mountedRef.current || operation !== operationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      setActive(true);
      setMessage("Live camera mirror only: align your forearm with the guide and check each cue yourself.");
    } catch (error) {
      if (mountedRef.current && operation === operationRef.current) setMessage(error instanceof Error ? error.message : "Camera permission was not available.");
    } finally {
      if (mountedRef.current && operation === operationRef.current) setStarting(false);
    }
  };

  return <section className={styles.root} aria-label="Optional camera posture mirror">
    <strong>Posture mirror · camera stays local</strong>
    <p>This is a visual self-check, not automated pose or medical analysis. The camera stream is not recorded, uploaded, or stored.</p>
    {active && <div className={styles.videoWrap}><video ref={videoRef} className={styles.video} autoPlay muted playsInline aria-label="Live mirrored posture view" /><span className={styles.guide} aria-hidden="true" /></div>}
    <div className={styles.items}>{CHECKS.map((item, index) => <label key={item}><input type="checkbox" checked={checks[index]} onChange={(event) => setChecks((current) => current.map((value, i) => i === index ? event.target.checked : value))} />{item}</label>)}</div>
    <div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => void start()} disabled={active || starting}>{starting ? "Opening camera…" : "Open camera mirror"}</button><button className="btn ghost" type="button" onClick={stop} disabled={!active}>Stop camera</button></div>
    <small role="status">{message}</small>
  </section>;
}
