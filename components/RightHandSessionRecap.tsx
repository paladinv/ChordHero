"use client";
import type { RecordingAnalysis } from "../lib/songRecordingAnalysis";
import { fullAcceptedRightHandTake, nextRightHandAction } from "../lib/rightHandSessionSummary";

export default function RightHandSessionRecap({ analysis, patternLength, title, loops, bpm, seconds, onLoop }: { analysis: RecordingAnalysis | null; patternLength: number; title: string; loops: number; bpm: number; seconds: number; onLoop: (start: number, end: number) => void }) {
  const accepted = fullAcceptedRightHandTake(analysis);
  const next = nextRightHandAction(analysis, patternLength, bpm, title);
  return <div className="right-hand-session-recap" aria-label="Session recap">
    <article><span className="label">Round completed</span><strong>{loops > 0 ? `${loops} complete pattern loop${loops === 1 ? "" : "s"} at ${bpm} BPM` : `Completed a ${seconds}-second round`}</strong><p>This records practice time. Your feel rating is separate from microphone-measured accuracy.</p></article>
    <article><span className="label">Latest microphone evidence</span><strong>{accepted ? `${analysis.timingScore}% accepted full-pattern timing` : "No accepted full-pattern measurement"}</strong><p>{accepted ? "Open the retained takes below for a selectable A/B comparison. Only matching reliable full takes are paired; disputed or partial takes stay out." : "A comparison needs two retained, accepted, reliable full takes with the same exact practice context and instrument setup."}</p></article>
    <article><span className="label">Timing issue</span><strong>{next.kind === "timing" ? next.evidence : "No timing hotspot has enough reliable evidence yet."}</strong></article>
    <article><span className="label">One next action</span><strong>{next.label}</strong><p>{next.evidence}</p><button type="button" onClick={() => onLoop(next.start, next.end)}>Prepare next drill</button></article>
  </div>;
}
