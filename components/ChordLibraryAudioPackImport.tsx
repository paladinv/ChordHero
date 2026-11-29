"use client";

import { useRef, useState } from "react";
import { analyzeAudioProgression, MAX_CHART_AUDIO_SECONDS, type ChordAudioEstimate } from "../lib/chordChartAudioAnalysis";

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export default function ChordLibraryAudioPackImport({ onSave }: { onSave: (title: string, estimates: ChordAudioEstimate[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [estimates, setEstimates] = useState<ChordAudioEstimate[]>([]);
  const [title, setTitle] = useState("Audio practice pack");
  const [reviewed, setReviewed] = useState(false);
  const [status, setStatus] = useState("Choose a short local recording to draft a progression.");
  const [busy, setBusy] = useState(false);

  const analyze = async (file?: File) => {
    setEstimates([]);
    setReviewed(false);
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) { setStatus("Choose a recording smaller than 20 MB."); return; }
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) { setStatus("Audio decoding is unavailable in this browser."); return; }
    setBusy(true);
    setStatus("Analyzing a temporary local audio copy…");
    let context: AudioContext | null = null;
    try {
      context = new AudioContextCtor();
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (!Number.isFinite(decoded.duration) || decoded.duration > MAX_CHART_AUDIO_SECONDS) {
        setStatus(`Keep the clip at ${MAX_CHART_AUDIO_SECONDS} seconds or less.`);
        return;
      }
      const mono = new Float32Array(decoded.length);
      for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
        const data = decoded.getChannelData(channel);
        for (let index = 0; index < data.length; index += 1) mono[index] += data[index] / decoded.numberOfChannels;
      }
      const result = analyzeAudioProgression(mono, decoded.sampleRate);
      setEstimates(result);
      setStatus(result.length ? `${result.length} tentative chord segments found. Check them by ear before saving.` : "No stable chord segments detected; try a cleaner clip with less percussion or speech.");
    } catch {
      setStatus("The clip could not be decoded. Try WAV, MP3, or M4A audio.");
    } finally {
      if (context && context.state !== "closed") await context.close();
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return <section className="library-audio-pack-import" aria-label="Audio progression pack import">
    <span className="label">Local audio to practice pack</span>
    <p className="muted">Spectrum estimates are experimental and need human review. Audio is analyzed in memory, never uploaded or retained.</p>
    <button className="btn" type="button" disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? "Analyzing…" : "Analyze a short recording"}</button>
    <input ref={inputRef} className="visually-hidden" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg" onChange={(event) => void analyze(event.target.files?.[0])} />
    <p role="status" aria-live="polite">{status}</p>
    {estimates.length ? <>
      <label>Pack name<input maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <ol>{estimates.slice(0, 24).map((item, index) => <li key={`${item.symbol}-${item.fromSeconds}-${index}`}><strong>{item.symbol}</strong> · {item.fromSeconds.toFixed(1)}–{item.toSeconds.toFixed(1)} s · tentative {item.score}/100</li>)}</ol>
      <label><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /> I checked these estimates and accept them as tentative suggestions.</label>
      <button className="btn primary" type="button" disabled={!title.trim() || !reviewed} onClick={() => onSave(title.trim(), estimates.slice(0, 24))}>Save reviewed draft as a pack</button>
    </> : null}
  </section>;
}
