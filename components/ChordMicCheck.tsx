"use client";

import { useEffect, useRef, useState } from "react";
import type { ChordLibraryItem } from "../lib/chords";
import { analyzeAcousticTexture, analyzeChordSpectrum, chordPitchName, expectedChordMidi } from "../lib/chordAcousticAnalysis";

export default function ChordMicCheck({ entry, tuning, capo, tuningOffsets = [] }: { entry: ChordLibraryItem; tuning: readonly string[]; capo: number; tuningOffsets?: readonly number[] }) {
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [tempo, setTempo] = useState(80);
  const [latencyCorrection, setLatencyCorrection] = useState(0);
  const [countIn, setCountIn] = useState(0);
  const [attackOffset, setAttackOffset] = useState<number | null>(null);
  const [possibleNoise, setPossibleNoise] = useState(false);
  const [status, setStatus] = useState("Microphone is off. Start only when you are ready to play the chord.");
  const [check, setCheck] = useState<ReturnType<typeof analyzeChordSpectrum> | null>(null);
  const [selectedStringIndex, setSelectedStringIndex] = useState(Math.max(0, entry.chord.frets.findIndex((fret) => fret >= 0)));
  const [stringTarget, setStringTarget] = useState<number | null>(null);
  const [stringChecks, setStringChecks] = useState<Record<number, ReturnType<typeof analyzeChordSpectrum>>>({});
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastUpdateRef = useRef(0);
  const lastWaveUpdateRef = useRef(0);
  const lastRmsRef = useRef(0);
  const ambientRmsRef = useRef(0);
  const attackTargetRef = useRef<number | null>(null);
  const noiseFramesRef = useRef(0);
  const tempoRef = useRef(tempo);
  tempoRef.current = tempo;
  const latencyCorrectionRef = useRef(latencyCorrection);
  latencyCorrectionRef.current = latencyCorrection;
  const stringTargetRef = useRef<number | null>(null);
  const stringDeadlineRef = useRef(0);
  const stopRef = useRef<() => void>(() => undefined);
  const expected = expectedChordMidi(entry.chord.frets, tuning, capo, tuningOffsets);
  const expectedByString = entry.chord.frets.map((fret, targetIndex) => {
    const isolated = entry.chord.frets.map((value, index) => index === targetIndex ? value : -1);
    return expectedChordMidi(isolated, tuning, capo, tuningOffsets)[0] ?? null;
  });

  stopRef.current = () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    stringTargetRef.current = null;
    attackTargetRef.current = null;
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
      const waveform = new Float32Array(analyser.fftSize);
      lastUpdateRef.current = 0;
      lastWaveUpdateRef.current = 0;
      streamRef.current = stream; contextRef.current = context; setActive(true); setStatus("Listening locally. Strum once, then let the chord ring.");
      const sample = (time: number) => {
        frameRef.current = requestAnimationFrame(sample);
        if (time - lastWaveUpdateRef.current >= 40) {
          lastWaveUpdateRef.current = time;
          analyser.getFloatTimeDomainData(waveform);
          let energy = 0;
          for (let index = 0; index < waveform.length; index += 1) energy += waveform[index] * waveform[index];
          const rms = Math.sqrt(energy / waveform.length);
          const targetTime = attackTargetRef.current;
          if (targetTime !== null) {
            const beatMs = 60_000 / tempoRef.current;
            const remaining = Math.max(0, Math.ceil((targetTime - time) / beatMs));
            setCountIn((current) => current === remaining ? current : remaining);
            if (time < targetTime - beatMs * 0.5) ambientRmsRef.current = ambientRmsRef.current * 0.9 + rms * 0.1;
            const threshold = Math.max(0.025, ambientRmsRef.current * 3);
            if (time >= targetTime - beatMs * 1.25 && rms >= threshold && lastRmsRef.current < threshold) {
              const offset = Math.round(time - targetTime - latencyCorrectionRef.current);
              setAttackOffset(offset);
              attackTargetRef.current = null;
              setCountIn(0);
              setStatus(`Attack detected ${offset} ms from the target. Treat this as an uncalibrated practice estimate.`);
            } else if (time > targetTime + beatMs * 2) {
              attackTargetRef.current = null;
              setCountIn(0);
              setStatus("No clear attack was detected after the count-in. Adjust mic distance and try again.");
            }
          }
          lastRmsRef.current = rms;
        }
        if (time - lastUpdateRef.current < 160) return;
        lastUpdateRef.current = time;
        analyser.getFloatFrequencyData(data);
        setCheck(analyzeChordSpectrum(data, context.sampleRate, analyser.fftSize, expected));
        const texture = analyzeAcousticTexture(waveform, data, context.sampleRate);
        noiseFramesRef.current = texture.possibleBroadbandNoise ? Math.min(4, noiseFramesRef.current + 1) : Math.max(0, noiseFramesRef.current - 1);
        if (noiseFramesRef.current >= 2) setPossibleNoise(true);
        else if (noiseFramesRef.current === 0) setPossibleNoise(false);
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

  const armAttackCheck = () => {
    if (!active) return;
    const beatMs = 60_000 / tempo;
    ambientRmsRef.current = lastRmsRef.current;
    attackTargetRef.current = performance.now() + beatMs * 4;
    setAttackOffset(null);
    setCountIn(4);
    setStatus(`Visual count-in started. Strum on zero${latencyCorrection ? `; applying your ${latencyCorrection} ms manual latency correction` : ""}.`);
  };

  return <section className="chord-mic-check" aria-label="Live chord pitch check">
    <div className="library-section-heading"><div><span className="label">Acoustic check</span><h4>Listen to your strum</h4></div><button className={active ? "btn" : "btn primary"} type="button" disabled={starting} onClick={active ? () => { stopRef.current(); setActive(false); setStringTarget(null); setStatus("Microphone stopped. Audio was not saved."); } : () => void start()}>{active ? "Stop microphone" : starting ? "Requesting microphone…" : "Start microphone"}</button></div>
    <p role="status" aria-live="polite">{status}</p>
    <p className="muted">Compares broad pitch-class evidence against {entry.chord.name}. Room noise, harmonics, nearby instruments, and device latency can affect estimates. Audio is analyzed in memory on this device and never recorded or uploaded.</p>
    <div className="mic-timing-tools"><label>Timing tempo (BPM)<input type="number" min={40} max={220} value={tempo} onChange={(event) => setTempo(Math.max(40, Math.min(220, Number(event.target.value) || 80)))} disabled={!active}/></label><label>Manual latency correction ({latencyCorrection} ms)<input type="range" min={-250} max={250} step={10} value={latencyCorrection} onChange={(event) => setLatencyCorrection(Number(event.target.value))}/></label><button className="btn" type="button" disabled={!active || countIn > 0} onClick={armAttackCheck}>Arm visual 4-beat timing check</button>{countIn > 0 ? <strong className="mic-count-in" aria-live="polite">{countIn}</strong> : null}</div>
    <small className="muted">Manual correction is optional and not automatically calibrated. The measured offset includes microphone, browser, and player reaction time; use it as an advisory practice estimate. Headphones may reduce playback bleed.</small>
    {attackOffset !== null ? <p className="mic-attack-result" role="status">Attack offset: {attackOffset > 0 ? "+" : ""}{attackOffset} ms from the target beat.</p> : null}
    {check ? <div className={`mic-check-result mic-check-${check.status}`}>
      <strong>{check.status === "match" ? "Expected chord tones detected" : check.status === "partial" ? "Partial pitch match" : check.status === "mismatch" ? "Different pitch set detected" : "No clear chord signal"}</strong>
      <span>Confidence {check.confidence}%</span>
      <p>Heard: {check.detected.map(chordPitchName).join(" · ") || "—"}</p>
      {check.missing.length ? <p>Not clearly detected: {check.missing.map(chordPitchName).join(" · ")}</p> : null}
      {check.extra.length ? <p>Unexpected pitch classes: {check.extra.map(chordPitchName).join(" · ")}</p> : null}
    </div> : null}
    {possibleNoise ? <p className="mic-noise-advisory" role="status"><strong>Possible broadband noise in the signal.</strong> This can come from pick attack, room noise, or fret buzz; the mic cannot distinguish them reliably.</p> : null}
    <details className="mic-string-scan"><summary>Check strings one at a time</summary><p className="muted">This is a broad pitch-class check, not a string-isolation sensor. Strum only the selected string while it listens; room noise and harmonics can still affect the result.</p><div className="library-compact-controls"><label>String to check<select value={selectedStringIndex} onChange={(event) => setSelectedStringIndex(Number(event.target.value))}>{expectedByString.map((midi, index) => midi === null ? null : <option key={index} value={index}>String {entry.chord.frets.length - index} · expected {chordPitchName(midi % 12)}</option>)}</select></label><button className="btn" type="button" disabled={!active || starting || expectedByString[selectedStringIndex] === null || stringTarget !== null} onClick={() => { stringTargetRef.current = selectedStringIndex; stringDeadlineRef.current = performance.now() + 5000; setStringTarget(selectedStringIndex); setStatus(`Play only string ${entry.chord.frets.length - selectedStringIndex} and let it ring.`); }}>Listen for this string</button></div>{stringTarget !== null ? <p role="status" aria-live="polite">Listening for string {entry.chord.frets.length - stringTarget}…</p> : null}{stringChecks[selectedStringIndex] ? <p role="status">{stringChecks[selectedStringIndex].status === "match" ? "Expected pitch class detected." : `Detected ${stringChecks[selectedStringIndex].detected.map(chordPitchName).join(" · ") || "no clear pitch"}; check the note and pluck isolation.`}</p> : <p className="muted">No isolated check saved for this string in this session.</p>}</details>
  </section>;
}
