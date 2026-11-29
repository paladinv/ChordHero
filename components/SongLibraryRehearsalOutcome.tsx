"use client";

import { useMemo, useState } from "react";
import { addRehearsalEvent, type LibrarySong, type SongLibraryState, type SongRehearsalOutcome, type SongSetlist } from "../lib/songLibrary";
import { summarizeRehearsalOutcomes } from "../lib/songLibraryExtensions";

export default function SongLibraryRehearsalOutcome({ state, songs, song, setlist, readinessScore, onChange }: { state: SongLibraryState; songs: LibrarySong[]; song?: LibrarySong; setlist?: SongSetlist; readinessScore?: number; onChange: (next: SongLibraryState, description: string) => void }) {
  const [kind, setKind] = useState<SongRehearsalOutcome["kind"]>("rehearsal"); const [result, setResult] = useState<SongRehearsalOutcome["result"]>("smooth"); const [missed, setMissed] = useState("0"); const [blockers, setBlockers] = useState(""); const [notes, setNotes] = useState("");
  const recent = useMemo(() => state.rehearsalOutcomes.filter((item) => song ? item.songId === song.id : setlist ? item.setlistId === setlist.id : true).sort((left, right) => right.occurredAt.localeCompare(left.occurredAt)).slice(0, 24), [setlist?.id, song?.id, state.rehearsalOutcomes]);
  const summary = summarizeRehearsalOutcomes(recent);
  const save = () => {
    const now = new Date().toISOString(); const outcome: SongRehearsalOutcome = { id: `outcome-${crypto.randomUUID()}`, songId: song?.id, setlistId: setlist?.id, occurredAt: now, kind, result, readinessAtStart: readinessScore, missedCues: Math.max(0, Math.min(100, Number(missed) || 0)), blockers: [...new Set(blockers.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 12).map((item) => item.slice(0, 100)), notes: notes.trim().slice(0, 600), updatedAt: now };
    const withOutcome = { ...state, rehearsalOutcomes: [outcome, ...state.rehearsalOutcomes].slice(0, 500) };
    const timelineNote = [`Result: ${result}.`, `${outcome.missedCues} missed cues.`, outcome.readinessAtStart !== undefined ? `Readiness at start: ${outcome.readinessAtStart}%.` : "", outcome.blockers.length ? `Blockers: ${outcome.blockers.join(", ")}.` : "", outcome.notes].filter(Boolean).join(" ").slice(0, 400);
    onChange(addRehearsalEvent(withOutcome, { kind: "note", songId: song?.id, setlistId: setlist?.id, summary: `${kind === "gig" ? "Gig" : "Rehearsal"} outcome · ${result} · ${outcome.missedCues} missed cue(s)`, note: timelineNote }, now), `Logged ${kind} outcome${song ? ` for ${song.title}` : ""}`);
    setMissed("0"); setBlockers(""); setNotes("");
  };
  return <section className="library-management-card rehearsal-outcomes" aria-label="Rehearsal and performance outcomes">
    <span className="label">Outcome feedback · calibrate readiness</span><h3>How did it go in the room?</h3><p className="muted">Outcome notes are separate from mastery. They help compare readiness estimates with real rehearsals and gigs.</p>
    <div className="two-inputs"><label>Event type<select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="rehearsal">Rehearsal</option><option value="gig">Gig / performance</option></select></label><label>Overall result<select value={result} onChange={(event) => setResult(event.target.value as typeof result)}><option value="smooth">Smooth</option><option value="mixed">Mixed</option><option value="rough">Rough</option></select></label></div>
    <div className="two-inputs"><label>Missed cues<input type="number" min="0" max="100" value={missed} onChange={(event) => setMissed(event.target.value)} /></label><label>Blockers, comma-separated<input value={blockers} maxLength={600} onChange={(event) => setBlockers(event.target.value)} placeholder="lyrics, tuning, transition…" /></label></div><label>What changed or should be adjusted?<textarea rows={2} maxLength={600} value={notes} onChange={(event) => setNotes(event.target.value)} /></label><button className="btn" type="button" onClick={save} disabled={!song && !setlist}>Log outcome</button>
    {summary && <div className="outcome-summary"><strong>Recent {summary.count} event{summary.count === 1 ? "" : "s"}: {summary.smoothRate}% smooth · {summary.missedCues} missed cues</strong>{summary.averageStartingReadiness !== undefined && <small>Mean starting readiness {summary.averageStartingReadiness}%</small>}<p>{summary.calibration}</p></div>}
    <ul className="outcome-history">{recent.slice(0, 5).map((item) => <li key={item.id}><strong>{item.kind} · {item.result}</strong> · {new Date(item.occurredAt).toLocaleDateString()} · {item.missedCues} missed cue{item.missedCues === 1 ? "" : "s"}{item.notes ? ` · ${item.notes}` : ""}{item.blockers.length ? ` · blockers: ${item.blockers.join(", ")}` : ""}{item.songId && !song ? ` · ${songs.find((entry) => entry.id === item.songId)?.title ?? "Song"}` : ""}</li>)}</ul>
  </section>;
}
