"use client";

import { useMemo, useRef, useState } from "react";
import type { SongComposition } from "../../lib/songLibrary";
import { compositionTrackToChordChartDraft, type ScoreChartDraft } from "../../lib/chordChartScoreDraft";

const MAX_SCORE_BYTES = 20 * 1024 * 1024;
type ImportedScore = { composition: SongComposition; warnings: string[]; sourceName: string };

export default function ChordChartScoreImport({ disabled, onApply }: { disabled?: boolean; onApply: (draft: ScoreChartDraft) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [imported, setImported] = useState<ImportedScore | null>(null);
  const [trackId, setTrackId] = useState("");
  const [grid, setGrid] = useState("0.25");
  const [status, setStatus] = useState("Import a MIDI or Guitar Pro file to review one part as a chart draft.");
  const [busy, setBusy] = useState(false);
  const draft = useMemo(() => {
    if (!imported || !trackId) return null;
    try { return compositionTrackToChordChartDraft(imported.composition, trackId, Number(grid)); }
    catch { return null; }
  }, [imported, trackId, grid]);

  const importFile = async (file?: File) => {
    setImported(null);
    if (!file || disabled) return;
    if (file.size > MAX_SCORE_BYTES) { setStatus("File exceeds the 20 MB local score import limit."); return; }
    const extension = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    const isMidi = extension === "mid" || extension === "midi";
    const isGuitarPro = /^gp[3-8]$/.test(extension) || extension === "gpx";
    if (!isMidi && !isGuitarPro) { setStatus("Choose .mid, .midi, .gp3–.gp8, or .gpx."); return; }
    setBusy(true);
    setStatus("Reading the score locally…");
    try {
      const buffer = await file.arrayBuffer();
      const result = isMidi
        ? (await import("../../lib/songBuilderExchange")).importMidi(buffer)
        : await (await import("../../lib/songBuilderGuitarPro")).importGuitarPro(buffer);
      const composition = result.composition as SongComposition;
      if (!composition.tracks.length) throw new Error("No selectable tracks were found in this score.");
      setImported({ composition, warnings: Array.isArray(result.warnings) ? result.warnings.slice(0, 16) : [], sourceName: file.name.slice(0, 120) });
      setTrackId(composition.tracks[0].id);
      setStatus(`Loaded ${composition.tracks.length} tracks from ${file.name}. Select a part and inspect the chord extraction before applying.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message.slice(0, 240) : "This score could not be parsed locally.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return <section className="chart-control-group chart-score-import" aria-label="MIDI and Guitar Pro chord chart import">
    <span className="label">Score-to-chart draft</span><h3>Import one MIDI or Guitar Pro part</h3>
    <p className="muted">Track selection and optional onset quantization reduce note events to tentative chord symbols. Import is local, bounded to 20 MB, and requires a separate Apply action; verify every inferred chord and duration.</p>
    <div className="chart-action-row"><button className="btn" type="button" disabled={disabled || busy} onClick={() => inputRef.current?.click()}>{busy ? "Reading score…" : "Choose MIDI / Guitar Pro"}</button><input ref={inputRef} className="visually-hidden" type="file" accept=".mid,.midi,.gp3,.gp4,.gp5,.gp6,.gp7,.gp8,.gpx,audio/midi" onChange={(event) => void importFile(event.target.files?.[0])} /></div>
    <p className="chart-evidence" role="status" aria-live="polite">{status}</p>
    {imported ? <>
      <div className="chart-settings-grid"><label>Track / part<select disabled={disabled} value={trackId} onChange={(event) => setTrackId(event.target.value)}>{imported.composition.tracks.slice(0, 32).map((track) => <option key={track.id} value={track.id}>{track.name} · {track.instrument}</option>)}</select></label><label>Quantize chord onsets<select disabled={disabled} value={grid} onChange={(event) => setGrid(event.target.value)}><option value="0">Off</option><option value="0.125">1/32-note grid</option><option value="0.25">1/16-note grid</option><option value="0.5">1/8-note grid</option><option value="1">Quarter-note grid</option></select></label></div>
      {imported.warnings.length ? <ul className="chart-health-list" aria-label="Score import warnings">{imported.warnings.map((warning, index) => <li className="chart-health-warn" key={`${index}-${warning}`}>{warning}</li>)}</ul> : null}
      {draft ? <><div className="chart-evidence"><strong>{draft.title} · {draft.key}</strong><span>{draft.sections.length} sections · {draft.sections.reduce((sum, section) => sum + section.chords.length, 0)} chord occurrences</span></div>{draft.warnings.map((warning) => <p className="muted" key={warning}>{warning}</p>)}<ol className="chart-health-list">{draft.sections.slice(0, 12).map((section) => <li key={section.id}><strong>{section.title} · {section.meter} · {section.bpm} BPM</strong><span>{section.chords.slice(0, 24).join(" · ")}</span></li>)}</ol><button className="btn primary" type="button" disabled={disabled || !draft} onClick={() => draft && onApply(draft)}>Apply reviewed score draft</button><button className="btn ghost" type="button" onClick={() => { setImported(null); setStatus("Score preview cleared; no chart changes were made."); }}>Discard preview</button></> : <p className="chart-health-warn">No clear chord progression could be derived from this track. Try a harmony track, another part, or less quantization.</p>}
    </> : null}
  </section>;
}
