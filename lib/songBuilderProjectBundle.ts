import type { LibrarySong, SongBackingTrack } from "./songLibrary";
import { canvasesPdf, renderLeadSheetPages, renderNotationPages } from "./songBuilderExport";
import { portableSong } from "./songBuilderStudio";
import { listBuilderTakes } from "./songBuilderTakes";
import { loadRecording } from "./songRecording";
import { renderSongWav } from "./songBuilderWav";
import { zipStoredFiles } from "./songBuilderStemBundle";

const MAX_BUNDLE_BYTES = 150 * 1024 * 1024;
const safeFileName = (value: string) => value.trim().replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 72) || "song";
const extensionFor = (mime: string) => mime.includes("mpeg") ? "mp3" : mime.includes("wav") ? "wav" : mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "audio";

/** Package a portable composition, instrument score PDFs and selected local rehearsal audio. */
export async function createSongBuilderProjectBundle(song: LibrarySong, backingTracks: SongBackingTrack[], options: { backingTrackIds: string[]; takeIds: string[]; includeMix: boolean }) {
  if (!song.composition) throw new Error("Add a composition before building a rehearsal project.");
  const files: Array<{ name: string; bytes: Uint8Array }> = [];
  const included: Array<{ path: string; bytes: number; description: string }> = [];
  const unavailable: string[] = [];
  let totalBytes = 0;
  const addFile = (path: string, bytes: Uint8Array, description: string) => {
    totalBytes += bytes.length;
    if (totalBytes > MAX_BUNDLE_BYTES) throw new Error("This rehearsal project would exceed the 150 MB bundle limit. Remove audio takes or export a smaller mix.");
    files.push({ name: path, bytes });
    included.push({ path, bytes: bytes.length, description });
  };
  const textFile = (path: string, value: unknown, description: string) => addFile(path, new TextEncoder().encode(JSON.stringify(value, null, 2)), description);

  textFile("composition/song.chordsong.json", portableSong(song), "Editable composition, phrases, part variations, and saved arrangements");
  for (const [index, track] of song.composition.tracks.entries()) {
    const pages = renderNotationPages(song, "both", undefined, null, { trackId: track.id, barsPerLine: 3, diagrams: true, sectionBreaks: true });
    const pdf = canvasesPdf(pages, "letter", "landscape");
    addFile(`scores/${String(index + 1).padStart(2, "0")}-${safeFileName(track.name)}.pdf`, new Uint8Array(await pdf.arrayBuffer()), `${track.name} tablature and standard notation`);
  }
  const leadSheet = canvasesPdf(renderLeadSheetPages(song), "letter", "landscape");
  addFile("scores/lead-sheet.pdf", new Uint8Array(await leadSheet.arrayBuffer()), "Section and chord lead sheet");

  const selectedBacking = new Set(options.backingTrackIds);
  for (const track of backingTracks.filter((item) => selectedBacking.has(item.id))) {
    try {
      const blob = await loadRecording(`backing-track:${track.id}`);
      if (!blob) { unavailable.push(`Reference track not found in this browser: ${track.name}`); continue; }
      addFile(`audio/reference/${safeFileName(track.name)}-${safeFileName(track.id.slice(0, 8))}.${extensionFor(blob.type || track.mimeType)}`, new Uint8Array(await blob.arrayBuffer()), `Reference track · ${track.instrument}`);
    } catch { unavailable.push(`Could not read reference track: ${track.name}`); }
  }

  if (options.takeIds.length) {
    const takes = await listBuilderTakes(song.id);
    const selectedTakes = new Set(options.takeIds);
    for (const take of takes.filter((item) => selectedTakes.has(item.id))) {
      addFile(`audio/practice-takes/${safeFileName(take.name)}-${safeFileName(take.id.slice(0, 8))}.${extensionFor(take.blob.type)}`, new Uint8Array(await take.blob.arrayBuffer()), `Practice take · ${take.sectionId ? song.composition.sections.find((section) => section.id === take.sectionId)?.title ?? "section" : "song"}`);
    }
  }

  if (options.includeMix) {
    const mix = await renderSongWav(song);
    addFile("audio/song-builder-mix.wav", new Uint8Array(await mix.arrayBuffer()), "Rendered Song Builder arrangement mix");
  }

  const manifest = {
    format: "chord-hero-rehearsal-project",
    version: 1,
    createdAt: new Date().toISOString(),
    song: { title: song.title, artist: song.artist, bpm: song.composition.bpm, key: song.composition.key, timeSignature: song.composition.timeSignature },
    included,
    unavailable,
    notes: ["Reference audio and practice takes are copies of media stored in this browser.", "The composition JSON can be imported into Chord Hero Song Builder.", "Score PDFs include one part per instrument and a lead sheet."],
  };
  textFile("manifest.json", manifest, "Bundle contents and source notes");
  addFile("README.txt", new TextEncoder().encode(`Chord Hero rehearsal project\n\n${song.title} — ${song.artist}\n\nOpen composition/song.chordsong.json in Chord Hero to edit the arrangement. The scores folder contains instrument parts and a lead sheet. Audio files are included only when selected during export.\n`), "Project bundle quick guide");
  const blob = zipStoredFiles(files);
  const fileName = `${safeFileName(song.title)}-rehearsal-project.zip`;
  return { blob, fileName, fileCount: files.length, totalBytes };
}
