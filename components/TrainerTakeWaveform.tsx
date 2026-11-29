"use client";

import { useEffect, useRef, useState } from "react";
import { compareTrainerOnsetsToBeatGrid, summarizeTrainerWaveform, type TrainerWaveformSummary } from "../lib/trainerTakeWaveform";
import styles from "./TrainerTakeWaveform.module.css";

type Take = { id: string; kind: "audio" | "video"; url: string; blob: Blob; durationSeconds: number };

function boundedPercent(value: number) {
  return Math.max(0, Math.min(1000, Math.round(value)));
}

export default function TrainerTakeWaveform({ take, bpm }: { take: Take; bpm: number }) {
  const [summary, setSummary] = useState<TrainerWaveformSummary | null>(null);
  const [status, setStatus] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [phaseMs, setPhaseMs] = useState(0);
  const [loopStart, setLoopStart] = useState(0);
  const [loopEnd, setLoopEnd] = useState(1000);
  const [playhead, setPlayhead] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const loopActiveRef = useRef(false);
  const loopRangeRef = useRef({ start: 0, end: 1 });
  const runRef = useRef(0);
  const contextRef = useRef<AudioContext | null>(null);
  const duration = summary?.durationSeconds ?? take.durationSeconds;
  const beatMs = 60_000 / Math.max(40, Math.min(180, bpm));
  const beatGrid = summary ? compareTrainerOnsetsToBeatGrid(summary.onsetSeconds, bpm, phaseMs / 1000) : null;

  useEffect(() => {
    runRef.current += 1;
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => {});
    contextRef.current = null;
    setSummary(null);
    setStatus("");
    setAnalyzing(false);
    setPhaseMs(0);
    setLoopStart(0);
    setLoopEnd(1000);
  }, [take.id]);

  useEffect(() => () => {
    runRef.current += 1;
    loopActiveRef.current = false;
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => {});
  }, []);

  const analyze = async () => {
    if (analyzing) return;
    if (take.blob.size > 8_000_000) { setStatus("This take is larger than the local analysis limit."); return; }
    if (!Number.isFinite(take.durationSeconds) || take.durationSeconds <= 0 || take.durationSeconds > 120) { setStatus("Waveform analysis is limited to locally recorded takes up to two minutes long."); return; }
    const run = ++runRef.current;
    setAnalyzing(true);
    setStatus("Decoding this take locally…");
    try {
      if (typeof AudioContext === "undefined") throw new Error("Audio analysis is unavailable in this browser.");
      const context = new AudioContext();
      contextRef.current = context;
      const buffer = await context.decodeAudioData(await take.blob.arrayBuffer());
      if (run !== runRef.current) return;
      const result = summarizeTrainerWaveform(buffer.getChannelData(0), buffer.sampleRate);
      if (!result) throw new Error("No usable audio samples were found.");
      setSummary(result);
      setStatus("Waveform and coarse strum attacks were computed in memory. Audio was not saved or uploaded.");
    } catch (error) {
      if (run === runRef.current) setStatus(error instanceof Error ? error.message : "This media format could not be decoded for waveform analysis.");
    } finally {
      if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => {});
      contextRef.current = null;
      if (run === runRef.current) setAnalyzing(false);
    }
  };

  const playLoop = async () => {
    const media = audioRef.current ?? videoRef.current;
    if (!media || !duration) return;
    const start = duration * loopStart / 1000;
    const end = duration * loopEnd / 1000;
    if (end <= start) { setStatus("Choose a longer loop segment."); return; }
    loopRangeRef.current = { start, end };
    loopActiveRef.current = true;
    media.currentTime = start;
    try { await media.play(); setStatus("Playing the selected loop segment."); }
    catch { loopActiveRef.current = false; setStatus("Playback was blocked; use the media controls to start it."); }
  };

  const stopLoop = () => {
    loopActiveRef.current = false;
    (audioRef.current ?? videoRef.current)?.pause();
    setStatus("Loop stopped.");
  };

  const handleTimeUpdate = () => {
    const media = audioRef.current ?? videoRef.current;
    if (!media) return;
    setPlayhead(media.currentTime);
    if (loopActiveRef.current && media.currentTime >= loopRangeRef.current.end) {
      media.currentTime = loopRangeRef.current.start;
      void media.play().catch(() => { loopActiveRef.current = false; });
    }
  };

  const seek = (value: number) => {
    const media = audioRef.current ?? videoRef.current;
    if (!media || !duration) return;
    media.currentTime = duration * value / 1000;
    setPlayhead(media.currentTime);
  };

  const onsets = summary?.onsetSeconds ?? [];
  const beatCount = summary ? Math.min(240, Math.ceil(summary.durationSeconds / (beatMs / 1000))) : 0;
  const phaseSeconds = phaseMs / 1000;
  const startPct = duration ? loopStart / 10 : 0;
  const endPct = duration ? loopEnd / 10 : 100;
  const playheadPct = duration ? playhead / duration * 1000 : 0;

  return <section className={styles.root} aria-label="Local take waveform and loop review">
    <strong>Take waveform &amp; loop</strong>
    <p>Analyze only when requested. A tempo grid gives a rough visual reference; it does not judge chord quality. Decoded samples stay in memory.</p>
    {take.kind === "audio"
      ? <audio ref={audioRef} controls preload="metadata" src={take.url} onTimeUpdate={handleTimeUpdate} />
      : <video ref={videoRef} className={styles.video} controls playsInline preload="metadata" src={take.url} onTimeUpdate={handleTimeUpdate} />}
    <div className={styles.controls}>
      <button className="btn" type="button" onClick={() => void analyze()} disabled={analyzing}>{analyzing ? "Analyzing locally…" : summary ? "Re-analyze take" : "Analyze waveform"}</button>
      <button className="btn" type="button" onClick={() => void playLoop()} disabled={!duration}>Play selected loop</button>
      <button className="btn ghost" type="button" onClick={stopLoop}>Stop</button>
      {summary && <label>Tempo grid<input type="number" min={40} max={180} step={1} value={bpm} readOnly /> BPM</label>}
    </div>
    {summary && <>
      <div className={styles.wave} role="img" aria-label={"Decoded audio waveform with " + onsets.length + " coarse strum attacks"}>
        {summary.bars.map((height, index) => <i className={styles.bar} key={index} style={{ height: Math.max(2, height) + "%" }} />)}
        {Array.from({ length: beatCount }, (_, index) => {
          const at = phaseSeconds + index * beatMs / 1000;
          return at < duration ? <span className={styles.beat} key={"b" + index} style={{ left: (at / duration * 100) + "%" }} /> : null;
        })}
        {onsets.map((at, index) => <span className={styles.onset} key={"o" + index} style={{ left: (at / duration * 100) + "%" }} />)}
      </div>
      <div className={styles.sliders}>
        <label>Loop start · {startPct.toFixed(1)}%<input type="range" min={0} max={Math.max(0, loopEnd - 20)} value={loopStart} onChange={(event) => setLoopStart(boundedPercent(Number(event.target.value)))} /></label>
        <label>Loop end · {endPct.toFixed(1)}%<input type="range" min={Math.min(1000, loopStart + 20)} max={1000} value={loopEnd} onChange={(event) => setLoopEnd(boundedPercent(Number(event.target.value)))} /></label>
      </div>
      <label>Seek<input type="range" min={0} max={1000} value={boundedPercent(playheadPct)} onChange={(event) => seek(Number(event.target.value))} /></label>
      <label>Beat-grid phase · {phaseMs} ms<input type="range" min={0} max={Math.round(beatMs)} step={5} value={Math.min(Math.round(beatMs), phaseMs)} onChange={(event) => setPhaseMs(Number(event.target.value))} /></label>
      {beatGrid && <small>Coarse attacks: {onsets.length} · {beatGrid.matchedAttacks} within 220 ms of the {bpm} BPM grid · average absolute offset {beatGrid.meanAbsoluteOffsetMs === null ? "not enough matches" : beatGrid.meanAbsoluteOffsetMs + " ms"}. Adjust the phase if the take started after the reference beat.</small>}
    </>}
    <small className={styles.note} role="status" aria-live="polite">{status}</small>
  </section>;
}
