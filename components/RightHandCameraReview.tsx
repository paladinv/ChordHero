"use client";

import { useEffect, useRef, useState } from "react";
import type { RightHandTechnique } from "../lib/rightHandExercises";
import type { RecordingAnalysis } from "../lib/songRecordingAnalysis";
import { measureRightHandFrameMotion, summarizeRightHandMotion, type RightHandMotionPoint } from "../lib/rightHandMotionAnalysis";
import LicensedDemo from "./LicensedDemo";

const MAX_TAKE_MS = 12_000;
const MAX_TAKE_BYTES = 24 * 1024 * 1024;
const MOTION_WIDTH = 80;
const MOTION_HEIGHT = 60;

type Props = { technique: RightHandTechnique; bpm: number; subdivisionsPerBeat: number; pattern: string[]; exerciseId: string; progression: string[]; onBeforeCapture?: () => void | Promise<void> };

export default function RightHandCameraReview({ technique, bpm, subdivisionsPerBeat, pattern, exerciseId, progression, onBeforeCapture }: Props) {
  const previewRef = useRef<HTMLVideoElement>(null);
  const motionCanvasRef = useRef<HTMLCanvasElement>(null);
  const takeRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const analysisGenerationRef = useRef(0);
  const countInTimersRef = useRef<number[]>([]);
  const overflowRef = useRef(false);
  const mountedRef = useRef(true);
  const urlRef = useRef("");
  const motionPointsRef = useRef<RightHandMotionPoint[]>([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [takeURL, setTakeURL] = useState("");
  const [playbackRate, setPlaybackRate] = useState(1);
  const [captureAudio, setCaptureAudio] = useState(false);
  const [motionTraceEnabled, setMotionTraceEnabled] = useState(false);
  const [motionPoints, setMotionPoints] = useState<RightHandMotionPoint[]>([]);
  const [analysis, setAnalysis] = useState<RecordingAnalysis | null>(null);
  const [message, setMessage] = useState("Camera is off. Preview and short takes stay on this device only.");
  const countInMs = 4 * 60_000 / bpm;

  useEffect(() => {
    if (!cameraOn || !previewRef.current || !streamRef.current) return;
    previewRef.current.srcObject = streamRef.current;
    void previewRef.current.play().catch(() => undefined);
  }, [cameraOn]);

  useEffect(() => {
    if (!cameraOn || !motionTraceEnabled || !previewRef.current || !motionCanvasRef.current) return;
    const video = previewRef.current;
    const canvas = motionCanvasRef.current;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    canvas.width = MOTION_WIDTH; canvas.height = MOTION_HEIGHT;
    let previous: Uint8ClampedArray | null = null;
    let frame = 0;
    let lastSampleAt = 0;
    let lastPaintAt = 0;
    let live = true;
    const sample = (now: number) => {
      if (!live) return;
      if (now - lastSampleAt >= 200 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        lastSampleAt = now;
        try {
          context.drawImage(video, 0, 0, MOTION_WIDTH, MOTION_HEIGHT);
          const current = context.getImageData(0, 0, MOTION_WIDTH, MOTION_HEIGHT).data;
          if (previous) {
            const point = measureRightHandFrameMotion(previous, current, MOTION_WIDTH, MOTION_HEIGHT, Math.round(video.currentTime * 1000));
            if (point) {
              const next = [...motionPointsRef.current, point].slice(-120);
              motionPointsRef.current = next;
              if (now - lastPaintAt >= 600) { lastPaintAt = now; setMotionPoints(next); }
            }
          }
          previous = new Uint8ClampedArray(current);
        } catch { /* Camera pixels can be unavailable on some browsers; tracing is optional. */ }
      }
      frame = requestAnimationFrame(sample);
    };
    frame = requestAnimationFrame(sample);
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [cameraOn, motionTraceEnabled]);

  const releaseCamera = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    countInTimersRef.current.forEach((timer) => window.clearTimeout(timer)); countInTimersRef.current = [];
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    if (previewRef.current) previewRef.current.srcObject = null;
    setCameraOn(false); setRecording(false); setMessage("Camera is off. The local take, if any, remains only in memory.");
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      countInTimersRef.current.forEach((timer) => window.clearTimeout(timer)); countInTimersRef.current = [];
      const recorder = recorderRef.current;
      if (recorder?.state === "recording") { recorder.onstop = null; recorder.stop(); }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setMessage("Camera capture is not supported in this browser."); return; }
    try {
      await onBeforeCapture?.();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: captureAudio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (!mountedRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream; setCameraOn(true); setMessage(captureAudio ? "Frame your picking hand. Audio and video will share a visual count-in and remain local." : "Frame your picking hand and strings. This preview is video-only.");
    } catch (error) {
      setMessage(error instanceof Error && error.name === "NotAllowedError" ? "Camera or microphone permission was declined. Nothing was recorded." : "Could not start the camera or microphone. Check permission and device availability.");
    }
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") { setMessage("Start camera preview first. Local video recording is not supported by this browser."); return; }
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    countInTimersRef.current.forEach((timer) => window.clearTimeout(timer)); countInTimersRef.current = [];
    urlRef.current = ""; setTakeURL(""); setAnalysis(null); chunksRef.current = []; overflowRef.current = false;
    motionPointsRef.current = []; setMotionPoints([]);
    const analysisToken = ++analysisGenerationRef.current;
    try {
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/mp4"].find((type) => MediaRecorder.isTypeSupported?.(type));
      let recorder: MediaRecorder;
      try { recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 1_000_000 } : { videoBitsPerSecond: 1_000_000 }); }
      catch { recorder = new MediaRecorder(stream); }
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (!event.data.size) return; if (chunksRef.current.reduce((sum, item) => sum + item.size, 0) + event.data.size <= MAX_TAKE_BYTES) chunksRef.current.push(event.data); else overflowRef.current = true; };
      recorder.onerror = () => setMessage("Video capture stopped unexpectedly. Try a shorter take or lower camera resolution.");
      recorder.onstop = async () => {
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = null;
        countInTimersRef.current.forEach((timer) => window.clearTimeout(timer)); countInTimersRef.current = [];
        const type = recorder.mimeType || chunksRef.current[0]?.type || "video/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = []; recorderRef.current = null;
        streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
        if (previewRef.current) previewRef.current.srcObject = null;
        setCameraOn(false); setRecording(false);
        if (overflowRef.current || !blob.size || blob.size > MAX_TAKE_BYTES) { setMessage("This take was empty or exceeded the local 24 MB limit. Nothing was saved."); return; }
        const url = URL.createObjectURL(blob); urlRef.current = url; setTakeURL(url);
        if (captureAudio) {
          setMessage("Analyzing synchronized audio locally…");
          try {
            const { analyzePracticeRecording } = await import("../lib/songRecordingAnalysis");
            const measured = await analyzePracticeRecording(blob, { referenceBpm: bpm, subdivisionsPerBeat, expectedSteps: pattern.length, expectedFirstOnsetMs: countInMs, expectedPattern: pattern, expectedChordProgression: progression, pitchScoringMode: "timing", meter: "4/4", maxDurationMs: 30_000 });
            if (!mountedRef.current || analysisGenerationRef.current !== analysisToken) return;
            setAnalysis(measured); setMessage("Synchronized take ready. Select a timing row to jump to its matching video moment; timing feedback is a local practice estimate.");
          } catch {
            if (mountedRef.current && analysisGenerationRef.current === analysisToken) setMessage("Video is ready, but this browser could not decode its audio for timing. The take remains available for visual review.");
          }
        } else setMessage("Video-only take ready. Enable synchronized audio on a future take to get beat-linked frame review.");
      };
      recorder.start(500); setRecording(true); setMessage(captureAudio ? "Visual count-in · 4 beats. Play when the count reaches zero; synchronized audio/video stays local." : "Visual count-in · 4 beats. Play when the count reaches zero; this take records video only.");
      countInTimersRef.current = Array.from({ length: 4 }, (_, beat) => window.setTimeout(() => { if (mountedRef.current && recorder.state === "recording") setMessage(`Count in ${beat + 1}/4${beat === 3 ? " · play after this beat" : ""}`); }, beat * 60_000 / bpm));
      countInTimersRef.current.push(window.setTimeout(() => { if (mountedRef.current && recorder.state === "recording") setMessage("Play now · the 4-beat count-in is included in the synchronized timeline."); }, countInMs));
      timerRef.current = window.setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, countInMs + MAX_TAKE_MS);
    } catch { setMessage("Could not record video on this device. Try another supported browser or use the visual demo."); }
  };

  const clearTake = () => {
    analysisGenerationRef.current++;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = ""; setTakeURL(""); setAnalysis(null); setMessage("Local take removed.");
  };

  const changeRate = (rate: number) => {
    setPlaybackRate(rate);
    if (takeRef.current) takeRef.current.playbackRate = rate;
  };

  const seekToTiming = (timeMs: number) => {
    if (!takeRef.current || !Number.isFinite(timeMs)) return;
    takeRef.current.currentTime = Math.max(0, Math.min(takeRef.current.duration || 0, timeMs / 1000));
    void takeRef.current.play().catch(() => undefined);
  };

  const motionSummary = summarizeRightHandMotion(motionPoints);
  const motionPolyline = motionPoints.map((point) => `${Math.round(point.x * 100)},${Math.round(point.y * 100)}`).join(" ");

  return <section className="right-hand-camera-review" aria-label="Private hand-camera review" data-exercise-id={exerciseId}>
    <p>Optional local camera check. Video-only is the default. If you opt in to microphone capture, a shared visual count-in aligns the take&apos;s timing chart with the exact video frames. Neither is uploaded; both are discarded when this tool closes.</p>
    <label className="check-card"><input type="checkbox" checked={captureAudio} disabled={cameraOn || recording} onChange={(event) => setCaptureAudio(event.target.checked)} /> Include microphone for synchronized timing review<small>Requires separate mic permission when you start the preview. Headphones help prevent the backing click from entering the mic.</small></label>
    <label className="check-card"><input type="checkbox" checked={motionTraceEnabled} disabled={cameraOn || recording} onChange={(event) => { setMotionTraceEnabled(event.target.checked); motionPointsRef.current = []; setMotionPoints([]); }} /> Experimental local movement trace<small>When enabled, samples a tiny, low-resolution preview and plots changed-pixel centroids. This is not hand-pose recognition and cannot assess wrist, grip, pick angle, or technique quality.</small></label>
    <div className="right-hand-camera-actions"><button type="button" onClick={() => cameraOn ? releaseCamera() : void startCamera()}>{cameraOn ? "Turn camera off" : "Start camera preview"}</button><button type="button" onClick={recording ? () => recorderRef.current?.stop() : startRecording} disabled={!cameraOn && !recording}>{recording ? "Stop & review" : "Record hand movement"}</button></div>
    <p role="status" aria-live="polite">{message}</p>
    <div className="right-hand-camera-compare">
      <section><h4>Your take</h4>{cameraOn ? <video ref={previewRef} autoPlay muted playsInline aria-label="Live camera preview of your picking hand" /> : takeURL ? <><video ref={takeRef} key={takeURL} src={takeURL} controls playsInline preload="metadata" aria-label="Scrubbable local synchronized audio and video of your picking hand" onLoadedMetadata={(event) => { event.currentTarget.playbackRate = playbackRate; }} /><label>Playback speed<select value={playbackRate} onChange={(event) => changeRate(Number(event.target.value))}><option value={0.5}>50%</option><option value={0.75}>75%</option><option value={1}>100%</option></select></label>{analysis ? <div className="synced-video-timing"><strong>Beat-linked timing · {analysis.timingScore}% · {analysis.scoreReliability ?? "limited"} signal</strong><p>Recorded after a {bpm} BPM four-beat visual count-in. The timing chart and frames use the same local AV file; a frame jump is a review aid, not a motion diagnosis.</p><div className="timing-table-wrap"><table><caption>Choose a beat to inspect the matching hand frame</caption><thead><tr><th>Step</th><th>Timing</th><th>Offset</th><th>Frame</th></tr></thead><tbody>{analysis.beatTimings.slice(0, pattern.length).map((beat) => <tr key={beat.step}><td>{beat.step + 1} · {pattern[beat.step % pattern.length]}</td><td>{beat.status}</td><td>{beat.offsetMs === null ? "—" : `${beat.offsetMs} ms`}</td><td><button type="button" onClick={() => seekToTiming(beat.observedMs ?? beat.expectedMs)}>View</button></td></tr>)}</tbody></table></div></div> : null}<button type="button" onClick={clearTake}>Discard local take</button></> : <div className="right-hand-camera-placeholder">Camera preview and local playback appear here.</div>}</section>
      <section><h4>Technique reference</h4><details><summary>Open a licensed {technique} demo</summary><LicensedDemo technique={technique} /></details><small>Choose only references you are authorized to stream. The demo source remains separate from your local take.</small></section>
    </div>
    {motionTraceEnabled ? <section className="right-hand-motion-trace" aria-label="Experimental local pixel movement trace"><h4>Movement trace · experimental</h4>{motionPolyline ? <svg viewBox="0 0 100 100" role="img" aria-label="Local frame-difference movement centroid trace"><polyline points={motionPolyline} /></svg> : <p>Start the preview and move the guitar hand through a relaxed stroke to collect a trace.</p>}<p>{motionSummary.sampledFrames} sampled points · {motionSummary.horizontalRange}% horizontal span · {motionSummary.verticalRange}% vertical span · {motionSummary.directionChanges} horizontal direction changes.</p><small>These are image-change measurements only. Camera movement, lighting, background objects, and occlusion can affect the trace; it is not a technique score.</small><canvas ref={motionCanvasRef} hidden /></section> : null}
  </section>;
}
