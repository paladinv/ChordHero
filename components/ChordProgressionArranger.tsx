"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Chord } from "./ChordDiagram";
import type { ChordLibraryItem, ProgressionPack, ProgressionTimeline } from "../lib/chords";
import { normalizeProgressionTimeline, progressionTimelineEvents } from "../lib/progressionArrangement";

type Props = {
  pack: ProgressionPack;
  entries: readonly ChordLibraryItem[];
  onSave: (timeline: ProgressionTimeline) => void;
  onPlayChord: (chord: Chord, targetTime?: number, voicingId?: string) => void;
  onStop: () => void;
};

function clickAt(context: AudioContext, when: number, accent: boolean) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = accent ? 1500 : 1050;
  oscillator.type = "sine";
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.08 : 0.045, when + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(when);
  oscillator.stop(when + 0.05);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
}

export default function ChordProgressionArranger({ pack, entries, onSave, onPlayChord, onStop }: Props) {
  const initial = useMemo(() => normalizeProgressionTimeline(pack.timeline, pack), [pack]);
  const [timeline, setTimeline] = useState(initial);
  const [status, setStatus] = useState("");
  const [playing, setPlaying] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const finishTimeoutRef = useRef<number | null>(null);
  const entryById = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries]);

  const stop = () => {
    if (finishTimeoutRef.current !== null) window.clearTimeout(finishTimeoutRef.current);
    finishTimeoutRef.current = null;
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close();
    contextRef.current = null;
    onStop();
    setPlaying(false);
    setStatus("Playback stopped.");
  };
  const stopRef = useRef(stop);
  stopRef.current = stop;

  useEffect(() => {
    setTimeline(initial);
    if (contextRef.current) stopRef.current();
  }, [initial]);
  useEffect(() => () => stopRef.current(), []);

  const play = async () => {
    if (playing || !timeline.steps.length) return;
    const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) { setStatus("Web Audio playback is unavailable in this browser."); return; }
    const context = new AudioContextClass();
    contextRef.current = context;
    try { if (context.state === "suspended") await context.resume(); }
    catch { await context.close().catch(() => undefined); contextRef.current = null; setStatus("Audio playback could not start. Check browser audio permissions."); return; }

    const events = progressionTimelineEvents(timeline);
    const finalBeat = events.length ? events[events.length - 1].beat + timeline.steps[events[events.length - 1].stepIndex].beats : timeline.countInBars * timeline.beatsPerBar;
    if (events.length > 160 || finalBeat > 600) {
      await context.close();
      contextRef.current = null;
      setStatus("This arrangement is too long for one scheduled pass. Reduce repeats or chord durations and try again.");
      return;
    }
    const secondsPerBeat = 60 / timeline.bpm;
    const firstBeat = context.currentTime + 0.16;
    for (let beat = 0; beat < finalBeat; beat += 1) clickAt(context, firstBeat + beat * secondsPerBeat, beat % timeline.beatsPerBar === 0);

    setPlaying(true);
    setStatus(`Count-in ${timeline.countInBars} bar${timeline.countInBars === 1 ? "" : "s"} · ${timeline.bpm} BPM · ${timeline.beatsPerBar}/4.`);
    events.forEach((event) => {
      const step = timeline.steps[event.stepIndex];
      const chordEntry = entryById.get(step.chordId);
      if (!chordEntry) return;
      const targetPerformanceTime = performance.now() + (firstBeat - context.currentTime + event.beat * secondsPerBeat) * 1000;
      onPlayChord(chordEntry.chord, targetPerformanceTime, chordEntry.id);
    });
    const duration = Math.max(0, (firstBeat + finalBeat * secondsPerBeat - context.currentTime) * 1000 + 80);
    finishTimeoutRef.current = window.setTimeout(() => {
      finishTimeoutRef.current = null;
      context.close().catch(() => undefined);
      contextRef.current = null;
      setPlaying(false);
      setStatus("Progression finished.");
    }, duration);
  };

  return <section className="chord-progression-arranger" aria-label="Progression timeline arranger">
    <div className="library-section-heading"><div><span className="label">Progression timeline</span><h4>Arrange and play by the beat</h4></div><span className="muted">{pack.title}</span></div>
    <p className="muted">Set tempo, meter, count-in, sections, and chord duration. Audio is scheduled locally; the timeline is saved with your practice pack.</p>
    <div className="library-compact-controls chord-timeline-settings">
      <label>Tempo (BPM)<input type="number" min={40} max={220} value={timeline.bpm} onChange={(event) => setTimeline((value) => ({ ...value, bpm: Math.max(40, Math.min(220, Number(event.target.value) || 80)) }))}/></label>
      <label>Beats per bar<select value={timeline.beatsPerBar} onChange={(event) => setTimeline((value) => ({ ...value, beatsPerBar: Number(event.target.value) }))}>{[2,3,4,5,6,7,8,9,12].map((meter) => <option key={meter} value={meter}>{meter}/4</option>)}</select></label>
      <label>Count-in bars<select value={timeline.countInBars} onChange={(event) => setTimeline((value) => ({ ...value, countInBars: Number(event.target.value) }))}>{[0,1,2,3,4].map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
      <label>Repeats<select value={timeline.repeatCount} onChange={(event) => setTimeline((value) => ({ ...value, repeatCount: Number(event.target.value) }))}>{[1,2,3,4,6,8].map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
    </div>
    <ol className="chord-timeline-steps">
      {timeline.steps.map((step, index) => <li key={`${step.chordId}-${index}`}>
        <strong>{index + 1}. {pack.progression[index] || step.chordId || "Unresolved chord"}</strong>
        <label>Section<input maxLength={40} value={step.section} onChange={(event) => setTimeline((value) => ({ ...value, steps: value.steps.map((current, itemIndex) => itemIndex === index ? { ...current, section: event.target.value.slice(0, 40) } : current) }))}/></label>
        <label>Duration (beats)<input type="number" min={1} max={32} value={step.beats} onChange={(event) => setTimeline((value) => ({ ...value, steps: value.steps.map((current, itemIndex) => itemIndex === index ? { ...current, beats: Math.max(1, Math.min(32, Number(event.target.value) || 4)) } : current) }))}/></label>
        <small>Starts after {timeline.steps.slice(0, index).reduce((sum, current) => sum + current.beats, timeline.countInBars * timeline.beatsPerBar)} beats</small>
      </li>)}
    </ol>
    {!timeline.steps.length ? <p className="muted">This pack has no progression steps to arrange.</p> : null}
    <div className="chip-row"><button className="btn primary" type="button" disabled={!timeline.steps.length || playing} onClick={() => onSave(timeline)}>Save timeline to pack</button><button className="btn" type="button" disabled={!timeline.steps.length || playing} onClick={() => void play()}>Play with count-in</button>{playing ? <button className="btn ghost" type="button" onClick={stop}>Stop</button> : null}</div>
    {status ? <p role="status" aria-live="polite">{status}</p> : null}
  </section>;
}
