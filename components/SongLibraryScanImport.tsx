"use client";

import { useMemo, useState } from "react";
import { parseScannedSongText, type ScannedSongSection } from "../lib/songLibraryScan";

export default function SongLibraryScanImport({ onApply }: { onApply: (title: string, sections: ScannedSongSection[]) => void }) {
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [status, setStatus] = useState("");
  const parsed = useMemo(() => parseScannedSongText(rawText), [rawText]);

  const scanImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setStatus("Choose an image. PDF pages can be converted to an image or their OCR text pasted here."); return; }
    if (file.size > 15_000_000) { setStatus("Image scans must be 15 MB or smaller."); return; }
    try {
      const { detectLocalImageText } = await import("../lib/chordChartScan");
      const detected = await detectLocalImageText(file);
      if (!detected) { setStatus("This browser does not expose local text recognition. Paste OCR text below; it will still be parsed on this device."); return; }
      setRawText(detected);
      setTitle((current) => current || file.name.replace(/\.[^.]+$/, "").slice(0, 120));
      setStatus("Local OCR draft ready. Review the recognized text and section preview before applying it to the editable Song Builder.");
    } catch { setStatus("Could not read text from that image. Paste OCR text below or enter a manual song."); }
  };

  return <section className="library-management-card song-scan-import" aria-label="Scan lead sheet into a song draft">
    <span className="label">Scan-to-draft · review required</span><h2>Turn a lead-sheet image into an editable draft</h2>
    <p className="muted">Recognition runs locally only where the browser supports it. Nothing is uploaded. Use only material you own, public-domain, or are authorized to transcribe and save.</p>
    <label className="btn">Choose lead-sheet image<input type="file" accept="image/*" hidden onChange={(event) => { void scanImage(event.target.files?.[0]); event.target.value = ""; }} /></label>
    <label>Song title<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="Title for the draft" /></label>
    <label>OCR text · edit before parsing<textarea rows={8} maxLength={40_000} value={rawText} onChange={(event) => setRawText(event.target.value)} placeholder="Paste recognized chord/lyric text, or choose an image on a browser with local OCR support." /></label>
    <div className="scan-section-preview" aria-live="polite"><strong>{parsed.sections.length} draft section(s) · {parsed.chordCount} recognized chord symbol(s)</strong>{parsed.warnings.map((warning) => <p className="muted" key={warning}>Review: {warning}</p>)}{parsed.sections.map((section: ScannedSongSection, index: number) => <article key={`${section.title}-${index}`}><b>{index + 1}. {section.title}</b><small>Chords: {section.chords || "none"}</small>{section.lyrics && <small>{section.lyrics.slice(0, 220)}</small>}{section.tab && <small>Tab captured · {section.tab.split("\n").length} line(s)</small>}</article>)}{!rawText.trim() && <p className="muted">Choose a photo or paste text to preview the proposed structure.</p>}</div>
    <button className="btn primary" type="button" disabled={!rawText.trim() || !title.trim()} onClick={() => { onApply(title.trim(), parsed.sections); setStatus("Draft transferred to the editable Song Builder. Check the sections, chords, lyrics, and rights note before saving."); }}>Review in Song Builder</button>
    {status && <p role="status" className="muted">{status}</p>}
  </section>;
}
