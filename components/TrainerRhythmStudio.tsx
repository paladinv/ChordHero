"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Chord } from "./ChordDiagram";
import { TRAINER_METERS, trainerMeterDescription, trainerMeterUnits, type TrainerMeter } from "../lib/trainerRhythm";
import styles from "./TrainerRhythmStudio.module.css";

type Props = { route: Chord[]; roundActive: boolean; meter: TrainerMeter; onMeterChange: (meter: TrainerMeter) => void; bpm: number; onBpmChange: (bpm: number) => void };
type Mode = "fingerstyle" | "articulation" | "ear";
const FINGER_PATTERNS: Record<string, string[]> = {
  "Alternating bass": ["T · bass", "i", "T · bass", "m", "T · bass", "i", "T · bass", "a"],
  "Four-note arpeggio": ["T · bass", "i", "m", "a", "T · bass", "i", "m", "a"],
  "Travis-style": ["T · bass", "i", "T · bass", "m", "T · bass", "i", "T · bass", "m"],
};
const ARTICULATION = ["Down", "Ghost-up", "Muted-down", "Up", "Accent-down", "Ghost-up", "Rest", "Up"];
const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

function rootPitchClass(chord: string) {
  const match = /^([A-G])([#b♯♭]?)/.exec(chord);
  if (!match) return null;
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  return (base[match[1]] + (match[2] === "#" || match[2] === "♯" ? 1 : match[2] === "b" || match[2] === "♭" ? 11 : 0)) % 12;
}

export default function TrainerRhythmStudio({ route, roundActive, meter, onMeterChange, bpm, onBpmChange }: Props) {
  const [mode, setMode] = useState<Mode>("fingerstyle");
  const [fingerPattern, setFingerPattern] = useState("Alternating bass");
  const [running, setRunning] = useState(false);
  const [bar, setBar] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [earIndex, setEarIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [message, setMessage] = useState("");
  const timerRef = useRef<number | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const units = trainerMeterUnits(meter);
  const currentChord = route.length ? route[(running ? bar : earIndex) % route.length] : null;
  const root = useMemo(() => currentChord ? rootPitchClass(currentChord.name) : null, [currentChord]);
  const slots = mode === "fingerstyle" ? FINGER_PATTERNS[fingerPattern] : ARTICULATION;

  const click = useCallback((accent: boolean) => {
    const context = contextRef.current;
    if (!context || context.state !== "running") return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = accent ? 1120 : 760;
    gain.gain.setValueAtTime(accent ? 0.12 : 0.065, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.035);
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(); oscillator.stop(context.currentTime + 0.04);
  }, []);

  useEffect(() => {
    if (!running || roundActive || route.length < 2) { setRunning(false); return; }
    let cancelled = false;
    let count = 0;
    const totalBars = 8;
    const step = () => {
      if (cancelled) return;
      const nextPulse = count % units;
      const nextBar = Math.floor(count / units);
      setPulse(nextPulse);
      setBar(nextBar);
      click(nextPulse === 0);
      count += 1;
      if (count >= totalBars * units) {
        setRunning(false);
        setMessage(`Finished ${totalBars} bars in ${meter}.`);
        return;
      }
      timerRef.current = window.setTimeout(step, 60_000 / Math.max(40, Math.min(160, bpm)));
    };
    timerRef.current = window.setTimeout(step, 0);
    return () => { cancelled = true; if (timerRef.current !== null) window.clearTimeout(timerRef.current); timerRef.current = null; };
  }, [bpm, click, meter, route.length, roundActive, running, units]);

  useEffect(() => () => { if (timerRef.current !== null) window.clearTimeout(timerRef.current); if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => {}); }, []);

  const start = async () => {
    if (roundActive || route.length < 2) return;
    try {
      contextRef.current ??= new AudioContext();
      if (contextRef.current.state === "suspended") await contextRef.current.resume();
      setBar(0); setPulse(0); setMessage("Follow the click and change chord at each bar line."); setRunning(true);
    } catch { setMessage("Audio playback could not start. Check this browser’s audio permissions."); }
  };

  const playRoot = async () => {
    if (root === null) return;
    try {
      contextRef.current ??= new AudioContext();
      const context = contextRef.current;
      if (context.state === "suspended") await context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine"; oscillator.frequency.value = 261.6256 * 2 ** (root / 12);
      gain.gain.setValueAtTime(0.0001, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + 0.025); gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.75);
      oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.8);
      setMessage("Hum the root, then choose the pitch you heard before revealing the chord.");
    } catch { setMessage("The reference tone could not play in this browser."); }
  };

  const commitAnswer = () => {
    if (root === null || !answer) return;
    setRevealed(true);
    setMessage(answer === NOTE_NAMES[root] ? `That matches ${currentChord?.name ?? "the chord"}’s root.` : `The reference root was ${NOTE_NAMES[root]}. Try humming it once more.`);
  };

  return <section className={styles.root} aria-label="Rhythm, fingerstyle, articulation, and ear practice">
    <div><strong>Extended rhythm studio</strong><p>Use a meter-specific pulse, then coordinate chord changes with fingerstyle or strumming articulation. This short lab is separate from saved round scores.</p></div>
    <div className={styles.controls}>
      <label>Meter<select value={meter} onChange={(event) => onMeterChange(event.target.value as TrainerMeter)} disabled={running || roundActive}>{TRAINER_METERS.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Pulse BPM<input type="number" min="40" max="120" value={bpm} onChange={(event) => onBpmChange(Math.max(40, Math.min(120, Number(event.target.value) || 60)))} disabled={running || roundActive} /></label>
      <small>{trainerMeterDescription(meter)}</small>
    </div>
    <div className={styles.modes} role="group" aria-label="Practice mode">
      {([["fingerstyle", "Fingerstyle changes"], ["articulation", "Strum articulation"], ["ear", "Sing the root"]] as const).map(([value, label]) => <button className={`btn ${styles.mode}`} type="button" key={value} aria-pressed={mode === value} onClick={() => { setMode(value); setRevealed(false); setMessage(""); }} disabled={running}>{label}</button>)}
    </div>
    {mode !== "ear" ? <>
      <div className={styles.controls}>
        {mode === "fingerstyle" && <label>Picking pattern<select value={fingerPattern} onChange={(event) => setFingerPattern(event.target.value)} disabled={running}>{Object.keys(FINGER_PATTERNS).map((name) => <option key={name}>{name}</option>)}</select></label>}
        <button className="btn primary" type="button" onClick={() => void start()} disabled={running || roundActive || route.length < 2}>{running ? "Playing…" : "Start short practice"}</button>
        {running && <button className="btn ghost" type="button" onClick={() => setRunning(false)}>Stop</button>}
      </div>
      <div className={styles.current} aria-live="polite"><strong>{currentChord?.name ?? "Choose a route with at least two chords"}</strong> · bar {running ? bar + 1 : "—"} · pulse {running ? pulse + 1 : "—"}/{units}</div>
      <div className={styles.slots} aria-label="Current pattern">
        {slots.map((cue, index) => <span key={`${cue}-${index}`} className={`${styles.slot} ${running && index === (pulse * 2) % 8 ? styles.active : ""}`}><strong>{index + 1}</strong><small>{cue}</small></span>)}
      </div>
    </> : <>
      <div className={styles.current}><strong>Target hidden</strong> · listen, hum the chord root, and commit before reveal.</div>
      <div className={styles.answer}>
        <button className="btn" type="button" onClick={() => void playRoot()} disabled={root === null}>Play reference root</button>
        <label>Your pitch<select value={answer} onChange={(event) => { setAnswer(event.target.value); setRevealed(false); }}><option value="">Choose a note</option>{NOTE_NAMES.map((note) => <option key={note}>{note}</option>)}</select></label>
        <button className="btn primary" type="button" onClick={commitAnswer} disabled={!answer || root === null}>Commit and reveal</button>
        {revealed && <><strong>{currentChord?.name} · root {NOTE_NAMES[root!]}</strong><button className="btn ghost" type="button" onClick={() => { setEarIndex((index) => index + 1); setAnswer(""); setRevealed(false); setMessage("Next chord hidden. Listen, hum, then commit."); }}>Next hidden chord</button></>}
      </div>
    </>}
    <small role="status">{message || "Choose a practice mode. Microphone access is not used by this studio."}</small>
  </section>;
}
