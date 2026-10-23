"use client";

import { useEffect, useMemo, useState } from "react";
import { trainerSetupPreflight, troubleshootingBranches, tuningChoice, validateTrainerBackup, type PreflightInput, type TroubleshootingSymptom } from "../lib/trainerEnhancements";
import type { ChordLibraryItem } from "../lib/chords";

type Props = {
  preflight: PreflightInput;
  tuningId: string;
  customTuning: string;
  onStartChoice: (choice: "warmup" | "transition" | "full") => void;
  status: string;
  pauseRound: () => void;
  shape?: ChordLibraryItem | null;
};
type PitchInterpretation = ReturnType<typeof import("../lib/trainerPitchInterpretation").interpretCatalogShape>;

export default function TrainerEnhancementPanel({ preflight, tuningId, customTuning, onStartChoice, status, pauseRound, shape }: Props) {
  const tuning = useMemo(() => tuningChoice(tuningId, customTuning), [customTuning, tuningId]);
  const [interpretation, setInterpretation] = useState<PitchInterpretation | null>(null);
  const [pauseWhenHidden, setPauseWhenHidden] = useState(true);
  const issues = useMemo(() => trainerSetupPreflight({ ...preflight, songShapes: preflight.songShapes ?? preflight.availableShapes, tuning }), [preflight, tuning]);
  const blocked = issues.some((issue) => issue.severity === "error");
  const [backup, setBackup] = useState<ReturnType<typeof validateTrainerBackup> | null>(null);
  const [symptom, setSymptom] = useState<TroubleshootingSymptom>("buzzing");
  useEffect(() => {
    let active = true;
    setInterpretation(null);
    if (!shape) return () => { active = false; };
    import("../lib/trainerPitchInterpretation").then(({ interpretCatalogShape }) => { if (active) setInterpretation(interpretCatalogShape(shape, tuning, preflight.capo ?? 0)); });
    return () => { active = false; };
  }, [preflight.capo, shape, tuning]);
  useEffect(() => { try { setPauseWhenHidden(window.localStorage.getItem("chord-hero.trainer.visibility-policy.v1") !== "continue"); } catch {} }, []);
  useEffect(() => {
    try { window.localStorage.setItem("chord-hero.trainer.visibility-policy.v1", pauseWhenHidden ? "pause" : "continue"); } catch {}
  }, [pauseWhenHidden]);
  useEffect(() => { if (!pauseWhenHidden) return; const onVisibility = () => { if (document.visibilityState === "hidden" && (status === "running" || status === "countIn")) pauseRound(); }; document.addEventListener("visibilitychange", onVisibility); return () => document.removeEventListener("visibilitychange", onVisibility); }, [pauseRound, pauseWhenHidden, status]);
  return <>
    {status === "idle" && <section className="panel trainer-front-door" aria-labelledby="trainer-start-options">
      <p className="eyebrow">Choose your practice shape</p><h2 id="trainer-start-options">Start with the amount of focus you have today</h2>
      <details open={issues.some((issue) => issue.severity === "error")}><summary>Setup check and secondary tools</summary><div className="trainer-preflight" aria-live="polite"><strong>{issues.length ? "Review before starting" : "Setup looks available"}</strong>{issues.length ? <ul>{issues.map((issue) => <li key={issue.code}><strong>{issue.severity === "error" ? "Fix" : "Check"}:</strong> {issue.message} <small>{issue.fix}</small></li>)}</ul> : <p>At least two catalog shapes are available for this route.</p>}</div><label className="trainer-visibility-policy"><input type="checkbox" checked={pauseWhenHidden} onChange={(event) => setPauseWhenHidden(event.target.checked)} /> Auto-pause when this tab is hidden <small>Remaining count-in, interval, and benchmark time are saved. Turn this off to continue explicitly when you return.</small></label></details>
      <div className="trainer-start-options">
        <button className="btn" type="button" disabled={blocked} onClick={() => onStartChoice("warmup")}><strong>Quick warm-up</strong><small>1 minute · familiar shapes · gentle pace</small></button>
        <button className="btn primary" type="button" disabled={blocked} onClick={() => onStartChoice("transition")}><strong>Focused transition</strong><small>5 changes · one pair · repeat the movement</small></button>
        <button className="btn" type="button" disabled={blocked} onClick={() => onStartChoice("full")}><strong>Full practice</strong><small>Use the current level, route, and specialist options</small></button>
      </div>
    </section>}
    <details className="trainer-advanced-tools" open={status !== "idle"}>
      <summary>Practice support <span>Troubleshooting, tab behavior, and local backup</span></summary>
      <div className="trainer-support-grid">
        {interpretation && <article><span className="label">Sounding shape check</span><p><strong>Diagrammed:</strong> {interpretation.diagramName}<br /><strong>Sounding:</strong> {interpretation.soundingName}</p><small>{interpretation.verified ? `Calculated pitches from frets + tuning + capo: ${interpretation.pitches.join(", ")}` : "Unverified for this tuning/profile; calculated only, not measured audio."}</small></article>}
        <article><span className="label">Troubleshooting</span><label>What happened?<select value={symptom} onChange={(event) => setSymptom(event.target.value as TroubleshootingSymptom)}><option value="buzzing">Buzzing string</option><option value="muted">Accidental mute</option><option value="late">Late movement</option><option value="fatigue">Fatigue or tension</option></select></label><h3>{troubleshootingBranches[symptom].label}</h3><ul>{troubleshootingBranches[symptom].nextSteps.map((step) => <li key={step}>{step}</li>)}</ul><div className="trainer-inline-actions">{troubleshootingBranches[symptom].action !== "rest" && <a className="btn" href={troubleshootingBranches[symptom].action === "slow" ? "#trainer-workspace" : "#trainer-exploration"}>{troubleshootingBranches[symptom].action === "slow" ? "Open slower drill" : "Open shape drill"}</a>}</div></article>
        <article><span className="label">Tab behavior</span><label><input type="checkbox" checked={pauseWhenHidden} onChange={(event) => setPauseWhenHidden(event.target.checked)} /> Auto-pause on tab switch</label><p>{pauseWhenHidden ? "Active rounds pause and save their remaining time when the tab is hidden." : "Active rounds continue while this tab is hidden; return when ready."}</p><small>Preference is local to this device and does not restart an active round.</small></article>
        <article><span className="label">Trainer backup</span><p>Export and restore only the Trainer-owned local key. Song Library and other browser keys are never read or changed.</p><input type="file" accept="application/json,.json" aria-label="Choose Trainer backup" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 5_000_000) { setBackup({ accepted: 0, rejected: 1, validCollections: 0, warnings: ["This backup is larger than 5 MB and was not read."], payload: null, compatible: false }); event.currentTarget.value = ""; return; } try { setBackup(validateTrainerBackup(JSON.parse(await file.text()))); } catch { setBackup({ accepted: 0, rejected: 1, validCollections: 0, warnings: ["The file is not valid JSON."], payload: null, compatible: false }); } event.currentTarget.value = ""; }} />{backup && <div className="trainer-backup-preview" role="status"><strong>{backup.compatible ? "Backup preview ready" : "Backup needs attention"}</strong><p>{backup.accepted} recognized fields · {backup.rejected} unknown fields · {backup.validCollections} valid progress collections</p>{backup.warnings.map((warning) => <small key={warning}>{warning}</small>)}{backup.compatible && backup.payload && <button className="btn primary" type="button" disabled={status !== "idle"} onClick={() => { if (window.confirm("Replace current Trainer data only? Song Library stays untouched.")) { try { localStorage.setItem("chord-hero.trainer.v1", JSON.stringify(backup.payload)); window.location.reload(); } catch { setBackup({ ...backup, compatible: false, warnings: [...backup.warnings, "This browser could not save the Trainer backup locally."] }); } } }}>Confirm replace Trainer data</button>}</div>}</article>
      </div>
    </details>
  </>;
}
