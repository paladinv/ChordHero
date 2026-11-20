import { parseOfflineRehearsalPack, type OfflineRehearsalPack } from "./songLibraryOffline";
import type { SongBackingTrack, SongRecordingMeta, SongVideoReference } from "./songLibrary";

const MAX_MEDIA_FILE_BYTES = 50 * 1024 * 1024;
const MAX_MEDIA_TOTAL_BYTES = 100 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 110 * 1024 * 1024;
const MAX_MEDIA_COUNT = 100;

export type OfflineMediaAssetRecord = {
  id: string;
  songId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  sectionId?: string;
  kind: "recording" | "backing-track" | "video-reference";
  recording?: SongRecordingMeta;
  backingTrack?: SongBackingTrack;
  videoReference?: SongVideoReference;
};
export type OfflineMediaAsset = { record: OfflineMediaAssetRecord; blob: Blob };
export type ParsedOfflineMediaArchive = { pack: OfflineRehearsalPack; assets: OfflineMediaAsset[]; totalMediaBytes: number };
type MediaIndex = { id: string; archivePath: string; sha256: string; record: OfflineMediaAssetRecord };

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStoredFiles(files: Array<{ name: string; bytes: Uint8Array }>): Blob {
  const encoder = new TextEncoder();
  const entries = files.map((file) => ({ ...file, nameBytes: encoder.encode(file.name), crc: crc32(file.bytes), offset: 0 }));
  let localSize = 0;
  for (const entry of entries) { entry.offset = localSize; localSize += 30 + entry.nameBytes.length + entry.bytes.length; }
  const centralSize = entries.reduce((size, entry) => size + 46 + entry.nameBytes.length, 0);
  const output = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(output.buffer);
  let cursor = 0;
  for (const entry of entries) {
    view.setUint32(cursor, 0x04034b50, true); view.setUint16(cursor + 4, 20, true); view.setUint16(cursor + 6, 0x800, true); view.setUint16(cursor + 8, 0, true);
    view.setUint32(cursor + 14, entry.crc, true); view.setUint32(cursor + 18, entry.bytes.length, true); view.setUint32(cursor + 22, entry.bytes.length, true); view.setUint16(cursor + 26, entry.nameBytes.length, true);
    output.set(entry.nameBytes, cursor + 30); output.set(entry.bytes, cursor + 30 + entry.nameBytes.length); cursor += 30 + entry.nameBytes.length + entry.bytes.length;
  }
  const centralOffset = cursor;
  for (const entry of entries) {
    view.setUint32(cursor, 0x02014b50, true); view.setUint16(cursor + 4, 20, true); view.setUint16(cursor + 6, 20, true); view.setUint16(cursor + 8, 0x800, true); view.setUint16(cursor + 10, 0, true);
    view.setUint32(cursor + 16, entry.crc, true); view.setUint32(cursor + 20, entry.bytes.length, true); view.setUint32(cursor + 24, entry.bytes.length, true); view.setUint16(cursor + 28, entry.nameBytes.length, true);
    view.setUint32(cursor + 42, entry.offset, true); output.set(entry.nameBytes, cursor + 46); cursor += 46 + entry.nameBytes.length;
  }
  view.setUint32(cursor, 0x06054b50, true); view.setUint16(cursor + 8, entries.length, true); view.setUint16(cursor + 10, entries.length, true); view.setUint32(cursor + 12, centralSize, true); view.setUint32(cursor + 16, centralOffset, true);
  return new Blob([output.slice().buffer as ArrayBuffer], { type: "application/zip" });
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeName(value: string): string { return value.trim().replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "media"; }
function toBytes(value: unknown, maximum: number, description: string): Uint8Array {
  if (!(value instanceof Uint8Array) || value.byteLength > maximum) throw new Error(`${description} is missing or exceeds the supported size.`);
  return value;
}

/** Build an opt-in, stored ZIP. No local asset is read unless the user selects it. */
export async function createOfflineMediaArchive(pack: OfflineRehearsalPack, selected: OfflineMediaAsset[]): Promise<{ blob: Blob; fileName: string; mediaCount: number; totalMediaBytes: number }> {
  if (selected.length > MAX_MEDIA_COUNT) throw new Error(`Choose no more than ${MAX_MEDIA_COUNT} media files per pack.`);
  const songIds = new Set(pack.songs.map((song) => song.id));
  const seen = new Set<string>();
  const packBytes = new TextEncoder().encode(JSON.stringify(pack));
  if (packBytes.byteLength > 8 * 1024 * 1024) throw new Error("The rehearsal sheet portion exceeds the 8 MB limit.");
  const files: Array<{ name: string; bytes: Uint8Array }> = [{ name: "rehearsal-pack.json", bytes: packBytes }];
  const media: MediaIndex[] = [];
  let totalMediaBytes = 0;
  for (const [index, asset] of selected.entries()) {
    const record = asset.record;
    if (seen.has(`${record.kind}:${record.id}`)) continue;
    seen.add(`${record.kind}:${record.id}`);
    if (!songIds.has(record.songId)) throw new Error(`“${record.name}” is not attached to a song in this pack.`);
    if (!(record.mimeType.startsWith("audio/") || record.mimeType.startsWith("video/"))) throw new Error(`“${record.name}” is not an audio or video media file.`);
    if (asset.blob.size > MAX_MEDIA_FILE_BYTES || asset.blob.size !== record.sizeBytes) throw new Error(`“${record.name}” exceeds 50 MB or its stored size no longer matches.`);
    totalMediaBytes += asset.blob.size;
    if (totalMediaBytes > MAX_MEDIA_TOTAL_BYTES) throw new Error("Selected media exceeds the 100 MB rehearsal-pack limit.");
    const bytes = new Uint8Array(await asset.blob.arrayBuffer());
    const archivePath = `media/${String(index + 1).padStart(3, "0")}-${safeName(record.name)}`;
    files.push({ name: archivePath, bytes });
    media.push({ id: `${record.kind}:${record.id}`, archivePath, sha256: await sha256(bytes), record: { ...record, storageKey: "" } });
  }
  const manifest = { format: "chord-hero-media-manifest", version: 1, totalMediaBytes, media };
  files.push({ name: "media-manifest.json", bytes: new TextEncoder().encode(JSON.stringify(manifest)) });
  const blob = zipStoredFiles(files);
  if (blob.size > MAX_ARCHIVE_BYTES) throw new Error("The ZIP exceeds the 110 MB transfer limit.");
  return { blob, fileName: `${safeName(pack.setlist.name)}-offline-media.zip`, mediaCount: media.length, totalMediaBytes };
}

function extractStoredZip(bytes: Uint8Array): Map<string, Uint8Array> {
  if (bytes.length < 22 || bytes.length > MAX_ARCHIVE_BYTES) throw new Error("The media ZIP is empty or exceeds 110 MB.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65_557); index -= 1) if (view.getUint32(index, true) === 0x06054b50) { end = index; break; }
  if (end < 0) throw new Error("The media ZIP directory is missing.");
  const diskNumber = view.getUint16(end + 4, true);
  const directoryDisk = view.getUint16(end + 6, true);
  const diskCount = view.getUint16(end + 8, true);
  const count = view.getUint16(end + 10, true);
  const centralSize = view.getUint32(end + 12, true);
  const centralOffset = view.getUint32(end + 16, true);
  const commentLength = view.getUint16(end + 20, true);
  let cursor = centralOffset;
  if (diskNumber !== 0 || directoryDisk !== 0 || diskCount !== count || end + 22 + commentLength !== bytes.length || count > MAX_MEDIA_COUNT + 2 || centralOffset + centralSize !== end) throw new Error("The media ZIP contains too many files or an invalid directory.");
  const entries: Array<{ name: string; flags: number; crc: number; size: number; offset: number }> = [];
  const names = new Set<string>();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("The media ZIP directory is malformed.");
    const flags = view.getUint16(cursor + 8, true); const method = view.getUint16(cursor + 10, true);
    const crc = view.getUint32(cursor + 16, true); const compressedSize = view.getUint32(cursor + 20, true); const size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true); const extraLength = view.getUint16(cursor + 30, true); const commentLength = view.getUint16(cursor + 32, true);
    const offset = view.getUint32(cursor + 42, true);
    if (cursor + 46 + nameLength + extraLength + commentLength > end) throw new Error("The media ZIP directory entry is truncated.");
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    if (flags !== 0x800 || method !== 0 || compressedSize !== size || size === 0xffffffff || offset === 0xffffffff || extraLength !== 0 || commentLength !== 0 || !name || name.startsWith("/") || name.includes("\\") || name.split("/").some((part) => part === ".." || part === ".") || names.has(name)) throw new Error("Encrypted, compressed, duplicated, or unsafe media ZIP entries are unsupported.");
    if (name !== "rehearsal-pack.json" && name !== "media-manifest.json" && !/^media\/\d{3}-[A-Za-z0-9._-]{1,64}$/.test(name)) throw new Error("The media ZIP contains an unsupported path.");
    if (size > MAX_MEDIA_FILE_BYTES && name.startsWith("media/")) throw new Error("A media ZIP entry exceeds 50 MB.");
    names.add(name); entries.push({ name, flags, crc, size, offset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  if (cursor !== centralOffset + centralSize || !names.has("rehearsal-pack.json") || !names.has("media-manifest.json")) throw new Error("The media ZIP directory is incomplete or has trailing records.");
  const result = new Map<string, Uint8Array>();
  const localRanges: Array<{ start: number; end: number }> = [];
  let totalMediaBytes = 0;
  for (const entry of entries) {
    const local = entry.offset;
    if (local + 30 > centralOffset || view.getUint32(local, true) !== 0x04034b50 || view.getUint16(local + 6, true) !== entry.flags || view.getUint16(local + 8, true) !== 0 || view.getUint32(local + 14, true) !== entry.crc || view.getUint32(local + 18, true) !== entry.size || view.getUint32(local + 22, true) !== entry.size) throw new Error("A media ZIP local entry is invalid.");
    const nameLength = view.getUint16(local + 26, true); const extraLength = view.getUint16(local + 28, true);
    if (extraLength !== 0 || nameLength === 0 || local + 30 + nameLength > centralOffset) throw new Error("A media ZIP local header has unsupported extra fields.");
    const localName = decoder.decode(bytes.subarray(local + 30, local + 30 + nameLength));
    const start = local + 30 + nameLength + extraLength;
    if (localName !== entry.name || start + entry.size > centralOffset) throw new Error("A media ZIP entry is truncated or mismatched.");
    const content = bytes.slice(start, start + entry.size);
    if (crc32(content) !== entry.crc) throw new Error("A media ZIP entry failed its integrity check.");
    localRanges.push({ start: local, end: start + entry.size });
    if (entry.name.startsWith("media/")) totalMediaBytes += content.length;
    result.set(entry.name, content);
  }
  localRanges.sort((left, right) => left.start - right.start);
  if (localRanges.some((range, index) => index > 0 && range.start < localRanges[index - 1].end)) throw new Error("Media ZIP entries overlap.");
  if (totalMediaBytes > MAX_MEDIA_TOTAL_BYTES) throw new Error("The media ZIP exceeds its total media limit.");
  return result;
}

/** Validate paths, lengths, the ZIP CRCs, the SHA-256 manifest and the rehearsal pack before exposing assets. */
export async function parseOfflineMediaArchive(input: ArrayBuffer): Promise<ParsedOfflineMediaArchive> {
  const files = extractStoredZip(new Uint8Array(input));
  const packBytes = toBytes(files.get("rehearsal-pack.json"), 8 * 1024 * 1024, "The rehearsal pack");
  const manifestBytes = toBytes(files.get("media-manifest.json"), 1024 * 1024, "The media manifest");
  let pack: OfflineRehearsalPack; let manifest: { format: string; version: number; media?: MediaIndex[]; totalMediaBytes?: number };
  try {
    pack = parseOfflineRehearsalPack(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(packBytes)));
    manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(manifestBytes));
  } catch (error) { throw new Error(error instanceof Error ? `Media pack validation failed: ${error.message}` : "Media pack JSON is invalid."); }
  if (manifest.format !== "chord-hero-media-manifest" || manifest.version !== 1 || !Array.isArray(manifest.media) || manifest.media.length > MAX_MEDIA_COUNT) throw new Error("The media manifest format or version is unsupported.");
  const allowedSongs = new Set(pack.songs.map((song) => song.id));
  const assets: OfflineMediaAsset[] = [];
  const seenPaths = new Set<string>();
  const seenIds = new Set<string>();
  let totalMediaBytes = 0;
  for (const item of manifest.media) {
    if (!item || typeof item.archivePath !== "string" || !item.archivePath.startsWith("media/") || seenPaths.has(item.archivePath) || typeof item.id !== "string" || seenIds.has(item.id) || !/^[a-f0-9]{64}$/i.test(item.sha256)) throw new Error("The media manifest contains an invalid file reference.");
    seenPaths.add(item.archivePath);
    const bytes = files.get(item.archivePath);
    if (!bytes || bytes.length > MAX_MEDIA_FILE_BYTES || await sha256(bytes) !== item.sha256.toLowerCase()) throw new Error("A selected media file is missing, oversized, or failed its SHA-256 check.");
    const record = item.record;
    const validId = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(value);
    if (!record || !validId(record.id) || !validId(record.songId) || !allowedSongs.has(record.songId) || typeof record.name !== "string" || !record.name.trim() || record.name.length > 160 || typeof record.mimeType !== "string" || !/^(audio|video)\/[A-Za-z0-9.+-]{1,100}$/.test(record.mimeType) || record.sizeBytes !== bytes.length) throw new Error("A media record does not match a song or its actual file.");
    if (record.kind === "recording" && (!record.recording || record.recording.id !== record.id || record.recording.songId !== record.songId || record.recording.mimeType !== record.mimeType || !Number.isFinite(record.recording.durationMs))) throw new Error("A recording media record is incomplete or mismatched.");
    if (record.kind === "backing-track" && (!record.backingTrack || record.backingTrack.id !== record.id || record.backingTrack.songId !== record.songId || record.backingTrack.mimeType !== record.mimeType || record.backingTrack.sizeBytes !== bytes.length)) throw new Error("A backing-track media record is incomplete or mismatched.");
    if (record.kind === "video-reference" && (!record.videoReference || record.videoReference.id !== record.id || record.videoReference.songId !== record.songId || record.videoReference.source !== "local-reference" || record.videoReference.localMimeType !== record.mimeType)) throw new Error("A video media record is incomplete or mismatched.");
    if (!["recording", "backing-track", "video-reference"].includes(record.kind)) throw new Error("The media record kind is unsupported.");
    if (item.id !== `${record.kind}:${record.id}`) throw new Error("A media manifest ID does not match its record.");
    seenIds.add(item.id);
    totalMediaBytes += bytes.length;
    assets.push({ record: { ...record, storageKey: "" }, blob: new Blob([bytes.slice().buffer], { type: record.mimeType }) });
  }
  if (totalMediaBytes > MAX_MEDIA_TOTAL_BYTES || Number(manifest.totalMediaBytes) !== totalMediaBytes) throw new Error("The media manifest total does not match its validated files.");
  if ([...files.keys()].some((name) => name.startsWith("media/") && !seenPaths.has(name))) throw new Error("The media ZIP contains unreferenced files.");
  return { pack, assets, totalMediaBytes };
}
