"use client";

import { useEffect, useMemo, useState } from "react";
import type { Chord } from "./ChordDiagram";
import ChordDiagram from "./ChordDiagram";
import { CHORD_LIBRARY } from "../lib/chords";
import { hasValidCustomTrainerTuning } from "../lib/trainerTuning";
import { tuningChoice } from "../lib/trainerEnhancements";
import { trainerTuningCatalog } from "../lib/trainerTuningCatalog";
import { interpretCatalogShape } from "../lib/trainerPitchInterpretation";
import styles from "./TrainerTriadNavigator.module.css";

type Setup = { tuning?: unknown; customTuning?: unknown; capo?: unknown; orientation?: unknown };

export default function TrainerTuningVoicingCatalog({ route, setup }: { route: Chord[]; setup: object }) {
  const active = setup as Setup;
  const tuningId = String(active.tuning ?? "standard");
  const customTuning = typeof active.customTuning === "string" ? active.customTuning : "";
  const capo = Math.max(0, Math.min(12, Math.round(Number(active.capo) || 0)));
  const orientation = active.orientation === "left" ? "left" : "right";
  const names = useMemo(() => [...new Set(route.map((chord) => chord.name.trim()).filter(Boolean))].slice(0, 40), [route]);
  const [selected, setSelected] = useState(names[0] ?? "");
  useEffect(() => { setSelected((current) => names.includes(current) ? current : names[0] ?? ""); }, [names]);
  const validCustom = tuningId !== "custom" || hasValidCustomTrainerTuning(customTuning);
  const choice = useMemo(() => tuningChoice(tuningId, customTuning), [customTuning, tuningId]);
  const rows = useMemo(() => validCustom ? trainerTuningCatalog(CHORD_LIBRARY, selected).map((entry) => ({ entry, interpretation: interpretCatalogShape(entry, choice, capo) })) : [], [capo, choice, selected, validCustom]);
  const verifiedCount = rows.filter((row) => row.interpretation.verified).length;

  return <section className={styles.root} aria-labelledby="trainer-tuning-catalog-title">
    <h3 id="trainer-tuning-catalog-title">Tuning-specific chord voicings</h3>
    <p>Choose a chord from this route to inspect catalog shapes calculated against the active tuning and capo. A verified match means the fretted pitches form the intended harmony; it is not an audio measurement.</p>
    {!validCustom && <small role="status">This custom tuning is incomplete. Voicings remain unverified until six valid string notes are entered.</small>}
    {names.length > 0 && <label>Route chord <select value={selected} onChange={(event) => setSelected(event.target.value)}>{names.map((name) => <option key={name}>{name}</option>)}</select></label>}
    <small>Active setup: {choice.label}{capo ? ` · capo ${capo}` : " · no capo"} · {validCustom ? `${verifiedCount}/${rows.length} catalog shapes verified` : "catalog pitch audit paused"}</small>
    {validCustom && rows.length === 0 && <p>No six-string catalog voicings were found for “{selected}”. This does not imply the chord is unplayable.</p>}
    {validCustom && rows.length > 0 && <div className={styles.cards}>{rows.slice(0, 8).map(({ entry, interpretation }) => <article className={styles.card} key={entry.id}>
      <strong>{entry.position} · {interpretation.verified ? "Verified match" : "Unverified / mismatch"}</strong>
      <ChordDiagram chord={entry.chord} orientation={orientation} />
      <small>Diagram label: {interpretation.diagramName} · calculated sounding name: {interpretation.soundingName}</small>
      <small>{interpretation.verified ? `Pitches: ${interpretation.pitches.join(" · ")}` : interpretation.reason}</small>
    </article>)}</div>}
    {validCustom && rows.length > 8 && <details><summary>More catalog candidates ({rows.length - 8})</summary><div className={styles.cards}>{rows.slice(8, 24).map(({ entry, interpretation }) => <article className={styles.card} key={entry.id}><strong>{entry.position} · {interpretation.verified ? "Verified match" : "Unverified / mismatch"}</strong><ChordDiagram chord={entry.chord} orientation={orientation} /><small>{interpretation.diagramName} → {interpretation.soundingName}</small></article>)}</div></details>}
  </section>;
}
