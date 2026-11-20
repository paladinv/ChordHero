"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChordLibraryItem } from "../../lib/chords";
import { matchTargetChordSpectrum } from "../../lib/chordChartAudioAnalysis";

export default function ChordChartPolyphonicMic({ entries }: { entries: ChordLibraryItem[] }) {
  const [targetId, setTargetId] = useState(entries[0]?.id ?? "");
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState("Microphone is off. Start only when ready to test a selected chord.");
  const [match, setMatch] = useState<ReturnType<typeof matchTargetChordSpectrum> | null>(null);
  const targetRef = useRef<ChordLibraryItem | null>(entries.find((entry) => entry.id === targetId) ?? null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => { targetRef.current = entries.find((entry) => entry.id === targetId) ?? null; }, [entries, targetId]);

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (frameRef.current !== null) window.clearTimeout(frameRef.current);
    frameRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close();
  }, []);
  const stop = useCallback(() => {
    release();
    setActive(false);
  }, [release]);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; release(); };
  }, [release]);

  const start = async () => {
    if (!targetRef.current) { setStatus("Select a chord card first."); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("Microphone access is unavailable in this browser."); return; }
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) { setStatus("Web Audio analysis is unavailable in this browser."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      streamRef.current = stream;
      if (!mountedRef.current) { release(); return; }
      const context = new AudioContextCtor();
      contextRef.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0.18;
      context.createMediaStreamSource(stream).connect(analyser);
      setActive(true);
      setStatus("Listening for local polyphonic pitch evidence. Estimates can be confused by harmonics, room noise, or other instruments.");
      const spectrum = new Float32Array(analyser.frequencyBinCount);
      const update = () => {
        analyser.getFloatFrequencyData(spectrum);
        const target = targetRef.current;
        if (target) {
          const evidence = matchTargetChordSpectrum(spectrum, context.sampleRate, analyser.fftSize, target.root, target.quality);
          setMatch(evidence);
          setStatus(evidence.detectedNotes.length
            ? `${target.chord.name}: spectrum estimate ${evidence.score}/100 · heard ${evidence.detectedNotes.join(" · ") || "no stable pitches"}${evidence.matchedNotes.length ? ` · target tones ${evidence.matchedNotes.join(" · ")}` : ""}${evidence.missingNotes.length ? ` · not detected: ${evidence.missingNotes.join(" · ")}` : " · all formula tones detected"}${evidence.otherNotes.length ? ` · possible extra notes: ${evidence.otherNotes.join(" · ")}` : ""}. Verify by ear before recording a clean mark.`
            : "No stable pitch peaks yet. Play one chord clearly and let it ring briefly.");
        }
        frameRef.current = window.setTimeout(update, 180);
      };
      frameRef.current = window.setTimeout(update, 180);
    } catch {
      release();
      if (mountedRef.current) setStatus("Microphone permission was declined or the input could not be opened.");
    }
  };

  return <section className="chart-control-group chart-polyphonic-mic" aria-label="Polyphonic microphone chord check">
    <span className="label">Live chord check · microphone evidence</span>
    <h2>Compare a played chord with its target</h2>
    <p className="muted">This is a lightweight spectrum matcher, not a trained transcription model. Missing tones and possible non-chord notes are clues only: harmonics, string resonance, and room noise can create false detections. It never marks a chord clean or updates confidence automatically; the stream stays in memory and is stopped when you leave this view.</p>
    <div className="chart-action-row"><label>Target chord<select aria-label="Microphone chord-check target" value={targetId} onChange={(event) => { setTargetId(event.target.value); setMatch(null); }} disabled={active}>{entries.map((entry) => <option key={entry.id} value={entry.id}>{entry.chord.name} · {entry.position}</option>)}</select></label><button className={`btn ${active ? "ghost" : "primary"}`} type="button" onClick={() => active ? stop() : void start()} disabled={!entries.length}>{active ? "Stop microphone check" : "Start microphone chord check"}</button></div>
    {match ? <dl className="chart-mic-evidence"><div><dt>Matched formula tones</dt><dd>{match.matchedNotes.join(" · ") || "None stable"}</dd></div><div><dt>Possible missing tones</dt><dd>{match.missingNotes.join(" · ") || "None detected"}</dd></div><div><dt>Possible extra notes</dt><dd>{match.otherNotes.join(" · ") || "None detected"} · may be harmonics/noise</dd></div><div><dt>Estimated evidence</dt><dd>{match.score}/100 · heuristic, not probability</dd></div></dl> : null}
    <p className="chart-evidence" role="status" aria-live="polite">{status}</p>
  </section>;
}
