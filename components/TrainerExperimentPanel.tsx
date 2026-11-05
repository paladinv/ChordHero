"use client";

import { useEffect, useMemo, useState } from "react";
import { compareTrainerExperimentArms, readTrainerExperimentArm, TRAINER_EXPERIMENT_ARM_KEY, type ExperimentArm } from "../lib/trainerLearningReview";

type Round = Parameters<typeof compareTrainerExperimentArms>[0][number];

export default function TrainerExperimentPanel({ rounds, locked, onRepeatRoute }: { rounds: Round[]; locked: boolean; onRepeatRoute: (arm: "A" | "B") => void }) {
  const [arm, setArm] = useState<ExperimentArm>("off");
  const comparison = useMemo(() => compareTrainerExperimentArms(rounds), [rounds]);
  const repeatableRoute = arm === "off" ? null : rounds.find((round) => round.experimentArm && round.experimentArm !== arm && round.shapeIds?.length === round.sequence.length && round.sequence.length >= 2) ?? null;
  useEffect(() => setArm(readTrainerExperimentArm(window.localStorage)), []);
  const choose = (next: ExperimentArm) => {
    try { next === "off" ? window.localStorage.removeItem(TRAINER_EXPERIMENT_ARM_KEY) : window.localStorage.setItem(TRAINER_EXPERIMENT_ARM_KEY, next); } catch {}
    setArm(next);
  };
  return <section className="trainer-experiment-panel" aria-label="Practice approach experiment">
    <div><span className="label">Practice experiment · local only</span><p>Tag a round A or B, keep its exact route and setup fixed, and change one approach at a time. Experimental ratings stay in history but do not update normal adaptive scores. Use the same-route button for the second arm.</p></div>
    <div className="trainer-inline-actions" role="group" aria-label="Experimental round assignment">
      {(["off", "A", "B"] as ExperimentArm[]).map((value) => <button key={value} className={`btn ${arm === value ? "selected" : ""}`} type="button" aria-pressed={arm === value} disabled={locked} onClick={() => choose(value)}>{value === "off" ? "Normal round" : `Arm ${value}`}</button>)}
    </div>
    {arm !== "off" && <button className="btn" type="button" disabled={locked || !repeatableRoute} onClick={() => onRepeatRoute(arm)}>Repeat same route as Arm {arm}{repeatableRoute ? ` · ${repeatableRoute.sequence.length} changes` : ""}</button>}
    {comparison ? <div className="trainer-learning-review" role="status"><strong>Personal learning review · {comparison.factor}</strong><p>A ({comparison.aLabel}): {Math.round(comparison.aRate * 100)}% clean across {comparison.aRated} ratings / {comparison.aRounds} rounds. B ({comparison.bLabel}): {Math.round(comparison.bRate * 100)}% across {comparison.bRated} ratings / {comparison.bRounds} rounds.</p><p>{comparison.difference > 0 ? `B is ahead by ${comparison.difference} points.` : comparison.difference < 0 ? `A is ahead by ${Math.abs(comparison.difference)} points.` : "The self-rated clean rates are tied."} {comparison.aRounds < 3 || comparison.bRounds < 3 ? "Directional only; repeat each arm for a steadier comparison." : "Repeated self-ratings; still a personal comparison, not proof of cause."}</p></div> : <small>Once both arms include the same physical route with at least 80% rated coverage, the review compares matched rounds where only tempo, preview, diagram, placement, or strumming differs.</small>}
  </section>;
}
