"use client";

import dynamic from "next/dynamic";
import LocalizedCopy from "./LocalizedCopy";
import type { Chord } from "./ChordDiagram";
import type { FingeringChoice } from "../lib/trainerFeatures";
import type { GrowthCriteria } from "../lib/trainerGrowth";
import { retentionComparison } from "../lib/trainerEvidence";
import { matchingTrainerTransferBaseline, summarizeTrainerCueDependence, summarizeTrainerDiagnostics } from "../lib/trainerRoundDiagnostics";

const FingeringRoute = dynamic(() => import("./TrainerPracticePlanPanels").then((module) => module.FingeringRouteSummary), { ssr: false });
const RetentionResult = dynamic(() => import("./TrainerSelfReportTools").then((module) => module.RetentionResult), { ssr: false });
const SectionCheckpoint = dynamic(() => import("./TrainerOptionalTools").then((module) => module.SectionCheckpoint), { ssr: false });
const TensionSummary = dynamic(() => import("./TrainerOptionalTools").then((module) => module.TensionSummary), { ssr: false });
const GrowthRecap = dynamic(() => import("./TrainerGrowthTools").then((module) => module.RoundGrowthRecap), { ssr: false });

type Rating = "clean" | "missed" | "needsWork";
type Pace = number | "manual";
type Summary = { clean: number; missed: number; needsWork: number };
type Comparison = { currentRate: number | null; previousRate: number | null; previousPace?: Pace; pace: Pace; transition: { key: string; from: string; to: string } | null } | null;
type Tension = Record<number, "relaxed" | "tense">;
type Section = { section: string; length: number; pace: number; marked: boolean; onMark: () => void } | null;
type Goal = { from: string; to: string; progress: number; target: number } | null;
type ContextSetup = { length: number; pace: Pace; warmUp: boolean; strum: "none" | "down" | "downUp" | "island" | "shuffle"; rhythm: boolean };
type Retention = ReturnType<typeof retentionComparison>;
type RecapDetail = "brief" | "full";
type PriorRound = { drill: string; shapeIds?: string[]; sequence: string[]; ratings: Summary; ratedCoverage?: number; missTags?: Record<number, string[]> };

type Props = {
  detail: RecapDetail; summary: Summary; drill: string; pace: Pace; length: number; skippedCount: number; sequence: Chord[];
  choices: Record<string, FingeringChoice>; resolveId: (chord: Chord) => string; retention: Retention;
  effort: "comfortable" | "working" | "exhausting" | null; onEffort: (value: "comfortable" | "working" | "exhausting") => void;
  fresh: number; repeat: number; section: Section; tension: Tension; evidenceNote: string; rated: number;
  preConfidence: number; postConfidence: number; onPostConfidence: (value: number) => void;
  criteria: GrowthCriteria[]; checks: Record<number, Partial<Record<GrowthCriteria, boolean>>>; comparison: Comparison;
  flagged: Array<{ key: string; rating: Rating }>; ratingLabels: Record<Rating, string>; needsWorkLabel: string; missedLabel: string; recommended: string; onTakeaway: () => void;
  recoveries: number; goal: Goal; note: string; onNote: (value: string) => void; noteSaved: boolean; onSaveNote: () => void;
  nextPracticeSaved: boolean; onUndo: () => void; onQueue: () => void; onSchedule: () => void; onReset: () => void;
  coldTransferAvailable: boolean;
  contextSetup: ContextSetup; contextPace: Pace; contextRoute: Chord[]; strummingPrompts: Record<ContextSetup["strum"], string>;
  onStartContextRound: (setup: Partial<ContextSetup>, route: Chord[], label?: string) => void; contextTransferAvailable: boolean;
  completedRounds: PriorRound[]; shapeIds: string[]; cueTrail: string; feedback: Record<number, Rating>;
  onLoopFlagged: () => void; returnToFullAvailable: boolean; onReturnToFull: () => void;
};

export default function TrainerRoundRecap(props: Props) {
  const { detail, summary, drill, pace, length, skippedCount, sequence, choices, resolveId, retention, effort, onEffort, fresh, repeat, section, tension, evidenceNote, rated, preConfidence, postConfidence, onPostConfidence, criteria, checks, comparison, flagged, ratingLabels, needsWorkLabel, missedLabel, recommended, onTakeaway, recoveries, goal, note, onNote, noteSaved, onSaveNote, nextPracticeSaved, onUndo, onQueue, onSchedule, onReset, coldTransferAvailable, contextSetup, contextPace, contextRoute, strummingPrompts, onStartContextRound, contextTransferAvailable, completedRounds, shapeIds, cueTrail, feedback, onLoopFlagged, returnToFullAvailable, onReturnToFull } = props;
  const diagnostics = summarizeTrainerDiagnostics(completedRounds);
  const cueGroups = summarizeTrainerCueDependence(cueTrail, feedback);
  const transferBaseline = drill.startsWith("Cold transfer") ? matchingTrainerTransferBaseline(completedRounds, shapeIds) : null;
  const canColdTransfer = coldTransferAvailable && new Set(sequence.map((chord) => chord.name)).size > 1;
  const cueRated = cueGroups.reduce((total, group) => total + group.rated, 0);
  const currentRated = summary.clean + summary.needsWork + summary.missed;
  const startColdTransfer = async () => {
    const { buildColdTransferRoute } = await import("../lib/trainerRoundQuality");
    const route = buildColdTransferRoute(sequence);
    if (route.length < 2) return;
    const basePace = typeof contextPace === "number" ? contextPace : typeof contextSetup.pace === "number" ? contextSetup.pace : 6;
    onStartContextRound({ length: route.length, pace: basePace, warmUp: false }, route);
  };
  const startContextTransfer = async (mode: "tempo" | "strumming") => {
    if (contextRoute.length < 2) return;
    const { buildTrainerContextTransfer } = await import("../lib/trainerSessionTransfer");
    const transfer = buildTrainerContextTransfer(contextSetup, contextPace, contextRoute.length, mode, strummingPrompts);
    onStartContextRound(transfer.setup, [...contextRoute], transfer.label);
  };
  const analysis = <>
    <FingeringRoute sequence={sequence} choices={choices} resolveId={resolveId} />
    <RetentionResult value={retention} />
    <div className="trainer-effort-rating"><span className="label">Optional effort self-report</span><div role="group" aria-label="Effort rating"><button className={`btn ${effort === "comfortable" ? "selected" : ""}`} type="button" onClick={() => onEffort("comfortable")}>Comfortable</button><button className={`btn ${effort === "working" ? "selected" : ""}`} type="button" onClick={() => onEffort("working")}>Working</button><button className={`btn ${effort === "exhausting" ? "selected" : ""}`} type="button" onClick={() => onEffort("exhausting")}>Exhausting</button></div><small>This is separate from accuracy; leaving it blank is valid.</small></div>
    <div className="trainer-exposure-summary"><span>Fresh transitions: <strong>{fresh}</strong></span><span>Repeated / recovery exposures: <strong>{repeat}</strong></span></div>
    {section && <SectionCheckpoint {...section} />}
    <TensionSummary checks={tension} />
    <p className="trainer-evidence-note">{evidenceNote} Rated coverage: {rated}/{length}. Ratings are self-reported; no audio or timing measurement is implied.</p>
    <div className="trainer-phase-history"><strong>Transition diagnostics · self-reported</strong>{diagnostics.phases.filter((phase) => phase.total).map((phase) => <span key={phase.id}>{phase.label}: {phase.steady}/{phase.total} steady</span>)}{diagnostics.timing.total > 0 && <span>Timing: {diagnostics.timing.onBeat}/{diagnostics.timing.total} on beat · {diagnostics.timing.early} early · {diagnostics.timing.late} late</span>}{!diagnostics.phases.some((phase) => phase.total) && diagnostics.timing.total === 0 && <span>No phase or timing ratings yet.</span>}<small>Stage and beat marks come from player input; they are not measured from audio.</small></div>
    {cueRated > 0 && <div className="trainer-phase-history"><strong>Hint dependence · this round</strong>{cueGroups.filter((group) => group.rated).map((group) => <span key={group.stage}>{group.label}: {group.clean}/{group.rated} clean ({group.cleanRate}%)</span>)}</div>}
    {drill.startsWith("Cold transfer") && <div className="trainer-phase-history"><strong>First-attempt transfer · self-rated</strong><span>This no-preview attempt: {currentRated ? `${summary.clean}/${currentRated} clean (${Math.round(summary.clean / currentRated * 100)}%)` : "no changes rated"}</span>{transferBaseline && <span>Earlier guided route: {transferBaseline.ratings.clean}/{transferBaseline.ratings.clean + transferBaseline.ratings.missed + transferBaseline.ratings.needsWork} clean</span>}{!transferBaseline && <span>No comparable guided round yet.</span>}</div>}
    <div className="trainer-confidence-recap"><span>Before: <strong>{preConfidence}/5</strong></span><label>After<select value={postConfidence} onChange={(event) => onPostConfidence(Number(event.target.value))}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}/5</option>)}</select></label><span>Change: <strong>{postConfidence - preConfidence > 0 ? "+" : ""}{postConfidence - preConfidence}</strong></span></div>
    <GrowthRecap criteria={criteria} checks={checks} length={sequence.length} comparison={comparison} />
    {flagged.length > 0 && <div className="trainer-flagged"><span className="label">Flagged transitions</span><ul>{flagged.map((item, index) => <li key={`${item.key}-${index}`}>{item.key} — {ratingLabels[item.rating]}</li>)}</ul></div>}
  </>;
  return <div className="modal trainer-recap-modal" role="dialog" aria-modal="true" aria-labelledby="trainer-recap-title">
    <div className="modal-card">
      <span className="modal-badge">Round recap</span><h2 id="trainer-recap-title">Practice complete</h2>
      <div className="trainer-recap-counts"><span><strong>{summary.clean}</strong> <LocalizedCopy id="clean" /></span><span><strong>{summary.needsWork}</strong> {needsWorkLabel}</span><span><strong>{summary.missed}</strong> {missedLabel}</span></div>
      {skippedCount > 0 && <p className="trainer-unrated-summary">{skippedCount} change{skippedCount === 1 ? " was" : "s were"} skipped without a rating; skipped changes are not counted as misses.</p>}
      <p><strong>{drill}</strong> · {pace === "manual" ? "Manual pace" : `${pace}s base pace`} · {length} chords</p>
      {detail === "full" ? analysis : <details className="trainer-brief-details"><summary>Show detailed round analysis</summary>{analysis}</details>}
      <p className="trainer-recommendation"><strong>Recommended next:</strong> {recommended}</p>
      <button className="btn primary" type="button" onClick={onTakeaway}>Start this takeaway</button>
      {flagged.length > 0 && !drill.startsWith("Focused segment") && <button className="btn" type="button" onClick={onLoopFlagged}>Loop the difficult change with its neighbors</button>}
      {returnToFullAvailable && <button className="btn primary" type="button" onClick={onReturnToFull}>Return to the full sequence</button>}
      <p><strong>Recoveries:</strong> {recoveries}{goal ? ` · ${goal.from} → ${goal.to}: ${goal.progress}/${goal.target} clean reps` : ""}</p>
      <label className="trainer-round-note">Post-round note<textarea value={note} maxLength={500} onChange={(event) => onNote(event.target.value)} placeholder="What felt tense? What changed cleanly?" /></label>
      <button className="btn" type="button" onClick={onSaveNote} disabled={!note.trim() || noteSaved}>{noteSaved ? "Note saved" : "Save note locally"}</button>
      <div className="modal-actions"><button className="btn" type="button" onClick={onUndo}>Undo latest rating</button><button className="btn" type="button" onClick={onQueue}>{nextPracticeSaved ? "Next practice saved" : "Save next practice"}</button><button className="btn" type="button" onClick={onSchedule}>Schedule exact-route checks · 1/7 days</button><button className="btn primary" onClick={onReset}>Adjust and practice again</button><button className="btn ghost" onClick={onReset}>Close recap</button></div>
      {canColdTransfer && <button className="btn" type="button" onClick={() => void startColdTransfer()}>Run cold-transfer check · no route preview</button>}
      {contextTransferAvailable && <details className="trainer-context-transfer"><summary>Try this route in a new context</summary><p>Retest the same chord sequence without a preview. Ratings are still self-reported; this is a practice transfer, not an audio test.</p><div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => void startContextTransfer("tempo")}>Shift the pace</button><button className="btn" type="button" onClick={() => void startContextTransfer("strumming")}>Add a strumming pattern</button></div></details>}
      {nextPracticeSaved && <small className="trainer-save-confirmation" role="status">Saved locally: {drill} · {pace === "manual" ? "manual pace" : `${pace}s pace`} · available on your next Trainer visit.</small>}
    </div>
  </div>;
}
