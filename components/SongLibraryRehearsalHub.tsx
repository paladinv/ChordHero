"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { addRehearsalEvent, estimateSetlistTimeline, toggleChecklistItem, type LibrarySong, type SongLibraryState, type SongRehearsalOutcome, type SongSetlist } from "../lib/songLibrary";
import { buildArrangementReadiness, createMedleySeamPlan, createSetlistRunReview, previewPitchForChord, reviewRecordingByMeasure, saveMedleySeamNote, sectionMeasureCount, setlistRunResult, summarizeSetlistRunReviews, type MedleySeamPlan } from "../lib/songLibraryRehearsalTools";
import styles from "./SongLibraryRehearsalHub.module.css";

const SharedRehearsalClock = dynamic(() => import("./SongLibraryRehearsalClock"), { ssr: false, loading: () => <p className="muted" role="status">Preparing shared count-in…</p> });

type HubProps = { state: SongLibraryState; songs: LibrarySong[]; song?: LibrarySong; canManage: boolean; builderAvailable: boolean; onChange: (state: SongLibraryState, description: string) => void; onLaunchSong: (songId: string) => void };

export default function SongLibraryRehearsalHub(props: HubProps) {
  const { state, songs } = props;
  const availableSetlists = useMemo(() => state.setlists.filter((setlist) => !setlist.archivedAt), [state.setlists]);
  const [setlistId, setSetlistId] = useState(availableSetlists[0]?.id ?? "");
  useEffect(() => {
    if (availableSetlists.some((setlist) => setlist.id === setlistId)) return;
    setSetlistId(availableSetlists[0]?.id ?? "");
  }, [availableSetlists, setlistId]);
  const setlist = availableSetlists.find((item) => item.id === setlistId);
  const timeline = useMemo(() => setlist ? estimateSetlistTimeline(setlist, songs) : undefined, [setlist, songs]);
  return <section className={`library-management-card ${styles.hub}`} aria-label="Rehearsal workshop">
    <div className="card-heading"><div><span className="label">Rehearsal workshop</span><h2>Plan the seam, run the set, review the arrangement</h2></div></div>
    <p className="muted">Medley previews are synthesized guides. Run timing and recording feedback stay local to this library unless you explicitly sync it.</p>
    <label className={styles.setlistSelect}>Setlist for seam planning and run review<select value={setlistId} onChange={(event) => setSetlistId(event.target.value)}><option value="">Choose a setlist</option>{availableSetlists.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <GuidedSessionFlow state={state} songs={songs} setlist={setlist} canManage={props.canManage} onChange={props.onChange} onLaunchSong={props.onLaunchSong} />
    <div className={styles.bandLink}><span><strong>Synchronized band playback</strong><small>Song Builder supports calibrated shared transport, count-in, section loops, playback position, and assigned part lanes.</small></span>{props.song && props.builderAvailable ? <Link className="btn" href={`/song-builder?songId=${encodeURIComponent(props.song.id)}`}>Open {props.song.title} in shared workspace</Link> : <span className="muted">{props.song ? "Save an editable copy of this bundled song before opening a shared score workspace." : "Select a song to open its arrangement."}</span>}</div>
    <MedleyWorkbench state={state} songs={songs} setlist={setlist} canManage={props.canManage} onChange={props.onChange} />
    <SetlistRunReview state={state} songs={songs} setlist={setlist} plannedSeconds={(timeline?.totalMinutes ?? 0) * 60} onChange={props.onChange} />
    {props.song ? <><ArrangementReadiness song={props.song} builderAvailable={props.builderAvailable} /><RecordingMeasureMap song={props.song} recordings={state.recordings.filter((item) => item.songId === props.song?.id && !item.archivedAt)} /></> : <p className="muted">Select a song to review its arrangement and recordings.</p>}
  </section>;
}

function GuidedSessionFlow({ state, songs, setlist, canManage, onChange, onLaunchSong }: { state: SongLibraryState; songs: LibrarySong[]; setlist?: SongSetlist; canManage: boolean; onChange: HubProps["onChange"]; onLaunchSong: HubProps["onLaunchSong"] }) {
  const [songIndex, setSongIndex] = useState(0);
  const [active, setActive] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);
  const [status, setStatus] = useState("");
  const sessionId = useRef("");
  useEffect(() => { setSongIndex(0); setActive(false); setClockOpen(false); sessionId.current = ""; setStatus(""); }, [setlist?.id]);
  const entry = setlist?.entries[songIndex];
  const song = songs.find((item) => item.id === entry?.songId);
  const checklist = state.rehearsalChecklists[0];
  const checked = state.checklistProgress.find((item) => item.checklistId === checklist?.id && item.setlistId === setlist?.id)?.checkedItemIds ?? [];
  const cues = state.stageCues.filter((cue) => cue.setlistId === setlist?.id || cue.songId === song?.id).slice(0, 8);
  const assignments = state.rehearsalAssignments.filter((item) => !item.completedAt && (item.resourceType === "setlist" && item.resourceId === setlist?.id || item.resourceType === "song" && item.resourceId === song?.id)).slice(0, 8);
  const begin = () => { sessionId.current = crypto.randomUUID(); setSongIndex(0); setActive(true); setStatus(`Guided run started for ${setlist?.name}.`); };
  const completeCurrent = () => {
    if (!setlist || !entry || !song) return;
    onChange(addRehearsalEvent(state, { kind: "rehearsed", songId: song.id, setlistId: setlist.id, summary: `Guided pass complete · ${song.title}`, note: `Entry ${songIndex + 1} of ${setlist.entries.length}${sessionId.current ? ` · session ${sessionId.current.slice(0, 8)}` : ""}` }), `Logged guided pass for ${song.title}`);
    if (songIndex >= setlist.entries.length - 1) { setActive(false); setStatus("Final entry logged. Save the measured run review below when ready."); }
    else { setSongIndex((index) => index + 1); setStatus(`Completed ${song.title}; next up: ${songs.find((item) => item.id === setlist.entries[songIndex + 1]?.songId)?.title ?? "next song"}.`); }
  };
  return <section className={`${styles.card} ${styles.guidedSession}`} aria-label="Guided setlist rehearsal">
    <span className="label">Guided rehearsal session</span><h3>{setlist ? setlist.name : "Choose a setlist to start"}</h3>
    {!setlist ? <p className="muted">The session view brings its run order, cues, assignments, checklist, shared count-in, and measured run review together.</p> : !setlist.entries.length ? <p className="muted">This setlist has no songs yet.</p> : <>
      <div className={styles.guidedReadout}><strong>{song ? `${songIndex + 1} / ${setlist.entries.length} · ${song.title}` : `Entry ${songIndex + 1} / ${setlist.entries.length}`}</strong><span>{entry?.performance?.notes || entry?.changeNotes || (song ? `${entry?.capo ?? 0} capo · ${entry?.tuningId ?? "song tuning"}` : "Song is missing from this catalogue")}</span></div>
      <div className="chip-row">{!active ? <button className="btn primary" type="button" onClick={begin}>Start guided session</button> : <><button className="btn" type="button" disabled={!song} onClick={() => song && onLaunchSong(song.id)}>Open current song in practice focus</button><button className="btn primary" type="button" disabled={!song} onClick={completeCurrent}>Mark song complete · continue</button><button className="text-button" type="button" onClick={() => { setActive(false); setStatus("Guided session paused; your place remains selected until this workshop closes."); }}>Pause session</button></>}</div>
      {active && song && <div className="chip-row"><button className="btn" type="button" aria-expanded={clockOpen} onClick={() => setClockOpen((open) => !open)}>{clockOpen ? "Hide shared count-in" : "Set up shared count-in"}</button></div>}
      {clockOpen && song && <SharedRehearsalClock songTitle={song.title} bpm={entry?.performance?.tempo ?? song.bpm} meter={song.variations.find((variation) => variation.id === entry?.variationId)?.timeSignature ?? song.timeSignature} />}
      <div className={styles.guidedColumns}>
        <section><h4>Upcoming cues</h4>{cues.length ? cues.map((cue) => <p key={cue.id}><strong>{cue.kind.replace("-", " ")}</strong> · {cue.text}{cue.atSeconds !== undefined ? ` · ${Math.round(cue.atSeconds)}s` : ""}</p>) : <p className="muted">No stage cues for this setlist/song.</p>}</section>
        <section><h4>Assigned roles</h4>{assignments.length ? assignments.map((assignment) => <p key={assignment.id}>{state.rehearsalRoles.find((role) => role.id === assignment.roleId)?.name ?? "Role"}{assignment.dueAt ? ` · due ${new Date(assignment.dueAt).toLocaleDateString()}` : ""}</p>) : <p className="muted">No open role assignments for this entry.</p>}</section>
      </div>
      <div className={styles.guidedChecklist}><strong>{checklist?.name ?? "Rehearsal checklist"}</strong>{checklist ? checklist.items.map((item) => <label key={item.id}><input type="checkbox" checked={checked.includes(item.id)} disabled={!canManage} onChange={() => onChange(toggleChecklistItem(state, checklist.id, item.id, { setlistId: setlist.id }), `Updated ${item.label}`)} />{item.label}</label>) : <p className="muted">Create a reusable checklist in Setlists to include it in the guided session.</p>}</div>
      <ol className={styles.guidedOrder} aria-label="Guided setlist order">{setlist.entries.slice(0, 100).map((item, index) => <li key={`${item.songId}-${index}`} aria-current={index === songIndex ? "step" : undefined}><button className="text-button" type="button" onClick={() => setSongIndex(index)}>{index + 1}. {songs.find((candidate) => candidate.id === item.songId)?.title ?? "Missing song"}</button></li>)}</ol>
    </>}
    <p className="muted" role="status" aria-live="polite">{status}</p>
  </section>;
}

function MedleyWorkbench({ state, songs, setlist, canManage, onChange }: { state: SongLibraryState; songs: LibrarySong[]; setlist?: SongSetlist; canManage: boolean; onChange: HubProps["onChange"] }) {
  const [pairIndex, setPairIndex] = useState(0);
  const [fromSectionId, setFromSectionId] = useState("");
  const [toSectionId, setToSectionId] = useState("");
  const [fromMeasure, setFromMeasure] = useState("1");
  const [toMeasure, setToMeasure] = useState("1");
  const [status, setStatus] = useState("");
  const contextRef = useRef<AudioContext | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const fromEntry = setlist?.entries[pairIndex];
  const toEntry = setlist?.entries[pairIndex + 1];
  const fromSong = songs.find((song) => song.id === fromEntry?.songId);
  const toSong = songs.find((song) => song.id === toEntry?.songId);
  const fromSection = fromSong?.sections.find((section) => section.id === fromSectionId) ?? fromSong?.sections.at(-1);
  const toSection = toSong?.sections.find((section) => section.id === toSectionId) ?? toSong?.sections[0];
  const fromMeasureCount = sectionMeasureCount(fromSong, fromSection?.id);
  const toMeasureCount = sectionMeasureCount(toSong, toSection?.id);
  const plan = useMemo(() => fromSong && toSong && fromEntry && toEntry && fromSection && toSection ? createMedleySeamPlan(fromSong, fromEntry, fromSection.id, Number(fromMeasure), toSong, toEntry, toSection.id, Number(toMeasure)) : undefined, [fromEntry, fromMeasure, fromSection, toEntry, toMeasure, toSection, fromSong, toSong]);
  const stopPreview = () => {
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = null;
    const context = contextRef.current; contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  };
  useEffect(() => () => {
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    if (contextRef.current && contextRef.current.state !== "closed") void contextRef.current.close().catch(() => undefined);
  }, []);

  const preview = async (value: MedleySeamPlan) => {
    try {
      stopPreview();
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();
      const startAt = context.currentTime + 0.12;
      const midiRoot = (chord?: string) => {
        if (!chord) return undefined;
        const pitch = previewPitchForChord(chord);
        const notes: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
        return 48 + (notes[pitch] ?? 0);
      };
      const tone = (frequency: number, at: number, duration: number, type: OscillatorType, gainValue = 0.09) => {
        const oscillator = context.createOscillator(); const gain = context.createGain();
        oscillator.type = type; oscillator.frequency.value = frequency; gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(gainValue, at + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(at); oscillator.stop(at + duration + 0.02);
      };
      const beat = 60 / value.fromBpm;
      for (let count = 0; count < 4; count += 1) tone(count === 0 ? 1760 : 1174, startAt + count * beat, 0.055, "sine", 0.04);
      const fromAt = startAt + beat * 4;
      const sourceRoot = midiRoot(value.fromChord);
      if (sourceRoot !== undefined) for (let count = 0; count < 4; count += 1) {
        const at = fromAt + count * beat;
        tone(440 * 2 ** ((sourceRoot + (count % 2 ? 7 : 0) - 69) / 12), at, beat * 0.62, "triangle");
        tone(440 * 2 ** ((sourceRoot + 12 - 69) / 12), at, 0.05, "sine", 0.035);
      }
      const toBeat = 60 / value.toBpm; const toAt = fromAt + beat * 4; const targetRoot = midiRoot(value.toChord);
      if (targetRoot !== undefined) for (let count = 0; count < 4; count += 1) {
        const at = toAt + count * toBeat;
        tone(440 * 2 ** ((targetRoot + (count % 2 ? 7 : 0) - 69) / 12), at, toBeat * 0.62, "triangle");
        tone(440 * 2 ** ((targetRoot + 12 - 69) / 12), at, 0.05, "sine", 0.035);
      }
      const closeAt = beat * 8 + toBeat * 4 + 0.6;
      previewTimerRef.current = window.setTimeout(() => { if (contextRef.current === context) stopPreview(); }, Math.round(closeAt * 1000));
      setStatus(`Playing a one-bar count-in${value.fromChord || value.toChord ? ", then available root/fifth guides" : ""}. This is a timing/harmony sketch, not a song recording.`);
    } catch { setStatus("Audio preview is unavailable; the written seam notes are still ready."); }
  };

  const save = () => {
    if (!setlist || !plan || !canManage) return;
    onChange(saveMedleySeamNote(state, setlist.id, pairIndex + 1, plan.note), `Saved a medley seam before ${toSong?.title ?? "the next song"}`);
    setStatus("Saved seam notes to the next setlist entry; both song records remain unchanged.");
  };

  return <section className={styles.card} aria-label="Medley seam workbench">
    <span className="label">Medley seam workshop</span><h3>Rehearse the handoff between two songs</h3>
    {!setlist || setlist.entries.length < 2 ? <p className="muted">Choose a setlist with at least two songs to plan an adjacent transition.</p> : <>
      <label>Adjacent transition<select value={pairIndex} onChange={(event) => { setPairIndex(Number(event.target.value)); setStatus(""); }} aria-label="Choose adjacent setlist transition">{setlist.entries.slice(0, -1).map((entry, index) => { const from = songs.find((song) => song.id === entry.songId)?.title ?? "Missing song"; const to = songs.find((song) => song.id === setlist.entries[index + 1]?.songId)?.title ?? "Missing song"; return <option key={`${entry.songId}-${index}`} value={index}>{from} → {to}</option>; })}</select></label>
      {fromSong && toSong && fromEntry && toEntry && <>
        <div className="two-inputs"><label>Ending section<select value={fromSection?.id ?? ""} onChange={(event) => setFromSectionId(event.target.value)}>{fromSong.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label><label>Ending bar<input aria-label="Ending bar" type="number" min="1" max={fromMeasureCount} value={fromMeasure} onChange={(event) => setFromMeasure(event.target.value)} /></label></div>
        <div className="two-inputs"><label>Next-song section<select value={toSection?.id ?? ""} onChange={(event) => setToSectionId(event.target.value)}>{toSong.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label><label>Starting bar<input aria-label="Starting bar" type="number" min="1" max={toMeasureCount} value={toMeasure} onChange={(event) => setToMeasure(event.target.value)} /></label></div>
        {plan && <div className={styles.seamPreview}><strong>{plan.fromChord ?? "Unspecified chord"} → {plan.toChord ?? "Unspecified chord"}</strong><span>{plan.fromBpm} → {plan.toBpm} BPM · {plan.rootMotion === undefined ? "listen for a pivot" : `${Math.min(plan.rootMotion, 12 - plan.rootMotion)} semitone root movement`} · {plan.sharedChordTones} shared chord tone(s)</span><p>{plan.note}</p><div className="chip-row"><button className="btn" type="button" onClick={() => void preview(plan)}>Preview count-in and vamp</button><button className="btn primary" type="button" onClick={save} disabled={!canManage}>Save seam note</button></div></div>}
      </>}
    </>}
    <p className="muted" role="status" aria-live="polite">{status}</p>
  </section>;
}

function SetlistRunReview({ state, songs, setlist, plannedSeconds, onChange }: { state: SongLibraryState; songs: LibrarySong[]; setlist?: SongSetlist; plannedSeconds: number; onChange: HubProps["onChange"] }) {
  type Phase = "ready" | "playing" | "changeover" | "paused" | "finished";
  const [phase, setPhase] = useState<Phase>("ready"); const [resumePhase, setResumePhase] = useState<"playing" | "changeover">("playing"); const [songIndex, setSongIndex] = useState(0); const [elapsedMs, setElapsedMs] = useState(0); const [transitionDurations, setTransitionDurations] = useState<number[]>([]); const [stops, setStops] = useState(0); const [restarts, setRestarts] = useState(0); const [interrupted, setInterrupted] = useState(false); const [status, setStatus] = useState("");
  const accumulated = useRef(0); const startedAt = useRef(0); const transitionAt = useRef(0);
  const selectedSetlistId = useRef(setlist?.id);
  const songNames = setlist?.entries.map((entry) => songs.find((song) => song.id === entry.songId)?.title ?? "Missing song") ?? [];
  const recentRuns = useMemo(() => state.rehearsalOutcomes.filter((item) => item.setlistId === setlist?.id && item.runReview).sort((left, right) => right.occurredAt.localeCompare(left.occurredAt)), [setlist?.id, state.rehearsalOutcomes]);
  const summary = useMemo(() => summarizeSetlistRunReviews(recentRuns), [recentRuns]);
  useEffect(() => {
    if (selectedSetlistId.current === setlist?.id) return;
    selectedSetlistId.current = setlist?.id;
    accumulated.current = 0; startedAt.current = 0; transitionAt.current = 0;
    setPhase("ready"); setSongIndex(0); setElapsedMs(0); setTransitionDurations([]); setStops(0); setRestarts(0); setInterrupted(false); setStatus("");
  }, [setlist?.id]);
  useEffect(() => {
    if (phase !== "playing" && phase !== "changeover") return;
    const timer = window.setInterval(() => setElapsedMs(accumulated.current + Math.max(0, Date.now() - startedAt.current)), 250);
    return () => window.clearInterval(timer);
  }, [phase]);
  const start = () => { accumulated.current = 0; startedAt.current = Date.now(); transitionAt.current = 0; setElapsedMs(0); setSongIndex(0); setTransitionDurations([]); setStops(0); setRestarts(0); setInterrupted(false); setPhase("playing"); setStatus(`Run started · ${songNames[0] ?? "first song"}.`); };
  const pause = () => { if (phase !== "playing" && phase !== "changeover") return; accumulated.current += Math.max(0, Date.now() - startedAt.current); setElapsedMs(accumulated.current); setResumePhase(phase); setPhase("paused"); };
  const resume = () => { startedAt.current = Date.now(); setPhase(resumePhase); };
  const finishSong = () => { if (!setlist) return; transitionAt.current = elapsedMs; setPhase(songIndex >= setlist.entries.length - 1 ? "finished" : "changeover"); setStatus(songIndex >= setlist.entries.length - 1 ? "Final song marked complete. Save the measured run." : `Marked ${songNames[songIndex]} complete. Start the next song when ready.`); };
  const startNextSong = () => { const seconds = Math.max(0, Math.round((elapsedMs - transitionAt.current) / 1000)); setTransitionDurations((items) => [...items, seconds].slice(0, 100)); setSongIndex((index) => index + 1); setPhase("playing"); setStatus(`Changeover recorded · ${seconds} seconds.`); };
  const save = () => {
    if (!setlist || phase !== "finished") return;
    const runReview = createSetlistRunReview(plannedSeconds, elapsedMs / 1000, transitionDurations, stops, restarts, setlist.entries.length);
    const result = setlistRunResult(plannedSeconds, elapsedMs / 1000);
    const now = new Date().toISOString();
    const outcome: SongRehearsalOutcome = { id: `run-${crypto.randomUUID()}`, setlistId: setlist.id, occurredAt: now, kind: "rehearsal", result, missedCues: 0, blockers: [], notes: `Measured ${Math.round(elapsedMs / 1000)} sec against ${Math.round(plannedSeconds)} sec planned.`, runReview, updatedAt: now };
    const updated = { ...state, rehearsalOutcomes: [outcome, ...state.rehearsalOutcomes].slice(0, 500) };
    onChange(updated, `Saved measured run-through for ${setlist.name} · ${Math.round(elapsedMs / 60_000)} min actual vs ${Math.round(plannedSeconds / 60)} min planned`);
    setPhase("ready"); setStatus("Run review saved to rehearsal history.");
  };
  const reset = () => { accumulated.current = 0; startedAt.current = 0; setElapsedMs(0); setPhase("ready"); setSongIndex(0); setTransitionDurations([]); setStops(0); setRestarts(0); setStatus(""); };

  return <section className={styles.card} aria-label="Setlist run-through review">
    <span className="label">Actual vs planned run-through</span><h3>Measure a real setlist pass</h3>
    {!setlist ? <p className="muted">Choose a setlist above to compare actual time with its planned timeline.</p> : <>
      <div className={styles.runReadout}><strong>{Math.floor(elapsedMs / 60_000).toString().padStart(2, "0")}:{Math.floor(elapsedMs / 1000 % 60).toString().padStart(2, "0")}</strong><span>{(plannedSeconds / 60).toFixed(0)} min planned · {phase === "playing" ? `Playing ${songNames[songIndex] ?? "song"}` : phase === "changeover" ? "Changeover" : phase === "paused" ? "Paused" : phase === "finished" ? "Run complete" : "Ready"}</span></div>
      <div className="chip-row">{phase === "ready" ? <button className="btn primary" type="button" onClick={start} disabled={!setlist.entries.length}>Start run-through</button> : null}{phase === "playing" || phase === "changeover" ? <button className="btn" type="button" onClick={pause}>Pause timer</button> : null}{phase === "paused" ? <button className="btn primary" type="button" onClick={resume}>Resume timer</button> : null}{phase === "playing" ? <><button className="btn" type="button" onClick={() => { setStops((value) => Math.min(100, value + 1)); setInterrupted(true); }}>Mark stop</button>{interrupted ? <button className="btn" type="button" onClick={() => { setRestarts((value) => Math.min(100, value + 1)); setInterrupted(false); }}>Mark restart</button> : null}<button className="btn primary" type="button" onClick={finishSong}>Mark song ended</button></> : null}{phase === "changeover" ? <button className="btn primary" type="button" onClick={startNextSong}>Start next song</button> : null}{phase === "finished" ? <button className="btn primary" type="button" onClick={save}>Save run review</button> : null}{phase !== "ready" ? <button className="text-button" type="button" onClick={reset}>Reset run</button> : null}</div>
      {phase !== "ready" && <p className="muted">Song {Math.min(songIndex + 1, setlist.entries.length)} / {setlist.entries.length} · {transitionDurations.length} measured changeover(s) · {stops} stop(s) · {restarts} restart(s). Mark each song end and next-song start to measure breaks.</p>}
      {summary && <div className={styles.runSummary}><strong>Recent {summary.count} run(s)</strong><span>Average: {Math.round(summary.actualSeconds / 60)} min actual vs {Math.round(summary.plannedSeconds / 60)} min planned · {summary.averageVariancePercent}% mean variance</span><span>Mean changeover {summary.averageTransitionSeconds}s · {summary.stops} stops/run</span></div>}
      {recentRuns.slice(0, 5).map((item) => <details className={styles.recording} key={item.id}><summary>{new Date(item.occurredAt).toLocaleDateString()} · {Math.round((item.runReview?.actualDurationSeconds ?? 0) / 60)} min actual vs {Math.round((item.runReview?.plannedDurationSeconds ?? 0) / 60)} planned</summary><p>{item.runReview?.completedSongs ?? 0} songs · {item.runReview?.stops ?? 0} stops · {item.runReview?.restarts ?? 0} restarts.</p><p>Measured changeovers: {item.runReview?.transitionDurationsSeconds.length ? item.runReview.transitionDurationsSeconds.map((seconds) => `${seconds}s`).join(" · ") : "none recorded"}</p></details>)}
    </>}
    <p className="muted" role="status" aria-live="polite">{status}</p>
  </section>;
}

function ArrangementReadiness({ song, builderAvailable }: { song: LibrarySong; builderAvailable: boolean }) {
  const findings = useMemo(() => buildArrangementReadiness(song), [song]);
  return <section className={styles.card} aria-label="Arrangement preflight">
    <span className="label">Arrangement readiness preflight</span><h3>{song.title}</h3>
    <p className="muted">Checks are review hints, not automatic edits. Each finding opens the editable score for this song.</p>
    {findings.length ? <ul className={styles.findings}>{findings.slice(0, 24).map((finding) => <li key={finding.id}><span>{finding.sectionId ? `${song.sections.find((section) => section.id === finding.sectionId)?.title}: ` : ""}{finding.detail}</span>{builderAvailable ? <Link href={`/song-builder?songId=${encodeURIComponent(song.id)}${finding.sectionId ? `&sectionId=${encodeURIComponent(finding.sectionId)}` : ""}${finding.measureIndex ? `&measure=${finding.measureIndex}` : ""}`}>Inspect in Song Builder</Link> : <span className="muted">Bundled entry · read-only</span>}</li>)}</ul> : <p className={styles.pass}>No arrangement readiness issues found by the local checks.</p>}
    {builderAvailable ? <Link className="text-button" href={`/song-builder?songId=${encodeURIComponent(song.id)}`}>Review full arrangement</Link> : <p className="muted">Save a custom copy to edit this bundled arrangement.</p>}
  </section>;
}

function RecordingMeasureMap({ song, recordings }: { song: LibrarySong; recordings: SongLibraryState["recordings"] }) {
  const [visible, setVisible] = useState(3);
  return <section className={styles.card} aria-label="Recording measure feedback">
    <span className="label">Measure-level recording feedback</span><h3>Find a passage to revisit</h3>
    <p className="muted">Score-aligned bars compare detected attacks with written events. They estimate timing and likely change attacks; they cannot confirm that a chord was played correctly.</p>
    {!recordings.length ? <p className="muted">Record a take to create a private measure map.</p> : recordings.slice(0, visible).map((recording) => <details className={styles.recording} key={recording.id}><summary>{new Date(recording.createdAt).toLocaleString()} · {recording.measureFeedback?.length ?? 0} bar(s) reviewed</summary>
      {recording.measureFeedback?.length ? <><div className={styles.measureMap} role="group" aria-label={`Measure timing map for recording ${recording.id}`}>{recording.measureFeedback.slice(0, 128).map((measure, index) => {
        const severity = measure.mode === "activity-only" ? "activity" : measure.missedAttacks > 0 ? "missed" : measure.earlyAttacks + measure.lateAttacks > 0 ? "timing" : "steady";
        const label = `${measure.sectionTitle}, measure ${measure.measureIndex}${measure.repeat > 1 ? `, repeat ${measure.repeat}` : ""}: ${measure.mode === "score-aligned" ? `${measure.matchedAttacks}/${measure.expectedAttacks} written attacks matched, ${measure.missedAttacks} missed; ${measure.chordChanges ? `${measure.matchedChordChanges}/${measure.chordChanges} likely chord changes matched; ` : ""}${measure.meanOffsetMs === undefined ? "no timing estimate" : `${measure.meanOffsetMs} ms mean offset`}` : `${measure.matchedAttacks} detected attacks; activity only`}.`;
        return measure.coachStepStart !== undefined && measure.coachStepEnd !== undefined
          ? <Link key={`${measure.sectionId}-${measure.measureIndex}-${measure.repeat}-${index}`} className={`${styles.measure} ${styles[severity]}`} style={{ height: `${Math.max(12, measure.activityPercent)}%` }} href={`/songs?songId=${encodeURIComponent(song.id)}&sectionId=${encodeURIComponent(measure.sectionId)}&loopStartStep=${measure.coachStepStart}&loopEndStep=${measure.coachStepEnd}`} title={label} aria-label={`${label} Activate to loop its chord step range in Song Coach.`}><span>{measure.measureIndex}</span></Link>
          : <span key={`${measure.sectionId}-${measure.measureIndex}-${measure.repeat}-${index}`} className={`${styles.measure} ${styles[severity]}`} style={{ height: `${Math.max(12, measure.activityPercent)}%` }} title={label} aria-label={label}><span>{measure.measureIndex}</span></span>;
      })}</div><small>Bar height indicates recorded activity; color shows whether the local timing estimate found a missed or offset written attack. Select a score-aligned bar to loop its chord range.</small></> : <p className="muted">This older take has no saved measure analysis. New recordings generate one locally.</p>}
    </details>)}
    {recordings.length > visible && <button className="text-button" type="button" onClick={() => setVisible((count) => Math.min(recordings.length, count + 3))}>Show older recordings</button>}
  </section>;
}
