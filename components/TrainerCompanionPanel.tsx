"use client";

import { useState } from "react";
import type { ChangeEvent, RefObject } from "react";
import type { Chord } from "./ChordDiagram";
import type { TrainerVoicingTrialContext, TrainerVoicingTrialRound } from "../lib/trainerVoicingTrial";
import dynamic from "next/dynamic";
import LocalizedCopy from "./LocalizedCopy";
import DeferredDetails from "./DeferredDetails";
const LazyLocalPractice = dynamic(() => import("./TrainerLocalPractice"), { ssr: false });
const LazyFurtherPractice = dynamic(() => import("./TrainerFurtherPractice"), { ssr: false });
const LazyGeographyDrills = dynamic(() => import("./TrainerGeographyDrills"), { ssr: false });
const LazyStrumTimingLab = dynamic(() => import("./TrainerStrumTimingLab"), { ssr: false });
const LazyTriadNavigator = dynamic(() => import("./TrainerTriadNavigator"), { ssr: false });
const LazyTuningVoicingCatalog = dynamic(() => import("./TrainerTuningVoicingCatalog"), { ssr: false });
const LazySoundQualityLab = dynamic(() => import("./TrainerSoundQualityLab"), { ssr: false });
const LazyChallengeShare = dynamic(() => import("./TrainerChallengeSharePanel"), { ssr: false });

type Take = { id: string; kind: "audio" | "video"; url: string; blob: Blob; durationSeconds: number; bytes: number };
type Pattern = "late" | "muted" | "barreFatigue" | "tension";
type ReadinessKey = "chords" | "transitions" | "rhythm" | "runThrough";
type Round = { ratings: { clean: number }; ratedCoverage?: number; sequence: string[]; pace: number | "manual" };
type SessionComparison = { first: Round | null; last: Round | null; excluded: number };
type Props = {
  state: {
    captureKind: "audio" | "video"; recording: boolean; takes: Take[]; captureMessage: string;
    mistakeReport: Record<Pattern, boolean>; mistakeLabels: Record<Pattern, string>; mistakeRanking: Array<[Pattern, number]>;
    readiness: { label: string; checks: Record<ReadinessKey, boolean> }; readinessDone: number;
    discomfort: "none" | "mild" | "moderate" | "strong"; discomfortGuidance: string; settingsLocked: boolean;
    coachNotes: string; shareCode: string; shareOmittedCount: number; tuningLabel: string; shareMessage: string;
    skillTree: Array<{ label: string; ready: boolean }>; weakTransitionCount: number;
    comparison: SessionComparison; sessionTension: string; status: string; sessionSaved: boolean; songId: string; songTitle: string; setup: object; catalogRoute: Chord[]; adaptivePreference: "comfort" | "challenge"; completedRounds: TrainerVoicingTrialRound[]; bpm: number; trialContext: TrainerVoicingTrialContext;
  };
  actions: {
    setCaptureKind: (kind: "audio" | "video") => void; startCapture: () => void; stopCapture: () => void; clearTakes: () => void;
    setMistakeReport: (next: Record<Pattern, boolean>) => void; saveMistakeReport: () => void;
    updateReadinessLabel: (label: string) => void; updateReadiness: (key: ReadinessKey, value: boolean) => void;
    setDiscomfort: (value: "none" | "mild" | "moderate" | "strong") => void; setRestPrompt: (value: string) => void; pauseRound: () => void;
    setPace: (value: number) => void; setRoundLength: (value: number) => void; setSilentPractice: (value: boolean) => void; setShareMessage: (value: string) => void;
    setCoachNotes: (value: string) => void; exportTeacherChallenge: () => void; prepareShareCode: () => void; importShareCode: (code: string) => boolean;
    downloadOfflinePack: () => void; importOfflinePack: (file?: File) => void; saveSessionComparison: () => void; setSessionTension: (value: string) => void;
    offlinePackFileRef: RefObject<HTMLInputElement>; setAdaptivePreference: (value: "comfort" | "challenge") => void; applySetup: (value: object) => boolean;
    startVoicingTrial: (route: Chord[], label: string) => void;
  };
};

const READINESS_ITEMS: Array<[ReadinessKey, string]> = [["chords", "Chord shapes learned"], ["transitions", "Transitions clean"], ["rhythm", "Rhythm stable"], ["runThrough", "Full run-through complete"]];

export default function TrainerCompanionPanel({ state: s, actions: a }: Props) {
  const [sharePanelOpen, setSharePanelOpen] = useState(false);
  const change = (event: ChangeEvent<HTMLInputElement>, key: Pattern) => a.setMistakeReport({ ...s.mistakeReport, [key]: event.target.checked });
  const rate = (round: Round) => Math.max(1, round.ratedCoverage ? Math.round(round.sequence.length * round.ratedCoverage / 100) : 0);
  return <section className="panel trainer-companion" aria-label="Practice companion">
    <div className="panel-header"><div><p className="eyebrow">Practice companion</p><h2>Capture the attempt, spot the pattern, and leave with a plan.</h2></div><button className="btn" type="button" onClick={() => window.print()}>Print practice sheet</button></div>
    <div className="trainer-companion-grid">
      <article className="trainer-capture-card"><span className="label">Private two-take comparison</span><p>Record up to 45 seconds or 8 MB. Takes stay only in this tab and are never uploaded.</p><div className="trainer-inline-actions"><label>Capture<select value={s.captureKind} onChange={(event) => a.setCaptureKind(event.target.value as "audio" | "video")} disabled={s.recording}><option value="audio">Audio</option><option value="video">Video + audio</option></select></label><button className="btn primary" type="button" onClick={a.startCapture} disabled={s.recording}>{s.recording ? "Recording…" : "Start recording"}</button><button className="btn" type="button" onClick={a.stopCapture} disabled={!s.recording}>Stop</button><button className="btn ghost" type="button" onClick={a.clearTakes} disabled={!s.takes.length || s.recording}>Clear takes</button></div><small className="trainer-status-message" aria-live="polite">{s.captureMessage}</small><div className="trainer-take-grid">{s.takes.length ? s.takes.map((take, index) => <div key={take.id}><strong>Take {s.takes.length - index}</strong><small>{take.durationSeconds}s · {(take.bytes / 1_000_000).toFixed(1)} MB</small>{take.kind === "video" ? <video controls playsInline preload="metadata" src={take.url} /> : <audio controls preload="metadata" src={take.url} />}</div>) : <p>No local takes yet. Record twice to compare timing, clarity, and tension.</p>}</div></article>
      <article><span className="label">Mistake patterns</span><p>Log what happened so recurring causes remain separate from chord accuracy.</p><div className="trainer-check-list">{(Object.keys(s.mistakeLabels) as Pattern[]).map((key) => <label key={key}><input type="checkbox" checked={s.mistakeReport[key]} onChange={(event) => change(event, key)} /> {s.mistakeLabels[key]}</label>)}</div><button className="btn" type="button" onClick={a.saveMistakeReport} disabled={!Object.values(s.mistakeReport).some(Boolean)}>Log selected patterns</button><p className="trainer-pattern-summary"><strong>Most frequent:</strong> {s.mistakeRanking[0]?.[1] ? `${s.mistakeLabels[s.mistakeRanking[0][0]]} (${s.mistakeRanking[0][1]})` : "No patterns logged yet."}</p></article>
      <article><span className="label">Song readiness checklist</span><label>Song or set<input key={s.readiness.label} defaultValue={s.readiness.label} maxLength={80} onBlur={(event) => a.updateReadinessLabel(event.target.value)} /></label><div className="trainer-check-list">{READINESS_ITEMS.map(([key, label]) => <label key={key}><input type="checkbox" checked={s.readiness.checks[key]} onChange={(event) => a.updateReadiness(key, event.target.checked)} /> {label}</label>)}</div><progress max={4} value={s.readinessDone} /><strong>{s.readinessDone}/4 ready</strong></article>
      <article><span className="label">Comfort check</span><label>How does your playing hand feel?<select value={s.discomfort} onChange={(event) => { const next = event.target.value as typeof s.discomfort; a.setDiscomfort(next); if (next === "moderate" || next === "strong") { a.setRestPrompt("Discomfort marked. Stop, release the instrument, and rest before deciding whether to continue."); if (s.status === "running" || s.status === "countIn") a.pauseRound(); } }}><option value="none">Comfortable</option><option value="mild">Mild discomfort</option><option value="moderate">Moderate discomfort</option><option value="strong">Strong discomfort</option></select></label><p className={`trainer-comfort-guidance comfort-${s.discomfort}`}>{s.discomfortGuidance}</p>{s.discomfort !== "none" && <button className="btn" type="button" disabled={s.settingsLocked} onClick={() => { a.setPace(8); a.setRoundLength(5); a.setSilentPractice(true); a.setShareMessage("Loaded a five-change, silent, eight-second alternative."); }}>Load gentler alternative</button>}</article>
      <article><span className="label">Teacher / coach notes</span><textarea maxLength={1000} value={s.coachNotes} onChange={(event) => a.setCoachNotes(event.target.value)} placeholder="Focus cue, target tempo, or feedback for the next attempt…" /><div className="trainer-inline-actions"><button className="btn" type="button" onClick={a.exportTeacherChallenge}>Export full challenge JSON</button><button className="btn" type="button" onClick={() => { a.prepareShareCode(); setSharePanelOpen(true); }}>Prepare scannable QR</button></div>{s.shareCode && sharePanelOpen && <LazyChallengeShare code={s.shareCode} omittedCount={s.shareOmittedCount} onImportCode={a.importShareCode} />}</article>
      <article><span className="label">Offline practice pack</span><p>Download the current chord route, strumming cue, coach notes, tuning label ({s.tuningLabel}), and capo reminder for another offline session.</p><div className="trainer-inline-actions"><button className="btn" type="button" onClick={a.downloadOfflinePack}>Download pack</button><button className="btn" type="button" onClick={() => a.offlinePackFileRef.current?.click()} disabled={s.settingsLocked}>Import pack</button></div><input ref={a.offlinePackFileRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={(event) => a.importOfflinePack(event.target.files?.[0])} /><small>{s.shareMessage}</small></article>
      <article className="trainer-skill-tree-card"><span className="label">Skill tree</span><ol className="trainer-skill-tree">{s.skillTree.map((skill, index) => <li key={skill.label} className={skill.ready ? "ready" : "next"}><span>{index + 1}</span><strong>{skill.label}</strong><small>{skill.ready ? "Ready" : index === s.skillTree.findIndex((item) => !item.ready) ? "Next focus" : "Building"}</small></li>)}</ol><p>{s.weakTransitionCount ? `${s.weakTransitionCount} weak transitions currently feed adaptive rounds.` : "Rate transitions to make the pathway more personal."}</p></article>
      <article><span className="label">Session comparison</span>{s.comparison.first && s.comparison.last ? <div className="trainer-session-compare"><span><small>First comparable</small><strong>{s.comparison.first.ratings.clean}/{rate(s.comparison.first)} clean</strong></span><span><small>Latest comparable</small><strong>{s.comparison.last.ratings.clean}/{rate(s.comparison.last)} clean</strong></span><span><small>Planned pace</small><strong>{s.comparison.last.pace === "manual" ? "Manual" : `${s.comparison.last.pace}s`}</strong></span><p>These rounds match route shapes and practice conditions (pace, tuning, capo, challenge, diagram, preview, assistance, and rhythm). Effort is self-report, not performance evidence.</p></div> : <p>No comparable pair yet. Complete two rounds with at least 80% rated coverage and the same exact route and practice conditions: pace, tuning, capo, challenge, diagram, preview, assistance, and rhythm.</p>}{s.comparison.excluded > 0 && <small>{s.comparison.excluded} other rounds not selected; only the earliest and latest genuinely comparable rounds are shown.</small>}<label>Today&apos;s tension note<input maxLength={120} value={s.sessionTension} onChange={(event) => a.setSessionTension(event.target.value)} placeholder="Relaxed after the second transition" /></label><button className="btn" type="button" onClick={a.saveSessionComparison} disabled={s.status !== "complete" || s.sessionSaved}>{s.sessionSaved ? "Session saved" : "Save completed session"}</button></article>
    </div>
    <DeferredDetails className="trainer-advanced-tools" summary={<>My shapes &amp; setup <span>Local ChordLab practice, route estimate, song snapshots, adaptive preference</span></>}><LazyLocalPractice songId={s.songId} songTitle={s.songTitle} setup={s.setup} settingsLocked={s.settingsLocked} preference={s.adaptivePreference} onApply={a.applySetup} onPreference={a.setAdaptivePreference} catalogRoute={s.catalogRoute} /></DeferredDetails>
    <DeferredDetails className="trainer-advanced-tools" summary={<>Transition lab <span>Effort estimates, physical-voicing A/B, landing holds, grooves, and ear practice</span></>}><LazyFurtherPractice route={s.catalogRoute} setup={s.setup} rounds={s.completedRounds} trialContext={s.trialContext} onStartVoicingTrial={a.startVoicingTrial} /></DeferredDetails>
    <DeferredDetails className="trainer-advanced-tools" summary={<>Fretboard &amp; interval lab <span>Note locations, melodic interval recognition, and same-string maps</span></>}><LazyGeographyDrills route={s.catalogRoute} setup={s.setup} /></DeferredDetails>
    <DeferredDetails className="trainer-advanced-tools" summary={<>Strum timing check <span>Optional local microphone onset analysis</span></>}><LazyStrumTimingLab setup={s.setup} roundStatus={s.status} /></DeferredDetails>
    <DeferredDetails className="trainer-advanced-tools" summary={<>Acoustic quality checks <span>Sequential string balance and clean damping · optional mic</span></>}><LazySoundQualityLab roundStatus={s.status} /></DeferredDetails>
    <DeferredDetails className="trainer-advanced-tools" summary={<>Triad &amp; neck-position lab <span>Movable inversions across five fretboard regions</span></>}><LazyTriadNavigator setup={s.setup} /></DeferredDetails>
    <DeferredDetails className="trainer-advanced-tools" summary={<>Tuning-specific voicing catalog <span>Compare calculated shape pitch against alternate tunings</span></>}><LazyTuningVoicingCatalog route={s.catalogRoute} setup={s.setup} /></DeferredDetails>
  </section>;
}
