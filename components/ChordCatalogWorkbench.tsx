"use client";

import { useEffect, useState } from "react";
import { CHORD_LIBRARY, type ChordLibraryItem } from "../lib/chords";
import { CHORD_QUALITIES, chordQuality } from "../lib/chordQualities";
import { generateInstrumentVoicings, INSTRUMENT_TUNINGS, type SupportedInstrument } from "../lib/chordChartDeepTools";
import { exportChordCatalogPack, formulaIntervalLabels, formulaNoteNames, importChordCatalogPack, matchingChordQuality, normalizeFormulaIntervals, type ChordCatalogPackEntry, chordCatalogPackToChordPro, parseChordProSymbols } from "../lib/chordLibraryNewTools";
import { buildLocalShapeReviewPacket, importLocalShapeReviewPacket, LOCAL_CHORDS_KEY, PENDING_SHAPE_REVIEWS_KEY, validateLocalChordShapes, validatePendingShapeReviews, type LocalChordShape } from "../lib/chordLibraryWorkflow";
import { detectLocalImageText, chordOcrTextToChordPro } from "../lib/chordChartScan";
import { CATALOG_INSTRUMENTS, LOCAL_INSTRUMENT_CHARTS_KEY, normalizeLocalInstrumentCharts, removeLocalInstrumentChart, saveLocalInstrumentChart, type CatalogInstrument } from "../lib/chordInstrumentCatalog";
import { chordProgressionToMidi, type MidiProgressionPattern } from "../lib/chordMidiExport";
import InstrumentVoicingDiagram from "./InstrumentVoicingDiagram";
import ChordCommunityPanel from "./ChordCommunityPanel";
import ChordTeacherAnnotations from "./ChordTeacherAnnotations";

const TUNING_CHOICES = Object.entries(INSTRUMENT_TUNINGS) as Array<[SupportedInstrument, (typeof INSTRUMENT_TUNINGS)[SupportedInstrument]]>;
const INTERVAL_OPTIONS = formulaIntervalLabels([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
const NOTE_OPTIONS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

function downloadText(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadBinary(name: string, content: Uint8Array, mime: string) {
  const bytes = new ArrayBuffer(content.byteLength);
  new Uint8Array(bytes).set(content);
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ChordCatalogWorkbench({ selected, tuning, capo, open, syncBaseURL, accountID, accessToken }: { selected: ChordLibraryItem; tuning: { label: string; strings: readonly string[]; semitoneOffsets: readonly number[] }; capo: number; open: boolean; syncBaseURL: string; accountID: string; accessToken: string }) {
  const [root, setRoot] = useState(selected.root);
  const [chartRoot, setChartRoot] = useState(selected.root);
  const [chartQuality, setChartQuality] = useState(selected.quality);
  const [instrument, setInstrument] = useState<SupportedInstrument>("guitar");
  const [intervals, setIntervals] = useState<number[]>([0, 4, 7]);
  const [voicings, setVoicings] = useState<ReturnType<typeof generateInstrumentVoicings>>([]);
  const [status, setStatus] = useState("");
  const [ocrStatus, setOcrStatus] = useState("");
  const [ocrText, setOcrText] = useState("");
  const [ocrDraft, setOcrDraft] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [source, setSource] = useState("");
  const [license, setLicense] = useState("Self-authored");
  const [contributor, setContributor] = useState("");
  const [frets, setFrets] = useState<number[]>(selected.chord.frets);
  const [fingers, setFingers] = useState<Array<number | null>>(selected.chord.fingers ?? Array(6).fill(null));
  const [imported, setImported] = useState<ChordCatalogPackEntry[]>([]);
  const [instrumentCharts, setInstrumentCharts] = useState<ReturnType<typeof normalizeLocalInstrumentCharts>>([]);
  const [midiTempo, setMidiTempo] = useState(90);
  const [midiPattern, setMidiPattern] = useState<MidiProgressionPattern>("down-strum");
  const [midiStatus, setMidiStatus] = useState("");
  const [communityOpen, setCommunityOpen] = useState(false);
  const [communityCandidateId, setCommunityCandidateId] = useState("transcription");

  useEffect(() => { setFrets(selected.chord.frets); setFingers(selected.chord.fingers ?? Array(6).fill(null)); setRoot(selected.root); setChartRoot(selected.root); setChartQuality(selected.quality); }, [selected]);
  useEffect(() => {
    try { setInstrumentCharts(normalizeLocalInstrumentCharts(JSON.parse(localStorage.getItem(LOCAL_INSTRUMENT_CHARTS_KEY) ?? "[]"))); }
    catch { setInstrumentCharts([]); }
  }, []);
  useEffect(() => {
    if (!sourceFile) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(sourceFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [sourceFile]);

  const formulaQuality = matchingChordQuality(intervals);
  const instrumentTuning = INSTRUMENT_TUNINGS[instrument];
  const chartTuningStrings = tuning.strings.length === 7 ? tuning.strings.slice(1) : [...tuning.strings];
  const chartReviewTuning = { ...tuning, strings: chartTuningStrings, semitoneOffsets: tuning.semitoneOffsets.length === 7 ? tuning.semitoneOffsets.slice(1) : tuning.semitoneOffsets };
  const chartsForInstrument = instrumentCharts.filter((item) => item.instrument === instrument);

  const saveInstrument = (entry: ChordCatalogPackEntry, targetInstrument: string) => {
    if (!CATALOG_INSTRUMENTS.includes(targetInstrument as CatalogInstrument)) { setStatus("Choose a supported instrument preset before saving this native chart."); return; }
    if (entry.frets.length !== INSTRUMENT_TUNINGS[targetInstrument as SupportedInstrument].notes.length) { setStatus("This chart does not fit the selected instrument's native string count."); return; }
    try {
      const next = saveLocalInstrumentChart(instrumentCharts, targetInstrument as CatalogInstrument, entry);
      localStorage.setItem(LOCAL_INSTRUMENT_CHARTS_KEY, JSON.stringify(next)); setInstrumentCharts(next);
      setStatus(`${entry.name} saved in the local ${targetInstrument} chart collection as unreviewed.`);
    } catch { setStatus("Could not save the native instrument chart; browser storage may be unavailable or full."); }
  };

  const deleteInstrumentChart = (id: string) => {
    const next = removeLocalInstrumentChart(instrumentCharts, id);
    try { localStorage.setItem(LOCAL_INSTRUMENT_CHARTS_KEY, JSON.stringify(next)); setInstrumentCharts(next); }
    catch { setStatus("Could not update the local instrument chart collection."); }
  };
  const generate = () => {
    const validated = normalizeFormulaIntervals(intervals);
    if (!validated) { setVoicings([]); setStatus("Choose a root and at least two additional distinct chord tones."); return; }
    const results = generateInstrumentVoicings(root, formulaQuality?.id ?? "major", instrument, 5, { tuningNotes: instrumentTuning.notes, formulaIntervals: validated, maxFretPosition: 12, maxFretSpan: 4, avoidLikelyBarre: false });
    setVoicings(results);
    setStatus(results.length ? `${results.length} bounded candidate${results.length === 1 ? "" : "s"}; verify each shape before practice or sharing.` : "No voicing found in this bounded search. Try another instrument, root, or formula.");
  };

  const saveGenerated = (voicing: ReturnType<typeof generateInstrumentVoicings>[number]) => {
    if (!formulaQuality) { setStatus("This formula has no canonical chord-quality record yet; keep the candidate in the formula lab or export it for review."); return; }
    const entry = { name: `${root}${formulaQuality.suffix}`, root, quality: formulaQuality.id, qualityLabel: formulaQuality.label, frets: voicing.frets, fingers: Array(voicing.frets.length).fill(null), tuning: [...instrumentTuning.notes], capo: 0, instrument, contributor: contributor.trim() || undefined, source: source.trim() || undefined, sourceUrl: sourceUrl.trim() || undefined, license: license.trim() || undefined } satisfies ChordCatalogPackEntry;
    if (instrument !== "guitar") { saveInstrument(entry, instrument); return; }
    keepLocalForReview(entry);
  };

  const recognizeImage = async () => {
    if (!sourceFile) { setOcrStatus("Choose a photo first."); return; }
    if (sourceFile.type === "application/pdf" || sourceFile.name.toLowerCase().endsWith(".pdf")) { setOcrStatus("On-device text detection is available for images only. PDF stays as a private manual reference."); return; }
    setOcrBusy(true);
    try {
      const text = await detectLocalImageText(sourceFile);
      if (!text) { setOcrStatus("This browser does not expose its on-device text detector. You can still type or paste recognized chord symbols below."); return; }
      setOcrText(text); setOcrStatus("Text detected on this device. The browser does not provide calibrated confidence scores; inspect and correct every symbol before mapping.");
    } catch { setOcrStatus("Could not scan this image locally. It remains available as a private preview for manual transcription."); }
    finally { setOcrBusy(false); }
  };

  const mapOcrSymbols = () => {
    const draft = chordOcrTextToChordPro(ocrText);
    setOcrDraft(draft.text);
    const symbols = parseChordProSymbols(draft.text);
    const records = symbols.flatMap((symbol) => {
      const match = CHORD_LIBRARY.find((entry) => entry.chord.name.toLowerCase() === symbol.toLowerCase());
      return match ? [{ name: match.chord.name, root: match.root, quality: match.quality, qualityLabel: match.qualityLabel, frets: match.chord.frets, fingers: match.chord.fingers ?? Array(6).fill(null), tuning: [...chartTuningStrings], capo, instrument: "guitar" }] : [];
    });
    setImported(records);
    setOcrStatus(`${draft.chordCount} chord token${draft.chordCount === 1 ? "" : "s"} detected; ${records.length} mapped to local charts. Unmatched symbols remain in the editable draft. Verify all OCR results before saving.`);
  };

  const exportMidi = (entries: readonly ChordCatalogPackEntry[], title: string) => {
    try {
      const midi = chordProgressionToMidi(entries, { bpm: midiTempo, pattern: midiPattern, title });
      downloadBinary("chord-hero-voicing-progression.mid", midi, "audio/midi");
      setMidiStatus(`${entries.length} chart${entries.length === 1 ? "" : "s"} exported at ${midiTempo} BPM as ${midiPattern}.`);
    } catch (error) { setMidiStatus(error instanceof Error ? error.message : "Could not generate MIDI for these charts."); }
  };

  const keepLocalForReview = (entry: ChordCatalogPackEntry) => {
    const targetInstrument = entry.instrument ?? (entry.frets.length === 6 ? "guitar" : "");
    if (targetInstrument !== "guitar" || entry.frets.length !== 6) { saveInstrument(entry, targetInstrument); return; }
    if (!chordQuality(entry.quality)) { setStatus("This chart has no supported quality; it remains available in the import panel."); return; }
    try {
      const prior = validateLocalChordShapes(JSON.parse(localStorage.getItem(LOCAL_CHORDS_KEY) ?? "[]"));
      const shape: LocalChordShape = { id: `local-manual-import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, root: entry.root, quality: entry.quality, inversion: "standard", provenance: "manual", reviewStatus: "unreviewed", createdAt: new Date().toISOString(), contributor: entry.contributor ?? (contributor.trim() || "Local contributor"), source: entry.source, sourceUrl: entry.sourceUrl, license: entry.license, tuningNotes: entry.tuning, capo: entry.capo, chord: { name: entry.name, frets: entry.frets, fingers: entry.fingers as LocalChordShape["chord"]["fingers"] } };
      localStorage.setItem(LOCAL_CHORDS_KEY, JSON.stringify(validateLocalChordShapes([...prior, shape])));
      const pending = validatePendingShapeReviews(JSON.parse(localStorage.getItem(PENDING_SHAPE_REVIEWS_KEY) ?? "[]"));
      const packet = buildLocalShapeReviewPacket([shape], chartReviewTuning, capo, { submittedBy: shape.contributor, note: [shape.source, shape.sourceUrl, shape.license].filter(Boolean).join(" · ") });
      const reviewed = importLocalShapeReviewPacket(packet, pending);
      if (reviewed.ok) localStorage.setItem(PENDING_SHAPE_REVIEWS_KEY, JSON.stringify(reviewed.data));
      setStatus(`${entry.name} saved as an unreviewed local contribution and added to the peer-review packet queue. It has not changed the canonical catalog.`);
    } catch { setStatus("Could not save the local contribution; browser storage may be unavailable or full."); }
  };

  const saveTranscription = () => {
    const selectedQuality = CHORD_QUALITIES.find((quality) => quality.id === chartQuality);
    const item: ChordCatalogPackEntry = { name: `${chartRoot}${selectedQuality?.suffix ?? ""}`, root: chartRoot, quality: chartQuality, qualityLabel: selectedQuality?.label ?? chartQuality, frets, fingers, tuning: chartTuningStrings, capo, contributor: contributor.trim() || undefined, source: source.trim() || undefined, sourceUrl: sourceUrl.trim() || undefined, license: license.trim() || undefined };
    keepLocalForReview(item);
  };

  const exportSelected = (format: "json" | "cho") => {
    const entry: ChordCatalogPackEntry = { name: selected.chord.name, root: selected.root, quality: selected.quality, qualityLabel: selected.qualityLabel, frets: selected.chord.frets, fingers: selected.chord.fingers ?? Array(6).fill(null), tuning: chartTuningStrings, capo, instrument: "guitar", source: "Chord Hero catalog", license: "Chord Hero catalog record" };
    if (format === "json") downloadText("chord-hero-chart-pack.json", JSON.stringify(exportChordCatalogPack([entry]), null, 2), "application/json");
    else downloadText("chord-hero-chart.cho", chordCatalogPackToChordPro([entry]), "text/plain");
    setStatus(format === "json" ? "Portable chart pack exported with tuning, capo, fingering, and attribution fields." : "ChordPro chart exported; use the JSON pack for full tuning, capo, and source metadata.");
  };

  const importFile = async (file: File) => {
    if (file.size > 256_000) { setStatus("Import rejected: files are limited to 256 KB."); return; }
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".cho") || file.type.startsWith("text/")) {
      const symbols = parseChordProSymbols(text);
      const records = symbols.flatMap((symbol) => {
        const match = CHORD_LIBRARY.find((entry) => entry.chord.name.toLowerCase() === symbol.toLowerCase());
        return match ? [{ name: match.chord.name, root: match.root, quality: match.quality, qualityLabel: match.qualityLabel, frets: match.chord.frets, fingers: match.chord.fingers ?? Array(6).fill(null), tuning: chartTuningStrings, capo, source: "ChordPro catalog symbol match", license: "Catalog reference" }] : [];
      });
      setImported(records); setStatus(`${symbols.length} ChordPro symbol${symbols.length === 1 ? "" : "s"} read; ${records.length} mapped to catalog charts. Only unambiguous symbol matches are shown.`); return;
    }
    try {
      const result = importChordCatalogPack(JSON.parse(text));
      if (!result.pack) { setStatus(result.error ?? "Unsupported chord pack."); return; }
      setImported(result.pack.entries);
      setStatus(`${result.pack.entries.length} charts loaded for local review; ${result.rejectedEntries} malformed entries skipped.`);
    } catch { setStatus("Could not read this file. Choose a Chord Hero JSON pack or a ChordPro text file."); }
  };

  const saveImportedReviewSet = () => {
    imported.forEach(keepLocalForReview);
    setStatus(`${imported.length} imported chart${imported.length === 1 ? "" : "s"} sent to the local candidate review flow where supported. Canonical charts remain unchanged.`);
  };

  const transcriptionQuality = CHORD_QUALITIES.find((quality) => quality.id === chartQuality);
  const currentTranscription: ChordCatalogPackEntry = { name: `${chartRoot}${transcriptionQuality?.suffix ?? ""}`, root: chartRoot, quality: chartQuality, qualityLabel: transcriptionQuality?.label ?? chartQuality, frets, fingers, tuning: chartTuningStrings, capo, instrument: "guitar", contributor: contributor.trim() || undefined, source: source.trim() || undefined, sourceUrl: sourceUrl.trim() || undefined, license: license.trim() || undefined };
  const communityCandidates = [
    { id: "transcription", label: `${currentTranscription.name} · current transcription`, entry: currentTranscription },
    ...imported.map((entry, index) => ({ id: `import-${index}`, label: `${entry.name} · ${entry.instrument ?? `${entry.frets.length}-string chart`} · imported`, entry })),
    ...instrumentCharts.map((chart) => ({ id: chart.id, label: `${chart.entry.name} · ${chart.instrument} · local`, entry: chart.entry })),
  ];
  const communityCandidate = communityCandidates.find((candidate) => candidate.id === communityCandidateId)?.entry ?? currentTranscription;

  return <div className="chord-catalog-workbench">
    <section className="catalog-tool-card" aria-labelledby="formula-workbench-title">
      <div className="library-section-heading"><div><span className="label">Formula lab</span><h4 id="formula-workbench-title">Compose a chord from intervals</h4></div></div>
      <p>Define the sound first, then generate bounded voicing candidates for another instrument. Custom formulas stay exploratory until reviewed.</p>
      <div className="library-compact-controls"><label>Root<select value={root} onChange={(event) => setRoot(event.target.value)}>{NOTE_OPTIONS.map((note) => <option key={note}>{note}</option>)}</select></label><label>Instrument<select value={instrument} onChange={(event) => setInstrument(event.target.value as SupportedInstrument)}>{TUNING_CHOICES.map(([id, preset]) => <option key={id} value={id}>{preset.label}</option>)}</select></label></div>
      <p className="muted">Maps show one sounding string per course. Mandolin course doubling and the banjo fifth string&apos;s shortened physical fret position are not modeled.</p>
      <fieldset className="formula-interval-picker"><legend>Chord tones · {formulaNoteNames(root, intervals).join(" · ")}</legend>{INTERVAL_OPTIONS.map((label, interval) => <label key={interval}><input type="checkbox" checked={intervals.includes(interval)} disabled={interval === 0} onChange={() => setIntervals((current) => current.includes(interval) ? current.filter((value) => value !== interval) : [...current, interval].sort((a, b) => a - b))}/>{label}</label>)}</fieldset>
      <p className="muted">{formulaQuality ? `Matches ${formulaQuality.label} (${formulaQuality.suffix || "no suffix"}) in the catalog.` : "Custom interval formula; the library will not guess a canonical chord name."}</p>
      <button className="btn primary" type="button" onClick={generate}>Generate instrument voicings</button>
      {status ? <p role="status" aria-live="polite">{status}</p> : null}
      {voicings.length ? <div className="instrument-voicing-results">{voicings.map((voicing, index) => <article key={`${instrument}-${voicing.frets.join(",")}`}><h5>{root}{formulaQuality?.suffix ?? " (custom formula)"} · candidate {index + 1}</h5><InstrumentVoicingDiagram voicing={voicing} tuning={instrumentTuning.notes} label={`${root} ${formulaQuality?.label ?? "custom"}`}/><p>Fret map: {voicing.frets.map((fret) => fret < 0 ? "x" : fret).join(" ")} · tones: {voicing.notes.join(" ")} · bass {voicing.bass} · top {voicing.topNote} · {voicing.likelyBarre ? "possible barre" : "no likely barre"}</p>{formulaQuality ? <button className="btn ghost" type="button" onClick={() => saveGenerated(voicing)}>{instrument === "guitar" ? "Save candidate for local review" : `Save to local ${instrument} catalog`}</button> : null}</article>)}</div> : null}
      <section className="instrument-local-catalog" aria-label={`${instrumentTuning.label} local chart collection`}><div className="library-section-heading"><div><span className="label">Instrument-native catalog</span><h5>Saved {instrumentTuning.label} charts</h5></div>{chartsForInstrument.length ? <button className="btn ghost" type="button" onClick={() => downloadText(`chord-hero-${instrument}-charts.json`, JSON.stringify(exportChordCatalogPack(chartsForInstrument.map((item) => item.entry)), null, 2), "application/json")}>Export collection</button> : null}</div>{chartsForInstrument.length ? <div className="instrument-voicing-results">{chartsForInstrument.map((item) => <article key={item.id}><strong>{item.entry.name} · {item.entry.qualityLabel}</strong><InstrumentVoicingDiagram voicing={{ frets: item.entry.frets }} tuning={item.entry.tuning} label={item.entry.name}/><small>{item.entry.tuning.join(" ")} · capo {item.entry.capo} · unreviewed local chart</small><button className="btn ghost" type="button" onClick={() => deleteInstrumentChart(item.id)}>Remove local chart</button></article>)}</div> : <p className="muted">No saved shapes for this instrument yet. Generated candidates can be saved here without being mislabeled as six-string guitar charts.</p>}</section>
      <section className="midi-progression-export" aria-label="Voicing-aware MIDI export"><div className="library-section-heading"><div><span className="label">DAW interchange</span><h5>Export voicings as MIDI</h5></div></div><p className="muted">Uses the imported chart set as a progression, or the selected catalog voicing when no set is loaded. Notes follow each chart&apos;s tuning and capo.</p><div className="library-compact-controls"><label>Tempo (BPM)<input type="number" min="30" max="240" value={midiTempo} onChange={(event) => setMidiTempo(Math.max(30, Math.min(240, Number(event.target.value) || 90)))}/></label><label>Right-hand MIDI pattern<select value={midiPattern} onChange={(event) => setMidiPattern(event.target.value as MidiProgressionPattern)}><option value="down-strum">Down strum</option><option value="up-strum">Up strum</option><option value="arpeggio">Arpeggio</option><option value="eighth-strums">Alternating eighth strums</option></select></label></div><button className="btn" type="button" onClick={() => { const entry = { name: selected.chord.name, root: selected.root, quality: selected.quality, qualityLabel: selected.qualityLabel, frets: selected.chord.frets, fingers: selected.chord.fingers ?? Array(6).fill(null), tuning: chartTuningStrings, capo, instrument: "guitar" }; exportMidi(imported.length ? imported : [entry], imported.length ? "Imported chord progression" : selected.chord.name); }}>Export MIDI file</button>{midiStatus ? <p role="status" aria-live="polite">{midiStatus}</p> : null}</section>
    </section>

    <section className="catalog-tool-card" aria-labelledby="chart-import-title">
      <div className="library-section-heading"><div><span className="label">Chart intake</span><h4 id="chart-import-title">Transcribe and review a chart</h4></div></div>
      <p>Use a photo or PDF as a private reference, then enter the chart for validation. Optional image OCR runs on this device in supported browsers; PDFs stay manual. Source files remain in this browser session and are never uploaded.</p>
      <label>Photo or PDF reference<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file && file.size > 5_000_000) { setStatus("Reference file is limited to 5 MB."); setSourceFile(null); } else setSourceFile(file); event.currentTarget.value = ""; }}/></label>
      {previewUrl && sourceFile ? <div className="chart-import-preview">{sourceFile.type === "application/pdf" ? <object data={previewUrl} type="application/pdf" aria-label="Local PDF chart reference"><p>PDF preview is unavailable in this browser; the file remains local.</p></object> : <img src={previewUrl} alt="Uploaded chord chart reference for manual transcription"/>}<small>{sourceFile.name} · temporary preview only</small></div> : null}
      <div className="chart-ocr-workflow"><button className="btn" type="button" disabled={!sourceFile || ocrBusy || sourceFile.type === "application/pdf"} onClick={() => void recognizeImage()}>{ocrBusy ? "Scanning locally…" : "Recognize chord text on this device"}</button><label>Detected text · edit before mapping<textarea maxLength={40_000} rows={5} value={ocrText} onChange={(event) => setOcrText(event.target.value)} placeholder="OCR text appears here when supported; you can also paste text manually."/></label><button className="btn ghost" type="button" disabled={!ocrText.trim()} onClick={mapOcrSymbols}>Map corrected symbols to local charts</button>{ocrDraft ? <pre className="chart-ocr-draft" aria-label="Mapped ChordPro draft">{ocrDraft}</pre> : null}<p className="muted" role="status" aria-live="polite">{ocrStatus || "On-device OCR is attempted only after you press the button. Browser OCR has no calibrated confidence score; every result needs human correction."}</p></div>
      <div className="library-compact-controls"><label>Contributor<input maxLength={80} value={contributor} onChange={(event) => setContributor(event.target.value)} placeholder="Name or handle"/></label><label>Source<input maxLength={200} value={source} onChange={(event) => setSource(event.target.value)} placeholder="Book, teacher, or URL"/></label><label>Source URL (optional)<input maxLength={200} type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://…"/></label><label>License / permission<input maxLength={80} value={license} onChange={(event) => setLicense(event.target.value)}/></label></div>
      <div className="library-compact-controls"><label>Chart root<select value={chartRoot} onChange={(event) => setChartRoot(event.target.value)}>{NOTE_OPTIONS.map((note) => <option key={note}>{note}</option>)}</select></label><label>Chart quality<select value={chartQuality} onChange={(event) => setChartQuality(event.target.value)}>{CHORD_QUALITIES.map((quality) => <option key={quality.id} value={quality.id}>{quality.label}</option>)}</select></label></div>
      <fieldset className="chart-transcription-grid"><legend>Transcribe six strings, low to high</legend>{frets.map((fret, index) => <label key={index}>String {6 - index}<select value={fret} onChange={(event) => setFrets((current) => current.map((value, i) => i === index ? Number(event.target.value) : value))}>{Array.from({ length: 26 }, (_, value) => value - 1).map((value) => <option key={value} value={value}>{value < 0 ? "Muted" : value === 0 ? "Open" : `Fret ${value}`}</option>)}</select><select aria-label={`String ${6 - index} finger`} value={fingers[index] ?? ""} onChange={(event) => setFingers((current) => current.map((value, i) => i === index ? (event.target.value ? Number(event.target.value) : null) : value))}><option value="">No finger</option><option value="1">Finger 1</option><option value="2">Finger 2</option><option value="3">Finger 3</option><option value="4">Finger 4</option></select></label>)}</fieldset>
      <button className="btn" type="button" onClick={saveTranscription}>Save as unreviewed local chart</button>
      <div className="chip-row"><button className="btn" type="button" onClick={() => exportSelected("json")}>Export chart JSON</button><button className="btn ghost" type="button" onClick={() => exportSelected("cho")}>Export ChordPro</button><label className="btn ghost">Import chart pack<input className="visually-hidden" type="file" accept="application/json,.json,.cho,.chopro,text/plain" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.currentTarget.value = ""; }}/></label></div>
      {imported.length ? <div className="community-review-list"><h5>Imported contribution candidates</h5><ul>{imported.slice(0, 20).map((entry, index) => <li key={`${entry.name}-${index}`}><strong>{entry.name}</strong><span>{entry.qualityLabel} · {entry.tuning.join(" ")} · capo {entry.capo}</span><small>{[entry.contributor, entry.source, entry.sourceUrl, entry.license].filter(Boolean).join(" · ") || "No attribution metadata supplied"}</small></li>)}</ul><div className="chip-row"><button className="btn primary" type="button" onClick={saveImportedReviewSet}>Send supported charts to local review queue</button><button className="btn" type="button" onClick={() => downloadText("chord-hero-community-candidates.json", JSON.stringify(exportChordCatalogPack(imported), null, 2), "application/json")}>Export candidate set</button></div></div> : null}
      <p className="muted" role="status">Contributions are local and unreviewed until a human checks the pitches, fingering, source, and license. The canonical catalog is never edited by this import.</p>
    </section>
    <details className="catalog-tool-card catalog-community-tools" onToggle={(event) => setCommunityOpen(event.currentTarget.open)}><summary><strong>Shared catalog and teacher feedback</strong></summary><label className="community-candidate-select">Chart to browse or submit<select value={communityCandidates.some((candidate) => candidate.id === communityCandidateId) ? communityCandidateId : "transcription"} onChange={(event) => setCommunityCandidateId(event.target.value)}>{communityCandidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}</select></label><ChordCommunityPanel enabled={open && communityOpen} baseURL={syncBaseURL} accountId={accountID} token={accessToken} candidateEntry={communityCandidate}/><ChordTeacherAnnotations entry={selected}/></details>
  </div>;
}
