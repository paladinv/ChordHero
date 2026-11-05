"use client";

import type { WeeklyPlan, FingeringChoice } from "../lib/trainerFeatures";
import type { Chord } from "./ChordDiagram";

export function FingeringRouteSummary({ sequence, choices, resolveId }: { sequence: Chord[]; choices: Record<string, FingeringChoice>; resolveId: (chord: Chord) => string }) {
  const cues = Array.from(new Map(sequence.map((chord) => [chord.name, `${chord.name}: ${choices[resolveId(chord)] === "alternate-text" ? "alternate textual cue" : "diagrammed fingering"}`])).values());
  return <p><strong>Preferred fingering cues:</strong> {cues.join(" · ") || "No saved cue preferences for this route."}</p>;
}

export function PerformanceConfidenceCard({ score, hasEvidence, transition, rhythm, tension, checklist, appliedWeights, clean, rated, interval, attempts, formatPercent, onLoadStarter, disabled }: { score: number | null; hasEvidence: boolean; transition: number | null; rhythm: number | null; tension: number | null; checklist: number | null; appliedWeights: Partial<Record<"transition" | "rhythm" | "tension" | "readiness", number>>; clean: number; rated: number; interval: { low: number; high: number } | null; attempts: number; formatPercent: (value: number) => string; onLoadStarter: () => void; disabled: boolean }) {
  const label = (value: number | null, key: "transition" | "rhythm" | "tension" | "readiness") => value === null ? "No self-report" : `${formatPercent(value / 100)} · ${appliedWeights[key] ?? 0}% weight`;
  return <article className="trainer-confidence-card">
    <span className="label">Performance confidence</span><strong className="trainer-confidence-score">{!hasEvidence || score === null ? "Not enough ratings" : `${score}/100`}</strong><progress max={100} value={score ?? 0} />
    <div className="trainer-confidence-breakdown"><span>Transitions <b>{label(transition, "transition")}</b></span><span>Rhythm <b>{label(rhythm, "rhythm")}</b></span><span>Relaxation <b>{label(tension, "tension")}</b></span><span>Readiness checklist <b>{label(checklist, "readiness")}</b></span></div>
    <p><strong>Self-reported transition evidence:</strong> {clean}/{rated} clean. {interval ? `Wilson 95% interval ${formatPercent(interval.low)}–${formatPercent(interval.high)}.` : "Interval unavailable until a transition is rated."}</p>
    <small>Base weights: transitions 35%, rhythm 25%, relaxation 15%, readiness 25%. Missing dimensions are shown as “No self-report” and excluded; the remaining weights are proportionally renormalized. Rhythm is inferred only from self-rated rounds or prior local notes; relaxation and readiness are self-reported. No audio, timing, or physical tension is measured. Rated attempts: {attempts} in this round.</small>
    {!hasEvidence && <button className="btn" type="button" onClick={onLoadStarter} disabled={disabled}>Load starter drill</button>}
  </article>;
}

export function FingeringPreferencePanel({ chord, choice, alternate, scores, onChoice, onScore }: { chord: string | null; choice: FingeringChoice; alternate: string; scores: { standard: number; alternate: number }; onChoice: (choice: FingeringChoice) => void; onScore: (side: "standard" | "alternate") => void }) {
  return <article>
    <span className="label">Alternate-fingering A/B · preferred cue: {choice === "diagrammed" ? "diagrammed" : "alternate text"}</span>
    <p><strong>A · standard:</strong> {chord ? `Use the diagrammed fingering for ${chord}.` : "Choose a guide chord."}</p>
    <p><strong>B · alternate textual cue:</strong> {alternate}</p>
    <div className="trainer-inline-actions"><button className={`btn ${choice === "diagrammed" ? "selected" : ""}`} type="button" aria-pressed={choice === "diagrammed"} onClick={() => onChoice("diagrammed")}>Prefer diagrammed cue</button><button className={`btn ${choice === "alternate-text" ? "selected" : ""}`} type="button" aria-pressed={choice === "alternate-text"} onClick={() => onChoice("alternate-text")}>Prefer alternate text</button></div>
    <div className="trainer-ab-scores"><button type="button" onClick={() => onScore("standard")}>A clean · {scores.standard}</button><button type="button" onClick={() => onScore("alternate")}>B clean · {scores.alternate}</button></div>
    <small>Preference is local and bounded. Alternate guidance is prose only; no unsupported finger geometry is shown. A/B counts last only for this open Trainer session.</small>
  </article>;
}

export function WeeklyPlanPanel({ plans, preference, onSelect }: { plans: WeeklyPlan[]; preference: "comfort" | "challenge"; onSelect: (style: "comfort" | "challenge") => void }) {
  return <article className="trainer-weekly-plans">
    <span className="label">Weekly practice options</span><p>Based on weak-transition counts, recent self-ratings, and fatigue evidence.</p>
    <div className="trainer-inline-actions">{plans.map((plan) => <button key={plan.style} className={`btn ${preference === plan.style ? "selected" : ""}`} type="button" aria-pressed={preference === plan.style} onClick={() => onSelect(plan.style)}>{plan.title} · use adaptive style</button>)}</div>
    <div className="trainer-inline-actions">{plans.map((plan) => <section key={`${plan.style}-days`}><strong>{plan.title}</strong><p>{plan.rationale}</p><ol>{plan.days.map((day) => <li key={day}>{day}</li>)}</ol></section>)}</div>
    <small>Selecting an option updates the existing adaptive style preference only; it does not add a separate storage system or change notifications.</small>
  </article>;
}
