import type { SongInstrument } from "./songLibrary";

export type SoundFontSample = { start: number; end: number; loopStart: number; loopEnd: number; sampleRate: number; rootKey: number; pitchCorrection: number };
export type SoundFontZone = { program: number; keyLow: number; keyHigh: number; velocityLow: number; velocityHigh: number; sampleIndex: number; rootKey?: number; coarseTune: number; fineTune: number; sampleModes: number };
export type ParsedSoundFont = { samples: SoundFontSample[]; zones: SoundFontZone[]; pcm: Int16Array };
export function defaultSongBuilderSoundFontProgram(instrument: SongInstrument) {
  if (instrument === "violin") return 40;
  if (instrument === "cello") return 42;
  if (instrument === "flute") return 73;
  if (instrument === "clarinet") return 71;
  if (instrument === "trumpet") return 56;
  if (instrument === "alto-sax") return 65;
  return instrument === "bass" ? 33 : instrument === "piano" ? 0 : instrument === "vocals" ? 54 : instrument === "percussion" ? 0 : 24;
}

const textAt = (bytes: Uint8Array, at: number, length: number) => new TextDecoder("ascii").decode(bytes.subarray(at, at + length));
type Chunk = { offset: number; size: number };

/** Reads the RIFF/PDTA structure needed for sample playback; unsupported banks fail with a useful message. */
export function parseSoundFont2(buffer: ArrayBuffer): ParsedSoundFont {
  if (buffer.byteLength < 128 || buffer.byteLength > 48 * 1024 * 1024) throw new Error("Choose a SoundFont 2 (.sf2) file between 128 bytes and 48 MB.");
  const bytes = new Uint8Array(buffer); const view = new DataView(buffer);
  if (textAt(bytes, 0, 4) !== "RIFF" || textAt(bytes, 8, 4) !== "sfbk") throw new Error("This file is not an uncompressed SoundFont 2 bank (.sf2). SoundFont 3 and compressed banks are not supported yet.");
  const findChildren = (start: number, end: number) => {
    const result: Array<{ id: string; chunk: Chunk }> = [];
    let cursor = start;
    while (cursor + 8 <= end) {
      const id = textAt(bytes, cursor, 4); const size = view.getUint32(cursor + 4, true); const data = cursor + 8;
      if (size > end - data) throw new Error("The SoundFont contains a truncated RIFF chunk.");
      result.push({ id, chunk: { offset: data, size } });
      cursor = data + size + (size & 1);
    }
    return result;
  };
  const rootEnd = Math.min(buffer.byteLength, 8 + view.getUint32(4, true));
  const top = findChildren(12, rootEnd);
  const listAt = (name: string) => {
    const list = top.find((item) => item.id === "LIST" && item.chunk.size >= 4 && textAt(bytes, item.chunk.offset, 4) === name)?.chunk;
    if (!list) return undefined;
    const start = list.offset + 4; const end = list.offset + list.size;
    return new Map(findChildren(start, end).map((item) => [item.id, item.chunk]));
  };
  const sdta = listAt("sdta");
  const pdta = listAt("pdta");
  const sampleChunk = sdta?.get("smpl");
  if (!sdta || !pdta || !sampleChunk) throw new Error("This SoundFont is missing its sample or instrument tables.");
  const need = (name: string, recordSize: number) => {
    const chunk = pdta.get(name);
    if (!chunk || chunk.size < recordSize || chunk.size % recordSize !== 0) throw new Error(`The SoundFont ${name} table is invalid.`);
    return { chunk, count: chunk.size / recordSize };
  };
  const { chunk: phdr, count: presetCount } = need("phdr", 38);
  const { chunk: pbag, count: presetBagCount } = need("pbag", 4);
  const { chunk: pgen, count: presetGenCount } = need("pgen", 4);
  const { chunk: inst, count: instrumentCount } = need("inst", 22);
  const { chunk: ibag, count: instrumentBagCount } = need("ibag", 4);
  const { chunk: igen, count: instrumentGenCount } = need("igen", 4);
  const { chunk: shdr, count: sampleCount } = need("shdr", 46);
  const record = (chunk: Chunk, index: number, size: number, field: number) => view.getUint16(chunk.offset + index * size + field, true);
  const generatorList = (chunk: Chunk, size: number, start: number, end: number) => {
    const items: Array<{ op: number; amount: number }> = [];
    for (let position = start; position < end; position += 1) {
      if (position < 0 || position >= size) break;
      const at = chunk.offset + position * 4;
      items.push({ op: view.getUint16(at, true), amount: view.getUint16(at + 2, true) });
    }
    return items;
  };
  const bags = (bagChunk: Chunk, bagCount: number, genChunk: Chunk, genCount: number, indexField: number) => (first: number, last: number) => {
    const out: Array<Array<{ op: number; amount: number }>> = [];
    for (let bagIndex = first; bagIndex < last && bagIndex + 1 < bagCount; bagIndex += 1) {
      const from = record(bagChunk, bagIndex, 4, indexField); const to = record(bagChunk, bagIndex + 1, 4, indexField);
      out.push(generatorList(genChunk, genCount, from, to));
    }
    return out;
  };
  const presetZones = bags(pbag, presetBagCount, pgen, presetGenCount, 0);
  const instrumentZones = bags(ibag, instrumentBagCount, igen, instrumentGenCount, 0);
  const range = (items: Array<{ op: number; amount: number }>, op: number, fallback: [number, number]): [number, number] => {
    const item = items.find((entry) => entry.op === op); if (!item) return fallback;
    return [item.amount & 255, item.amount >>> 8];
  };
  const value = (items: Array<{ op: number; amount: number }>, op: number) => items.find((entry) => entry.op === op)?.amount;
  const signedGenerator = (amount: number | undefined) => amount === undefined ? 0 : (amount & 0x8000) !== 0 ? amount - 0x10000 : amount;
  const samples: SoundFontSample[] = [];
  for (let index = 0; index < sampleCount - 1; index += 1) {
    const at = shdr.offset + index * 46;
    const start = view.getUint32(at + 20, true); const end = view.getUint32(at + 24, true);
    const sampleRate = view.getUint32(at + 36, true); const rootKey = bytes[at + 40]; const pitchCorrection = view.getInt8(at + 41);
    const loopStart = view.getUint32(at + 28, true); const loopEnd = view.getUint32(at + 32, true);
    if (end <= start || end * 2 > sampleChunk.size || sampleRate < 4000 || sampleRate > 192000) throw new Error("The SoundFont contains a sample with an invalid range or rate.");
    samples.push({ start, end, loopStart: Math.max(start, Math.min(end, loopStart)), loopEnd: Math.max(start, Math.min(end, loopEnd)), sampleRate, rootKey: rootKey === 255 ? 60 : Math.min(127, rootKey), pitchCorrection });
  }
  const zones: SoundFontZone[] = [];
  for (let presetIndex = 0; presetIndex < presetCount - 1; presetIndex += 1) {
    const presetAt = phdr.offset + presetIndex * 38;
    const program = view.getUint16(presetAt + 20, true); const bank = view.getUint16(presetAt + 22, true);
    if (bank !== 0 || program > 127) continue;
    const from = view.getUint16(presetAt + 24, true); const to = view.getUint16(phdr.offset + (presetIndex + 1) * 38 + 24, true);
    const pZones = presetZones(from, to);
    const globalPreset = pZones.find((items) => !items.some((item) => item.op === 41));
    for (const pZone of pZones) {
      const instrumentId = value(pZone, 41); if (instrumentId === undefined || instrumentId >= instrumentCount - 1) continue;
      const presetKey = range([...(globalPreset ?? []), ...pZone], 43, [0, 127]);
      const presetVelocity = range([...(globalPreset ?? []), ...pZone], 44, [0, 127]);
      const instrumentAt = inst.offset + instrumentId * 22;
      const iFrom = view.getUint16(instrumentAt + 20, true); const iTo = view.getUint16(instrumentAt + 42, true);
      const iZones = instrumentZones(iFrom, iTo);
      const globalInstrument = iZones.find((items) => !items.some((item) => item.op === 53));
      for (const iZone of iZones) {
        const sampleIndex = value(iZone, 53); if (sampleIndex === undefined || sampleIndex >= samples.length) continue;
        const instrumentGenerators = [...(globalInstrument ?? []), ...iZone];
        const keyRange = range(instrumentGenerators, 43, [0, 127]);
        const velocityRange = range(instrumentGenerators, 44, [0, 127]);
        zones.push({
          program,
          keyLow: Math.max(keyRange[0], presetKey[0]), keyHigh: Math.min(keyRange[1], presetKey[1]),
          velocityLow: Math.max(velocityRange[0], presetVelocity[0]), velocityHigh: Math.min(velocityRange[1], presetVelocity[1]),
          sampleIndex,
          rootKey: value(instrumentGenerators, 58),
          coarseTune: signedGenerator(value(instrumentGenerators, 51)), fineTune: signedGenerator(value(instrumentGenerators, 52)),
          sampleModes: value(instrumentGenerators, 54) ?? 0,
        });
        if (zones.at(-1)!.keyHigh < zones.at(-1)!.keyLow || zones.at(-1)!.velocityHigh < zones.at(-1)!.velocityLow) zones.pop();
      }
    }
  }
  if (!zones.length) throw new Error("This SoundFont has no playable melodic presets in the standard bank.");
  if (sampleChunk.offset % 2 || sampleChunk.size % 2) throw new Error("The SoundFont sample data is not aligned to 16-bit PCM frames.");
  const pcm = new Int16Array(buffer, sampleChunk.offset, sampleChunk.size / 2);
  return { samples, zones, pcm };
}

type StoredSoundFont = { id: "active"; name: string; revision: number; data: ArrayBuffer };
const DB_NAME = "chord-hero-song-builder-soundfonts";
function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Persistent SoundFont storage is unavailable in this browser."));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("banks")) request.result.createObjectStore("banks", { keyPath: "id" }); };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error ?? new Error("Could not open local SoundFont storage."));
  });
}
export async function saveSongBuilderSoundFont(name: string, data: ArrayBuffer) {
  parseSoundFont2(data);
  const db = await openDatabase(); const value: StoredSoundFont = { id: "active", name: name.slice(0, 120), revision: Date.now(), data };
  await new Promise<void>((resolve, reject) => { const request = db.transaction("banks", "readwrite").objectStore("banks").put(value); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error ?? new Error("Could not save this SoundFont locally.")); });
  db.close(); return { name: value.name, revision: value.revision };
}
export async function loadSongBuilderSoundFont(): Promise<StoredSoundFont | undefined> {
  const db = await openDatabase();
  const value = await new Promise<StoredSoundFont | undefined>((resolve, reject) => { const request = db.transaction("banks", "readonly").objectStore("banks").get("active"); request.onsuccess = () => resolve(request.result as StoredSoundFont | undefined); request.onerror = () => reject(request.error ?? new Error("Could not read the saved SoundFont.")); });
  db.close(); return value;
}
export async function clearSongBuilderSoundFont() {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => { const request = db.transaction("banks", "readwrite").objectStore("banks").delete("active"); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error ?? new Error("Could not remove the saved SoundFont.")); });
  db.close();
}
