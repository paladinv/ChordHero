"use client";

import { useMemo, useState } from "react";
import ChordDiagram from "./ChordDiagram";
import { hasValidCustomTrainerTuning, trainerTuningNotes } from "../lib/trainerTuning";
import { buildTrainerTriadShapes, TRAINER_TRIAD_ZONE_LABELS, type TrainerTriadQuality, type TrainerTriadZone } from "../lib/trainerTriads";
import styles from "./TrainerTriadNavigator.module.css";

type Setup = { tuning?: unknown; customTuning?: unknown; capo?: unknown; orientation?: unknown };
const ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const ZONES: Array<TrainerTriadZone | "all"> = ["all", "open", "low", "mid", "upper", "high"];

export default function TrainerTriadNavigator({ setup }: { setup: object }) {
  const active = setup as Setup;
  const tuningId = active.tuning === "dropD" || active.tuning === "dadgad" || active.tuning === "openG" || active.tuning === "custom" ? active.tuning : "standard";
  const customTuning = typeof active.customTuning === "string" ? active.customTuning : "";
  const capo = Math.max(0, Math.min(12, Math.round(Number(active.capo) || 0)));
  const orientation = active.orientation === "left" ? "left" : "right";
  const tuningNotes = useMemo(() => trainerTuningNotes(tuningId, customTuning), [customTuning, tuningId]);
  const validTuning = tuningId !== "custom" || hasValidCustomTrainerTuning(customTuning);
  const [root, setRoot] = useState("C");
  const [quality, setQuality] = useState<TrainerTriadQuality>("major");
  const [zone, setZone] = useState<TrainerTriadZone | "all">("all");
  const [stringSet, setStringSet] = useState("all");
  const shapes = useMemo(() => validTuning ? buildTrainerTriadShapes(root, quality, tuningNotes, capo) : [], [capo, quality, root, tuningNotes, validTuning]);
  const visible = shapes.filter((shape) => (zone === "all" || shape.zone === zone) && (stringSet === "all" || shape.stringSet === stringSet)).slice(0, 12);
  const zoneCount = (candidate: TrainerTriadZone) => shapes.filter((shape) => shape.zone === candidate).length;
  const stringSets = [...new Set(shapes.map((shape) => shape.stringSet))];

  return <section className={styles.root} aria-labelledby="trainer-triad-title">
    <h3 id="trainer-triad-title">Triad positions across the neck</h3>
    <p>Compare root-position, first-inversion, and second-inversion shapes in movable fretboard regions. This is CAGED-inspired triad practice, not a catalog of full CAGED barre/open grips. Positions are calculated from your active tuning and capo.</p>
    {!validTuning && <small role="status">Enter six valid string notes in the Trainer setup to map this custom tuning; no standard-tuning assumption is being used.</small>}
    <div className={styles.controls}>
      <label>Root <select value={root} onChange={(event) => setRoot(event.target.value)}>{ROOTS.map((note) => <option key={note}>{note}</option>)}</select></label>
      <label>Triad <select value={quality} onChange={(event) => setQuality(event.target.value as TrainerTriadQuality)}><option value="major">Major</option><option value="minor">Minor</option></select></label>
      <label>Neck region <select value={zone} onChange={(event) => setZone(event.target.value as TrainerTriadZone | "all")}><option value="all">All five regions</option>{ZONES.filter((item): item is TrainerTriadZone => item !== "all").map((item) => <option key={item} value={item}>{TRAINER_TRIAD_ZONE_LABELS[item]} · {zoneCount(item)} shapes</option>)}</select></label>
      <label>String set <select value={stringSet} onChange={(event) => setStringSet(event.target.value)}><option value="all">All available sets</option>{stringSets.map((item) => <option key={item}>{item}</option>)}</select></label>
    </div>
    <small>{tuningNotes.join(" · ")}{capo ? ` · capo ${capo}` : ""}. Open positions in the diagrams are relative to the capo.</small>
    {validTuning && <div className={styles.cards} aria-live="polite">{visible.map((shape) => <article className={styles.card} key={shape.id}>
      <strong>{shape.root} {shape.quality} · {shape.inversion}</strong>
      <ChordDiagram chord={shape.chord} orientation={orientation} />
      <small>{TRAINER_TRIAD_ZONE_LABELS[shape.zone]} region · strings {shape.stringSet} · notes {shape.noteNames.join("–")}</small>
    </article>)}</div>}
    {validTuning && !visible.length && <p>No three-string triad shapes were found in that selection. Try another neck region or string set.</p>}
    {visible.length > 0 && <small>Showing up to {visible.length} movable voicings. Each shape contains the root, third, and fifth once; use the inversion label to compare its bass note.</small>}
  </section>;
}
