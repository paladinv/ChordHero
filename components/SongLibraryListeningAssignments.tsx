"use client";

import { useMemo, useState } from "react";
import type { LibrarySong, SongLibraryState, SongListeningAssignment } from "../lib/songLibrary";

export default function SongLibraryListeningAssignments({ song, state, editable, canComplete, onChange }: { song: LibrarySong; state: SongLibraryState; editable: boolean; canComplete: boolean; onChange: (next: SongLibraryState, description: string) => void }) {
  const [title, setTitle] = useState(""); const [urlText, setUrlText] = useState(""); const [assignedTo, setAssignedTo] = useState(""); const [dueAt, setDueAt] = useState(""); const [sectionId, setSectionId] = useState(""); const [prompt, setPrompt] = useState(""); const [error, setError] = useState("");
  const assignments = useMemo(() => state.listeningAssignments.filter((item) => item.songId === song.id).slice(0, 30), [song.id, state.listeningAssignments]);
  const create = (event: React.FormEvent) => {
    event.preventDefault();
    let url: URL; try { url = new URL(urlText.trim()); } catch { setError("Enter a valid http or https reference URL."); return; }
    if (!editable || !["http:", "https:"].includes(url.protocol) || url.username || url.password || !title.trim()) { setError("Use a titled http/https listening reference without embedded credentials."); return; }
    const now = new Date().toISOString(); const item: SongListeningAssignment = { id: `listen-${crypto.randomUUID()}`, songId: song.id, referenceTitle: title.trim().slice(0, 120), referenceUrl: url.toString().slice(0, 500), assignedTo: assignedTo.trim().slice(0, 80) || undefined, dueAt: dueAt && !Number.isNaN(Date.parse(dueAt)) ? new Date(dueAt).toISOString() : undefined, sectionIds: sectionId ? [sectionId] : [], prompt: prompt.trim().slice(0, 400), createdAt: now, updatedAt: now };
    onChange({ ...state, listeningAssignments: [item, ...state.listeningAssignments].slice(0, 500) }, `Created a listening assignment for ${song.title}`);
    setTitle(""); setUrlText(""); setAssignedTo(""); setDueAt(""); setSectionId(""); setPrompt(""); setError("");
  };
  const toggle = (item: SongListeningAssignment) => {
    const completedAt = item.completedAt ? undefined : new Date().toISOString();
    onChange({ ...state, listeningAssignments: state.listeningAssignments.map((current) => current.id === item.id ? { ...current, completedAt, updatedAt: new Date().toISOString() } : current) }, completedAt ? "Marked listening assignment complete" : "Reopened listening assignment");
  };
  return <section className="library-management-card listening-assignments" aria-label="Listen-only rehearsal assignments">
    <span className="label">Listening assignments · metadata-only references</span><h3>Assign a focused listen</h3><p className="muted">Saves a link and a listening prompt only. Audio is not copied or uploaded; check the source’s terms before assigning it.</p>
    {assignments.map((item) => <article className="listening-assignment-row" key={item.id}><label><input type="checkbox" checked={Boolean(item.completedAt)} disabled={!canComplete} onChange={() => toggle(item)} /><span><strong>{item.referenceTitle}</strong><small>{item.assignedTo ? `For ${item.assignedTo}` : "Unassigned"}{item.dueAt ? ` · due ${new Date(item.dueAt).toLocaleDateString()}` : ""}{item.sectionIds.length ? ` · ${song.sections.find((section) => section.id === item.sectionIds[0])?.title ?? "section"}` : " · whole song"}</small>{item.prompt && <small>{item.prompt}</small>}</span></label><a href={item.referenceUrl} target="_blank" rel="noopener noreferrer">Open reference ↗</a></article>)}
    {!assignments.length && <p className="muted">No listening assignment for this song yet.</p>}
    <form className="listening-assignment-form" onSubmit={create}><div className="two-inputs"><label>Reference title<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} required /></label><label>Permitted source URL<input type="url" value={urlText} maxLength={500} onChange={(event) => setUrlText(event.target.value)} required placeholder="https://…" /></label></div><div className="two-inputs"><label>Assign to<input value={assignedTo} maxLength={80} onChange={(event) => setAssignedTo(event.target.value)} placeholder="Bandmate or student" /></label><label>Due date<input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></label></div><label>Focus section<select value={sectionId} onChange={(event) => setSectionId(event.target.value)}><option value="">Whole song</option>{song.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label><label>What should they listen for?<textarea rows={2} value={prompt} maxLength={400} onChange={(event) => setPrompt(event.target.value)} placeholder="e.g. Notice the bass entrance at the chorus." /></label><button className="btn" type="submit" disabled={!editable}>Create listening assignment</button>{error && <p className="status-error" role="alert">{error}</p>}</form>
  </section>;
}
