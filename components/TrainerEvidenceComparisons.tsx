"use client";

import { useMemo, useState } from "react";
import { compareTrainerContextTransfer, EvidenceRound, reverseTransition, setupContexts, stableTempoRange, transitionEvidence } from "../lib/trainerEvidence";
import { trainerEvidenceStrength } from "../lib/trainerRoundQuality";

export default function TrainerEvidenceComparisons({ rounds, transitions }: { rounds: EvidenceRound[]; transitions: Record<string, { clean: number; missed: number; needsWork: number; score: number }> }) {
  const [key, setKey] = useState("");
  const keys = useMemo(() => Object.keys(transitions).filter((item) => !item.startsWith("Start ")).slice(-80), [transitions]);
  const selected = key || keys[0] || "";
  const current = useMemo(() => selected ? transitionEvidence(rounds, selected) : null, [rounds, selected]);
  const reverseKey = reverseTransition(selected);
  const reverse = useMemo(() => reverseKey ? transitionEvidence(rounds, reverseKey) : null, [rounds, reverseKey]);
  const route = rounds.find((round) => selected && round.sequence.slice(1).some((to, index) => `${round.sequence[index]} → ${to}` === selected));
  const routeKey = route && route.shapeIds?.length === route.sequence.length ? route.shapeIds.join("|") : "";
  const tempo = useMemo(() => stableTempoRange(rounds, routeKey || undefined), [rounds, routeKey]);
  const contexts = useMemo(() => routeKey ? setupContexts(rounds, routeKey) : [], [rounds, routeKey]);
  const transfer = useMemo(() => selected ? compareTrainerContextTransfer(rounds, selected) : null, [rounds, selected]);
  return <section className="trainer-evidence-comparisons" aria-label="Transition evidence">
    <h3>Transition evidence</h3>
    <article className="trainer-evidence-transfer"><strong>Focused drill → song transfer</strong>{transfer ? <><p>Same directed transition, physical chord shapes, tuning, capo, challenge, instrument, position, and pace:</p><div className="trainer-evidence-grid"><span><small>Isolated drill</small><b>{Math.round(transfer.isolatedRate * 100)}% clean · {transfer.isolatedAttempts} ratings</b></span><span><small>Song context</small><b>{Math.round(transfer.songRate * 100)}% clean · {transfer.songAttempts} ratings</b></span></div><p>{transfer.differencePoints < -10 ? "Song-context performance is " + Math.abs(transfer.differencePoints) + " points lower; try a short bridge drill in that section." : transfer.differencePoints > 10 ? "Song-context performance is " + transfer.differencePoints + " points higher; consider transferring that setup to another section." : "The self-rated clean rates are currently close across contexts."}</p><small>{transfer.provisional ? "Provisional: fewer than 5 ratings in at least one context." : "Repeated local self-ratings; a useful signal, not proof of cause."}</small></> : <p>Comparison appears after the same exact chord shapes and setup have been rated in both a focused drill and a song round. Older records without shape-level transition evidence are omitted.</p>}</article>
    <label>Directed change <select value={selected} onChange={(event) => setKey(event.target.value)}>{keys.map((item) => <option key={item}>{item}</option>)}</select></label>
    {current ? <div className="trainer-evidence-grid">
      <article><strong>{selected}</strong><p>{current.attempts} self-rated changes · {current.rate === null ? "No round-level sample" : `${Math.round(current.rate * 100)}% clean`}</p><small>{trainerEvidenceStrength(current.attempts)} · self-reported, not sensor-measured{current.interval ? ` · 95% interval ${Math.round(current.interval.low * 100)}–${Math.round(current.interval.high * 100)}%` : ""}</small></article>
      <article><strong>{reverseKey} (reverse)</strong><p>{reverse?.attempts ?? 0} self-rated changes · {reverse?.rate === null || !reverse ? "No round-level sample" : `${Math.round(reverse.rate * 100)}% clean`}</p><small>Directions remain separate; no pooling.</small></article>
    </div> : <p>Rate changes in completed rounds to build a comparison.</p>}
    <p><strong>Stable tempo:</strong> {tempo.paces ? `${tempo.paces[0]}–${tempo.paces[1]} seconds per change across ${tempo.count} qualifying exact-route rounds.` : `Provisional: ${tempo.count}/3 matching, adequately rated rounds. Mixed or unknown setup contexts are excluded.`}</p>
    <details><summary>Same physical route across setups</summary>{contexts.length ? <ul>{contexts.slice(0, 8).map((item) => <li key={item.id}>{item.tuning} · capo {item.capo ?? "unknown"} · {item.profile} · {item.challenge} · position {item.position} — {Math.round(item.accuracy * 100)}% clean, {item.pace === "manual" ? "manual" : `${item.pace}s`}</li>)}</ul> : <p>Exact physical shape route context is not available yet.</p>}</details>
  </section>;
}
