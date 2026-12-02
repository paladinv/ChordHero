"use client";

import { useState } from "react";
import type { PracticeAssignment, PracticeResult } from "../lib/practicePlatform";
import { createRightHandAssignmentPacket, createRightHandAssignmentReport, parseRightHandAssignmentPacket, parseRightHandAssignmentReport, type RightHandAssignmentReport } from "../lib/rightHandTeacherExchange";
import { updatePracticePlatformState } from "../lib/practicePlatform";
import { RIGHT_HAND_EXERCISES, type RightHandExercise } from "../lib/rightHandExercises";

type Props = { assignments: readonly PracticeAssignment[]; events: readonly PracticeResult[]; onSelectExercise?: (exercise: RightHandExercise) => void };
const knownExerciseIds = new Set(RIGHT_HAND_EXERCISES.map((exercise) => exercise.id));

function downloadJSON(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function RightHandAssignmentExchange({ assignments, events, onSelectExercise }: Props) {
  const allRightHandAssignments = assignments.filter((assignment) => assignment.area === "rightHand");
  const rightHandAssignments = allRightHandAssignments.slice(-20).reverse();
  const [selectedId, setSelectedId] = useState(rightHandAssignments[0]?.id ?? "");
  const [report, setReport] = useState<RightHandAssignmentReport | null>(null);
  const [message, setMessage] = useState("");
  const selected = rightHandAssignments.find((assignment) => assignment.id === selectedId) ?? rightHandAssignments[0];

  const exportAssignment = (assignment: PracticeAssignment) => {
    try {
      downloadJSON("right-hand-assignment.json", createRightHandAssignmentPacket(assignment, undefined, knownExerciseIds));
      setMessage("Assignment packet exported. It contains the drill and goals only—not student identity, recordings, or feedback.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Assignment packet could not be exported."); }
  };
  const importAssignment = async (file?: File) => {
    setMessage("");
    if (!file || file.size > 64 * 1024) { setMessage("Choose an assignment packet no larger than 64 KB."); return; }
    try {
      const assignment = parseRightHandAssignmentPacket(await file.text(), knownExerciseIds);
      if (allRightHandAssignments.some((item) => item.id === assignment.id)) { setMessage("This assignment ID is already on this device. Nothing was changed."); return; }
      updatePracticePlatformState((current) => ({ ...current, assignments: [...current.assignments, assignment] }));
      setSelectedId(assignment.id);
      setMessage(`“${assignment.title}” was added locally. The sender and packet are not identity-verified.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Assignment packet could not be imported."); }
  };
  const exportProgress = (assignment: PracticeAssignment) => {
    try {
      downloadJSON("right-hand-assignment-progress.json", createRightHandAssignmentReport(assignment, events, undefined, knownExerciseIds));
      setMessage("A privacy-limited progress report was exported. It contains no learner name, audio, recording IDs, notes, or links.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Progress report could not be exported."); }
  };
  const reviewReport = async (file?: File) => {
    setReport(null); setMessage("");
    if (!file || file.size > 64 * 1024) { setMessage("Choose a progress report no larger than 64 KB."); return; }
    try {
      const next = parseRightHandAssignmentReport(await file.text(), knownExerciseIds);
      setReport(next);
      setMessage(allRightHandAssignments.some((item) => item.id === next.assignmentId) ? "Report validated for a saved assignment. It remains a self-reported file, not a verified identity or recording." : "Report format is valid, but its assignment ID is not on this device. Import that assignment first to confirm the match.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Progress report could not be read."); }
  };

  return <details className="right-hand-assignment-exchange">
    <summary>Share an assignment or review progress</summary>
    <p>Move a small assignment/report file between teacher and student devices. This is a manual workflow: files are not signed, identity-verified, or sent to an account.</p>
    <label>Import assignment from teacher<input type="file" accept="application/json,.json" onChange={(event) => { void importAssignment(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label>
    {rightHandAssignments.length ? <>
      <div className="learning-actions"><label>Assignment for progress report<select value={selected?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)}>{rightHandAssignments.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>{selected ? <button type="button" onClick={() => exportProgress(selected)}>Export selected progress report</button> : null}</div>
      <ul className="teacher-assignment-share-list">{rightHandAssignments.map((assignment) => <li key={assignment.id}><span><strong>{assignment.title}</strong><small>{assignment.lessonSteps?.length ? `${assignment.lessonSteps.length}-step lesson · ordered drills · ` : ""}{assignment.targetMinutes} min · {assignment.targetTempo ?? "—"} BPM · {assignment.targetScore ?? "—"}% timing goal</small></span><div>{onSelectExercise && (assignment.lessonSteps?.length ? assignment.lessonSteps : assignment.itemId ? [{ itemId: assignment.itemId }] : []).map((step, index) => { const exercise = RIGHT_HAND_EXERCISES.find((item) => item.id === step.itemId); return exercise ? <button type="button" key={`${step.itemId}-${index}`} onClick={() => onSelectExercise(exercise)}>Open step {index + 1}</button> : null; })}<button type="button" onClick={() => exportAssignment(assignment)}>Export assignment</button></div></li>)}</ul>
    </> : <p>Create an assignment above before sharing it.</p>}
    <label>Review student progress report<input type="file" accept="application/json,.json" onChange={(event) => { void reviewReport(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label>
    {report ? <section className="assignment-report-preview" aria-label="Imported assignment report preview"><strong>{report.assignmentTitle}</strong><p>{(report.practiceSeconds / 60).toFixed(1)} practice minutes · {report.sessionCount} sessions · {report.acceptedTakes.length} accepted recorded takes</p>{report.stepProgress?.length ? <ol className="teacher-lesson-progress">{report.stepProgress.map((step, index) => <li key={`${step.itemId}-${index}`}><strong>{RIGHT_HAND_EXERCISES.find((item) => item.id === step.itemId)?.title ?? step.itemId}</strong><span className={step.goalMet ? "lesson-goal-met" : "lesson-goal-pending"}>{step.goalMet ? "Goal met" : "Goal not yet met"}</span> · {step.practiceSeconds}s · {step.acceptedTakeCount} accepted takes{step.bestScore === undefined ? "" : ` · best ${step.bestScore}%`}{step.targetTempo === undefined ? "" : ` · target ${step.targetTempo} BPM`}{step.checkpoint ? <small>{step.checkpoint}</small> : null}</li>)}</ol> : null}{report.acceptedTakes.length ? <div className="timing-table-wrap"><table><caption>Student-submitted recorded timing results</caption><thead><tr><th>Date</th><th>Tempo</th><th>Timing score</th><th>Matched attacks</th></tr></thead><tbody>{report.acceptedTakes.slice(-12).reverse().map((take, index) => <tr key={`${take.practisedAt}-${index}`}><td>{new Date(take.practisedAt).toLocaleDateString()}</td><td>{take.tempo ?? "—"}</td><td>{take.score}%</td><td>{take.timingEvidenceCount ?? "—"}{take.expectedTimingCount === undefined ? "" : ` / ${take.expectedTimingCount}`}</td></tr>)}</tbody></table></div> : <p>No accepted recorded takes in this report. Practice time is shown separately from scored evidence.</p>}<small>Imported report measurements cannot verify the student&apos;s identity, source audio, or that the assignment was performed.</small></section> : null}
    <p role="status">{message}</p>
  </details>;
}
