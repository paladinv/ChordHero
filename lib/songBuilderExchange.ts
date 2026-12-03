import type { LibrarySong, SongComposition, SongCompositionEvent, SongCompositionTrack, SongInstrument } from "./songLibrary";
import { barBeatSeconds, barSecondsBeat, buildSongTimeline, createSongComposition, eventMidiPitches, measureQuarterBeats, meterParts, transposeKeyForWrittenPart, transposeKeyFromWrittenPart, writtenPitchOffset, writtenPitchSemitones, SONG_BUILDER_TUNINGS } from "./songBuilder";
import { songTrackMidiChannel } from "./songBuilderMidi";
import { defaultSongBuilderSoundFontProgram } from "./songBuilderSoundfont";

const uid = () => crypto.randomUUID();
const supportedMeter = (value: string) => /^(?:[1-9]|1[0-6])\/(?:2|4|8|16)$/.test(value);
const importedTempo = (value: number) => Math.max(40, Math.min(240, Math.round(value)));
const pitchXml = (midi: number, prefix = "") => {
  const pitch = ((midi % 12) + 12) % 12;
  const steps = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"];
  return `<${prefix}step>${steps[pitch]}</${prefix}step>${[1, 3, 6, 8, 10].includes(pitch) ? `<${prefix}alter>1</${prefix}alter>` : ""}<${prefix}octave>${Math.floor(midi / 12) - 1}</${prefix}octave>`;
};
const escapeXml = (text: string) => text.replace(/[<>&"']/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[character]!));
const ppq = 6720;
function variable(value: number) { let number = Math.max(0, Math.round(value)); const bytes = [number & 127]; while ((number >>= 7) > 0) bytes.unshift((number & 127) | 128); return bytes; }
const be = (value: number, length: number) => Array.from({ length }, (_, i) => (value >>> ((length - i - 1) * 8)) & 255);
const ascii = (value: string) => [...value].map((character) => character.charCodeAt(0));
const meta = (type: number, bytes: number[]) => [255, type, ...variable(bytes.length), ...bytes];
const KEY_FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
function midiKeySignature(value: string): [number, number] {
  const match = value.match(/^([A-G](?:#|b)?)(m?)$/);
  if (!match) return [0, 0];
  const minor = Boolean(match[2]);
  const root = match[1];
  if (minor) {
    const minorKeys: Record<string, number> = { A: 0, E: 1, B: 2, "F#": 3, "C#": 4, "G#": 5, "D#": 6, "A#": 7, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6, Ab: -7 };
    return [minorKeys[root] ?? 0, 1];
  }
  return [KEY_FIFTHS[root] ?? 0, 0];
}
function keyFromFifths(fifths: number, minor: boolean) {
  const major = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"];
  const minorKeys = ["Abm", "Ebm", "Bbm", "Fm", "Cm", "Gm", "Dm", "Am", "Em", "Bm", "F#m", "C#m", "G#m", "D#m", "A#m"];
  return (minor ? minorKeys : major)[Math.max(0, Math.min(14, fifths + 7))];
}
function musicXmlKey(value: string) { const [fifths, mode] = midiKeySignature(value); return `<key><fifths>${fifths}</fifths><mode>${mode ? "minor" : "major"}</mode></key>`; }
function musicXmlNotePitch(midi: number, key: string) {
  const pitch = ((midi % 12) + 12) % 12;
  const flatKey = /^(F|Bb|Eb|Ab|Db|Gb|Cb|Dm|Gm|Cm|Fm|Bbm|Ebm)$/.test(key);
  const spellings: Array<[string, number]> = flatKey
    ? [["C", 0], ["D", -1], ["D", 0], ["E", -1], ["E", 0], ["F", 0], ["G", -1], ["G", 0], ["A", -1], ["A", 0], ["B", -1], ["B", 0]]
    : [["C", 0], ["C", 1], ["D", 0], ["D", 1], ["E", 0], ["F", 0], ["F", 1], ["G", 0], ["G", 1], ["A", 0], ["A", 1], ["B", 0]];
  const [step, alter] = spellings[pitch];
  return `<step>${step}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${Math.floor(midi / 12) - 1}</octave>`;
}
function midiTrack(events: { tick: number; bytes: number[]; priority?: number }[]) {
  events.sort((a, b) => a.tick - b.tick || (a.priority ?? 1) - (b.priority ?? 1));
  let last = 0; const bytes: number[] = [];
  for (const event of events) { bytes.push(...variable(event.tick - last), ...event.bytes); last = event.tick; }
  bytes.push(0, 255, 47, 0);
  return [...ascii("MTrk"), ...be(bytes.length, 4), ...bytes];
}

function validateExchange(song: LibrarySong) {
  if (!song.composition) throw new Error("Create a composition first.");
  for (const section of song.composition.sections) for (const track of song.composition.tracks) {
    const beats = measureQuarterBeats(section.timeSignature ?? song.composition.timeSignature);
    for (const measure of section.measuresByTrack[track.id] ?? []) for (const event of measure.events) {
      if (event.startBeat < 0 || event.durationBeats <= 0 || !event.grace && event.startBeat + event.durationBeats > (measure.beats ?? beats) + 0.001) throw new Error("Fix events outside their measure before exporting MIDI or MusicXML. Use ties for notes crossing barlines.");
      if (eventMidiPitches(track, event).some((pitch) => pitch < 0 || pitch > 127)) throw new Error("Fix pitches outside MIDI range 0–127 before exporting.");
    }
  }
}

export function exportMidi(song: LibrarySong): Blob {
  validateExchange(song);
  if (!song.composition) throw new Error("Create a composition first.");
  if (song.composition.tracks.length > 15) throw new Error("MIDI supports up to 15 tracks, including percussion.");
  const timeline = buildSongTimeline(song);
  let tick = 0;
  const starts = new Map<number, number>();
  const conductor: { tick: number; bytes: number[] }[] = [{ tick: 0, bytes: meta(3, [...new TextEncoder().encode(song.title)]) }];
  timeline.bars.forEach((bar) => {
    starts.set(bar.index, tick);
    const { numerator, denominator } = meterParts(bar.meter);
    const rampTempoPoints = (bar.tempoRamps ?? []).flatMap((ramp) => {
      const points: Array<{ beat: number; bpm: number }> = [];
      const steps = Math.max(1, Math.ceil((ramp.endBeat - ramp.startBeat) * 4));
      for (let step = 0; step <= steps; step += 1) {
        const progress = step / steps;
        points.push({ beat: ramp.startBeat + (ramp.endBeat - ramp.startBeat) * progress, bpm: ramp.startBpm + (ramp.endBpm - ramp.startBpm) * progress });
      }
      return points;
    });
    for (const mark of [...(bar.tempoChanges ?? []), ...rampTempoPoints]) conductor.push({ tick: tick + Math.round(mark.beat * ppq), bytes: meta(81, be(Math.round(60000000 / mark.bpm),3)) });
    conductor.push({ tick, bytes: meta(81, be(Math.round(60000000 / bar.bpm), 3)) }, { tick, bytes: meta(88, [numerator, Math.log2(denominator), 24, 8]) });
    if (bar.index === 0 || timeline.bars[bar.index - 1]?.key !== bar.key) { const [fifths, minor] = midiKeySignature(bar.key); conductor.push({ tick, bytes: meta(89, [fifths & 255, minor]) }); }
    if (bar.measureIndex === 0) conductor.push({ tick, bytes: meta(6, [...new TextEncoder().encode(bar.sectionTitle)]) });
    tick += bar.measureBeats * ppq;
  });
  const tracks = song.composition.tracks.map((track) => {
    const channel = songTrackMidiChannel(track, song.composition!.tracks);
    const program = track.soundfontProgram ?? defaultSongBuilderSoundFontProgram(track.instrument);
    const events: Array<{ tick: number; bytes: number[]; priority?: number }> = [{ tick: 0, bytes: meta(3, [...new TextEncoder().encode(track.name)]), priority: -3 }, ...(track.instrument === "percussion" ? [] : [{ tick: 0, bytes: [192 | channel, program], priority: -2 }, { tick: 0, bytes: [176 | channel, 101, 0], priority: -2 }, { tick: 0, bytes: [176 | channel, 100, 0], priority: -2 }, { tick: 0, bytes: [176 | channel, 6, 12], priority: -2 }, { tick: 0, bytes: [176 | channel, 38, 0], priority: -2 }, { tick: 0, bytes: [176 | channel, 101, 127], priority: -2 }, { tick: 0, bytes: [176 | channel, 100, 127], priority: -2 }]), { tick: 0, bytes: [176 | channel, 7, Math.round((track.muted || song.composition!.tracks.some((item) => item.solo) && !track.solo ? 0 : track.volume ?? 1) * 127)], priority: -1 }, { tick: 0, bytes: [176 | channel, 10, Math.round(((track.pan ?? 0) + 1) * 63.5)], priority: -1 }];
    const controllerNumber: Record<string, number> = { volume: 7, pan: 10, expression: 11, modulation: 1, sustain: 64, reverb: 91 };
    timeline.bars.forEach((bar) => {
      const occurrence = song.composition!.sections.find((item) => item.id === bar.sectionId);
      const source = occurrence?.linkedTo ? song.composition!.sections.find((item) => item.id === occurrence.linkedTo) : undefined;
      const points = new Map([...(source?.midiAutomation ?? []), ...(occurrence?.midiAutomation ?? [])].map((point) => [`${point.trackId}:${point.kind}:${point.measure}:${point.beat}`, point] as const));
      const mixPoints = new Map([...(source?.mixAutomation ?? []), ...(occurrence?.mixAutomation ?? [])].map((point) => [`${point.trackId}:${point.measure}:${point.beat}`, point] as const));
      const sectionMix = { ...(source?.mixByTrack?.[track.id] ?? {}), ...(occurrence?.mixByTrack?.[track.id] ?? {}) };
      if (bar.measureIndex === 0) {
        if (sectionMix.volume !== undefined) events.push({ tick: starts.get(bar.index) ?? 0, bytes: [176 | channel, 7, Math.round(sectionMix.volume * 127)], priority: 0 });
        if (sectionMix.pan !== undefined) events.push({ tick: starts.get(bar.index) ?? 0, bytes: [176 | channel, 10, Math.round((sectionMix.pan + 1) * 63.5)], priority: 0 });
        if (sectionMix.reverb !== undefined) events.push({ tick: starts.get(bar.index) ?? 0, bytes: [176 | channel, 91, Math.round(sectionMix.reverb * 127)], priority: 0 });
      }
      for (const point of mixPoints.values()) {
        if (point.trackId !== track.id || point.measure !== bar.measureIndex + 1) continue;
        const at = (starts.get(bar.index) ?? 0) + Math.round(point.beat * ppq);
        if (point.volume !== undefined) events.push({ tick: at, bytes: [176 | channel, 7, Math.round(point.volume * 127)], priority: 0 });
        if (point.pan !== undefined) events.push({ tick: at, bytes: [176 | channel, 10, Math.round((point.pan + 1) * 63.5)], priority: 0 });
        if (point.reverb !== undefined) events.push({ tick: at, bytes: [176 | channel, 91, Math.round(point.reverb * 127)], priority: 0 });
      }
      for (const point of points.values()) {
        if (point.trackId !== track.id || point.measure !== bar.measureIndex + 1) continue;
        const at = (starts.get(bar.index) ?? 0) + Math.round(point.beat * ppq);
        if (point.kind === "program") {
          if (track.instrument !== "percussion") events.push({ tick: at, bytes: [192 | channel, point.value], priority: 0 });
        } else {
          const controller = controllerNumber[point.kind];
          if (controller !== undefined) events.push({ tick: at, bytes: [176 | channel, controller, point.value], priority: 0 });
        }
      }
    });
    const secondsToTicks = (seconds: number) => { const bar = timeline.bars.find((item) => seconds >= item.startsAt && seconds < item.startsAt + item.duration) ?? timeline.bars.at(-1)!; return Math.round((starts.get(bar.index) ?? 0) + barSecondsBeat(bar, Math.max(0,seconds - bar.startsAt)) * ppq); };
    const dynamicVelocity: Record<string, number> = { pp: 30, p: 45, mp: 62, mf: 82, f: 104, ff: 120 };
    timeline.events.filter((cue) => cue.track.id === track.id).forEach((cue) => {
      const startTick = secondsToTicks(cue.at);
      const articulationScale = cue.event.articulation === "staccato" || cue.event.technique === "palm-mute" ? 0.55 : cue.event.articulation === "tenuto" ? 1 : cue.event.articulation === "marcato" ? 0.68 : 0.82;
      const endTick = secondsToTicks(cue.at + cue.duration * articulationScale);
      const velocity = Math.max(1, Math.min(127, Math.round((cue.event.velocity ?? 0.75) / 0.75 * (dynamicVelocity[cue.event.dynamic ?? ""] ?? 90) * (cue.event.accent || cue.event.articulation === "marcato" ? 1.15 : 1))));
      cue.pitches.forEach((pitch) => events.push({ tick: startTick, bytes: [144 | channel, pitch, velocity], priority: 1 }, { tick: endTick, bytes: [128 | channel, pitch, 0], priority: 0 }));
      if (track.instrument === "percussion" || cue.event.kind !== "note" || cue.pitches.length !== 1) return;
      const currentPitch = cue.pitches[0];
      const targetPitch = cue.event.technique === "slide" && cue.event.string ? track.tuning[track.tuning.length - cue.event.string] + track.capo + (cue.event.slideToFret ?? cue.event.fret ?? 0) : currentPitch + (cue.event.bendSemitones ?? 2);
      const semitones = cue.event.technique === "slide" ? targetPitch - currentPitch : cue.event.bendSemitones ?? 2;
      const wheel = (amount: number) => Math.max(0, Math.min(16383, Math.round(8192 + amount / 12 * 8192)));
      if (cue.event.technique === "bend" || cue.event.technique === "slide") {
        const bendAt = cue.event.technique === "bend" ? secondsToTicks(cue.at + Math.min(0.12, cue.duration * 0.18)) : startTick;
        events.push({ tick: startTick, bytes: [224 | channel, 0, 64], priority: 0 }, { tick: bendAt, bytes: [224 | channel, wheel(semitones) & 127, wheel(semitones) >> 7], priority: 1 }, { tick: endTick, bytes: [224 | channel, 0, 64], priority: 0 });
      } else if (cue.event.technique === "vibrato") {
        events.push({ tick: startTick, bytes: [224 | channel, 0, 64], priority: 0 });
        const cycles = Math.max(1, Math.min(12, Math.floor(cue.duration * 4)));
        for (let step = 0; step <= cycles * 2; step += 1) events.push({ tick: secondsToTicks(cue.at + cue.duration * step / (cycles * 2)), bytes: [224 | channel, wheel(step % 2 ? -0.25 : 0.25) & 127, wheel(step % 2 ? -0.25 : 0.25) >> 7], priority: 1 });
        events.push({ tick: endTick, bytes: [224 | channel, 0, 64], priority: 0 });
      }
    });
    return midiTrack(events);
  });
  return new Blob([new Uint8Array([...ascii("MThd"), 0, 0, 0, 6, 0, 1, ...be(tracks.length + 1, 2), ...be(ppq, 2), ...midiTrack(conductor), ...tracks.flat()])], { type: "audio/midi" });
}

function pitchEvent(track: SongCompositionTrack, pitches: number[], startBeat: number, durationBeats: number): SongCompositionEvent {
  const pitch = pitches[0];
  const candidates = ["guitar", "ukulele", "bass"].includes(track.instrument) ? track.tuning.flatMap((open, index) => { const fret = pitch - open - track.capo; return fret >= 0 && fret <= 24 ? [{ string: track.tuning.length - index, fret }] : []; }).sort((a, b) => a.fret - b.fret) : [];
  return { id: uid(), kind: "note", startBeat, durationBeats, midiPitches: pitches, ...candidates[0] };
}

export function importMidi(buffer: ArrayBuffer): { title: string; artist: string; composition: SongComposition; warnings: string[] } {
  const data = new Uint8Array(buffer); const view = new DataView(buffer); let position = 0;
  const read = () => { if (position >= data.length) throw new Error("The MIDI file is truncated."); return data[position++]; };
  const number = (length: number) => { let value = 0; for (let i = 0; i < length; i++) value = value * 256 + read(); return value; };
  const text = (length: number) => new TextDecoder().decode(data.slice(position, position += length));
  const variableRead = () => { let value = 0; for (let i = 0; i < 4; i++) { const byte = read(); value = value * 128 + (byte & 127); if (!(byte & 128)) return value; } throw new Error("Invalid MIDI variable length."); };
  if (text(4) !== "MThd") throw new Error("Choose a standard MIDI file.");
  const headerLength = number(4); const format = number(2); const trackCount = number(2); const division = number(2); position += headerLength - 6;
  if (headerLength < 6 || format > 1 || division & 32768 || !division) throw new Error("Use a format 0 or 1 MIDI file with musical beat timing.");
  type Note = { pitch: number; start: number; duration: number; bendSemitones?: number };
  type Automation = { at: number; kind: "program" | "volume" | "pan" | "expression" | "modulation" | "sustain" | "reverb"; value: number };
  const parts: { name: string; channel: number; program: number; notes: Note[]; automation: Automation[] }[] = [];
  const tempos: { at: number; bpm: number }[] = []; const meters: { at: number; value: string }[] = []; const keys: { at: number; value: string }[] = [];
  const warnings: string[] = []; let title = "Imported MIDI";
  for (let t = 0; t < trackCount; t++) {
    if (text(4) !== "MTrk") throw new Error("Invalid MIDI track.");
    const size = number(4); const end = position + size; if (end > data.length) throw new Error("The MIDI track is truncated.");
    let time = 0; let running = 0; let name = `Track ${t + 1}`;
    const programs = new Map<number, number>(); const byChannel = new Map<number, Note[]>(); const automationByChannel = new Map<number, Automation[]>(); const bendsByChannel = new Map<number, Array<{ at: number; semitones: number }>>(); const active = new Map<string, number[]>();
    while (position < end) {
      time += variableRead(); let status = read();
      if (status < 128) { if (!running) throw new Error("Invalid MIDI running status."); position--; status = running; } else if (status < 240) running = status;
      if (status === 255) {
        const type = read(); const length = variableRead(); const payload = position; if (position + length > end) throw new Error("Invalid MIDI metadata.");
        if (type === 3) { name = new TextDecoder().decode(data.slice(position, position + length)); if (t === 0) title = name; }
        if (type === 81 && length === 3) tempos.push({ at: time / division, bpm: 60000000 / (view.getUint8(payload) * 65536 + view.getUint8(payload + 1) * 256 + view.getUint8(payload + 2)) });
        if (type === 88 && length >= 2) meters.push({ at: time / division, value: `${data[payload]}/${2 ** data[payload + 1]}` });
        if (type === 89 && length >= 2) { const signedFifths = data[payload] > 127 ? data[payload] - 256 : data[payload]; keys.push({ at: time / division, value: keyFromFifths(signedFifths, data[payload + 1] === 1) }); }
        position += length; running = 0; continue;
      }
      if (status === 240 || status === 247) { const length = variableRead(); position += length; running = 0; continue; }
      if (status >= 240) throw new Error("Unsupported MIDI system event.");
      const channel = status & 15; const command = status >> 4; const a = read(); const b = command === 12 || command === 13 ? 0 : read();
      if (command === 12) {
        if (!programs.has(channel)) programs.set(channel, a);
        const points = automationByChannel.get(channel) ?? [];
        points.push({ at: time / division, kind: "program", value: a });
        automationByChannel.set(channel, points);
      }
      if (command === 11) {
        const kind = ({ 1: "modulation", 7: "volume", 10: "pan", 11: "expression", 64: "sustain", 91: "reverb" } as Record<number, Automation["kind"]>)[a];
        if (kind) {
          const points = automationByChannel.get(channel) ?? [];
          points.push({ at: time / division, kind, value: b });
          automationByChannel.set(channel, points);
        }
      }
      if (command === 14) { const bends = bendsByChannel.get(channel) ?? []; bends.push({ at: time / division, semitones: (a + (b << 7) - 8192) / 8192 * 12 }); bendsByChannel.set(channel, bends); }
      const key = `${channel}:${a}`;
      if (command === 9 && b > 0) { const queue = active.get(key) ?? []; queue.push(time); active.set(key, queue); }
      if (command === 8 || command === 9 && b === 0) {
        const start = active.get(key)?.shift(); if (start !== undefined) { const bends = (bendsByChannel.get(channel) ?? []).filter((point) => point.at > start / division && point.at < time / division); const bend = bends.sort((left, right) => Math.abs(right.semitones) - Math.abs(left.semitones))[0]?.semitones; const notes = byChannel.get(channel) ?? []; notes.push({ pitch: a, start: start / division, duration: Math.max(1 / 96, (time - start) / division), bendSemitones: bend && Math.abs(bend) >= 0.2 ? bend : undefined }); byChannel.set(channel, notes); }
      }
    }
    if ([...active.values()].some((queue) => queue.length)) warnings.push(`${name}: unterminated notes were skipped.`);
    byChannel.forEach((notes, channel) => parts.push({ name, channel, program: programs.get(channel) ?? 24, notes, automation: automationByChannel.get(channel) ?? [] }));
  }
  if (!parts.length) throw new Error("No playable notes found.");
  if (parts.length > 15) throw new Error("Import up to 15 MIDI parts, including percussion.");
  if (meters.some((change) => !supportedMeter(change.value))) throw new Error("This MIDI meter is unsupported. Use 1–16 beats with a half, quarter, eighth, or sixteenth-note denominator.");
  if (tempos.some((change) => change.bpm < 40 || change.bpm > 240)) warnings.push("Tempos outside 40–240 BPM were adjusted to the supported composition range.");
  const initialKey = keys.sort((a, b) => a.at - b.at)[0]?.value ?? "C";
  const composition = createSongComposition(initialKey, importedTempo(tempos[0]?.bpm ?? 120), meters[0]?.value ?? "4/4");
  composition.tracks = parts.map((part) => { const instrument: SongInstrument = part.channel === 9 ? "percussion" : part.program >= 32 && part.program <= 39 ? "bass" : part.program <= 7 ? "piano" : part.program === 40 || part.program === 41 ? "violin" : part.program === 42 || part.program === 43 ? "cello" : part.program === 73 ? "flute" : part.program === 71 ? "clarinet" : part.program === 56 ? "trumpet" : part.program === 65 ? "alto-sax" : part.program >= 52 && part.program <= 55 ? "vocals" : "guitar"; return { ...composition.tracks[0], id: uid(), name: part.name, instrument, tuning: [...SONG_BUILDER_TUNINGS[instrument][0].midi], tuningLabel: SONG_BUILDER_TUNINGS[instrument][0].label, soundfontProgram: part.channel === 9 ? undefined : part.program, midiChannel: part.channel }; });
  composition.sections = [];
  tempos.sort((a, b) => a.at - b.at); meters.sort((a, b) => a.at - b.at); keys.sort((a, b) => a.at - b.at);
  const maxBeat = parts.reduce((end, part) => Math.max(part.notes.reduce((last, note) => Math.max(last, note.start + note.duration), end), ...part.automation.map((point) => point.at)), 0);
  let at = 0; let bars = 0; let previousSettings = "";
  while (at < maxBeat && bars++ < 512) {
    const bpm = importedTempo(tempos.filter((change) => change.at <= at + 0.001).at(-1)?.bpm ?? composition.bpm);
    const meter = meters.filter((change) => change.at <= at + 0.001).at(-1)?.value ?? composition.timeSignature;
    const key = keys.filter((change) => change.at <= at + 0.001).at(-1)?.value ?? initialKey;
    const beats = measureQuarterBeats(meter); const settings = `${bpm}:${meter}:${key}`;
    if (settings !== previousSettings) { composition.sections.push({ id: uid(), title: `Imported part ${composition.sections.length + 1}`, kind: "other", repeats: 1, bpm, key: key === initialKey ? undefined : key, timeSignature: meter, measuresByTrack: Object.fromEntries(composition.tracks.map((track) => [track.id, []])) }); previousSettings = settings; }
    if (composition.sections.length > 64) throw new Error("Import up to 64 tempo/meter sections at a time.");
    const section = composition.sections.at(-1)!;
    composition.tracks.forEach((track, i) => {
      const notes = parts[i].notes.filter((note) => note.start < at + beats - 0.0001 && note.start + note.duration > at + 0.0001);
      if (notes.length > 128) throw new Error("This MIDI measure has more than 128 note events. Simplify the part before importing.");
      const measureNumber = section.measuresByTrack[track.id].length + 1;
      const midiPoints = parts[i].automation.filter((point) => point.at >= at - 0.0001 && point.at < at + beats - 0.0001).map((point) => ({ id: uid(), trackId: track.id, measure: measureNumber, beat: Math.max(0, point.at - at), kind: point.kind, value: point.value }));
      if (midiPoints.length) section.midiAutomation = [...(section.midiAutomation ?? []), ...midiPoints];
      section.measuresByTrack[track.id].push({ id: uid(), tempoChanges: tempos.filter(change=>change.at>at+.001&&change.at<at+beats-.001).map(change=>({beat:change.at-at,bpm:importedTempo(change.bpm)})), events: notes.map((note) => ({ ...pitchEvent(track, [note.pitch], Math.max(0, note.start - at), Math.min(at + beats, note.start + note.duration) - Math.max(at, note.start)), tie: note.start + note.duration > at + beats + 0.001, ...(note.bendSemitones ? { bendSemitones: note.bendSemitones, technique: "bend" as const } : {}) })) });
    });
    if (meters.some((change) => change.at > at + 0.001 && change.at < at + beats - 0.001)) warnings.push("A meter change inside a measure was applied at the next measure boundary.");
    at += beats;
  }
  if (at < maxBeat) warnings.push("Only the first 512 measures were imported.");
  return { title, artist: "Imported MIDI", composition, warnings: [...new Set(warnings)] };
}

export function exportMusicXml(song: LibrarySong) {
  validateExchange(song);
  if (!song.composition) throw new Error("Create a composition first.");
  const composition = song.composition; const bars = buildSongTimeline(song).bars;
  const parts = composition.tracks.map((track, index) => {
    const measures = bars.map((bar, barIndex) => {
      const { numerator, denominator } = meterParts(bar.meter);
      const fretted = ["guitar", "ukulele", "bass"].includes(track.instrument);
      const keyChange = barIndex === 0 || bars[barIndex - 1]?.key !== bar.key;
      const writtenKey = transposeKeyForWrittenPart(bar.key, track.instrument);
      const bassClef = track.instrument === "bass" || track.instrument === "cello";
      const octaveTransposing = track.instrument === "guitar" || track.instrument === "bass";
      const transposeTag = octaveTransposing ? "<transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>-1</octave-change></transpose>" : writtenPitchSemitones(track.instrument) ? `<transpose><chromatic>${-writtenPitchSemitones(track.instrument)}</chromatic></transpose>` : "";
      const additiveBeats = bar.beatGrouping.length > 1 ? bar.beatGrouping.join("+") : String(numerator);
      let body = `<attributes><divisions>6720</divisions>${keyChange ? musicXmlKey(writtenKey) : ""}<time><beats>${additiveBeats}</beats><beat-type>${denominator}</beat-type></time><clef><sign>${bassClef ? "F" : track.instrument === "percussion" ? "percussion" : "G"}</sign><line>${bassClef ? 4 : 2}</line></clef>${barIndex === 0 && fretted ? `<staff-details>${track.tuning.map((midi, string) => `<staff-tuning line="${string + 1}">${pitchXml(midi, "tuning-")}</staff-tuning>`).join("")}<capo>${track.capo}</capo></staff-details>` : ""}${barIndex === 0 ? transposeTag : ""}</attributes><direction><direction-type><words>${escapeXml(`${bar.sectionTitle}${keyChange ? ` · ${writtenKey}` : ""}`)}</words></direction-type><sound tempo="${bar.bpm}"/></direction>`;
      for(const mark of bar.tempoChanges??[]) body += `<direction><offset sound="yes">${Math.round(mark.beat*6720)}</offset><sound tempo="${mark.bpm}"/></direction>`;
      for (const ramp of bar.tempoRamps ?? []) {
        const steps = Math.max(1, Math.ceil((ramp.endBeat - ramp.startBeat) * 4));
        for (let step = 0; step <= steps; step += 1) {
          const progress = step / steps; const beat = ramp.startBeat + (ramp.endBeat - ramp.startBeat) * progress;
          const bpm = ramp.startBpm + (ramp.endBpm - ramp.startBpm) * progress;
          body += `<direction><offset sound="yes">${Math.round(beat * 6720)}</offset><sound tempo="${bpm.toFixed(2)}"/></direction>`;
        }
      }
      const events = [...bar.events.filter((cue) => cue.track.id === track.id)].sort((a, b) => a.event.startBeat - b.event.startBeat);
      let cursor = 0;
      const rest = (beats: number) => `<note><rest/><duration>${Math.round(beats * 6720)}</duration></note>`;
      for (const cue of events) {
        const event = cue.event;
        if (event.startBeat > cursor) body += rest(event.startBeat - cursor);
        if (event.startBeat < cursor) body += `<backup><duration>${Math.round((cursor - event.startBeat) * 6720)}</duration></backup>`;
        if (event.chord) {
          const root = event.chord.match(/^([A-G])([#b]?)/);
          if (root) body += `<harmony><root><root-step>${root[1]}</root-step>${root[2] ? `<root-alter>${root[2] === "#" ? 1 : -1}</root-alter>` : ""}</root><kind text="${escapeXml(event.chord)}">other</kind></harmony>`;
        }
        if(event.dynamic) body += `<direction><direction-type><dynamics><${event.dynamic}/></dynamics></direction-type></direction>`;
        if (event.technique) body += `<direction><direction-type><words>${event.technique}</words></direction-type></direction>`;
        const pitches = eventMidiPitches(track, event);
        if (!pitches.length) body += rest(event.durationBeats);
        pitches.forEach((midi, i) => {
          const written = midi + writtenPitchOffset(track.instrument);
          const pitch = musicXmlNotePitch(written, writtenKey);
          const previousBar = bars[barIndex - 1];
          const tiedFrom = [...(previousBar?.events ?? []), ...events].some((other) => other !== cue && other.track.id === track.id && other.event.tie && Math.abs(other.at + other.duration - cue.at) < 0.01 && other.pitches.includes(midi));
          const voicingIndex = event.voicing?.findIndex((fret, string) => fret !== null && track.tuning[string] + track.capo + fret === midi) ?? -1;
          const stringNumber = voicingIndex >= 0 ? track.tuning.length - voicingIndex : event.string;
          const fretNumber = voicingIndex >= 0 ? event.voicing![voicingIndex] : event.fret;
          const technical = `${stringNumber ? `<string>${stringNumber}</string><fret>${fretNumber ?? 0}</fret>` : ""}${event.technique === "hammer-on" ? '<hammer-on type="start">H</hammer-on>' : event.technique === "pull-off" ? '<pull-off type="start">P</pull-off>' : event.technique === "bend" ? `<bend><bend-alter>${event.bendSemitones??2}</bend-alter></bend>` : ""}`;
          const instrumentRef = track.instrument === "percussion" ? `<instrument id="I${index + 1}"/>` : "";
          body += `<note>${event.grace?"<grace/>":""}${i ? "<chord/>" : ""}<pitch>${pitch}</pitch>${instrumentRef}${event.grace?"":`<duration>${Math.round(event.durationBeats * 6720)}</duration>`}${tiedFrom ? '<tie type="stop"/>' : ""}${event.tie ? '<tie type="start"/>' : ""}${event.tuplet ? `<time-modification><actual-notes>${event.tuplet}</actual-notes><normal-notes>${event.tuplet === 3 ? 2 : 4}</normal-notes></time-modification>` : ""}<notations>${event.articulation?`<articulations><${event.articulation}/></articulations>`:""}${tiedFrom ? '<tied type="stop"/>' : ""}${event.tie ? '<tied type="start"/>' : ""}${technical ? `<technical>${technical}</technical>` : ""}</notations>${event.lyric || event.chord ? `<lyric><text>${escapeXml(event.lyric || event.chord || "")}</text></lyric>` : ""}</note>`;
        });
        cursor = event.startBeat + (event.grace?0:event.durationBeats);
      }
      if (cursor < bar.measureBeats) body += rest(bar.measureBeats - cursor);
      return `<measure number="${barIndex + 1}"${bar.measureBeats<measureQuarterBeats(bar.meter)?' implicit="yes"':""}>${body}</measure>`;
    }).join("");
    return `<part id="P${index + 1}">${measures}</part>`;
  }).join("");
  return new Blob([`<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${escapeXml(song.title)}</work-title></work><identification><creator type="composer">${escapeXml(song.artist)}</creator></identification><part-list>${composition.tracks.map((track, i) => `<score-part id="P${i + 1}"><part-name>${escapeXml(track.name)}</part-name><score-instrument id="I${i + 1}"><instrument-name>${track.instrument}</instrument-name></score-instrument>${track.instrument === "percussion" ? `<midi-instrument id="I${i + 1}"><midi-channel>10</midi-channel><midi-program>1</midi-program></midi-instrument>` : ""}</score-part>`).join("")}</part-list>${parts}</score-partwise>`], { type: "application/vnd.recordare.musicxml+xml" });
}

function expandedMeasures(part:Element){
 const written=[...part.querySelectorAll(":scope > measure")]; const result:Element[]=[];let index=0;let start=0;let pass=1;let ending:number[]=[];let steps=0;let activeRepeat=false;
 while(index<written.length&&steps++<4096){const measure=written[index];if(measure.querySelector('repeat[direction="forward"]')){if(activeRepeat&&index!==start)throw new Error("Nested repeat structures need to be expanded in the source score before importing.");if(!activeRepeat){start=index;pass=1;activeRepeat=true;}}
 const opening=measure.querySelector('ending[type="start"]');if(opening)ending=(opening.getAttribute("number")??"").split(/[, ]+/).map(Number);
 if(!ending.length||ending.includes(pass))result.push(measure);
 if(result.length>512)throw new Error("Expanded repeats exceed 512 measures.");
 const backward=measure.querySelector('repeat[direction="backward"]');const inEnding=ending.length>0;if(backward&&Number(backward.getAttribute("times"))>32)throw new Error("A repeat may run up to 32 times.");if(backward&&pass<Math.min(32,Number(backward.getAttribute("times"))||2)){pass++;activeRepeat=true;index=start;ending=[];continue;}
 if(measure.querySelector('ending[type="stop"],ending[type="discontinue"]'))ending=[];
 if(backward){activeRepeat=false;if(!inEnding){pass=1;start=index+1;}}index++;
 }
 if(steps>=4096)throw new Error("The repeat structure is too complex.");return result;
}

export function importMusicXml(text: string) {
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.querySelector("parsererror") || document.documentElement.tagName !== "score-partwise") throw new Error("Choose an uncompressed score-partwise MusicXML file (.musicxml or .xml).");
  const parts = [...document.querySelectorAll("score-partwise > part")];
  if (!parts.length || parts.length > 15) throw new Error("Import between 1 and 15 MusicXML parts.");
  const composition = createSongComposition(); const warnings = new Set<string>();
  const tracks = parts.map((part) => {
    const definition = [...document.querySelectorAll("score-part")].find((entry) => entry.getAttribute("id") === part.getAttribute("id"));
    const bass = part.querySelector("clef > sign")?.textContent === "F";
    const instrumentName = `${definition?.querySelector("instrument-name")?.textContent ?? ""} ${definition?.querySelector("part-name")?.textContent ?? ""}`;
    const ukulele = /ukulele/i.test(instrumentName);
    const piano = /piano|keyboard/i.test(instrumentName);
    const vocals = /vocal|voice/i.test(instrumentName);
    const percussion = part.querySelector("clef > sign")?.textContent?.toLowerCase() === "percussion" || /drum|percussion/i.test(instrumentName);
    const violin = /violin|fiddle/i.test(instrumentName);
    const cello = /cello/i.test(instrumentName);
    const flute = /flute|piccolo/i.test(instrumentName);
    const clarinet = /clarinet/i.test(instrumentName);
    const trumpet = /trumpet|cornet/i.test(instrumentName);
    const altoSax = /alto\s*sax|alto saxophone/i.test(instrumentName);
    const tuning = [...part.querySelectorAll("measure:first-child staff-tuning")].sort((a, b) => Number(a.getAttribute("line")) - Number(b.getAttribute("line"))).map((entry) => {
      const step = entry.querySelector("tuning-step")?.textContent ?? "C";
      return (Number(entry.querySelector("tuning-octave")?.textContent) + 1) * 12 + ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[step] ?? 0) + Number(entry.querySelector("tuning-alter")?.textContent ?? 0);
    });
    const instrument: SongInstrument = percussion ? "percussion" : cello ? "cello" : bass ? "bass" : violin ? "violin" : flute ? "flute" : clarinet ? "clarinet" : trumpet ? "trumpet" : altoSax ? "alto-sax" : ukulele ? "ukulele" : piano ? "piano" : vocals ? "vocals" : "guitar";
    const fallback = SONG_BUILDER_TUNINGS[instrument][0].midi;
    const fretted = ["guitar", "ukulele", "bass"].includes(instrument);
    return { ...composition.tracks[0], id: uid(), name: definition?.querySelector("part-name")?.textContent || "Imported track", instrument, tuning: fretted && tuning.length >= 4 && tuning.length <= 7 ? tuning : [...fallback], tuningLabel: fretted && tuning.length ? "Imported tuning" : SONG_BUILDER_TUNINGS[instrument][0].label, capo: Number(part.querySelector("staff-details > capo")?.textContent) || 0 };
  });
  composition.tracks = tracks; composition.sections = [];
  const partMeasures = parts.map(expandedMeasures);
  const measureTotal = Math.max(...partMeasures.map((measures) => measures.length));
  if (!measureTotal) throw new Error("This MusicXML file contains no measures.");
  if (measureTotal > 512) throw new Error("Import up to 512 measures at a time.");
  const originalTiming=new WeakMap<Element,{bpm:number;meter:string}>();
  const trackDynamics:Array<SongCompositionEvent["dynamic"]>=tracks.map(()=>undefined);
  const divisions = tracks.map(() => 1); const transposition = tracks.map(() => 0); let meter = "4/4"; let bpm = 90; let key = composition.key; let settings = "";
  for (let measureIndex = 0; measureIndex < measureTotal; measureIndex++) {
    const first = partMeasures[0][measureIndex];
    const keyAttributes = first?.querySelector("attributes > key");
    const fifthsValue = keyAttributes?.querySelector("fifths")?.textContent;
    if (fifthsValue !== undefined && fifthsValue !== null && Number.isFinite(Number(fifthsValue))) key = transposeKeyFromWrittenPart(keyFromFifths(Math.max(-7, Math.min(7, Number(fifthsValue))), keyAttributes?.querySelector("mode")?.textContent === "minor"), tracks[0]?.instrument ?? "guitar");
    const beats = first?.querySelector("time > beats")?.textContent; const beatType = first?.querySelector("time > beat-type")?.textContent;
    if (beats && beatType) { const numerator = beats.split("+").map(Number).reduce((sum, value) => sum + value, 0); meter = `${numerator}/${beatType}`; if (!supportedMeter(meter)) throw new Error("This MusicXML meter is unsupported. Use 1–16 beats and a half, quarter, eighth, or sixteenth-note denominator."); }
    const firstChildren=first?[...first.children]:[];const firstNoteIndex=firstChildren.findIndex(child=>child.tagName==="note");
    const header=firstChildren.slice(0,firstNoteIndex<0?firstChildren.length:firstNoteIndex).find(child=>child.tagName==="direction"&&child.querySelector("sound[tempo]")&&Number(child.querySelector("offset")?.textContent??0)===0);
    const original=first?originalTiming.get(first):undefined;
    bpm = original?.bpm ?? (Number(header?.querySelector("sound")?.getAttribute("tempo")) || bpm);
    meter = original?.meter ?? meter;
    if (bpm < 40 || bpm > 240) warnings.add("Tempos outside 40–240 BPM were adjusted to the supported composition range.");
    bpm = importedTempo(bpm);
    if(first&&!original)originalTiming.set(first,{bpm,meter});
    if (`${meter}:${bpm}:${key}` !== settings) { composition.sections.push({ id: uid(), title: `Imported part ${composition.sections.length + 1}`, kind: "other", repeats: 1, timeSignature: meter, bpm, key, measuresByTrack: Object.fromEntries(tracks.map((track) => [track.id, []])) }); settings = `${meter}:${bpm}:${key}`; }
    if (composition.sections.length > 64) throw new Error("Import up to 64 tempo/meter sections at a time.");
    const section = composition.sections.at(-1)!;
    tracks.forEach((track, trackIndex) => {
      const measure = partMeasures[trackIndex][measureIndex]; const tempoChanges:Array<{beat:number;bpm:number}>=[]; let maxCursor=0; const events: SongCompositionEvent[] = []; let cursor = 0; let lastStart = 0; const harmonies = new Map<number, string>(); let technique: SongCompositionEvent["technique"];
      if (measure) {
        divisions[trackIndex] = Number(measure.querySelector("attributes > divisions")?.textContent) || divisions[trackIndex];
        // MusicXML transpose describes sounding pitch; clef octave markings describe notation.
        // https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/
        const transpose = measure.querySelector("attributes > transpose");
        if (transpose) transposition[trackIndex] = Number(transpose.querySelector("chromatic")?.textContent ?? 0) + 12 * Number(transpose.querySelector("octave-change")?.textContent ?? 0);
        for (const child of [...measure.children]) {
          const grace = Boolean(child.querySelector("grace"));
          const duration = grace ? 1/8 : Number(child.querySelector(":scope > duration")?.textContent) / divisions[trackIndex];
          if (child.tagName === "backup") { cursor -= duration; continue; }
          if (child.tagName === "forward") { cursor += duration; continue; }
          if (child.tagName === "harmony") {
            const root = child.querySelector("root-step")?.textContent ?? "C";
            const alteration = Number(child.querySelector("root-alter")?.textContent ?? 0);
            const kind = child.querySelector("kind"); const label = kind?.getAttribute("text") ?? "";
            const suffix = ({ major: "", minor: "m", dominant: "7", "major-seventh": "maj7", "minor-seventh": "m7", diminished: "dim", augmented: "aug" } as Record<string, string>)[kind?.textContent ?? ""] ?? label;
            harmonies.set(cursor, /^[A-G](?:#|b)?/.test(label) ? label : `${root}${alteration === 1 ? "#" : alteration === -1 ? "b" : ""}${suffix}`); continue;
          }
          if (child.tagName === "direction") { const dynamic=child.querySelector("dynamics")?.firstElementChild?.tagName;if(dynamic&&["pp","p","mp","mf","f","ff"].includes(dynamic))trackDynamics[trackIndex]=dynamic as SongCompositionEvent["dynamic"]; const tempo=Number(child.querySelector("sound")?.getAttribute("tempo")); if(tempo){const beat=cursor+Number(child.querySelector("offset")?.textContent??0)/divisions[trackIndex];tempoChanges.push({beat,bpm:importedTempo(tempo)});} const words = child.querySelector("words")?.textContent; technique = (["hammer-on", "pull-off", "slide", "bend", "vibrato", "palm-mute", "strum-up", "strum-down"] as const).find((item) => item === words); continue; }
          if (child.tagName !== "note") continue;
          
          const chord = Boolean(child.querySelector(":scope > chord")); const startBeat = chord ? lastStart : cursor;
          let event: SongCompositionEvent;
          if (child.querySelector("rest")) event = { id: uid(), kind: "rest", startBeat, durationBeats: duration };
          else {
            const step = child.querySelector("pitch > step")?.textContent ?? "C";
            const midi = (Number(child.querySelector("pitch > octave")?.textContent) + 1) * 12 + ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[step] ?? 0) + Number(child.querySelector("pitch > alter")?.textContent ?? 0) + transposition[trackIndex];
            event = pitchEvent(track, [midi], startBeat, duration);
            const string = Number(child.querySelector("technical > string")?.textContent); const fret = child.querySelector("technical > fret");
            if (string && fret) { event.string = string; event.fret = Number(fret.textContent); }
            const symbol = harmonies.get(startBeat);
            if (symbol) { event.kind = "chord"; event.chord = symbol; event.voicing = track.tuning.map((_, i) => event.string === track.tuning.length - i ? event.fret ?? null : null); }
            event.technique = technique; technique=undefined;
            event.tie = Boolean(child.querySelector('tie[type="start"]'));
            event.tuplet = Number(child.querySelector("actual-notes")?.textContent) || undefined;
            if (child.querySelector("hammer-on")) event.technique = "hammer-on";
            else if (child.querySelector("pull-off")) event.technique = "pull-off";
            else if (child.querySelector("bend")) event.technique = "bend";
            else if (child.querySelector("slide")) event.technique = "slide";
          }
          event.grace=grace;
          event.dynamic=trackDynamics[trackIndex];
          const importedLyric = child.querySelector("lyric text")?.textContent?.trim();
          if (importedLyric && importedLyric !== event.chord) event.lyric = importedLyric.slice(0, 120);
          const articulation=child.querySelector("articulations")?.firstElementChild?.tagName;if(articulation&&["staccato","tenuto","marcato"].includes(articulation))event.articulation=articulation as SongCompositionEvent["articulation"];
          if (duration > 0) {
            const group = event.kind === "chord" ? events.find((item) => item.kind === "chord" && item.startBeat === event.startBeat && item.durationBeats === event.durationBeats && item.chord === event.chord) : undefined;
            if (group) { group.midiPitches = [...(group.midiPitches ?? []), ...(event.midiPitches ?? [])]; group.voicing = group.voicing?.map((fret, i) => event.voicing?.[i] ?? fret); }
            else events.push(event);
          }
          if (!chord) { lastStart = cursor; if(!grace)cursor += duration; } maxCursor=Math.max(maxCursor,cursor);
        }

      }
      if (events.length > 128) throw new Error("This MusicXML measure has more than 128 events. Simplify the part before importing.");
      const groupingText = measure?.querySelector("time > beats")?.textContent;
      const grouping = groupingText?.split("+").map(Number);
      const beatGrouping = grouping && grouping.length > 1 && grouping.every((value) => Number.isInteger(value) && value > 0) && grouping.reduce((sum, value) => sum + value, 0) === Number(meter.split("/")[0]) ? grouping : undefined;
      section.measuresByTrack[track.id].push({ id: uid(), events, beats: measure?.getAttribute("implicit")==="yes"&&maxCursor>0?maxCursor:undefined, beatGrouping, tempoChanges:tempoChanges.filter(mark=>mark.beat>=0&&mark.beat<(maxCursor||measureQuarterBeats(meter))) });
    });
    bpm=section.measuresByTrack[tracks[0].id].at(-1)?.tempoChanges?.at(-1)?.bpm??bpm;
  }
  composition.key = composition.sections[0]?.key ?? key; composition.bpm = composition.sections[0]?.bpm ?? 90; composition.timeSignature = composition.sections[0]?.timeSignature ?? "4/4";
  return { title: document.querySelector("work-title, movement-title")?.textContent || "Imported score", artist: document.querySelector("creator")?.textContent || "Imported MusicXML", composition, warnings: [...warnings] };
}
