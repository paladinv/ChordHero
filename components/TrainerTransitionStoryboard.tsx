"use client";

import { useEffect, useState } from "react";
import type { Chord } from "./ChordDiagram";
import ChordDiagram from "./ChordDiagram";
import { useLocale } from "../lib/localeClient";
import { trainerGuidanceCopy } from "../lib/trainerGuidanceCopy";

type Angle = "fretting" | "strumming" | "neck";
type Props = { angle: Angle; from: Chord | null; to: Chord | null; orientation: "left" | "right" };

export default function TrainerTransitionStoryboard({ angle, from, to, orientation }: Props) {
  const { language } = useLocale();
  const copy = trainerGuidanceCopy(language);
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
  const activeLabel = active?.name ?? copy.chooseChords;
  const angleCue = angle === "neck" ? copy.focusNeck : angle === "strumming" ? copy.focusStrumming : copy.focusFretting;
  const stepCue = step === 0 ? copy.stepStart : step === 1 ? copy.stepPivot : copy.stepLand;
  const angleLabel = angle === "neck" ? copy.angleNeck : angle === "strumming" ? copy.angleStrumming : copy.angleFretting;
  return <div className={`trainer-transition-storyboard storyboard-${angle}`}>
    <div className="trainer-storyboard-frame" aria-live="polite">
      {angle === "strumming" ? <div className={`trainer-storyboard-strum ${playing ? "moving" : ""}`} aria-hidden="true"><span className="string-lines">||||||</span><span className="pick">◢</span><span className="motion-arrow">↕</span></div> : <div className={`trainer-storyboard-shape ${playing ? "moving" : ""}`}><strong>{activeLabel}</strong>{active ? <ChordDiagram chord={active} orientation={orientation} /> : <p>Choose a current chord and a target shape to animate this transition.</p>}</div>}
      <div className="trainer-storyboard-cue"><small>{angleLabel} · {step + 1}/3</small><strong>{stepCue}</strong><span>{angleCue}</span></div>
    </div>
    <div className="trainer-storyboard-controls"><button className="btn primary" type="button" onClick={() => { setStep(0); setPlaying(true); }} disabled={playing || !from || !to}>{copy.playStoryboard}</button><button className="btn" type="button" onClick={() => { setPlaying(false); setStep((value) => (value + 1) % 3); }}>{copy.nextCue}</button><small>{from?.name ?? "—"} → {to?.name ?? "—"}</small></div>
    <small>{copy.storyboardNotice}</small>
  </div>;
}
