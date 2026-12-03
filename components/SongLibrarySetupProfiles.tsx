"use client";

import { useMemo, useState } from "react";
import { SONG_INSTRUMENTS, type LibrarySong, type SongInstrument, type SongInstrumentSetupProfile, type SongLibraryState } from "../lib/songLibrary";
import { assessInstrumentSetup } from "../lib/songLibraryExtensions";

const instruments: SongInstrument[] = SONG_INSTRUMENTS;
const instrumentLabel = (instrument: SongInstrument) => instrument === "alto-sax" ? "Alto sax" : instrument[0].toUpperCase() + instrument.slice(1);
export default function SongLibrarySetupProfiles({ state, song, editable, onChange }: { state: SongLibraryState; song?: LibrarySong; editable: boolean; onChange: (next: SongLibraryState, description: string) => void }) {
  const [name, setName] = useState(""); const [instrument, setInstrument] = useState<SongInstrument>("guitar"); const [tuningId, setTuningId] = useState("standard"); const [maxCapo, setMaxCapo] = useState("7"); const [notes, setNotes] = useState("");
  const create = (event: React.FormEvent) => {
    event.preventDefault(); if (!editable) return;
    const now = new Date().toISOString(); const profile: SongInstrumentSetupProfile = { id: `setup-${crypto.randomUUID()}`, name: name.trim().slice(0, 100) || `${instrument} setup`, instrument, tuningId: tuningId.trim().slice(0, 48) || "standard", maxCapo: Math.max(0, Math.min(12, Number(maxCapo) || 0)), notes: notes.trim().slice(0, 300) || undefined, active: true, updatedAt: now };
    onChange({ ...state, instrumentSetups: [profile, ...state.instrumentSetups.map((item) => item.instrument === instrument ? { ...item, active: false } : item)].slice(0, 100) }, `Saved ${profile.name}`);
    setName(""); setNotes("");
  };
  const active = useMemo(() => state.instrumentSetups.filter((item) => item.active), [state.instrumentSetups]);
  return <section className="library-management-card instrument-setup-profiles" aria-label="Instrument setup profiles">
    <span className="label">Instrument setups · personal constraints</span><h3>Check arrangements against your gear</h3><p className="muted">Profiles stay local. Tuning IDs are matched exactly; use “any” when the setup accepts every tuning.</p>
    {state.instrumentSetups.map((setup) => <article className="setup-profile-row" key={setup.id}><div><strong>{setup.name}{setup.active ? " · active" : ""}</strong><small>{setup.instrument} · {setup.tuningId} tuning · capo ≤ {setup.maxCapo}{setup.notes ? ` · ${setup.notes}` : ""}</small></div><div className="chip-row"><button className="text-button" type="button" disabled={!editable || setup.active} onClick={() => onChange({ ...state, instrumentSetups: state.instrumentSetups.map((item) => item.instrument === setup.instrument ? { ...item, active: item.id === setup.id, updatedAt: new Date().toISOString() } : item) }, `Activated ${setup.name}`)}>Use</button><button className="text-button" type="button" disabled={!editable} onClick={() => onChange({ ...state, instrumentSetups: state.instrumentSetups.filter((item) => item.id !== setup.id) }, `Deleted ${setup.name}`)}>Delete</button></div></article>)}
    {song && active.length > 0 && <div className="setup-match-list"><strong>{song.title} setup check</strong>{song.variations.slice(0, 16).map((variation) => { const profiles = active.filter((item) => item.instrument === (variation.instrument ?? "guitar")); const assessment = profiles.length ? assessInstrumentSetup(variation, profiles[0]) : undefined; return <p key={variation.id}><b>{variation.name}</b> · {assessment ? assessment.compatible ? `fits ${profiles[0].name}` : assessment.reasons.join(" ") : "No active matching instrument profile."}</p>; })}</div>}
    <form className="setup-profile-form" onSubmit={create}><div className="two-inputs"><label>Name<input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="My acoustic guitar" /></label><label>Instrument<select value={instrument} onChange={(event) => setInstrument(event.target.value as SongInstrument)}>{instruments.map((item) => <option key={item} value={item}>{instrumentLabel(item)}</option>)}</select></label></div><div className="two-inputs"><label>Preferred tuning ID<input value={tuningId} maxLength={48} onChange={(event) => setTuningId(event.target.value)} placeholder="standard or any" /></label><label>Maximum capo<input type="number" min="0" max="12" value={maxCapo} onChange={(event) => setMaxCapo(event.target.value)} /></label></div><label>Gear notes<textarea rows={2} maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="String gauge, setup constraints, instrument notes" /></label><button className="btn" type="submit" disabled={!editable}>Save setup profile</button></form>
  </section>;
}
