"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { encodeTrainerQr } from "../lib/trainerQr";

type Props = { code: string; omittedCount: number; onImportCode: (code: string) => boolean };
type Detection = { rawValue: string };
type Detector = { detect(source: HTMLVideoElement): Promise<Detection[]> };

export default function TrainerChallengeSharePanel({ code, omittedCount, onImportCode }: Props) {
  const [scanCode, setScanCode] = useState("");
  const [scanStatus, setScanStatus] = useState("Scan the challenge QR or paste its CH3 payload.");
  const [scanning, setScanning] = useState(false);
  const [copied, setCopied] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const matrix = useMemo(() => {
    if (!code) return null;
    try { return encodeTrainerQr(code); } catch { return null; }
  }, [code]);

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let detector: Detector | null = null;
    const open = async () => {
      const BarcodeDetectorClass = (window as Window & { BarcodeDetector?: new (options?: { formats: string[] }) => Detector }).BarcodeDetector;
      if (!BarcodeDetectorClass) { setScanStatus("QR camera scanning is not supported by this browser. Paste the code below or use Import challenge from JSON."); setScanning(false); return; }
      if (!navigator.mediaDevices?.getUserMedia) { setScanStatus("Camera access is unavailable. Paste the code below or use Import challenge from JSON."); setScanning(false); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
        if (cancelled) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
        detector = new BarcodeDetectorClass({ formats: ["qr_code"] });
        const detect = async () => {
          if (cancelled || !videoRef.current || !detector) return;
          try {
            const values = await detector.detect(videoRef.current);
            const found = values.find((value) => value.rawValue.startsWith("CH3:"));
            if (found) { const accepted = onImportCode(found.rawValue); setScanStatus(accepted ? "Challenge QR imported." : "QR found, but it is not a supported Trainer challenge."); setScanning(false); return; }
          } catch { /* A frame may be unreadable while the camera is settling. */ }
          timerRef.current = window.setTimeout(() => void detect(), 280);
        };
        void detect();
        setScanStatus("Camera on. Hold the QR code steady in the frame.");
      } catch {
        setScanStatus("Camera permission was declined or could not be opened.");
        setScanning(false);
      }
    };
    void open();
    return () => {
      cancelled = true;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [onImportCode, scanning]);

  const copyCode = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { setScanStatus("Clipboard unavailable. Select and copy the text payload manually."); }
  };

  return <div className="trainer-challenge-share-panel">
    {matrix ? <svg className="trainer-real-qr" viewBox={`0 0 ${matrix.length + 8} ${matrix.length + 8}`} role="img" aria-label="Scannable QR code for the local Trainer challenge" shapeRendering="crispEdges">
      <rect width={matrix.length + 8} height={matrix.length + 8} fill="white" />
      <path fill="black" d={matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join("")} />
    </svg> : <p role="status">This challenge is too large for the scannable code. Use the JSON export or shorten its label.</p>}
    <div><button className="btn" type="button" onClick={() => void copyCode()} disabled={!code}>{copied ? "Copied" : "Copy share code"}</button><p>QR includes the label, up to 8 chord cues, pace, tuning label, capo, and strumming cue. It excludes recordings and coach notes.</p>{omittedCount > 0 && <small>{omittedCount} extra chord cues were left out to keep the QR reliable; the JSON export retains the full route.</small>}</div>
    <div className="trainer-qr-scanner">
      <div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => setScanning((value) => !value)}>{scanning ? "Stop camera" : "Scan QR with camera"}</button><button className="btn ghost" type="button" onClick={() => { setScanCode(""); setScanStatus("Scan the challenge QR or paste its CH3 payload."); }}>Clear</button></div>
      {scanning && <video ref={videoRef} autoPlay muted playsInline aria-label="Camera view for scanning a Trainer challenge QR" />}
      <label>Or paste a challenge code<textarea value={scanCode} onChange={(event) => setScanCode(event.target.value)} maxLength={260} placeholder="CH3:{…}" /></label>
      <button className="btn primary" type="button" disabled={!scanCode.trim()} onClick={() => setScanStatus(onImportCode(scanCode.trim()) ? "Challenge imported." : "This is not a valid supported Trainer challenge code.")}>Import pasted code</button>
      <small role="status" aria-live="polite">{scanStatus}</small>
      <small>Camera access is requested only after Scan is pressed. The scanned payload is processed locally and the stream closes after success or when stopped.</small>
    </div>
  </div>;
}
