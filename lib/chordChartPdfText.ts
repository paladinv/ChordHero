const MAX_PDF_BYTES = 16 * 1024 * 1024;
const MAX_EXTRACTED_TEXT = 40_000;

function blobFromBytes(bytes: Uint8Array, type = "application/octet-stream") {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy.buffer as ArrayBuffer], { type });
}

function latin1(bytes: Uint8Array) {
  let result = "";
  const chunkSize = 16_000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) result += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize)));
  return result;
}

function decodePdfLiteral(value: string) {
  const body = value.slice(1, -1);
  let decoded = "";
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char !== "\\") { decoded += char; continue; }
    const next = body[++index];
    if (next === undefined) break;
    if (next === "n") decoded += "\n";
    else if (next === "r") decoded += "\r";
    else if (next === "t") decoded += "\t";
    else if (next === "b") decoded += "\b";
    else if (next === "f") decoded += "\f";
    else if (next === "\n") { /* PDF line continuation */ }
    else if (next === "\r") { if (body[index + 1] === "\n") index += 1; }
    else if (/[0-7]/.test(next)) {
      let octal = next;
      for (let digits = 0; digits < 2 && /[0-7]/.test(body[index + 1] ?? ""); digits += 1) octal += body[++index];
      decoded += String.fromCharCode(parseInt(octal, 8));
    } else decoded += next;
  }
  return decoded;
}

function decodePdfHex(value: string) {
  const hex = value.slice(1, -1).replace(/\s/g, "");
  if (/^feff/i.test(hex)) {
    let result = "";
    for (let index = 4; index + 3 < hex.length; index += 4) result += String.fromCharCode(parseInt(hex.slice(index, index + 4), 16));
    return result;
  }
  let result = "";
  for (let index = 0; index < hex.length; index += 2) {
    const byte = parseInt(hex.slice(index, index + 2).padEnd(2, "0"), 16);
    if (Number.isFinite(byte) && byte < 128) result += String.fromCharCode(byte);
    else if (Number.isFinite(byte)) result += " ";
  }
  return result;
}

function readTextOperands(content: string) {
  const output: string[] = [];
  const textBlocks = content.matchAll(/\bBT\b([\s\S]*?)\bET\b/g);
  for (const block of textBlocks) {
    const body = block[1];
    const operandPattern = /(\[(?:[^\]\\]|\\.|\\\([^)]*\\\))*\]|\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>)\s*(Tj|TJ|'|")/g;
    for (const match of body.matchAll(operandPattern)) {
      const operand = match[1];
      if (operand.startsWith("[")) {
        for (const item of operand.matchAll(/\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>/g)) output.push(item[0].startsWith("(") ? decodePdfLiteral(item[0]) : decodePdfHex(item[0]));
      } else output.push(operand.startsWith("(") ? decodePdfLiteral(operand) : decodePdfHex(operand));
      output.push(" ");
      if (output.length >= 4000) return output.join("").slice(0, MAX_EXTRACTED_TEXT);
    }
    output.push("\n");
  }
  return output.join("").slice(0, MAX_EXTRACTED_TEXT);
}

async function inflatePdfStream(bytes: Uint8Array) {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const source = blobFromBytes(bytes).stream();
    const inflated = source.pipeThrough(new DecompressionStream("deflate"));
    return new Uint8Array(await new Response(inflated).arrayBuffer());
  } catch { return null; }
}

/** Extracts searchable text from local, text-based PDF streams. Scanned pages need raster OCR. */
export async function extractTextLayerFromPdf(file: Blob) {
  if (file.size > MAX_PDF_BYTES) throw new Error("PDF exceeds the 16 MB local import limit.");
  const sourceBytes = new Uint8Array(await file.arrayBuffer());
  const source = latin1(sourceBytes);
  if (!source.startsWith("%PDF-")) throw new Error("The selected file is not a valid PDF.");
  const chunks: string[] = [];
  let count = 0;
  const streamPattern = /<<(?:[^>]|>(?!>))*>>\s*stream\r?\n/g;
  for (const match of source.matchAll(streamPattern)) {
    const start = (match.index ?? 0) + match[0].length;
    const end = source.indexOf("endstream", start);
    if (end < 0) continue;
    const trailing = source.slice(start, end).endsWith("\r\n") ? 2 : source.slice(start, end).endsWith("\n") ? 1 : 0;
    const raw = sourceBytes.slice(start, end - trailing);
    const dict = match[0];
    const decoded = /\/FlateDecode\b/.test(dict) ? await inflatePdfStream(raw) : raw;
    if (!decoded) continue;
    const text = readTextOperands(latin1(decoded));
    if (text.trim()) { chunks.push(text); count += text.length; }
    if (count >= MAX_EXTRACTED_TEXT) break;
  }
  return chunks.join("\n").slice(0, MAX_EXTRACTED_TEXT);
}

/** OCRs embedded JPEG/JPX page scans using the browser's local TextDetector when available. */
export async function extractEmbeddedPdfImageText(file: Blob) {
  if (file.size > MAX_PDF_BYTES) throw new Error("PDF exceeds the 16 MB local import limit.");
  if (typeof window === "undefined" || typeof createImageBitmap === "undefined") return null;
  const sourceBytes = new Uint8Array(await file.arrayBuffer());
  const source = latin1(sourceBytes);
  if (!source.startsWith("%PDF-")) throw new Error("The selected file is not a valid PDF.");
  const { detectLocalImageText } = await import("./chordChartScan.ts");
  const streamPattern = /<<(?:[^>]|>(?!>))*>>\s*stream\r?\n/g;
  const results: string[] = [];
  let processed = 0;
  for (const match of source.matchAll(streamPattern)) {
    if (processed >= 24 || results.join("\n").length >= MAX_EXTRACTED_TEXT) break;
    const dict = match[0];
    const jpeg = /\/Subtype\s*\/Image\b/.test(dict) && /\/(?:DCTDecode|JPXDecode)\b/.test(dict);
    if (!jpeg) continue;
    const start = (match.index ?? 0) + match[0].length;
    const end = source.indexOf("endstream", start);
    if (end < 0) continue;
    const trailing = source.slice(start, end).endsWith("\r\n") ? 2 : source.slice(start, end).endsWith("\n") ? 1 : 0;
    const bytes = sourceBytes.slice(start, end - trailing);
    if (bytes.length < 1_024) continue;
    processed += 1;
    const type = /\/JPXDecode\b/.test(dict) ? "image/jp2" : "image/jpeg";
    const found = await detectLocalImageText(blobFromBytes(bytes, type));
    if (found?.trim()) results.push(found.trim());
  }
  return results.length ? results.join("\n").slice(0, MAX_EXTRACTED_TEXT) : null;
}
