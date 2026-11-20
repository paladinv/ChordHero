/** Conservative local conversion of OCR text into an editable ChordPro draft. */
const CHORD_TOKEN = /(^|[^A-Za-z0-9])([A-G](?:#|b)?(?:m(?:aj)?|maj|min|dim|aug|sus2|sus4|sus|add\d+)?(?:6|7|9|11|13)?(?:\/[A-G](?:#|b)?)?)(?![A-Za-z0-9])/gi;

type LocalTextDetection = { rawValue?: string; boundingBox?: { x?: number; y?: number; width?: number; height?: number } };

/** Uses only a browser-provided detector when present; no remote OCR dependency. */
export async function detectLocalImageText(file: Blob): Promise<string | null> {
  const Detector = (window as Window & { TextDetector?: new () => { detect: (image: ImageBitmap) => Promise<LocalTextDetection[]> } }).TextDetector;
  if (!Detector) return null;
  const bitmap = await createImageBitmap(file);
  try {
    const detections = (await new Detector().detect(bitmap)).filter((item) => typeof item.rawValue === "string" && item.rawValue.trim());
    detections.sort((a, b) => (a.boundingBox?.y ?? 0) - (b.boundingBox?.y ?? 0) || (a.boundingBox?.x ?? 0) - (b.boundingBox?.x ?? 0));
    const rows: Array<{ y: number; height: number; words: string[] }> = [];
    detections.forEach((item) => {
      const y = Number(item.boundingBox?.y) || 0;
      const height = Math.max(1, Number(item.boundingBox?.height) || 16);
      const row = rows.at(-1);
      if (row && Math.abs(row.y - y) <= Math.max(8, Math.min(row.height, height) * 0.7)) { row.words.push(item.rawValue!.trim()); row.y = (row.y * (row.words.length - 1) + y) / row.words.length; }
      else rows.push({ y, height, words: [item.rawValue!.trim()] });
    });
    return rows.map((row) => row.words.join(" ")).join("\n").slice(0, 40_000);
  } finally { bitmap.close(); }
}

export function chordOcrTextToChordPro(value: string) {
  let chordCount = 0;
  const lines = value.slice(0, 40_000).split(/\r?\n/).slice(0, 1000).map((line) => {
    const matches = Array.from(line.matchAll(CHORD_TOKEN), (match) => ({ token: match[2], index: match.index ?? 0 }));
    if (!matches.length) return line.slice(0, 500);
    const normalizedLine = line.trim().replace(/[()[\]{}.,;:]/g, "").trim();
    const oneIsOnlyContent = matches.length === 1 && normalizedLine.toLowerCase() === matches[0].token.toLowerCase();
    if (matches.length < 2 && !oneIsOnlyContent) return line.slice(0, 500);
    chordCount += matches.length;
    return matches.map(({ token }) => `[${token[0].toUpperCase()}${token.slice(1)}]`).join(" ");
  });
  return { text: lines.join("\n").slice(0, 40_000), chordCount };
}
