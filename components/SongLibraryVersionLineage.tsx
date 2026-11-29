"use client";

import { useMemo, useState } from "react";
import type { LibrarySong, SongLibraryState, SongVersionLineage } from "../lib/songLibrary";

const relationNames: Record<SongVersionLineage["relation"], string> = { "traditional-variant": "Traditional / regional variant", cover: "Cover", arrangement: "Arrangement", translation: "Translation", other: "Related version" };

export default function SongLibraryVersionLineage({ song, songs, state, editable, onChange, onSelect }: { song: LibrarySong; songs: LibrarySong[]; state: SongLibraryState; editable: boolean; onChange: (next: SongLibraryState, description: string) => void; onSelect: (songId: string) => void }) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<SongVersionLineage["relation"]>("traditional-variant");
  const [notes, setNotes] = useState("");
  const [candidateFilter, setCandidateFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const related = useMemo(() => state.versionLineages.filter((lineage) => lineage.songIds.includes(song.id)), [song.id, state.versionLineages]);
  const candidates = songs.filter((item) => item.id !== song.id && !state.archivedSongIds.includes(item.id) && `${item.title} ${item.artist}`.toLocaleLowerCase().includes(candidateFilter.trim().toLocaleLowerCase())).slice(0, 80);
  const create = (event: React.FormEvent) => {
    event.preventDefault();
    const songIds = [...new Set([song.id, ...selectedIds])];
    if (!editable || songIds.length < 2) return;
    const now = new Date().toISOString();
    const record: SongVersionLineage = { id: `song-lineage-${crypto.randomUUID()}`, name: name.trim().slice(0, 120) || `${song.title} versions`, relation, songIds, notes: notes.trim().slice(0, 600) || undefined, createdAt: now, updatedAt: now };
    onChange({ ...state, versionLineages: [record, ...state.versionLineages].slice(0, 200) }, `Linked ${songIds.length} related versions of ${song.title}`);
    setName(""); setNotes(""); setSelectedIds([]); setCandidateFilter("");
  };
  return <section className="library-management-card song-version-lineage" aria-label="Song version lineage">
    <span className="label">Related versions · distinct song records</span><h3>Keep variants connected</h3>
    <p className="muted">Link regional versions, covers, translations, and arrangements without combining their lyrics, rights, or practice history.</p>
    {related.map((lineage) => <article className="lineage-row" key={lineage.id}><strong>{lineage.name} · {relationNames[lineage.relation]}</strong>{lineage.notes && <p>{lineage.notes}</p>}<div className="chip-row">{lineage.songIds.map((id) => { const linked = songs.find((item) => item.id === id); return linked ? <button className="chip" type="button" key={id} aria-current={id === song.id ? "true" : undefined} onClick={() => onSelect(id)}>{linked.title} · {linked.artist}</button> : null; })}</div>{editable && <button className="text-button danger-text" type="button" onClick={() => onChange({ ...state, versionLineages: state.versionLineages.filter((item) => item.id !== lineage.id) }, `Removed version relationship “${lineage.name}”`)}>Remove relationship</button>}</article>)}
    {!related.length && <p className="muted">No version relationships for this song.</p>}
    <form className="song-lineage-form" onSubmit={create}><label>Relationship name<input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder={`${song.title} versions`} /></label><label>Type<select value={relation} onChange={(event) => setRelation(event.target.value as SongVersionLineage["relation"])}>{Object.entries(relationNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Find versions<input value={candidateFilter} maxLength={100} onChange={(event) => setCandidateFilter(event.target.value)} placeholder="Filter by title or artist" /></label><label>Versions to link<select multiple size={Math.min(5, Math.max(2, candidates.length))} value={selectedIds} onChange={(event) => setSelectedIds(Array.from(event.target.selectedOptions, (option) => option.value))}>{candidates.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.artist}</option>)}</select></label><small className="muted">Showing up to 80 matches. Hold Ctrl/Command to select multiple versions.</small><label>Context notes<textarea rows={2} maxLength={600} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Where these versions differ (optional)" /></label><button className="btn" type="submit" disabled={!editable || !selectedIds.length}>Link selected versions</button></form>
  </section>;
}
