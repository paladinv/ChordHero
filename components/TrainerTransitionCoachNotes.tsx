"use client";

import { useEffect, useMemo, useState } from "react";
import { CHORD_LOOKUP } from "../lib/chords";
import { normalizeTrainerCoachResponse, type TrainerCoachCue as Cue } from "../lib/trainerCoachExchange";

type RoundTransition = { from: string; to: string; rating: "clean" | "needsWork" | "missed" | "unrated" };
type Props = { transitions: string[]; songTitle: string; roundSummary?: RoundTransition[] };
const STORAGE_KEY = "chord-hero.trainer.transition-coach-cues.v1";
const SECTIONS = ["Any section", "Verse", "Chorus", "Bridge", "Turnaround"];

function readCues(): Cue[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 40).flatMap((value): Cue[] => value && typeof value === "object" && typeof value.target === "string" && typeof value.note === "string" ? [{ id: String(value.id ?? "").slice(0, 220), target: value.target.slice(0, 100), section: SECTIONS.includes(value.section) ? value.section : SECTIONS[0], note: value.note.slice(0, 300), updatedAt: Number(value.updatedAt) || 0 }] : []);
  } catch { return []; }
}

export default function TrainerTransitionCoachNotes({ transitions, songTitle, roundSummary = [] }: Props) {
  const [cues, setCues] = useState<Cue[]>([]);
  const [target, setTarget] = useState(transitions[0] ?? "");
  const [section, setSection] = useState(SECTIONS[0]);
  const [note, setNote] = useState("");
  const [exchangeMessage, setExchangeMessage] = useState("Coach responses can be imported as local transition cues.");
  const options = useMemo(() => [...new Set([...transitions, ...cues.map((cue) => cue.target)])].slice(0, 60), [cues, transitions]);
  const requestRound = useMemo(() => {
    if (roundSummary.length) return roundSummary.slice(0, 40);
    return options.slice(0, 40).flatMap((key) => {
      const [from, to] = key.split(" → ");
      return from && to ? [{ from, to, rating: "unrated" as const }] : [];
    });
  }, [options, roundSummary]);
  useEffect(() => { setCues(readCues()); }, []);
  useEffect(() => { if (!options.includes(target) && options[0]) setTarget(options[0]); }, [options, target]);
  const selectedKey = `${songTitle || "Practice"} · ${section} · ${target || "General cue"}`;
  const matching = cues.find((cue) => cue.target === target && cue.section === section && (cue.id.startsWith(`${songTitle || "Practice"} ·`) || cue.id === selectedKey));
  useEffect(() => { setNote(matching?.note ?? ""); }, [matching?.id, matching?.note, selectedKey]);
  const save = () => {
    if (!note.trim()) return;
    const nextCue: Cue = { id: selectedKey, target, section, note: note.trim().slice(0, 300), updatedAt: Date.now() };
    const next = [nextCue, ...cues.filter((cue) => cue.id !== selectedKey)].slice(0, 40);
    setCues(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  };
  const remove = (cue: Cue) => {
    const next = cues.filter((item) => item.id !== cue.id);
    setCues(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  };
  const exportReviewRequest = () => {
    const payload = {
      kind: "chord-hero-coach-review",
      version: 1,
      songTitle: (songTitle || "Practice").slice(0, 80),
      exportedAt: new Date().toISOString(),
      round: requestRound.map((item) => ({ from: item.from.slice(0, 40), to: item.to.slice(0, 40), rating: item.rating })),
      coachFeedback: requestRound.map((item) => ({ from: item.from.slice(0, 40), to: item.to.slice(0, 40), section: SECTIONS[0], note: "" })),
      instructions: "Add a short note (up to 300 characters) to coachFeedback entries. Keep each from/to pair unchanged so feedback stays attached to the exact transition.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "chord-hero-coach-review.json"; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setExchangeMessage(`Exported ${requestRound.length} transition${requestRound.length === 1 ? "" : "s"} with self-ratings and no recordings.`);
  };
  const importCoachResponse = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 100_000) throw new Error("Response rejected: files must be 100 KB or smaller.");
      const payload: unknown = JSON.parse(await file.text());
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Response rejected: invalid coach review file.");
      const imported = normalizeTrainerCoachResponse(payload, options, (name) => CHORD_LOOKUP.has(name), songTitle || "Practice");
      if (!imported.length) throw new Error("No valid notes found. Feedback must match a supported chord transition in the review request.");
      const byId = new Map(cues.map((cue) => [cue.id, cue]));
      imported.forEach((cue) => byId.set(cue.id, cue));
      const next = [...byId.values()].sort((left, right) => right.updatedAt - left.updatedAt).slice(0, 40);
      setCues(next);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { setExchangeMessage("Imported for this visit, but local storage was unavailable."); return; }
      setExchangeMessage(`Imported ${imported.length} coach cue${imported.length === 1 ? "" : "s"} for exact transitions. Notes are saved only in this browser.`);
    } catch (error) {
      setExchangeMessage(error instanceof Error ? error.message : "The coach response could not be imported.");
    }
  };
  return <article className="trainer-transition-coach-notes">
    <span className="label">Transition-specific coach cues</span>
    <p>Attach notes locally or export a round for a coach to annotate, then import their response. Feedback stays linked to the exact chord change; recordings are never included.</p>
    <div className="trainer-inline-actions"><button className="btn" type="button" onClick={exportReviewRequest} disabled={!requestRound.length}>Export review request</button><label>Import coach response<input type="file" accept="application/json,.json" onChange={(event) => { void importCoachResponse(event.target.files?.[0]); event.target.value = ""; }} /></label></div>
    <small role="status">{exchangeMessage}</small>
    <div className="trainer-inline-actions"><label>Transition<select value={target} onChange={(event) => setTarget(event.target.value)}><option value="">General practice</option>{options.map((value) => <option key={value}>{value}</option>)}</select></label><label>Section<select value={section} onChange={(event) => setSection(event.target.value)}>{SECTIONS.map((value) => <option key={value}>{value}</option>)}</select></label></div>
    <label>Coach cue for {selectedKey}<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} placeholder="e.g. Keep finger 3 anchored, then release the index last." /></label>
    <button className="btn" type="button" onClick={save} disabled={!note.trim()}>Save cue locally</button>
    {cues.length > 0 && <ul className="trainer-coach-cue-list">{cues.map((cue) => <li key={cue.id}><span><strong>{cue.target || "General cue"}</strong> · {cue.section}<small>{cue.note}</small></span><button className="btn ghost" type="button" onClick={() => remove(cue)}>Remove</button></li>)}</ul>}
  </article>;
}
