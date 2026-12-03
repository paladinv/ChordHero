"use client";

import { useEffect, useState } from "react";
import { SONG_INSTRUMENTS, type LibrarySong, type SongArrangementPart, type SongArrangementPartKind, type SongInstrument } from "../lib/songLibrary";

const instruments: SongInstrument[] = SONG_INSTRUMENTS;
const instrumentLabel = (instrument: SongInstrument) => instrument === "alto-sax" ? "Alto sax" : instrument[0].toUpperCase() + instrument.slice(1);
const kinds: SongArrangementPartKind[] = ["lead-vocal", "harmony-vocal", "rhythm", "lead", "bass", "other"];

export default function SongLibraryPartLanes({ song, defaultInstrument, editable, onSave }: { song: LibrarySong; defaultInstrument: SongInstrument; editable: boolean; onSave: (lanes: SongArrangementPart[]) => void }) {
  const [draft, setDraft] = useState<SongArrangementPart[]>(song.partLanes ?? []);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setDraft(song.partLanes ?? []); setDirty(false); }, [song.id, song.partLanes]);
  const change = (id: string, update: Partial<SongArrangementPart>) => { setDraft((items) => items.map((item) => item.id === id ? { ...item, ...update } : item)); setDirty(true); };
  const changeSection = (id: string, sectionId: string, content: string) => { setDraft((items) => items.map((item) => item.id !== id ? item : { ...item, sections: [...item.sections.filter((entry) => entry.sectionId !== sectionId), { sectionId, content }] })); setDirty(true); };
  const add = () => {
    if (draft.length >= 4) return;
    const instrument = instruments.includes(defaultInstrument) ? defaultInstrument : "guitar";
    setDraft((items) => [...items, { id: "part-" + crypto.randomUUID(), name: "Part " + (items.length + 1), kind: instrument === "vocals" ? "lead-vocal" : instrument === "bass" ? "bass" : "rhythm", instrument, sections: [] }]); setDirty(true);
  };
  return <section className="library-management-card song-part-lanes" aria-label="Part-level arrangement lanes">
    <span className="label">Part lanes · section-aligned</span><h3>Assign and edit each part</h3>
    <p className="muted">Keep lead, harmony, and instrument notes attached to song sections. Lanes are stored with the song and travel with its local backups.</p>
    {draft.map((part) => <fieldset className="song-part-lane" key={part.id}>
      <legend>{part.name} · {part.instrument}</legend>
      <div className="two-inputs"><label>Lane name<input maxLength={80} value={part.name} disabled={!editable} onChange={(event) => change(part.id, { name: event.target.value })} /></label><label>Part type<select value={part.kind} disabled={!editable} onChange={(event) => change(part.id, { kind: event.target.value as SongArrangementPartKind })}>{kinds.map((kind) => <option value={kind} key={kind}>{kind.replace(/-/g, " ")}</option>)}</select></label></div>
      <div className="two-inputs"><label>Instrument<select value={part.instrument} disabled={!editable} onChange={(event) => change(part.id, { instrument: event.target.value as SongInstrument })}>{instruments.map((instrument) => <option value={instrument} key={instrument}>{instrumentLabel(instrument)}</option>)}</select></label><label>Performer<input maxLength={80} value={part.performer ?? ""} disabled={!editable} placeholder="Name or band role" onChange={(event) => change(part.id, { performer: event.target.value })} /></label></div>
      {song.sections.map((section) => <label className="song-part-section" key={section.id}>{section.title}<textarea rows={2} maxLength={1200} disabled={!editable} value={part.sections.find((entry) => entry.sectionId === section.id)?.content ?? ""} placeholder="Lyrics, chords, tab, cue, or arrangement note for this part" onChange={(event) => changeSection(part.id, section.id, event.target.value)} /></label>)}
      <label>Part notes<textarea rows={2} maxLength={600} value={part.notes ?? ""} disabled={!editable} onChange={(event) => change(part.id, { notes: event.target.value })} /></label>
      {editable && <button className="text-button" type="button" onClick={() => { setDraft((items) => items.filter((item) => item.id !== part.id)); setDirty(true); }}>Remove part lane</button>}
    </fieldset>)}
    {!draft.length && <p className="muted">No part lanes yet. Add one for a vocalist or instrument.</p>}
    <div className="chip-row">{editable && <button className="btn" type="button" onClick={add} disabled={draft.length >= 4}>Add part lane</button>}{editable && <button className="btn primary" type="button" onClick={() => { onSave(draft); setDirty(false); }} disabled={!dirty}>Save part arrangement</button>}</div>
    {!editable && <p className="muted">Your current role can view these parts but cannot edit them.</p>}
  </section>;
}
