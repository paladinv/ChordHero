"use client";

import { useEffect, useState } from "react";

type OCRWord = { rawValue?: string; boundingBox?: { x?: number; y?: number } };
type TextDetectorLike = { detect: (source: ImageBitmap | HTMLImageElement) => Promise<OCRWord[]> };
type TextDetectorWindow = Window & { TextDetector?: new () => TextDetectorLike };

export default function SongBuilderChartCapture({ onText, onMessage }: { onText: (text: string) => void; onMessage: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Choose a chart photo or PDF as a transcription reference.");
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function recognize() {
    if (!file || !file.type.startsWith("image/")) return;
    const Detector = (window as TextDetectorWindow).TextDetector;
    if (!Detector) {
      setStatus("This browser does not provide local text recognition. Keep the preview open and type or paste the chart text in the ChordPro box.");
      return;
    }
    setBusy(true);
    try {
      const source = typeof createImageBitmap === "function" ? await createImageBitmap(file) : await new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error("Image preview could not be read.")); image.src = preview; });
      const words = await new Detector().detect(source);
      if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) source.close();
      const ordered = words.filter((word) => word.rawValue?.trim()).sort((left, right) => (left.boundingBox?.y ?? 0) - (right.boundingBox?.y ?? 0) || (left.boundingBox?.x ?? 0) - (right.boundingBox?.x ?? 0));
      const rows: Array<{ y: number; words: string[] }> = [];
      for (const word of ordered) {
        const y = word.boundingBox?.y ?? rows.length * 18;
        let row = rows.at(-1);
        if (!row || Math.abs(row.y - y) > 14) { row = { y, words: [] }; rows.push(row); }
        row.words.push(word.rawValue!.trim());
      }
      const text = rows.map((row) => row.words.join(" ")).join("\n").trim();
      if (!text) throw new Error("No text was detected. Try a sharper, straight-on photo or transcribe the chart manually.");
      onText(text);
      setStatus(`Read ${ordered.length} text fragments from the image. Review and correct the transcription before importing.`);
      onMessage("Image text was copied into the editable ChordPro box. Review every chord before importing.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not recognize this chart image.");
    } finally { setBusy(false); }
  }

  return <div className="song-builder-chart-capture">
    <label>Reference scan · image or PDF<input type="file" accept="image/*,application/pdf,.pdf" onChange={(event) => { const next = event.target.files?.[0] ?? null; if (next && next.size > 20 * 1024 * 1024) { setFile(null); setStatus("Choose a chart file smaller than 20 MB."); event.target.value = ""; return; } setFile(next); setStatus(next?.type === "application/pdf" ? "PDF opened as a reference. Select and copy its text into the chart field below." : "Image ready. Local text recognition depends on browser support."); }} /></label>
    {file?.type.startsWith("image/") ? <div className="song-builder-chart-image"><img src={preview} alt={`Reference chart ${file.name}`} /><button className="btn" type="button" disabled={busy} onClick={() => void recognize()}>{busy ? "Reading image…" : "Recognize chart text"}</button></div> : null}
    {file?.type === "application/pdf" || file?.name.toLowerCase().endsWith(".pdf") ? <iframe className="song-builder-chart-pdf" src={preview} title={`PDF chart reference: ${file.name}`} /> : null}
    <p className="song-builder-muted" role="status" aria-live="polite">{status}</p>
  </div>;
}
