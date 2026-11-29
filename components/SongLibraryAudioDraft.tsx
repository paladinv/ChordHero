"use client";

import { useState } from "react";
import { analyzeSongAudio, downmixAudioChannels, type SongAudioDraftAnalysis } from "../lib/songLibraryAudioDraft";

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_AUDIO_SECONDS = 180;
export default function SongLibraryAudioDraft({ onApply }: { onApply: (title: string, analysis: SongAudioDraftAnalysis) => void }) {
  const [file, setFile] = useState<File | null>(null); const [title, setTitle] = useState(""); const [authorized, setAuthorized] = useState(false); const [analysis, setAnalysis] = useState<SongAudioDraftAnalysis | null>(null); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  const run = async () => {
    if (!file || !authorized) return;
    if (file.size > MAX_AUDIO_BYTES) { setMessage("Choose an audio file smaller than 20 MB."); return; }
    const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) { setMessage("Web Audio decoding is unavailable in this browser."); return; }
    setBusy(true); setAnalysis(null); setMessage("Analyzing a temporary local copy…");
    let context: AudioContext | undefined;
    try {
      context = new AudioContextClass();
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (!Number.isFinite(decoded.duration) || decoded.duration < 8 || decoded.duration > MAX_AUDIO_SECONDS) throw new Error("Audio must be between 8 seconds and 3 minutes.");
      const pcm = downmixAudioChannels(Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, channel) => decoded.getChannelData(channel)), decoded.sampleRate, decoded.duration);
      const result = analyzeSongAudio(pcm.samples, pcm.sampleRate);
      if (!result) throw new Error("There was not enough usable audio to estimate a draft.");
      setAnalysis(result); setMessage("Analysis finished. Review these uncertain estimates before using the draft.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The audio could not be analyzed.");
    } finally {
      if (context && context.state !== "closed") await context.close().catch(() => undefined);
      setBusy(false);
    }
  };
  return <section className="library-management-card song-audio-draft" aria-label="Local audio-to-arrangement draft">
    <span className="label">Audio-to-draft · on-device analysis</span><h2>Start from your own recording</h2>
    <p className="muted">With your confirmation that you own or are authorized to analyze the recording, estimate a key, tempo, and chord candidates. The selected audio is decoded in this browser, never uploaded or retained. Results are hypotheses, not transcription.</p>
    <label>Song title<input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Name the draft" /></label>
    <label>Choose a local audio file<input type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setAnalysis(null); setMessage(""); }} /></label>
    {file && <small className="muted">{file.name} · {Math.ceil(file.size / 1024)} KB</small>}
    <label><input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} /> I own this recording or have permission to analyze it.</label>
    <button className="btn" type="button" onClick={() => void run()} disabled={!file || !authorized || busy}>{busy ? "Analyzing locally…" : "Analyze selected audio"}</button>
    {message && <p className="muted" role="status" aria-live="polite">{message}</p>}
    {analysis && <div className="audio-draft-review"><strong>{analysis.key} · about {analysis.bpm} BPM · {analysis.analyzedSeconds}s analyzed</strong><small>Key confidence: {analysis.keyConfidence}% · tonal estimate can be wrong for modal or changing-key music. Meter is not inferred.</small><p>Chord candidates: {analysis.chordCandidates.join(" · ") || "none confidently estimated"}</p>{analysis.repeatHints.length > 0 && <div><strong>Possible returning motifs · verify by listening</strong><ul>{analysis.repeatHints.map((hint) => <li key={hint}>{hint}</li>)}</ul></div>}<small>Audio is discarded when this panel closes or the page reloads. Saving creates editable chord suggestions only; it does not save the audio file.</small><button className="btn primary" type="button" onClick={() => onApply(title.trim() || file?.name.replace(/\.[^.]+$/, "") || "Audio draft", analysis)}>Create editable song draft</button></div>}
  </section>;
}
