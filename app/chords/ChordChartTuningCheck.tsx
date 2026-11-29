"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { estimateMonophonicPitch, nearestMidiForPitchClass, notePitchClass, type PitchEstimate } from "../../lib/chordChartTuner.ts";

const STANDARD_STRING_MIDI: Record<string, number[]> = {
  guitar: [40, 45, 50, 55, 59, 64],
  ukulele: [67, 60, 64, 69],
  "baritone-guitar": [35, 40, 45, 50, 54, 59],
  "seven-string": [35, 40, 45, 50, 55, 59, 64],
  bass: [28, 33, 38, 43],
  "five-string-bass": [23, 28, 33, 38, 43],
  mandolin: [55, 62, 69, 76],
  banjo: [67, 50, 55, 59, 62],
};
const TUNER_PREFERENCES_KEY = "chord-hero:chart-tuner:preferences-v1";
const SENSITIVITY = { sensitive: 0.54, balanced: 0.62, strict: 0.76 } as const;

export default function ChordChartTuningCheck({ instrument, tuningNotes, capo }: { instrument: string; tuningNotes: string[]; capo: number }) {
  const [stringIndex, setStringIndex] = useState(0);
  const [active, setActive] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [estimate, setEstimate] = useState<PitchEstimate | null>(null);
  const [referenceA4, setReferenceA4] = useState(440);
  const [sensitivity, setSensitivity] = useState<keyof typeof SENSITIVITY>("balanced");
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [status, setStatus] = useState("Microphone is off. Select a string, then start the local tuning check.");
  const contextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => { setStringIndex((current) => Math.min(current, Math.max(0, tuningNotes.length - 1))); }, [tuningNotes.length]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(TUNER_PREFERENCES_KEY) ?? "null") as { referenceA4?: unknown; sensitivity?: unknown } | null;
      if (stored) {
        const value = Number(stored.referenceA4);
        if (Number.isFinite(value)) setReferenceA4(Math.max(430, Math.min(450, Math.round(value * 10) / 10)));
        if (stored.sensitivity === "sensitive" || stored.sensitivity === "balanced" || stored.sensitivity === "strict") setSensitivity(stored.sensitivity);
      }
    } catch { /* local calibration is optional */ }
    setPreferencesLoaded(true);
  }, []);
  useEffect(() => {
    if (!preferencesLoaded) return;
    try { localStorage.setItem(TUNER_PREFERENCES_KEY, JSON.stringify({ referenceA4, sensitivity })); } catch { /* keep the tuner usable if storage is unavailable */ }
  }, [preferencesLoaded, referenceA4, sensitivity]);

  const target = tuningNotes[stringIndex] ?? tuningNotes[0] ?? "E";
  const referenceMidi = useMemo(() => {
    const defaults = STANDARD_STRING_MIDI[instrument] ?? (tuningNotes.length === 4 ? STANDARD_STRING_MIDI.ukulele : STANDARD_STRING_MIDI.guitar);
    const reference = defaults[stringIndex] ?? 60 + stringIndex * 5;
    const pitch = notePitchClass(target);
    return pitch === null ? reference : nearestMidiForPitchClass(pitch, reference);
  }, [instrument, stringIndex, target, tuningNotes.length]);

  const release = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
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
    if (active || requesting) return;
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("Microphone input is unavailable in this browser."); return; }
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) { setStatus("Web Audio analysis is unavailable in this browser."); return; }
    setRequesting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      streamRef.current = stream;
      if (!mountedRef.current) { release(); return; }
      const context = new AudioContextCtor();
      contextRef.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0.12;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      setActive(true);
      setStatus("Listening for string " + (stringIndex + 1) + " (" + target + "). Pluck one string at a time.");
      const update = () => {
        if (!mountedRef.current) return;
        analyser.getFloatTimeDomainData(data);
        const measured = estimateMonophonicPitch(data, context.sampleRate, target, referenceMidi, referenceA4, SENSITIVITY[sensitivity]);
        setEstimate(measured);
        setStatus(measured
          ? "Detected " + measured.note + " near " + Math.round(measured.hz) + " Hz · " + measured.confidence + "% periodic-pitch evidence."
          : "No clear single-string pitch yet. Pluck one string cleanly and let it ring.");
        timerRef.current = window.setTimeout(update, 140);
      };
      timerRef.current = window.setTimeout(update, 140);
    } catch {
      release();
      if (mountedRef.current) setStatus("Microphone permission was declined or the input could not be opened.");
    } finally {
      if (mountedRef.current) setRequesting(false);
    }
  };

  const cents = estimate?.centsFromTarget ?? null;
  const inTune = cents !== null && Math.abs(cents) <= 5;
  return <section className="chart-control-group chart-tuning-check" aria-label="Chart tuning check">
    <span className="label">Setup check · microphone evidence</span>
    <h2>Check one string against this tuning</h2>
    <p className="muted">Pluck one open string at a time. Pitch is processed locally and is not recorded or saved. This simple tuner estimates a single pitch; background chords and harmonics can mislead it.</p>
    <div className="chart-action-row">
      <label>String<select aria-label="Tuning check string" value={stringIndex} disabled={active} onChange={(event) => { setStringIndex(Number(event.target.value)); setEstimate(null); }}>
        {tuningNotes.map((note, index) => <option key={index + "-" + note} value={index}>String {index + 1} · {note}</option>)}
      </select></label>
      <button className={"btn " + (active ? "ghost" : "primary")} type="button" disabled={requesting} onClick={() => active ? stop() : void start()}>{active ? "Stop tuning check" : requesting ? "Waiting for microphone…" : "Start tuning check"}</button>
    </div>
    <div className="chart-settings-grid">
      <label>Reference A4 (Hz)<input aria-label="Tuner A4 reference frequency" disabled={active || requesting} type="number" min={430} max={450} step={0.1} value={referenceA4} onChange={(event) => setReferenceA4(Math.max(430, Math.min(450, Number(event.target.value) || 440)))} /></label>
      <label>Noise sensitivity<select aria-label="Tuner noise sensitivity" disabled={active || requesting} value={sensitivity} onChange={(event) => setSensitivity(event.target.value as keyof typeof SENSITIVITY)}><option value="sensitive">Sensitive · accepts weaker periodicity</option><option value="balanced">Balanced</option><option value="strict">Strict · rejects noisier windows</option></select></label>
    </div>
    <p className="muted">Calibration and threshold are saved locally on this device. Sensitivity changes the periodicity confidence gate; it cannot reliably identify harmonics in a noisy room.</p>
    {cents !== null ? <div className="chart-tuner-readout" role="status" aria-live="polite">
      <strong>{inTune ? "Near target" : cents < 0 ? "Tune up" : "Tune down"}</strong>
      <span>{target} · {cents > 0 ? "+" : ""}{Math.round(cents)} cents · reference octave {Math.floor(referenceMidi / 12) - 1}</span>
      <div className="chart-tuner-meter" aria-hidden="true"><i style={{ left: (50 + Math.max(-50, Math.min(50, cents))) + "%" }} /></div>
    </div> : null}
    {capo > 0 ? <p className="muted">For this check, tune with the capo removed; the selected chart capo ({capo}) is not included in the open-string target.</p> : null}
    <p className="chart-evidence" role="status" aria-live="polite">{status}</p>
  </section>;
}
