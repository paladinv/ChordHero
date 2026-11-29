"use client";

import { useEffect, useState } from "react";
import type { Chord } from "./ChordDiagram";
import { buildTrainerPlaylistSession, type TrainerPlaylistSessionStage } from "../lib/trainerPlaylistSession";
import { DEFAULT_TRAINER_PLAYLIST, moveTrainerPlaylistStage, normalizeTrainerPlaylistStages, normalizeTrainerPlaylistTemplates, TRAINER_PLAYLIST_KINDS, type TrainerPlaylistKind, type TrainerPlaylistTemplate } from "../lib/trainerPlaylistTemplates";
import styles from "./TrainerPlaylistBuilder.module.css";

const STORAGE_KEY = "chord-hero.trainer.playlists.v1";
const STAGE_LABELS: Record<TrainerPlaylistKind, string> = {
  warmup: "Warm-up",
  focus: "Targeted transition",
  rhythm: "Rhythm round",
  finish: "Song section or progression",
};

type Stored = { stages: TrainerPlaylistKind[]; templates: TrainerPlaylistTemplate[]; selectedId: string };

function readStored(): Stored {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") as Partial<Stored>;
    const templates = normalizeTrainerPlaylistTemplates(value.templates);
    return {
      stages: normalizeTrainerPlaylistStages(value.stages),
      templates,
      selectedId: typeof value.selectedId === "string" && templates.some((template) => template.id === value.selectedId) ? value.selectedId : "",
    };
  } catch {
    return { stages: [...DEFAULT_TRAINER_PLAYLIST], templates: [], selectedId: "" };
  }
}

export default function TrainerPlaylistBuilder<T extends { drill: string; length: number; pace: number | "manual"; bpm: number; warmUp: boolean; rhythm: boolean; landingCheckpoint: boolean; strum: string; songId: string }>({
  locked, active, maxMinutes, onMaxMinutes, onStart, message, results, stageIndex, stageCount, onStop,
  currentSetup, pair, availableChords, songSet,
}: {
  locked: boolean;
  active: boolean;
  maxMinutes: number;
  onMaxMinutes: (minutes: number) => void;
  onStart: (stages: TrainerPlaylistSessionStage<T>[]) => void;
  message: string;
  results: string[];
  stageIndex: number;
  stageCount: number;
  onStop: () => void;
  currentSetup: T;
  pair: [string, string];
  availableChords: Chord[];
  songSet: { id: string; title: string; chords: Chord[] } | null;
}) {
  const [stages, setStages] = useState<TrainerPlaylistKind[]>([...DEFAULT_TRAINER_PLAYLIST]);
  const [templates, setTemplates] = useState<TrainerPlaylistTemplate[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const saved = readStored();
    setStages(saved.stages);
    setTemplates(saved.templates);
    setSelectedId(saved.selectedId);
  }, []);

  const persist = (next: Partial<Stored>) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        stages: next.stages ?? stages,
        templates: next.templates ?? templates,
        selectedId: next.selectedId ?? selectedId,
      }));
      return true;
    } catch {
      setStatus("Could not save playlist preferences locally; the current list still works this visit.");
      return false;
    }
  };

  const updateStages = (next: TrainerPlaylistKind[]) => {
    setStages(next);
    setSelectedId("");
    persist({ stages: next, selectedId: "" });
  };

  const saveTemplate = () => {
    if (!stages.length) { setStatus("Add at least one stage before saving."); return; }
    const name = templateName.trim().slice(0, 40) || "Practice playlist " + (templates.length + 1);
    const existing = templates.find((template) => template.name.toLowerCase() === name.toLowerCase());
    if (!existing && templates.length >= 8) { setStatus("The local template shelf is full (8). Replace or remove one first."); return; }
    const template = { id: existing?.id ?? "playlist-" + Date.now(), name, stages: [...stages] };
    const next = existing ? templates.map((item) => item.id === existing.id ? template : item) : [...templates, template];
    setTemplates(next);
    setSelectedId(template.id);
    setTemplateName("");
    if (persist({ templates: next, selectedId: template.id })) setStatus("Saved “" + name + "” on this device.");
  };

  const loadTemplate = (id: string) => {
    setSelectedId(id);
    const selected = templates.find((template) => template.id === id);
    if (!selected) return;
    setStages([...selected.stages]);
    if (persist({ stages: selected.stages, selectedId: id })) setStatus("Loaded “" + selected.name + "”.");
  };

  const removeTemplate = () => {
    const next = templates.filter((template) => template.id !== selectedId);
    setTemplates(next);
    setSelectedId("");
    if (persist({ templates: next, selectedId: "" })) setStatus("Removed the selected local playlist template.");
  };

  const toggle = (kind: TrainerPlaylistKind, checked: boolean) => {
    if (checked) updateStages([...stages, kind]);
    else if (stages.length > 1) updateStages(stages.filter((stage) => stage !== kind));
  };

  return <section className={styles.root} aria-label="Practice playlist builder">
    <div className={styles.heading}>
      <span className="label">Practice playlist</span>
      <strong>{active ? "Stage " + stageIndex + " of " + stageCount : "Build a short guided session"}</strong>
      <small>Choose, reorder, and save warm-up, transition, rhythm, and song/progression stages. Templates are stored locally.</small>
    </div>
    <div className={styles.templates}>
      <label>Saved template<select value={selectedId} onChange={(event) => loadTemplate(event.target.value)} disabled={locked || active}>
        <option value="">Current playlist</option>
        {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
      </select></label>
      <label>Maximum session length<select value={maxMinutes} onChange={(event) => onMaxMinutes(Number(event.target.value))} disabled={locked || active}>
        {[5, 10, 15, 20].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
      </select></label>
      {selectedId && <button className="btn ghost" type="button" onClick={removeTemplate} disabled={locked || active}>Remove template</button>}
    </div>
    <div className={styles.list}>
      {stages.map((kind, index) => <div className={styles.row} key={kind}>
        <label><input type="checkbox" checked={stages.includes(kind)} onChange={(event) => toggle(kind, event.target.checked)} disabled={locked || active || stages.length === 1} />{STAGE_LABELS[kind]}</label>
        <span aria-hidden="true">Stage {index + 1}</span>
        <button className="btn ghost" type="button" aria-label={"Move " + STAGE_LABELS[kind] + " earlier"} onClick={() => updateStages(moveTrainerPlaylistStage(stages, index, -1))} disabled={locked || active || index === 0}>↑</button>
        <button className="btn ghost" type="button" aria-label={"Move " + STAGE_LABELS[kind] + " later"} onClick={() => updateStages(moveTrainerPlaylistStage(stages, index, 1))} disabled={locked || active || index === stages.length - 1}>↓</button>
      </div>)}
      {TRAINER_PLAYLIST_KINDS.filter((kind) => !stages.includes(kind)).map((kind) => <label key={kind}><input type="checkbox" checked={false} onChange={(event) => toggle(kind, event.target.checked)} disabled={locked || active} /> Add {STAGE_LABELS[kind]}</label>)}
    </div>
    <div className={styles.actions}>
      <label>Save as<input value={templateName} maxLength={40} onChange={(event) => setTemplateName(event.target.value)} placeholder="Open-chord warmup" disabled={locked || active} /></label>
      <button className="btn" type="button" onClick={saveTemplate} disabled={locked || active}>Save template</button>
      <button className="btn primary" type="button" onClick={() => onStart(buildTrainerPlaylistSession([...stages], currentSetup, pair, availableChords, songSet))} disabled={locked || active || !stages.length}>Start playlist</button>
      {active && <button className="btn ghost" type="button" onClick={onStop}>Stop after current round</button>}
    </div>
    <small className={styles.status} role="status" aria-live="polite">{status || message}</small>
    {results.length > 0 && <ul aria-label="Playlist stage recap">{results.map((item, index) => <li key={item + "-" + index}>{item}</li>)}</ul>}
  </section>;
}
