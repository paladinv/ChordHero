"use client";

import { useEffect, useState } from "react";
import TrainerAccessibilityControls from "./TrainerAccessibilityControls";

type Props = {
  metronomeOn: boolean;
  setMetronomeOn: (value: boolean) => void;
  subdivision: "change" | "quarter" | "eighth";
  setSubdivision: (value: "change" | "quarter" | "eighth") => void;
  volume: number;
  setVolume: (value: number) => void;
  silentPractice: boolean;
  haptic: boolean;
  supported: boolean;
  announcement: "off" | "status" | "chords";
  onHaptic: (value: boolean) => void;
  onAnnouncement: (value: "off" | "status" | "chords") => void;
  offsetRef: { current: { offsetMs: number; applyCalibration?: (milliseconds: number) => void } };
  onTestClick: () => void;
};

const OFFSET_KEY = "chord-hero.trainer.click-offset.v1";
const OFFSETS = [-120, -80, -40, 0, 40, 80, 120];

export default function TrainerMetronomeControls(props: Props) {
  const [offset, setOffset] = useState(0);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(OFFSET_KEY));
      if (Number.isFinite(saved) && OFFSETS.includes(saved)) {
        setOffset(saved);
        props.offsetRef.current.offsetMs = saved;
      }
    } catch { /* Timing is optional; retain the zero offset if storage is unavailable. */ }
    setLoaded(true);
  }, [props.offsetRef]);
  useEffect(() => {
    const current = props.offsetRef.current;
    current.applyCalibration = (value) => setOffset(OFFSETS.includes(value) ? value : 0);
    return () => { delete current.applyCalibration; };
  }, [props.offsetRef]);
  useEffect(() => {
    if (!loaded) return;
    props.offsetRef.current.offsetMs = offset;
    try { window.localStorage.setItem(OFFSET_KEY, String(offset)); } catch { /* Keep the current in-memory setting. */ }
  }, [loaded, offset, props.offsetRef]);

  return <div className="trainer-metronome">
    <label><input type="checkbox" checked={props.metronomeOn} onChange={(event) => props.setMetronomeOn(event.target.checked)} /> Metronome sound</label>
    <label>Subdivision
      <select value={props.subdivision} onChange={(event) => props.setSubdivision(event.target.value as Props["subdivision"])} disabled={!props.metronomeOn}>
        <option value="change">Chord changes only</option><option value="quarter">Every second</option><option value="eighth">Eighth-note pulse</option>
      </select>
    </label>
    <label>Volume <input type="range" min="0" max="0.6" step="0.05" value={props.volume} onChange={(event) => props.setVolume(Number(event.target.value))} disabled={!props.metronomeOn} aria-label="Metronome volume" /></label>
    <label>Click timing offset
      <select value={offset} onChange={(event) => { const value = Number(event.target.value); setOffset(value); props.offsetRef.current.offsetMs = value; }} aria-label="Metronome timing offset">
        {OFFSETS.map((value) => <option key={value} value={value}>{value > 0 ? `+${value}` : value} ms {value < 0 ? "early" : value > 0 ? "late" : "(centered)"}</option>)}
      </select>
      <button className="btn ghost" type="button" onClick={props.onTestClick}>Play test click</button>
      <small>Play the test click against a steady tap and nudge it early or late. This is a manual phase adjustment, not a device-latency measurement.</small>
    </label>
    {props.silentPractice && <strong className="trainer-silent-note">Silent mode is active: clicks, preview cues, and backing groove are suppressed.</strong>}
    <TrainerAccessibilityControls haptic={props.haptic} supported={props.supported} announcement={props.announcement} onHaptic={props.onHaptic} onAnnouncement={props.onAnnouncement} />
  </div>;
}
