"use client";

import { useMemo, useState } from "react";
import { buildRehearsalDebrief, saveRehearsalDebrief, type RehearsalDebriefSummary } from "../lib/songLibraryDebrief";
import type { LibrarySong, SongLibraryState } from "../lib/songLibrary";

function localInputValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function SongLibraryDebrief({ state, songs, songId, setlistId, onSave }: {
  state: SongLibraryState;
  songs: LibrarySong[];
  songId?: string;
  setlistId?: string;
  onSave: (state: SongLibraryState, summary: RehearsalDebriefSummary) => void;
}) {
  const now = new Date();
  const [from, setFrom] = useState(() => localInputValue(new Date(now.getTime() - 7 * 86400000)));
  const [to, setTo] = useState(() => localInputValue(now));
  const [reflection, setReflection] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [error, setError] = useState("");
  const summary = useMemo(() => {
    try { return buildRehearsalDebrief(state, songs, from, to, setlistId); }
    catch { return null; }
  }, [from, setlistId, songs, state, to]);

  const save = () => {
    if (!summary) { setError("Choose a valid window of up to 31 days."); return; }
    onSave(saveRehearsalDebrief(state, summary, reflection, followUp, setlistId, new Date().toISOString(), songId), summary);
    setReflection(""); setFollowUp(""); setError("Debrief saved to the local rehearsal timeline.");
  };

  return <section className="library-management-card rehearsal-debrief" aria-label="Rehearsal debrief">
    <span className="label">Session debrief · local metadata only</span>
    <h3>Capture what changed</h3>
    <p className="muted">Summarizes practice sessions, section journal notes, and open rehearsal assignments. Audio and video are never added to the debrief.</p>
    <div className="two-inputs"><label>From<input type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>Through<input type="datetime-local" value={to} onChange={(event) => setTo(event.target.value)} /></label></div>
    {!summary ? <p className="status-error" role="alert">Choose a valid window no longer than 31 days.</p> : <>
      <div className="debrief-stats"><strong>{summary.sessions} sessions</strong><strong>{summary.minutes} min</strong><strong>{summary.averageMasteryDelta > 0 ? "+" : ""}{summary.averageMasteryDelta} mastery avg.</strong></div>
      <p><strong>Songs rehearsed:</strong> {summary.songs.map((song) => `${song.title}${song.sessions ? ` (${song.sessions} session${song.sessions === 1 ? "" : "s"})` : ""}`).join(" · ") || "No sessions recorded in this window."}</p>
      {summary.sectionNotes.length > 0 && <div><strong>Section notes</strong><ul>{summary.sectionNotes.slice(0, 8).map((item, index) => <li key={`${item.songTitle}:${item.sectionTitle}:${index}`}><b>{item.songTitle} · {item.sectionTitle}</b>{item.improvement ? ` — improved: ${item.improvement}` : ""}{item.breakdown ? ` — snag: ${item.breakdown}` : ""}{item.nextStep ? ` — next: ${item.nextStep}` : ""}</li>)}</ul></div>}
      {summary.assignmentFollowUps.length > 0 && <div><strong>Open follow-ups</strong><ul>{summary.assignmentFollowUps.map((item) => <li key={item}>{item}</li>)}</ul></div>}
      <label>Reflection<textarea rows={2} maxLength={800} value={reflection} onChange={(event) => setReflection(event.target.value)} placeholder="What improved or felt ready?" /></label>
      <label>Next rehearsal focus<textarea rows={2} maxLength={800} value={followUp} onChange={(event) => setFollowUp(event.target.value)} placeholder="What should the group try next time?" /></label>
      <button className="btn primary" type="button" onClick={save}>Save debrief</button>
    </>}
    {error && <p className="muted" role="status">{error}</p>}
  </section>;
}
