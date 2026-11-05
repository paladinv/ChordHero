"use client";

import { useEffect, useRef, useState } from "react";
import { summarizeHarmonicListeningClues, type RecordingAnalysis } from "../lib/songRecordingAnalysis";
import dynamic from "next/dynamic";
import type { ReferenceVoice } from "../lib/rightHandReferenceAudio";
import RightHandTakeAudio from "./RightHandTakeAudio";
import { alignRightHandTakeRows, comparableRightHandTakePairs, rightHandTakeMetricDeltas } from "../lib/rightHandSessionSummary";
import { rightHandChordLabelsMatch, summarizeRightHandChordEvidence } from "../lib/rightHandChordEvidence";
const TakeReview = dynamic(() => import("./RightHandTakeReview"), { ssr: false });

export type SavedRightHandTake = { id: string; createdAt: string; analysis: RecordingAnalysis; pinned?: boolean; reviewAccepted?: boolean; byteSize?: number; mediaType?: string };

type Props = {
  current: RecordingAnalysis;
  takes: SavedRightHandTake[];
  audioURLs: Record<string, string>;
  expectedSteps: number;
  onLoopRange: (start: number, end: number) => void;
  onPin: (id: string) => void;
  onDelete: (id: string) => void;
  onReview?: (id: string, accepted: boolean) => void;
  onRetryRange?: (start: number, end: number) => void;
  disabled?: boolean;
  currentBlob?: Blob | null;
  targetPattern?: string[];
  voice?: ReferenceVoice;
  onBeforePlay?: () => void | Promise<void>;
};

function Waveform({ peaks, label }: { peaks: number[]; label: string }) {
  return <svg className="take-waveform" viewBox="0 0 192 42" role="img" aria-label={label} preserveAspectRatio="none">{peaks.map((peak, index) => <rect key={index} x={index * 2} y={21 - peak * 19} width="1.2" height={Math.max(1, peak * 38)} rx=".5" />)}</svg>;
}

function buildFixDrills(analysis: RecordingAnalysis, expectedSteps: number) {
  const trouble = analysis.beatTimings.filter((beat) => beat.status !== "on-time");
  const groups: typeof trouble[] = [];
  trouble.forEach((beat) => {
    const last = groups[groups.length - 1];
    if (last?.length && beat.step <= last[last.length - 1].step + 1) last.push(beat); else groups.push([beat]);
  });
  return groups.slice(0, 4).map((beats) => {
    const start = Math.max(0, Math.min(expectedSteps - 1, beats[0].step % expectedSteps));
    const end = Math.max(start, Math.min(expectedSteps - 1, beats[beats.length - 1].step % expectedSteps));
    const statuses = [...new Set(beats.map((beat) => beat.status))];
    const offsets = beats.flatMap((beat) => beat.offsetMs === null ? [] : [beat.offsetMs]);
    const average = offsets.length ? Math.round(offsets.reduce((sum, value) => sum + value, 0) / offsets.length) : null;
    return { start, end, statuses, average };
  });
}

function TakeComparison({ takes, audioURLs, disabled, onBeforePlay }: { takes: SavedRightHandTake[]; audioURLs: Record<string, string>; disabled: boolean; onBeforePlay?: () => void | Promise<void> }) {
  const pairs = comparableRightHandTakePairs(takes);
  const [pairIndex, setPairIndex] = useState(0);
  if (!pairs.length) return <p>No side-by-side comparison yet. Keep two retained, accepted, reliable full takes with the same drill pattern, tempo, chords, tuning, scoring mode and guitar setup.</p>;
  const pair = pairs[Math.min(pairIndex, pairs.length - 1)];
  const rows = alignRightHandTakeRows(pair.a.analysis, pair.b.analysis);
  const deltas = rightHandTakeMetricDeltas(pair.a.analysis, pair.b.analysis);
  const signed = (value: number | null) => value === null ? "—" : `${value > 0 ? "+" : ""}${value}`;
  return <div className="take-ab-comparison"><label>Compare A / B<select value={pairIndex} onChange={(event) => setPairIndex(Number(event.target.value))}>{pairs.map((item, index) => <option key={`${item.a.id}:${item.b.id}`} value={index}>A {new Date(item.a.createdAt).toLocaleDateString()} → B {new Date(item.b.createdAt).toLocaleDateString()}</option>)}</select></label><div className="take-ab-waveforms"><article><strong>A · {new Date(pair.a.createdAt).toLocaleString()}</strong><Waveform peaks={pair.a.analysis.peaks} label="Take A waveform" />{audioURLs[pair.a.id] ? <RightHandTakeAudio src={audioURLs[pair.a.id]} label="Play take A" disabled={disabled} onBeforePlay={onBeforePlay} /> : null}</article><article><strong>B · {new Date(pair.b.createdAt).toLocaleString()}</strong><Waveform peaks={pair.b.analysis.peaks} label="Take B waveform" />{audioURLs[pair.b.id] ? <RightHandTakeAudio src={audioURLs[pair.b.id]} label="Play take B" disabled={disabled} onBeforePlay={onBeforePlay} /> : null}</article></div><div className="recording-scores"><span><strong>{signed(deltas.timing)}</strong> timing delta</span>{deltas.chord === null ? null : <span><strong>{signed(deltas.chord)}</strong> chord delta</span>}{deltas.dynamics === null ? null : <span><strong>{signed(deltas.dynamics)}</strong> dynamics delta</span>}{deltas.accent === null ? null : <span><strong>{signed(deltas.accent)}</strong> accent delta</span>}</div><div className="timing-table-wrap"><table><thead><tr><th>Step</th><th>Expected</th><th>A observed</th><th>B observed</th><th>B − A</th></tr></thead><tbody>{rows.map((row) => <tr key={row.step}><th>{row.step + 1}</th><td>{row.expectedMs === null ? "—" : `${row.expectedMs} ms`}</td><td>{row.observedA === null ? "—" : `${row.observedA} ms`}</td><td>{row.observedB === null ? "—" : `${row.observedB} ms`}</td><td>{row.offsetBMinusA === null ? "—" : `${row.offsetBMinusA > 0 ? "+" : ""}${row.offsetBMinusA} ms`}</td></tr>)}</tbody></table></div></div>;
}

export default function RightHandRecordingResults({ current, takes, audioURLs, expectedSteps, onLoopRange, onPin, onDelete, onReview, onRetryRange, disabled = false, currentBlob, targetPattern, voice = {}, onBeforePlay }: Props) {
  const [reference, setReference] = useState<{ recordingId: string; timestampSeconds: number } | null>(null);
  const [referenceMessage, setReferenceMessage] = useState("");
  const focusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const accept = (detail?: { recordingId?: string; timestampSeconds?: number }) => {
      if (!detail?.recordingId) return;
      setReference({ recordingId: detail.recordingId, timestampSeconds: Number.isFinite(detail.timestampSeconds) ? Math.max(0, detail.timestampSeconds ?? 0) : 0 });
    };
    const onReference = (event: Event) => {
      const detail = (event as CustomEvent<{ recordingId?: string; timestampSeconds?: number }>).detail;
      accept(detail);
    };
    accept((window as Window & { __chordHeroRightHandReference?: { recordingId?: string; timestampSeconds?: number } }).__chordHeroRightHandReference);
    window.addEventListener("chord-hero:right-hand-recording-reference", onReference);
    return () => window.removeEventListener("chord-hero:right-hand-recording-reference", onReference);
  }, []);
  useEffect(() => {
    if (!reference) return;
    const take = takes.find((item) => item.id === reference.recordingId);
    if (!take) { setReferenceMessage(`Local recording ${reference.recordingId} is not available for this exercise. It may have been deleted or cleared from this browser.`); return; }
    if (!audioURLs[take.id]) { setReferenceMessage(`Local recording ${reference.recordingId} was found, but its audio is unavailable. It may have been deleted or cleared from this browser.`); return; }
    const pending = window as Window & { __chordHeroRightHandReference?: { recordingId?: string } };
    if (pending.__chordHeroRightHandReference?.recordingId === reference.recordingId) delete pending.__chordHeroRightHandReference;
    setReferenceMessage(`Selected local recording near ${reference.timestampSeconds}s. Audio is paused; press play when ready. Audio never leaves this device.`);
    focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [audioURLs, reference, takes]);
  const confidence = current.scoreReliability === "insufficient" ? Math.min(current.calibrationConfidence, 34) : current.scoreReliability === "limited" ? Math.min(current.calibrationConfidence, 59) : current.recordingSuitability === "good" ? current.calibrationConfidence : Math.min(current.calibrationConfidence, 49);
  const harmonicClues = summarizeHarmonicListeningClues(current.harmonicEvidence, current.practiceContext?.pattern ?? targetPattern ?? []);
  const chordEvidenceSummary = summarizeRightHandChordEvidence(current.harmonicEvidence, current.chordEvidenceExcluded);
  const chordFitLabel = current.analysisOptions?.pitchScoringMode === "root" ? "expected-root fit" : "expected-chord fit";
  const fixes = current.scoreReliability === "insufficient" || current.reviewAccepted === false ? [] : buildFixDrills(current, expectedSteps);
  const harmonicFallback = !fixes.length && current.scoreReliability === "reliable" && current.reviewAccepted === true && current.timingEvidenceCount !== undefined && current.expectedTimingCount !== undefined && current.timingEvidenceCount === current.expectedTimingCount ? harmonicClues.transitions[0] ?? harmonicClues.mismatches[0] : null;
  return <>
    {currentBlob ? <TakeReview key={current.recordingId ?? "current"} analysis={current} blob={currentBlob} pattern={current.practiceContext?.pattern ?? targetPattern ?? []} voice={current.referenceVoice ?? voice} disabled={disabled} onBeforePlay={onBeforePlay} /> : null}
    {current.recordingId && onReview ? <section className="recording-confidence"><p>{current.reviewAccepted === false ? "Feedback marked wrong. This take is excluded from automatic recommendations; your audio remains available for listening." : "Does this feedback match what you hear? You can exclude a mistaken take from recommendations."}</p><button type="button" onClick={() => onReview(current.recordingId!, current.reviewAccepted === false)}>{current.reviewAccepted === false ? "Restore this feedback" : "This feedback is wrong — exclude it"}</button></section> : null}
    <section className="recording-confidence" aria-label={`Recording confidence ${confidence} percent`}>
      <div><span className="label">Score confidence</span><strong>{confidence >= 70 ? "Useful signal" : confidence >= 40 ? "Use with caution" : "Insufficient signal"}</strong></div>
      <div className="confidence-meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={confidence}><i style={{ width: `${confidence}%` }} /></div>
      <span>{confidence}% · {current.signalDiagnostics?.materiallyClipped ? "Possible clipping or strong saturation. Lower input gain or move the microphone farther away, then record again. Reliable scoring is withheld." : current.recordingSuitability === "noisy" ? "Background noise is masking the guitar; move closer or recalibrate." : current.recordingSuitability === "quiet" ? "The guitar is too quiet; reduce mic distance or input suppression." : current.scoreReliability === "limited" ? "Only part of the pattern was matched. Treat the chart as a clue, not a grade." : current.scoreReliability === "insufficient" ? "Too few clear attacks were matched. Recheck setup and record the full pattern." : "Signal is clear enough for directional practice feedback."}</span>
      {current.signalDiagnostics ? <small>Input peak {Math.round(current.signalDiagnostics.peak * 100)}% · near full scale {current.signalDiagnostics.nearFullScalePercent}% of samples. This is a signal check, not validated scoring accuracy.</small> : null}
    </section>
    <div className="recording-scores">
      <span><strong>{current.scoreReliability === "insufficient" ? "—" : `${current.timingScore}%`}</strong> timing{current.scoreReliability === "limited" ? " estimate" : ""}</span>
      <span><strong>{current.chordAccuracyScore === null ? "—" : `${current.chordAccuracyScore}%`}</strong> harmonic fit estimate</span>
      <span><strong>{current.detectedPitch?.note ?? "—"}</strong> root estimate{current.detectedPitch ? ` · ${current.detectedPitch.confidence}%` : ""}</span>
      <span><strong>{current.calibrationConfidence}%</strong> raw signal</span>
      <p>{current.analysisNote}</p>
      <p>{current.scoreScope ?? "Timing is based on detected attacks. Chord and string identity remain estimates."}</p>
    </div>
    {current.dynamics ? <section className="recording-scores" aria-label="Dynamics separate from timing"><span><strong>{current.dynamics.consistency === null ? "—" : `${current.dynamics.consistency}%`}</strong> equal-volume consistency</span><span><strong>{current.dynamics.deliberateAccentScore === null ? "Not assessed" : `${current.dynamics.deliberateAccentScore}%`}</strong> deliberate accent match</span><p>{current.dynamics.note} Evidence confidence: {current.dynamics.confidence}%.</p></section> : null}
    <details className="harmonic-evidence"><summary>Attack, ringing & roughness indicators — not diagnoses</summary>{current.audioIndicators?.length ? <ul>{current.audioIndicators.map((indicator) => <li key={indicator.kind}><strong>{indicator.kind.replace(/-/g, " ")} · {indicator.count} attacks · {indicator.confidence}% heuristic confidence</strong><span>{indicator.explanation}</span></li>)}</ul> : <p>No supported indicator, or insufficient signal. Absence of an indicator does not establish clean technique.</p>}<p>Confidence describes signal strength and sample coverage, not validated diagnostic accuracy. Listen back; this cannot identify a buzzing or ringing string.</p></details>
    {fixes.length ? <section className="fix-it-drills" aria-labelledby="fix-it-title"><header><span className="label">Corrective loops</span><h4 id="fix-it-title">Fix it now</h4></header>{fixes.map((fix, index) => <div key={`${fix.start}-${fix.end}-${index}`}><button type="button" disabled={disabled} onClick={() => onLoopRange(fix.start, fix.end)}><strong>Steps {fix.start + 1}{fix.end > fix.start ? `–${fix.end + 1}` : ""}</strong><span>{fix.statuses.join(" + ")}{fix.average === null ? "" : ` · ${fix.average > 0 ? "+" : ""}${fix.average} ms average`}</span><b>Loop →</b></button>{onRetryRange ? <button type="button" disabled={disabled} onClick={() => onRetryRange(fix.start, fix.end)}>Retry this passage with count-in</button> : null}</div>)}</section> : harmonicFallback ? <section className="fix-it-drills" aria-label="Chord listening clue"><header><span className="label">Listening clue</span><h4>Check the chord change</h4></header><p>{harmonicFallback.label} This is a heuristic listening clue, not a finger or pitch diagnosis.</p><button type="button" disabled={disabled} onClick={() => onLoopRange(Math.max(0, harmonicFallback.step - 1), Math.min(expectedSteps - 1, harmonicFallback.step + 1))}>Loop neighboring steps</button></section> : <small>{current.scoreReliability === "insufficient" ? "More reliable signal is needed before suggesting corrective loops." : "No large timing misses detected."}</small>}
    <details className="beat-timing-report" open><summary>Beat-by-beat timing · {current.beatTimings.length} steps</summary><div className="beat-timing-chart" aria-hidden="true">{current.beatTimings.map((beat) => <i key={beat.step} className={beat.status} style={{ "--timing-offset": `${Math.max(-45, Math.min(45, (beat.offsetMs ?? 0) / 3))}px` } as React.CSSProperties} />)}</div><div className="timing-table-wrap"><table><thead><tr><th>Step</th><th>Expected</th><th>Observed</th><th>Result</th></tr></thead><tbody>{current.beatTimings.map((beat) => <tr key={beat.step}><th>{beat.step + 1}</th><td>{beat.expectedMs} ms</td><td>{beat.observedMs === null ? "—" : `${beat.observedMs} ms`}</td><td><span className={`timing-status ${beat.status}`}>{beat.status}{beat.offsetMs === null ? "" : ` (${beat.offsetMs > 0 ? "+" : ""}${beat.offsetMs} ms)`}</span></td></tr>)}</tbody></table></div></details>
    {current.harmonicEvidence.length ? <details className="harmonic-evidence"><summary>Chord evidence · {chordEvidenceSummary.retainedCount} retained / {chordEvidenceSummary.retainedCount + chordEvidenceSummary.excludedCount} observed{chordEvidenceSummary.excludedCount ? ` · ${chordEvidenceSummary.excludedCount} low-confidence excluded` : ""}</summary><p><strong>{chordEvidenceSummary.matchingLabelCount}/{chordEvidenceSummary.labelComparisonCount || "—"} closest chord labels match</strong>{chordEvidenceSummary.possibleMismatchCount ? ` · ${chordEvidenceSummary.possibleMismatchCount} possible mismatches` : ""}{chordEvidenceSummary.averageFit === null ? "" : ` · ${chordEvidenceSummary.averageFit}% average ${chordFitLabel}`}</p><p>These are listening clues from harmonic templates, not validated chord accuracy or a calibrated probability. “Closest chord” is the best-fitting label; {chordFitLabel} measures energy against the target template{current.harmonicEvidence.some((item) => item.signatureMatch !== undefined) ? " blended with your saved guitar signature" : ""}. A mismatch can be caused by tuning, room noise, chord voicing, or the polyphonic mic analysis, so confirm by listening.</p>{harmonicClues.transitions.length || harmonicClues.mismatches.length ? <><strong>Transitions to listen for</strong><ul>{harmonicClues.transitions.slice(0, 8).map((item) => <li key={`transition-${item.step}`}><span>{item.label}</span></li>)}</ul><strong>Possible mismatches</strong><ul>{harmonicClues.mismatches.slice(0, 8).map((item) => <li key={`mismatch-${item.step}`}><span>{item.label}</span></li>)}</ul></> : <p>No retained transition or mismatch clue passed the evidence threshold.</p>}<details><summary>Inspect retained step evidence</summary><ul>{current.harmonicEvidence.slice(0, 16).map((item, index) => { const step = Number.isFinite(item.step) ? item.step : index; const labelsMatch = rightHandChordLabelsMatch(item.expectedChord, item.detectedChord); return <li key={step}><span>Step {step + 1}{item.patternToken ? ` · ${item.patternToken}` : ""} · {item.observedMs ?? "—"} ms</span><strong>Target {item.expectedChord}</strong><span>Closest label {item.detectedChord} · {labelsMatch ? "label agrees" : "possible mismatch"}</span><b>{item.confidence}% expected-template fit{item.signatureMatch !== undefined ? ` · ${item.signatureMatch}% personal signature similarity` : ""}</b></li>; })}</ul></details></details> : null}
    {onReview && takes.length ? <details><summary>Review saved feedback</summary>{takes.map((take) => <p key={take.id}>{new Date(take.createdAt).toLocaleString()} · {take.reviewAccepted === false ? "Excluded" : "Accepted"} <button type="button" onClick={() => onReview(take.id, take.reviewAccepted === false)}>{take.reviewAccepted === false ? "Restore feedback" : "Mark feedback wrong"}</button></p>)}</details> : null}
    {takes.length ? <section className="take-comparison" aria-labelledby="take-comparison-title"><div><span className="label">Local audio references</span><h4 id="take-comparison-title">Recent takes and weekly references</h4><small>Pin up to four across drills. Audio never syncs.</small>{referenceMessage ? <p role="status">{referenceMessage}</p> : null}</div><div className="take-comparison-grid">{takes.map((take, index) => { const focused = take.id === reference?.recordingId; return <article key={take.id} ref={focused ? focusRef : undefined} className={focused ? "take-reference-focused" : undefined}><header><strong>{take.pinned ? "Pinned reference" : index === 0 ? "Latest" : "Recent"}</strong><span>{new Date(take.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })}</span></header><Waveform peaks={take.analysis.peaks} label={`${take.pinned ? "Pinned reference" : "Recent"} take waveform`} />{audioURLs[take.id] ? <RightHandTakeAudio src={audioURLs[take.id]} label={`${take.pinned ? "Pinned reference" : "Recent"} recording`} disabled={disabled} onBeforePlay={onBeforePlay} focus={focused} seekToSeconds={focused ? reference?.timestampSeconds : undefined} /> : <small>{focused ? "This local take is unavailable; it may have been deleted or cleared from this browser." : "Audio is unavailable; it may have been cleared from this browser."}</small>}{focused ? <small>Paused at {reference?.timestampSeconds ?? 0}s. Press play when ready.</small> : null}<small>{take.analysis.timingScore}% timing · {take.analysis.chordAccuracyScore ?? "—"}% harmonic fit estimate</small><div className="take-reference-actions"><button type="button" onClick={() => onPin(take.id)}>{take.pinned ? "Unpin" : "Pin for weekly comparison"}</button><button type="button" onClick={() => onDelete(take.id)}>Delete</button></div></article>; })}</div><TakeComparison takes={takes} audioURLs={audioURLs} disabled={disabled} onBeforePlay={onBeforePlay} /></section> : null}
  </>;
}
