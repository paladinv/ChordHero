"use client";

import { useRef, useState } from "react";
import { analyzeAudioProgression, MAX_CHART_AUDIO_SECONDS, type ChordAudioEstimate } from "../../lib/chordChartAudioAnalysis";
import { compareTakeToChart, type PlannedTakeChord } from "../../lib/chordChartTakeReview";
import { editAudioSegment, mergeAudioSegmentWithNext, splitAudioSegment } from "../../lib/chordChartAudioEdits";

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

async function probeLocalDuration(file: File) {
  const url = URL.createObjectURL(file);
  const audio = new Audio();
  audio.preload = "metadata";
  try {
    return await new Promise<number>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("duration probe timeout")), 5_000);
      audio.onloadedmetadata = () => { window.clearTimeout(timeout); Number.isFinite(audio.duration) ? resolve(audio.duration) : reject(new Error("duration unavailable")); };
      audio.onerror = () => { window.clearTimeout(timeout); reject(new Error("duration unavailable")); };
      audio.src = url;
      audio.load();
    });
  } finally {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  }
}

export default function ChordChartAudioDraft({ onApply, plannedChords = [] }: { onApply: (suggestions: ChordAudioEstimate[]) => void; plannedChords?: PlannedTakeChord[] }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [segments, setSegments] = useState<ChordAudioEstimate[]>([]);
  const [takeReview, setTakeReview] = useState<ReturnType<typeof compareTakeToChart> | null>(null);
  const [status, setStatus] = useState("Choose a short local audio clip to draft chord suggestions on this device.");
  const [busy, setBusy] = useState(false);

  const analyzeFile = async (file?: File) => {
    setSegments([]);
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) {
      setStatus("This file is over 20 MB. Choose a smaller clip; the audio is never uploaded or saved by this tool.");
      return;
    }
    try {
      const duration = await probeLocalDuration(file);
      if (duration > MAX_CHART_AUDIO_SECONDS) {
        setStatus(`Clip is ${Math.ceil(duration)} seconds. Trim it to ${MAX_CHART_AUDIO_SECONDS} seconds or less and try again.`);
        if (inputRef.current) inputRef.current.value = "";
        return;
      }
    } catch {
      setStatus("Could not verify this file’s duration from local metadata. Choose a browser-supported audio clip with readable duration.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      setStatus("Web Audio decoding is unavailable in this browser.");
      return;
    }
    setBusy(true);
    setStatus("Decoding and analyzing a local audio copy…");
    let context: AudioContext | null = null;
    try {
      context = new AudioContextCtor();
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (decoded.duration > MAX_CHART_AUDIO_SECONDS) {
        setStatus(`Clip is ${Math.ceil(decoded.duration)} seconds. Trim it to ${MAX_CHART_AUDIO_SECONDS} seconds or less and try again.`);
        return;
      }
      const samples = new Float32Array(decoded.length);
      for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
        const data = decoded.getChannelData(channel);
        for (let index = 0; index < data.length; index += 1) samples[index] += data[index] / decoded.numberOfChannels;
      }
      const result = analyzeAudioProgression(samples, decoded.sampleRate);
      setSegments(result);
      setTakeReview(null);
      setStatus(result.length ? `Found ${result.length} tentative chord segment${result.length === 1 ? "" : "s"}. These are spectrum-based estimates, not a transcription; review each one before applying.` : "No stable chord segments were detected. Try a cleaner, shorter clip with less percussion or speech.");
    } catch {
      setStatus("The audio could not be decoded. Try a common browser-supported format such as WAV, MP3, or M4A.");
    } finally {
      if (context && context.state !== "closed") await context.close();
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return <section className="chart-control-group chart-audio-draft" aria-label="Local audio progression draft">
    <span className="label">Audio-assisted chart draft · experimental</span>
    <h2>Suggest chords from a short recording</h2>
    <p className="muted">Uses a bounded local spectrum analysis on a clip up to {MAX_CHART_AUDIO_SECONDS} seconds. No raw audio is stored, exported, or uploaded. Estimates may confuse harmonics or instruments; check them by ear.</p>
    <div className="chart-action-row"><button className="btn" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>{busy ? "Analyzing…" : "Choose local audio"}</button><input ref={inputRef} className="visually-hidden" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg" onChange={(event) => void analyzeFile(event.target.files?.[0])} /></div>
    <p className="chart-evidence" role="status" aria-live="polite">{status}</p>
    {segments.length ? <><ol className="chart-audio-estimates">{segments.map((item, index) => <li key={`audio-segment-${index}`}>
        <label>Chord symbol<input aria-label={`Edit detected chord ${index + 1}`} maxLength={20} value={item.symbol} onChange={(event) => setSegments((current) => editAudioSegment(current, index, { symbol: event.target.value }))} /></label>
        <label>Start (seconds)<input aria-label={`Segment ${index + 1} start time`} type="number" min={0} max={MAX_CHART_AUDIO_SECONDS} step={0.1} value={item.fromSeconds.toFixed(1)} onChange={(event) => setSegments((current) => editAudioSegment(current, index, { fromSeconds: Number(event.target.value) }))} /></label>
        <label>End (seconds)<input aria-label={`Segment ${index + 1} end time`} type="number" min={0} max={MAX_CHART_AUDIO_SECONDS} step={0.1} value={item.toSeconds.toFixed(1)} onChange={(event) => setSegments((current) => editAudioSegment(current, index, { toSeconds: Number(event.target.value) }))} /></label>
        <span>{item.supportedTones} tones supported · estimate {item.score}/100</span><progress max={100} value={item.score} aria-label={`${item.symbol} spectrum estimate score`} />
        <div className="chart-action-row"><button className="btn ghost" type="button" disabled={segments.length >= 80} onClick={() => setSegments((current) => splitAudioSegment(current, index))}>Split at midpoint</button><button className="btn ghost" type="button" disabled={index === segments.length - 1} onClick={() => setSegments((current) => mergeAudioSegmentWithNext(current, index))}>Merge with next</button></div>
      </li>)}</ol>
      <div className="chart-action-row"><button className="btn primary" type="button" onClick={() => onApply(segments)}>Use edited progression draft</button><button className="btn" type="button" disabled={!plannedChords.length} onClick={() => setTakeReview(compareTakeToChart(plannedChords, segments))}>Compare take to chart</button></div>
      <p className="muted">Applying updates only the current working progression. Review and save it explicitly; the source clip is discarded when analysis ends. Take comparison is a heuristic review, not a grading score.</p>
      {takeReview ? <div className="chart-take-review" aria-live="polite"><h3>Take review · approximate alignment</h3><p>{takeReview.matched} matching · {takeReview.different} different · {takeReview.missed} not detected · {takeReview.extra} extra estimates{takeReview.meanAbsoluteDriftSeconds !== null ? " · mean change offset " + takeReview.meanAbsoluteDriftSeconds.toFixed(2) + " s" : ""}.</p><ol>{takeReview.rows.slice(0, 48).map((row, index) => <li key={"take-row-" + index}><strong>{row.kind === "missed" ? "Not detected: " + row.planned : row.kind === "extra" ? "Extra estimate: " + row.detected : row.planned + " → " + row.detected}</strong><span>{row.driftSeconds === undefined ? "No sequence match" : row.timing + " · " + (row.driftSeconds > 0 ? "+" : "") + row.driftSeconds.toFixed(2) + " s"}{row.evidenceScore !== undefined ? " · spectrum estimate " + row.evidenceScore + "/100" : ""}</span></li>)}</ol><p className="muted">Room sound, harmonics, tempo drift, and missed detections can shift this alignment. Check by ear; no clean/missed marks are added automatically.</p></div> : null}
    </> : null}
  </section>;
}
