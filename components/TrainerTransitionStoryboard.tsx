"use client";

import { useEffect, useState } from "react";
import type { Chord } from "./ChordDiagram";
import ChordDiagram from "./ChordDiagram";

type Angle = "fretting" | "strumming" | "neck";
type Props = { angle: Angle; from: Chord | null; to: Chord | null; orientation: "left" | "right" };

const STEPS = ["Set the starting shape with light pressure.", "Release only the fingers that move; keep a shared pivot if there is one.", "Land near the fret wire, then check the strings without squeezing harder."];

export default function TrainerTransitionStoryboard({ angle, from, to, orientation }: Props) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (step >= 2) { setStep(0); setPlaying(false); }
      else setStep((value) => value + 1);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [playing, step]);
  const active = step === 0 ? from : to;
  const activeLabel = active?.name ?? "Choose two chords";
  return <div className={`trainer-transition-storyboard storyboard-${angle}`}>
    <div className="trainer-storyboard-frame" aria-live="polite">
      {angle === "strumming" ? <div className={`trainer-storyboard-strum ${playing ? "moving" : ""}`} aria-hidden="true"><span className="string-lines">||||||</span><span className="pick">◢</span><span className="motion-arrow">↕</span></div> : <div className={`trainer-storyboard-shape ${playing ? "moving" : ""}`}><strong>{activeLabel}</strong>{active ? <ChordDiagram chord={active} orientation={orientation} /> : <p>Choose a current chord and a target shape to animate this transition.</p>}</div>}
      <div className="trainer-storyboard-cue"><small>{angle === "fretting" ? "Fretting-hand view" : angle === "strumming" ? "Strumming-hand view" : "Neck-side view"} · step {step + 1}/3</small><strong>{STEPS[step]}</strong><span>{angle === "neck" ? "Keep fingertips arched and land just behind the fret." : angle === "strumming" ? "Keep the right hand moving while the fretting hand resets." : "Use the lightest pressure that gives a clean note."}</span></div>
    </div>
    <div className="trainer-storyboard-controls"><button className="btn primary" type="button" onClick={() => { setStep(0); setPlaying(true); }} disabled={playing || !from || !to}>Play 3-step animation</button><button className="btn" type="button" onClick={() => { setPlaying(false); setStep((value) => (value + 1) % 3); }}>Next cue</button><small>{from?.name ?? "—"} → {to?.name ?? "—"}</small></div>
    <small>Lightweight diagram-based storyboard; no remote video is loaded. Motion is CSS-only and stops when the guide closes.</small>
  </div>;
}
