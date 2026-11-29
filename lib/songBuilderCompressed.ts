import type { LibrarySong, SongBackingTrack } from "./songLibrary";
import { renderSongMixBufferWithBackingTracks } from "./songBuilderWav";

export type SongCompressedFormat = { mimeType: string; extension: "mp3" | "m4a" | "ogg" | "webm"; label: string };
const CANDIDATE_FORMATS: SongCompressedFormat[] = [
  { mimeType: "audio/mpeg", extension: "mp3", label: "MP3" },
  { mimeType: "audio/mp4;codecs=mp4a.40.2", extension: "m4a", label: "AAC · M4A" },
  { mimeType: "audio/ogg;codecs=opus", extension: "ogg", label: "Opus · Ogg" },
  { mimeType: "audio/webm;codecs=opus", extension: "webm", label: "Opus · WebM" },
];

export function supportedSongCompressedFormats(): SongCompressedFormat[] {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return [];
  return CANDIDATE_FORMATS.filter((format) => {
    try { return MediaRecorder.isTypeSupported(format.mimeType); }
    catch { return false; }
  });
}

/** Encodes the rendered mix through a browser-provided MediaRecorder codec. */
export async function renderSongCompressedAudio(song: LibrarySong, format: SongCompressedFormat, onProgress?: (fraction: number) => void, signal?: AbortSignal, backingTracks: SongBackingTrack[] = []): Promise<Blob> {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") throw new Error("Compressed audio export is unavailable in this browser. Download WAV instead.");
  if (!supportedSongCompressedFormats().some((item) => item.mimeType === format.mimeType)) throw new Error(`${format.label} encoding is not supported in this browser. Choose another available format or download WAV.`);
  if (signal?.aborted) throw new DOMException("Audio export cancelled.", "AbortError");

  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  let source: AudioBufferSourceNode | undefined;
  let recorder: MediaRecorder | undefined;
  let progressTimer: number | undefined;
  try {
    await context.resume().catch(() => undefined);
    const buffer = await renderSongMixBufferWithBackingTracks(song, backingTracks);
    if (signal?.aborted) throw new DOMException("Audio export cancelled.", "AbortError");
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(destination);
    const chunks: BlobPart[] = [];
    const encoded = new Promise<Blob>((resolve, reject) => {
      try { recorder = new MediaRecorder(destination.stream, { mimeType: format.mimeType, audioBitsPerSecond: 192_000 }); }
      catch { reject(new Error(`${format.label} encoding could not be started. Choose another available format or download WAV.`)); return; }
      const activeRecorder = recorder;
      activeRecorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      activeRecorder.onerror = () => reject(new Error(`${format.label} encoding stopped unexpectedly.`));
      activeRecorder.onstop = () => {
        onProgress?.(1);
        if (signal?.aborted) reject(new DOMException("Audio export cancelled.", "AbortError"));
        else resolve(new Blob(chunks, { type: activeRecorder.mimeType || format.mimeType }));
      };
      activeRecorder.start(1000);
      source!.onended = () => { if (activeRecorder.state !== "inactive") activeRecorder.stop(); };
      source!.start();
      const startedAt = context.currentTime;
      progressTimer = window.setInterval(() => onProgress?.(Math.min(0.99, (context.currentTime - startedAt) / Math.max(0.1, buffer.duration))), 250);
    });
    const cancel = () => {
      if (source) { try { source.stop(); } catch { /* already stopped */ } }
      if (recorder && recorder.state !== "inactive") recorder.stop();
    };
    signal?.addEventListener("abort", cancel, { once: true });
    try { return await encoded; }
    finally { signal?.removeEventListener("abort", cancel); }
  } finally {
    if (progressTimer !== undefined) window.clearInterval(progressTimer);
    if (recorder && recorder.state !== "inactive") { try { recorder.stop(); } catch { /* recorder already stopped */ } }
    destination.stream.getTracks().forEach((track) => track.stop());
    await context.close().catch(() => undefined);
  }
}
