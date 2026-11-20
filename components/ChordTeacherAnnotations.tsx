"use client";

import { useEffect, useState } from "react";
import type { ChordLibraryItem } from "../lib/chords";
import { addChordTeacherAnnotation, annotationsForChartRevision, CHORD_TEACHER_ANNOTATIONS_KEY, chordChartRevisionKey, normalizeChordTeacherAnnotations, type ChordTeacherAnnotation } from "../lib/chordTeacherAnnotations";

function exportAnnotations(notes: readonly ChordTeacherAnnotation[], chartName: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ format: "chord-hero-teacher-notes", version: 1, chartName, annotations: notes }, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url; link.download = "chord-hero-teacher-notes.json"; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ChordTeacherAnnotations({ entry }: { entry: ChordLibraryItem }) {
  const [allNotes, setAllNotes] = useState<ChordTeacherAnnotation[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [string, setString] = useState("");
  const [fret, setFret] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [referenceTime, setReferenceTime] = useState("");
  const [status, setStatus] = useState("");
  const revision = chordChartRevisionKey(entry);
  const notes = annotationsForChartRevision(allNotes, entry.id, revision);
  const olderNotes = allNotes.filter((item) => item.chartId === entry.id && item.revision !== revision);

  useEffect(() => {
    try { setAllNotes(normalizeChordTeacherAnnotations(JSON.parse(localStorage.getItem(CHORD_TEACHER_ANNOTATIONS_KEY) ?? "[]"))); }
    catch { setAllNotes([]); }
    setHydrated(true);
  }, []);

  const save = () => {
    const next = addChordTeacherAnnotation(allNotes, { chartId: entry.id, revision, author, body, ...(string ? { string: Number(string) } : {}), ...(fret !== "" ? { fret: Number(fret) } : {}), referenceUrl, referenceTime });
    const saved = next.some((item) => item.chartId === entry.id && item.revision === revision && item.body === body.trim().slice(0, 600) && item.string === (string ? Number(string) : undefined) && item.fret === (fret === "" ? undefined : Number(fret)));
    if (!body.trim() || !saved) { setStatus(!body.trim() ? "Add a short teaching note before saving." : "That note could not be validated. Check its chart location and reference URL."); return; }
    try {
      localStorage.setItem(CHORD_TEACHER_ANNOTATIONS_KEY, JSON.stringify(next));
      setAllNotes(next); setBody(""); setReferenceUrl(""); setReferenceTime(""); setStatus("Teacher note saved locally and pinned to this chart revision.");
    } catch { setStatus("Could not save this note; browser storage may be unavailable or full."); }
  };

  return <section className="chord-teacher-annotations" aria-labelledby="chord-teacher-notes-title">
    <div className="library-section-heading"><div><span className="label">Teaching feedback</span><h4 id="chord-teacher-notes-title">Notes on this chart revision</h4></div><button className="btn ghost" type="button" disabled={!notes.length} onClick={() => exportAnnotations(notes, entry.chord.name)}>Export notes</button></div>
    <p className="muted">Anchor feedback to a string and fret, and optionally include a teacher reference link and timestamp. Notes stay on this device and are tied to the chart shape shown here.</p>
    <div className="chart-annotation-controls">
      <label>Teacher name<input maxLength={80} value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Teacher"/></label>
      <label>String (optional)<select value={string} onChange={(event) => setString(event.target.value)}><option value="">Whole chart</option>{entry.chord.frets.map((_, index) => <option key={index} value={entry.chord.frets.length - index}>String {entry.chord.frets.length - index}</option>)}</select></label>
      <label>Fret (optional)<select value={fret} onChange={(event) => setFret(event.target.value)}><option value="">No fret pin</option>{Array.from({ length: 26 }, (_, index) => index - 1).map((value) => <option key={value} value={value}>{value < 0 ? "Muted" : value === 0 ? "Open" : `Fret ${value}`}</option>)}</select></label>
      <label>Reference URL<input type="url" maxLength={300} value={referenceUrl} onChange={(event) => setReferenceUrl(event.target.value)} placeholder="https://…"/></label>
      <label>Video timestamp<input maxLength={8} value={referenceTime} onChange={(event) => setReferenceTime(event.target.value)} placeholder="1:24"/></label>
    </div>
    <label>Teaching note<textarea maxLength={600} rows={3} value={body} onChange={(event) => setBody(event.target.value)} placeholder="For example: keep the fingertip closer to the fret wire on string 2."/></label>
    <button className="btn" type="button" disabled={!hydrated || !body.trim()} onClick={save}>Pin note to this chart</button>
    {status ? <p role="status" aria-live="polite">{status}</p> : null}
    {notes.length ? <ul className="chord-teacher-note-list">{notes.map((note) => <li key={note.id}><strong>{note.author}</strong><time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleDateString()}</time>{note.string ? <span>String {note.string}{note.fret === undefined ? "" : ` · ${note.fret < 0 ? "muted" : note.fret === 0 ? "open" : `fret ${note.fret}`}`}</span> : <span>Whole chart</span>}<p>{note.body}</p>{note.referenceUrl ? <a href={note.referenceUrl} target="_blank" rel="noreferrer">Reference{note.referenceTime ? ` · ${note.referenceTime}` : ""}</a> : null}</li>)}</ul> : <p className="muted">No notes are attached to this chart revision yet.</p>}
    {olderNotes.length ? <details><summary>{olderNotes.length} note{olderNotes.length === 1 ? "" : "s"} on an earlier shape revision</summary><ul className="chord-teacher-note-list">{olderNotes.slice(-20).map((note) => <li key={note.id}><strong>{note.author}</strong><span>Earlier chart shape</span><p>{note.body}</p></li>)}</ul></details> : null}
  </section>;
}
