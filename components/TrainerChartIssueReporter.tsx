"use client";

import { useMemo, useState } from "react";
import type { Chord } from "./ChordDiagram";
import { chartIssueFromShape, type ChartIssueCategory, type ChartIssueReport } from "../lib/trainerLocalData";

type Shape = { id: string; chord: Chord; harmony: string; position: string };
type Props = { shape: Shape | null; reports: ChartIssueReport[]; tuning: string; capo: number; instrumentProfile: string; handedness: "right" | "left"; onAdd: (report: ChartIssueReport) => void; onDelete: (id: string) => void };
const CATEGORIES: Array<[ChartIssueCategory, string]> = [["wrong-fingering", "Fingering looks wrong"], ["wrong-harmony", "Harmony or notes are wrong"], ["unplayable", "Shape is not playable"], ["duplicate", "Duplicate catalog shape"], ["other", "Other"]];

export default function TrainerChartIssueReporter({ shape, reports, tuning, capo, instrumentProfile, handedness, onAdd, onDelete }: Props) {
  const [category, setCategory] = useState<ChartIssueCategory>("wrong-fingering");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const shapeReports = useMemo(() => reports.filter((report) => report.shapeId === shape?.id), [reports, shape?.id]);
  const submit = () => {
    if (!shape) return;
    onAdd(chartIssueFromShape({ id: shape.id, chord: shape.chord, harmony: shape.harmony, tuning, capo, instrumentProfile, handedness, category, note }));
    setNote(""); setMessage("Saved locally. Nothing was uploaded.");
  };
  const exportReports = () => {
    try {
      const blob = new Blob([JSON.stringify(reports, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "chord-hero-chart-issues.json"; anchor.click(); URL.revokeObjectURL(url); setMessage("Local chart issue report exported.");
    } catch { setMessage("Could not export the local report."); }
  };
  return <article className="trainer-chart-issue-card" aria-label="Flag chart issue">
    <span className="label">Catalog feedback · local only</span>
    <p>Flag a selected physical shape for your own review. The exact catalog ID, frets, fingers, and current setup are saved on this device; there is no automatic upload.</p>
    {shape ? <><strong>{shape.id} · {shape.chord.name} · {shape.position}</strong><label>Issue category<select value={category} onChange={(event) => setCategory(event.target.value as ChartIssueCategory)}>{CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Optional note<textarea maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="What should be checked?" /></label><button className="btn" type="button" onClick={submit}>Save chart issue locally</button></> : <p>Choose a catalog voicing above to flag its physical shape.</p>}
    {shapeReports.length > 0 && <details><summary>Reports for this shape ({shapeReports.length})</summary>{shapeReports.map((report) => <div className="trainer-chart-issue-row" key={report.id}><span>{report.shapeId} · {report.category} · {new Date(report.date).toLocaleDateString()}<small>{report.note || "No note"} · frets {report.frets.join(",")} · fingers {report.fingers.map((finger) => finger ?? "-").join(",")} · {report.tuning} · capo {report.capo} · {report.instrumentProfile} · {report.handedness}-handed</small></span><button className="btn ghost" type="button" onClick={() => onDelete(report.id)}>Delete</button></div>)}</details>}
    {reports.length > 0 && <div className="trainer-inline-actions"><button className="btn ghost" type="button" onClick={exportReports}>Export all local reports ({reports.length})</button><small>Exports JSON only when you choose it.</small></div>}
    {message && <small role="status">{message}</small>}
  </article>;
}
