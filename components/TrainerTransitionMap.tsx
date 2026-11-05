"use client";

import { useState } from "react";
import { addTrainerTransitionExclusion, removeTrainerTransitionExclusion, type TrainerChordNameLookup } from "../lib/trainerTransitionExclusions";
import styles from "./TrainerTransitionMap.module.css";

export type TrainerTransitionMapRecord = { clean: number; missed: number; needsWork: number; score: number; previousScore?: number };
export type TrainerTransitionBand = "strong" | "improving" | "weak";
export type TrainerTransitionGroups = Record<TrainerTransitionBand, Array<[string, TrainerTransitionMapRecord]>>;

export default function TrainerTransitionMap({ groups, ignored, chordNames, disabled, onReplay, onUpdate }: {
  groups: TrainerTransitionGroups;
  ignored: string[];
  chordNames: TrainerChordNameLookup;
  disabled: boolean;
  onReplay: (transition: string) => void;
  onUpdate: (transitions: string[]) => void;
}) {
  const [message, setMessage] = useState("");
  const ignore = (transition: string) => {
    const next = addTrainerTransitionExclusion(ignored, transition, chordNames);
    if (next !== ignored) { onUpdate(next); setMessage(`${transition} removed from adaptive recommendations; direct pair drills remain available.`); }
  };
  const restore = (transition: string) => {
    const next = removeTrainerTransitionExclusion(ignored, transition);
    if (next.length !== ignored.length) { onUpdate(next); setMessage(`${transition} restored to adaptive recommendations.`); }
  };
  return <>
    <div className="trainer-transition-map">
      {(Object.keys(groups) as TrainerTransitionBand[]).map((band) => <div key={band} className={`band-${band}`}><h3>{band}</h3>{groups[band].length ? groups[band].map(([transition, record]) => <div className={styles.row} key={transition}><button type="button" onClick={() => onReplay(transition)}>{transition}<small>{Math.round(record.score * 100)}%</small></button><button className="text-button" type="button" onClick={() => ignore(transition)} disabled={disabled} aria-label={`Mark ${transition} not relevant to my practice`}>Not relevant</button></div>) : <p>No tracked transitions here, or all are marked not relevant.</p>}</div>)}
    </div>
    {ignored.length > 0 && <details className={styles.ignored}><summary>Not relevant to my practice ({ignored.length})</summary>{ignored.map((transition) => <div key={transition}><span>{transition}</span><button className="text-button" type="button" onClick={() => restore(transition)} disabled={disabled}>Restore to adaptive practice</button></div>)}</details>}
    <p className="visually-hidden" role="status" aria-live="polite">{message}</p>
  </>;
}
