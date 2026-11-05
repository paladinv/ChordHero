"use client";

import { useState } from "react";

type Rating = "clean" | "missed" | "needsWork";

const LABELS: Record<Rating, string> = { clean: "Clean", missed: "Missed", needsWork: "Needs work" };

export default function TrainerRatingControls({ chordName, rating, paused, onRate, onSkip, canSkip = true, onLearn, onResume, adaptivePacing, currentPace, plannedPace, onKeepPace }: { chordName: string; rating?: Rating; paused: boolean; onRate: (rating: Rating) => void; onSkip: () => void; canSkip?: boolean; onLearn: () => void; onResume: () => void; adaptivePacing: boolean; currentPace: number; plannedPace: number; onKeepPace: () => void }) {
  const [learning, setLearning] = useState(false);
  const paceChanged = adaptivePacing && rating && currentPace !== plannedPace;
  const formatPace = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}s`;
  return <>
    <span className="label">How was this change?</span>
    <small>Player-rated feedback only; the Trainer does not infer a clean chord from microphone audio.</small>
    {(["clean", "needsWork", "missed"] as Rating[]).map((value) => <button key={value} className={`btn trainer-rating rating-${value} ${rating === value ? "selected" : ""}`} onClick={() => onRate(value)} disabled={Boolean(rating) || paused} aria-pressed={rating === value}>{LABELS[value]}</button>)}
    <button className="btn ghost trainer-skip-rating" type="button" onClick={onSkip} disabled={Boolean(rating) || paused || !canSkip}>Skip without rating</button>
    <button className="btn ghost" type="button" onClick={() => { setLearning(true); onLearn(); }} disabled={Boolean(rating) || paused}>Not learned yet · open shape help</button>
    {learning && paused && <div className="trainer-learning-pause" role="status"><strong>Learning pause — no rating recorded</strong><span>Review {chordName} with the diagram or 3D hand, then retry the same change.</span><button className="btn primary" type="button" onClick={() => { setLearning(false); onResume(); }}>Resume and retry</button></div>}
    {rating && <span className="trainer-feedback-saved" aria-live="polite">Saved once for this change.</span>}
    {paceChanged && <aside className="trainer-adaptive-explanation" role="status"><strong>Why the pace changed</strong><span>{rating === "missed" ? "A missed change adds time for the next movement." : rating === "needsWork" ? "Needs-work feedback eases the next movement slightly." : "A clean streak moves the pace back toward your planned target."} Planned {formatPace(plannedPace)} · now {formatPace(currentPace)}.</span><button className="btn ghost" type="button" onClick={onKeepPace}>Keep this pace · stop auto-adjusting</button></aside>}
  </>;
}
