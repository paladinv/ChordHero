"use client";

import { useEffect, useRef, useState } from "react";
import type { ChordLibraryItem } from "../lib/chords";
import { analyzeChordSpectrum, chordPitchName, expectedChordMidi } from "../lib/chordAcousticAnalysis";

export default function ChordMicCheck({ entry, tuning, capo }: { entry: ChordLibraryItem; tuning: readonly string[]; capo: number }) {
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [status, setStatus] = useState("Microphone is off. Start only when you are ready to play the chord.");
  const [check, setCheck] = useState<ReturnType<typeof analyzeChordSpectrum> | null>(null);
  const [selectedStringIndex, setSelectedStringIndex] = useState(Math.max(0, entry.chord.frets.findIndex((fret) => fret >= 0)));
  const [stringTarget, setStringTarget] = useState<number | null>(null);
  const [stringChecks, setStringChecks] = useState<Record<number, ReturnType<typeof analyzeChordSpectrum>>>({});
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastUpdateRef = useRef(0);
  const stringTargetRef = useRef<number | null>(null);
  const stringDeadlineRef = useRef(0);
  const stopRef = useRef<() => void>(() => undefined);
  const expected = expectedChordMidi(entry.chord.frets, tuning, capo);
  const expectedByString = entry.chord.frets.map((fret, targetIndex) => {
    const isolated = entry.chord.frets.map((value, index) => index === targetIndex ? value : -1);
    return expectedChordMidi(isolated, tuning, capo)[0] ?? null;
  });

  stopRef.current = () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    stringTargetRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close();
    contextRef.current = null;
  };

  useEffect(() => () => stopRef.current(), []);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("This browser does not provide microphone input. MIDI remains available for note entry."); return; }
    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0.4;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.frequencyBinCount);
      streamRef.current = stream; contextRef.current = context; setActive(true); setStatus("Listening locally. Strum once, then let the chord ring.");
      const sample = (time: number) => {
        frameRef.current = requestAnimationFrame(sample);
        if (time - lastUpdateRef.current < 160) return;
        lastUpdateRef.current = time;
        analyser.getFloatFrequencyData(data);
        setCheck(analyzeChordSpectrum(data, context.sampleRate, analyser.fftSize, expected));
        const target = stringTargetRef.current;
        if (target !== null) {
          const expectedNote = expectedByString[target];
          const result = expectedNote === null || expectedNote === undefined ? null : analyzeChordSpectrum(data, context.sampleRate, analyser.fftSize, [expectedNote]);
          if (result && result.status !== "no-signal") {
            setStringChecks((current) => ({ ...current, [target]: result }));
            stringTargetRef.current = null; setStringTarget(null);
            setStatus(result.status === "match" ? `String ${entry.chord.frets.length - target} pitch matches the chart.` : `String ${entry.chord.frets.length - target} did not clearly match; retune, isolate the pluck, and try again.`);
          } else if (time >= stringDeadlineRef.current) {
            stringTargetRef.current = null; setStringTarget(null);
            setStatus(`No clear signal from string ${entry.chord.frets.length - target}. Try a firmer isolated pluck.`);
          }
        }
      };
      frameRef.current = requestAnimationFrame(sample);
    } catch (error) {
      stopRef.current(); setActive(false); setStringTarget(null);
      setStatus(error instanceof Error && error.name === "NotAllowedError" ? "Microphone permission was not granted. No audio was captured." : "Could not start microphone input. Check the selected device and browser permissions.");
    } finally { setStarting(false); }
  };

  return <section className="chord-mic-check" aria-label="Live chord pitch check">
    <div className="library-section-heading"><div><span className="label">Acoustic check</span><h4>Listen to your strum</h4></div><button className={active ? "btn" : "btn primary"} type="button" disabled={starting} onClick={active ? () => { stopRef.current(); setActive(false); setStringTarget(null); setStatus("Microphone stopped. Audio was not saved."); } : () => void start()}>{active ? "Stop microphone" : starting ? "Requesting microphone…" : "Start microphone"}</button></div>
    <p role="status" aria-live="polite">{status}</p>
    <p className="muted">Compares broad pitch-class evidence against {entry.chord.name}. Room noise, harmonics, and nearby instruments can affect the estimate. Audio is analyzed in memory on this device and never recorded or uploaded.</p>
    {check ? <div className={`mic-check-result mic-check-${check.status}`}>
      <strong>{check.status === "match" ? "Expected chord tones detected" : check.status === "partial" ? "Partial pitch match" : check.status === "mismatch" ? "Different pitch set detected" : "No clear chord signal"}</strong>
      <span>Confidence {check.confidence}%</span>
      <p>Heard: {check.detected.map(chordPitchName).join(" · ") || "—"}</p>
      {check.missing.length ? <p>Not clearly detected: {check.missing.map(chordPitchName).join(" · ")}</p> : null}
      {check.extra.length ? <p>Unexpected pitch classes: {check.extra.map(chordPitchName).join(" · ")}</p> : null}
    </div> : null}
    <details className="mic-string-scan"><summary>Check strings one at a time</summary><p className="muted">This is a broad pitch-class check, not a string-isolation sensor. Strum only the selected string while it listens; room noise and harmonics can still affect the result.</p><div className="library-compact-controls"><label>String to check<select value={selectedStringIndex} onChange={(event) => setSelectedStringIndex(Number(event.target.value))}>{expectedByString.map((midi, index) => midi === null ? null : <option key={index} value={index}>String {entry.chord.frets.length - index} · expected {chordPitchName(midi % 12)}</option>)}</select></label><button className="btn" type="button" disabled={!active || starting || expectedByString[selectedStringIndex] === null || stringTarget !== null} onClick={() => { stringTargetRef.current = selectedStringIndex; stringDeadlineRef.current = performance.now() + 5000; setStringTarget(selectedStringIndex); setStatus(`Play only string ${entry.chord.frets.length - selectedStringIndex} and let it ring.`); }}>Listen for this string</button></div>{stringTarget !== null ? <p role="status" aria-live="polite">Listening for string {entry.chord.frets.length - stringTarget}…</p> : null}{stringChecks[selectedStringIndex] ? <p role="status">{stringChecks[selectedStringIndex].status === "match" ? "Expected pitch class detected." : `Detected ${stringChecks[selectedStringIndex].detected.map(chordPitchName).join(" · ") || "no clear pitch"}; check the note and pluck isolation.`}</p> : <p className="muted">No isolated check saved for this string in this session.</p>}</details>
  </section>;
}
