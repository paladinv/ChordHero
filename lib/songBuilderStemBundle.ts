import type { LibrarySong } from "./songLibrary";
import { buildSongTimeline } from "./songBuilder";
import { renderSongWav } from "./songBuilderWav";

type ZipEntry = { name: string; data: Uint8Array; crc: number; offset: number };

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function zipStoredFiles(files: Array<{ name: string; bytes: Uint8Array }>) {
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];
  let localSize = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    entries.push({ name: file.name, data: file.bytes, crc: crc32(file.bytes), offset: localSize });
    localSize += 30 + name.length + file.bytes.length;
  }
  const centralSize = entries.reduce((size, entry) => size + 46 + encoder.encode(entry.name).length, 0);
  const output = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(output.buffer);
  const writeName = (offset: number, name: string) => output.set(encoder.encode(name), offset);
  let cursor = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    view.setUint32(cursor, 0x04034b50, true); view.setUint16(cursor + 4, 20, true); view.setUint16(cursor + 6, 0x800, true);
    view.setUint16(cursor + 8, 0, true); view.setUint32(cursor + 14, entry.crc, true); view.setUint32(cursor + 18, entry.data.length, true); view.setUint32(cursor + 22, entry.data.length, true); view.setUint16(cursor + 26, name.length, true);
    writeName(cursor + 30, entry.name); output.set(entry.data, cursor + 30 + name.length); cursor += 30 + name.length + entry.data.length;
  }
  const centralOffset = cursor;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    view.setUint32(cursor, 0x02014b50, true); view.setUint16(cursor + 4, 20, true); view.setUint16(cursor + 6, 20, true); view.setUint16(cursor + 8, 0x800, true);
    view.setUint16(cursor + 10, 0, true); view.setUint32(cursor + 16, entry.crc, true); view.setUint32(cursor + 20, entry.data.length, true); view.setUint32(cursor + 24, entry.data.length, true);
    view.setUint16(cursor + 28, name.length, true); view.setUint32(cursor + 42, entry.offset, true); writeName(cursor + 46, entry.name); cursor += 46 + name.length;
  }
  view.setUint32(cursor, 0x06054b50, true); view.setUint16(cursor + 8, entries.length, true); view.setUint16(cursor + 10, entries.length, true); view.setUint32(cursor + 12, centralSize, true); view.setUint32(cursor + 16, centralOffset, true);
  return new Blob([output], { type: "application/zip" });
}

/** Render aligned stereo WAV stems into a single, uncompressed ZIP for DAW import. */
export async function renderSongStemsZip(song: LibrarySong) {
  if (!song.composition) throw new Error("Add a composition before exporting stems.");
  const timeline = buildSongTimeline(song);
  const tracks = song.composition.tracks.filter((track) => !track.muted);
  if (!tracks.length) throw new Error("Unmute at least one track before exporting stems.");
  const estimatedBytes = timeline.duration * 44_100 * 4 * tracks.length;
  if (estimatedBytes > 120 * 1024 * 1024) throw new Error("All-stem ZIP export is limited to 120 MB of WAV audio. Export individual stems for a longer song or a larger track count.");
  const safe = (value: string) => value.trim().replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "").slice(0, 72) || "track";
  const files: Array<{ name: string; bytes: Uint8Array }> = [];
  for (const [index, track] of tracks.entries()) {
    const wav = await renderSongWav(song, track.id);
    files.push({ name: `${String(index + 1).padStart(2, "0")}-${safe(track.name)}.wav`, bytes: new Uint8Array(await wav.arrayBuffer()) });
  }
  return zipStoredFiles(files);
}
