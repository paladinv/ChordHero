import type { RightHandTechnique } from "./rightHandExercises";

export const RIGHT_HAND_MIDI_IMPORT_LIMIT = 512 * 1024;
export const RIGHT_HAND_IMPORTED_STEP_LIMIT = 32;

function validToken(token: string, technique: RightHandTechnique) {
  if (token.length > 16) return false;
  if (technique === "strumming") return /^(?:[DUX]|·|-)!?$/.test(token);
  if (technique === "plectrum") return /^(?:[1-6][DUX]|[DUX]|·|-)!?$/.test(token);
  return /^(?:[Ppima]{1,3}(?:[1-6])?(?:\+(?:[Ppima]{1,3}(?:[1-6])?|[1-6]))*)!?$/.test(token) || token === "·" || token === "-";
}

export function parseRightHandNotation(text: string, technique: RightHandTechnique) {
  const tokens = text.replace(/[↓⇣]/g, " D ").replace(/[↑⇡]/g, " U ").replace(/[×✕]/g, " X ").replace(/[–—]/g, " · ")
    .split(/[\s,;|]+/).filter(Boolean).map((token) => /^(?:rest|r)$/i.test(token) ? "·" : token);
  const errors = tokens.flatMap((token, index) => validToken(token, technique) ? [] : [`Token ${index + 1} “${token}” is not valid for ${technique}.`]);
  if (tokens.length < 2) errors.push("Add at least two rhythm steps.");
  if (tokens.length > RIGHT_HAND_IMPORTED_STEP_LIMIT) errors.push(`Import is limited to ${RIGHT_HAND_IMPORTED_STEP_LIMIT} steps.`);
  return { pattern: errors.length ? [] : tokens, errors };
}

export type RightHandMidiImport = {
  division: number;
  bpm: number;
  stepCount: number;
  pitches: number[];
  events: Array<{ step: number; pitch: number; velocity: number }>;
  warnings: string[];
};

/** Read only SMF note-on events and the first tempo; no embedded payloads or scripts are evaluated. */
export function parseRightHandMidi(buffer: ArrayBuffer, subdivisionsPerBeat = 2): RightHandMidiImport {
  if (buffer.byteLength < 22 || buffer.byteLength > RIGHT_HAND_MIDI_IMPORT_LIMIT) throw new Error("Choose a Standard MIDI file between 22 bytes and 512 KB.");
  const bytes = new Uint8Array(buffer);
  const readAscii = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  const u16 = (offset: number) => (bytes[offset] << 8) | bytes[offset + 1];
  const u32 = (offset: number) => ((bytes[offset] * 0x1000000) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3]) >>> 0;
  if (readAscii(0, 4) !== "MThd") throw new Error("This is not a Standard MIDI file.");
  const headerLength = u32(4);
  if (headerLength < 6 || 8 + headerLength > bytes.length) throw new Error("The MIDI header is incomplete.");
  const format = u16(8);
  const trackCount = u16(10);
  const division = u16(12);
  if (format > 1 || trackCount < 1 || trackCount > 16 || division === 0 || (division & 0x8000) !== 0) throw new Error("Use a format 0 or 1 MIDI file with metrical timing and no more than 16 tracks.");
  let offset = 8 + headerLength;
  let firstTempo = 500_000;
  let tempoFound = false;
  let endTick = 0;
  const rawEvents: Array<{ tick: number; pitch: number; velocity: number }> = [];
  const warnings: string[] = [];
  for (let track = 0; track < trackCount; track += 1) {
    if (offset + 8 > bytes.length || readAscii(offset, 4) !== "MTrk") throw new Error("A MIDI track header is missing or truncated.");
    const trackEnd = offset + 8 + u32(offset + 4);
    if (trackEnd > bytes.length) throw new Error("A MIDI track extends beyond the file.");
    let cursor = offset + 8;
    let tick = 0;
    let runningStatus = 0;
    while (cursor < trackEnd) {
      let delta = 0;
      let byte = 0;
      let readCount = 0;
      do {
        if (cursor >= trackEnd || readCount >= 4) throw new Error("MIDI delta time is malformed.");
        byte = bytes[cursor++]; delta = (delta << 7) | (byte & 0x7f); readCount += 1;
      } while (byte & 0x80);
      tick += delta;
      if (tick > 10_000_000) throw new Error("MIDI duration is too long to import safely.");
      let status = bytes[cursor];
      if (status & 0x80) { cursor += 1; if (status < 0xf0) runningStatus = status; }
      else { status = runningStatus; if (!status) throw new Error("MIDI running status is missing."); }
      if (status === 0xff) {
        if (cursor >= trackEnd) throw new Error("MIDI meta event is incomplete.");
        const type = bytes[cursor++];
        let length = 0; let next = 0; let reads = 0;
        do { if (cursor >= trackEnd || reads >= 4) throw new Error("MIDI meta-event length is malformed."); next = bytes[cursor++]; length = (length << 7) | (next & 0x7f); reads += 1; } while (next & 0x80);
        if (cursor + length > trackEnd) throw new Error("MIDI meta event extends beyond its track.");
        if (type === 0x51 && length === 3 && !tempoFound) { firstTempo = (bytes[cursor] << 16) | (bytes[cursor + 1] << 8) | bytes[cursor + 2]; tempoFound = firstTempo > 0; }
        cursor += length;
        if (type === 0x2f) { endTick = Math.max(endTick, tick); break; }
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        let length = 0; let next = 0; let reads = 0;
        do { if (cursor >= trackEnd || reads >= 4) throw new Error("MIDI system-event length is malformed."); next = bytes[cursor++]; length = (length << 7) | (next & 0x7f); reads += 1; } while (next & 0x80);
        if (cursor + length > trackEnd) throw new Error("MIDI system event extends beyond its track.");
        cursor += length; continue;
      }
      if (status < 0x80 || status >= 0xf0) throw new Error("Unsupported MIDI event.");
      const command = status & 0xf0;
      const first = bytes[cursor++];
      const second = command === 0xc0 || command === 0xd0 ? 0 : bytes[cursor++];
      if (first > 127 || second > 127) throw new Error("MIDI channel data is malformed.");
      if (command === 0x90 && second > 0) {
        if (rawEvents.length >= 16_384) throw new Error("This MIDI file has too many note events to import safely.");
        rawEvents.push({ tick, pitch: first, velocity: second });
      }
    }
    endTick = Math.max(endTick, tick);
    offset = trackEnd;
  }
  if (offset !== bytes.length) warnings.push("Trailing bytes were ignored.");
  if (!rawEvents.length) throw new Error("No note-on events were found in this MIDI file.");
  const perQuarter = Math.max(1, Math.min(4, Math.trunc(subdivisionsPerBeat) || 1));
  const stepTicks = division / perQuarter;
  const events = rawEvents.map((event) => ({ step: Math.max(0, Math.round(event.tick / stepTicks)), pitch: event.pitch, velocity: event.velocity / 127 }))
    .filter((event) => event.step < RIGHT_HAND_IMPORTED_STEP_LIMIT)
    .sort((a, b) => a.step - b.step || b.velocity - a.velocity);
  if (events.length < rawEvents.length) warnings.push("The take was longer than 32 steps and was truncated.");
  if (Math.ceil((endTick + 1) / stepTicks) > RIGHT_HAND_IMPORTED_STEP_LIMIT && events.length === rawEvents.length) warnings.push("The take was longer than 32 steps and trailing rests were truncated.");
  const pitches = [...new Set(events.map((event) => event.pitch))].sort((a, b) => a - b);
  const collisionSteps = new Set(events.map((event) => event.step));
  if (events.length > collisionSteps.size) warnings.push("Some simultaneous MIDI notes share one guitar step; the strongest note is used.");
  const stepCount = Math.max(2, Math.min(RIGHT_HAND_IMPORTED_STEP_LIMIT, Math.max(Math.ceil((endTick + 1) / stepTicks), events.at(-1)!.step + 1)));
  const bpm = Math.max(30, Math.min(300, Math.round(60_000_000 / firstTempo)));
  return { division, bpm, stepCount, pitches, events, warnings };
}

export function rightHandPatternFromMidi(imported: RightHandMidiImport, pitchTokens: Record<number, string>, technique: RightHandTechnique) {
  const pattern = Array.from({ length: imported.stepCount }, () => "·");
  const warnings: string[] = [...imported.warnings];
  const byStep = new Map<number, typeof imported.events[number]>();
  for (const event of imported.events) if (!byStep.has(event.step)) byStep.set(event.step, event);
  for (const [step, event] of byStep) {
    const token = pitchTokens[event.pitch];
    if (!token || !validToken(token, technique)) throw new Error(`Map MIDI note ${event.pitch} to a valid ${technique} token before previewing.`);
    const plainToken = token.replace(/!$/, "");
    pattern[step] = plainToken === "·" || plainToken === "-" ? plainToken : `${plainToken}${event.velocity >= 0.87 ? "!" : ""}`;
  }
  return { pattern, warnings };
}
