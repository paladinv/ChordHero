import type { SongComposition, SongCompositionEvent, SongCompositionMeasure, SongCompositionSection, SongCompositionTrack, SongInstrument } from "./songLibrary";
import { createSongComposition, measureQuarterBeats, SONG_BUILDER_TUNINGS } from "./songBuilder";

const uid = () => crypto.randomUUID();
const supportedMeter = (value: string) => /^(?:[1-9]|1[0-6])\/(?:2|4|8|16)$/.test(value);
const clampTempo = (value: number) => Math.max(40, Math.min(240, Math.round(value)));

function sectionKind(label: string): SongCompositionSection["kind"] {
  const value = label.toLowerCase().replace(/[_-]+/g, " ");
  if (/intro|opening/.test(value)) return "intro";
  if (/pre\s?chorus|prechorus/.test(value)) return "pre-chorus";
  if (/chorus|refrain/.test(value)) return "chorus";
  if (/bridge|middle eight/.test(value)) return "bridge";
  if (/solo|instrumental/.test(value)) return "solo";
  if (/coda/.test(value)) return "coda";
  if (/outro|ending|end/.test(value)) return "ending";
  if (/verse|stanza/.test(value)) return "verse";
  return "other";
}

function classifyInstrument(name: string, program: number, percussion: boolean): SongInstrument {
  const label = name.toLowerCase();
  if (percussion || /drum|percussion/.test(label)) return "percussion";
  if (/ukulele|uke/.test(label)) return "ukulele";
  if (/bass/.test(label) || program >= 32 && program <= 39) return "bass";
  if (/guitar/.test(label)) return "guitar";
  if (/piano|keyboard|keys/.test(label) || program <= 7) return "piano";
  if (/vocal|voice|choir/.test(label) || program >= 52 && program <= 55) return "vocals";
  return "guitar";
}

function expandRepeats(masterBars: import("@coderline/alphatab").model.MasterBar[]) {
  const order: number[] = [];
  const warnings = new Set<string>();
  let index = 0; let repeatStart = 0; let pass = 1; let insideRepeat = false; let steps = 0;
  while (index < masterBars.length && steps++ < 8192) {
    const bar = masterBars[index];
    if (bar.isRepeatStart) {
      if (insideRepeat && index !== repeatStart) throw new Error("Nested Guitar Pro repeats are not supported yet. Expand nested repeats in the source file, then import again.");
      if (!insideRepeat) { repeatStart = index; pass = 1; insideRepeat = true; }
    }
    if (bar.isRepeatEnd && !insideRepeat) { repeatStart = 0; pass = 1; insideRepeat = true; }
    const endings = bar.alternateEndings;
    if (!endings || (endings & (1 << (pass - 1))) !== 0) {
      order.push(index);
      if (order.length > 512) throw new Error("Expanded repeats exceed 512 measures. Reduce the repeat count before importing.");
    }
    if (bar.isRepeatEnd) {
      const repeats = Math.max(2, Math.min(32, Math.round(bar.repeatCount || 2)));
      if (pass < repeats) { pass += 1; index = repeatStart; warnings.add("Guitar Pro repeats and alternate endings were expanded into the written playback order."); continue; }
      insideRepeat = false; repeatStart = index + 1;
    }
    index += 1;
  }
  if (steps >= 8192) throw new Error("The Guitar Pro repeat structure is too complex to import.");
  if (insideRepeat) warnings.add("A repeat start without a closing repeat bar was imported once.");
  return { order, warnings };
}

function eventTechnique(beat: import("@coderline/alphatab").model.Beat, notes: import("@coderline/alphatab").model.Note[]): SongCompositionEvent["technique"] {
  if (beat.isPalmMute || notes.some((note) => note.isPalmMute)) return "palm-mute";
  if (notes.some((note) => note.hasBend)) return "bend";
  if (notes.some((note) => note.vibrato !== 0) || beat.vibrato !== 0) return "vibrato";
  if (notes.some((note) => note.slideInType !== 0 || note.slideOutType !== 0)) return "slide";
  const hammerPull = notes.find((note) => note.isHammerPullOrigin && note.hammerPullDestination);
  if (hammerPull) return hammerPull.hammerPullDestination!.realValue < hammerPull.realValue ? "pull-off" : "hammer-on";
  return undefined;
}

function makeTrack(source: import("@coderline/alphatab").model.Track, base: SongCompositionTrack, index: number, warnings: Set<string>) {
  const program = Math.max(0, Math.min(127, Math.round(source.playbackInfo.program || 0)));
  const name = source.name?.trim() || `Track ${index + 1}`;
  const preferredStaff = source.staves.find((staff) => staff.isStringed) ?? source.staves[0];
  const instrument = classifyInstrument(name, program, source.isPercussion || Boolean(preferredStaff?.isPercussion));
  const fretInstrument = instrument === "guitar" || instrument === "ukulele" || instrument === "bass";
  const staffTuning = preferredStaff?.isStringed ? [...preferredStaff.tuning].reverse() : [];
  const tuningOk = staffTuning.length >= 4 && staffTuning.length <= 7 && staffTuning.every((pitch) => Number.isFinite(pitch) && pitch >= 20 && pitch <= 100);
  if (fretInstrument && staffTuning.length && !tuningOk) warnings.add(`The tuning on ${name} was outside Song Builder's 4–7 string range and was replaced with a standard tuning.`);
  const fallback = SONG_BUILDER_TUNINGS[instrument][0];
  const tuning = fretInstrument && tuningOk ? staffTuning : fallback.midi;
  const tuningLabel = fretInstrument && tuningOk ? (preferredStaff?.tuningName || "Imported tuning") : fallback.label;
  if (source.staves.length > 1) warnings.add(`Multiple staves on ${name} were combined into one Song Builder track.`);
  return {
    ...base,
    id: uid(),
    name: name.slice(0, 80),
    instrument,
    tuning: [...tuning],
    tuningLabel,
    capo: fretInstrument ? Math.max(0, Math.min(24, Math.round(preferredStaff?.capo ?? 0))) : 0,
    muted: source.playbackInfo.isMute,
    solo: source.playbackInfo.isSolo,
    volume: Math.max(0, Math.min(1, source.playbackInfo.volume / 16)),
    pan: Math.max(-1, Math.min(1, (source.playbackInfo.balance - 8) / 8)),
    soundfontProgram: program,
  } satisfies SongCompositionTrack;
}

function importBarTrack(
  source: import("@coderline/alphatab").model.Track,
  track: SongCompositionTrack,
  sourceIndex: number,
  measureBeats: number,
  fullMeasureBeats: number,
  sourceDuration: number,
): SongCompositionMeasure {
  const events: SongCompositionEvent[] = [];
  for (const staff of source.staves) {
    const bar = staff.bars[sourceIndex];
    if (!bar) continue;
    for (const voice of bar.voices) for (const beat of voice.beats) {
      const durationTicks = Number.isFinite(sourceDuration) && sourceDuration > 0 ? sourceDuration : 1;
      const startBeat = Math.max(0, Math.min(Math.max(0, measureBeats - 0.0625), beat.playbackStart / durationTicks * measureBeats));
      const grace = beat.graceType !== 0;
      const durationBeats = Math.max(grace ? 0.0625 : 0.015625, Math.min(measureBeats - startBeat, beat.playbackDuration / durationTicks * measureBeats));
      const notes = beat.notes.filter((note) => Number.isFinite(note.realValue) && note.realValue >= 0 && note.realValue <= 127);
      const articulation: SongCompositionEvent["articulation"] = notes.some((note) => note.isStaccato) ? "staccato" : undefined;
      const common = {
        startBeat,
        durationBeats,
        grace,
        tuplet: [3, 5, 7].includes(beat.tupletNumerator) ? beat.tupletNumerator : undefined,
        technique: eventTechnique(beat, notes),
        articulation,
      };
      if (!notes.length) {
        if (beat.isRest) events.push({ ...common, id: uid(), kind: "rest" });
        continue;
      }
      const lyric = beat.lyrics?.map((part) => part.trim()).filter(Boolean).join(" ").slice(0, 120) || undefined;
      const chordName = beat.chord?.name?.trim().slice(0, 32);
      const fretted = ["guitar", "ukulele", "bass"].includes(track.instrument);
      const canGroupChord = Boolean(chordName && fretted && notes.every((note) => Number.isInteger(note.string) && note.string >= 1 && note.string <= track.tuning.length && Number.isInteger(note.fret) && note.fret >= 0 && note.fret <= 24) && notes.every((note) => note.isTieOrigin === notes[0].isTieOrigin));
      if (canGroupChord) {
        const voicing: Array<number | null> = Array(track.tuning.length).fill(null);
        for (const note of notes) voicing[note.string - 1] = note.fret;
        events.push({ ...common, id: uid(), kind: "chord", chord: chordName, voicing, midiPitches: notes.map((note) => Math.round(note.realValue)), lyric, tie: notes[0].isTieOrigin });
      } else {
        notes.forEach((note, noteIndex) => {
          const stringed = fretted && Number.isInteger(note.string) && note.string >= 1 && note.string <= track.tuning.length && Number.isInteger(note.fret) && note.fret >= 0 && note.fret <= 24;
          events.push({ ...common, id: uid(), kind: "note", midiPitches: [Math.round(note.realValue)], ...(stringed ? { string: track.tuning.length - note.string + 1, fret: note.fret } : {}), lyric: noteIndex === 0 ? lyric : undefined, tie: note.isTieOrigin });
        });
      }
    }
  }
  const unique = new Map<string, SongCompositionEvent>();
  for (const event of events) {
    const key = [event.kind, event.startBeat.toFixed(5), event.durationBeats.toFixed(5), event.midiPitches?.join(","), event.string, event.fret, event.chord, event.tie, event.lyric].join(":");
    if (!unique.has(key)) unique.set(key, event);
  }
  const result = [...unique.values()].sort((left, right) => left.startBeat - right.startBeat || (left.string ?? 0) - (right.string ?? 0));
  if (result.length > 128) throw new Error("A Guitar Pro measure contains more than 128 note events. Simplify that measure before importing.");
  const measure: SongCompositionMeasure = { id: uid(), events: result };
  if (measureBeats < fullMeasureBeats - 0.001) measure.beats = measureBeats;
  return measure;
}

export async function importGuitarPro(buffer: ArrayBuffer) {
  const alphaTab = await import("@coderline/alphatab");
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(buffer));
  if (!score.masterBars.length) throw new Error("This Guitar Pro file contains no measures.");
  if (!score.tracks.length || score.tracks.length > 15) throw new Error("Import between 1 and 15 Guitar Pro tracks.");
  const expanded = expandRepeats(score.masterBars);
  const warnings = new Set(expanded.warnings);
  if (!Number.isFinite(score.tempo) || score.tempo < 40 || score.tempo > 240) warnings.add("The initial tempo was adjusted to Song Builder's supported 40–240 BPM range.");
  const initialTempo = Number.isFinite(score.tempo) && score.tempo > 0 ? score.tempo : 90;
  const firstMasterBar = score.masterBars[0];
  const keyNames: Record<number, string> = { [-7]: "B", [-6]: "F#", [-5]: "C#", [-4]: "Ab", [-3]: "Eb", [-2]: "Bb", [-1]: "F", 0: "C", 1: "G", 2: "D", 3: "A", 4: "E", 5: "B", 6: "F#", 7: "C#" };
  const keyName = keyNames[firstMasterBar.keySignature] ?? "C";
  const key = `${keyName}${firstMasterBar.keySignatureType === alphaTab.model.KeySignatureType.Minor ? "m" : ""}`;
  if (score.masterBars.some((bar) => bar.keySignature !== firstMasterBar.keySignature || bar.keySignatureType !== firstMasterBar.keySignatureType)) warnings.add("Key signature changes after the opening measure were reduced to the song's starting key.");
  const composition = createSongComposition(key, clampTempo(initialTempo), "4/4");
  const tracks = score.tracks.map((source, index) => makeTrack(source, composition.tracks[0], index, warnings));
  if (score.masterBars.some((bar) => bar.tempoAutomations.some((automation) => automation.type !== alphaTab.model.AutomationType.Tempo))) warnings.add("Guitar Pro track volume and instrument automations are not represented in Song Builder.");
  const hasSimplifiedEffects = score.tracks.some((track) => track.staves.some((staff) => staff.bars.some((bar) => bar.voices.some((voice) => voice.beats.some((beat) => beat.hasRasgueado || beat.notes.some((note) => note.isHarmonic || note.isHammerPullOrigin || note.isHammerPullDestination || note.isSlurOrigin || note.isSlurDestination || note.isLetRing))))));
  if (hasSimplifiedEffects) warnings.add("Some Guitar Pro performance details, including harmonics, slurs, and let-ring effects, were simplified during import.");
  composition.tracks = tracks;
  composition.sections = [];
  let runningTempo = clampTempo(initialTempo);
  let currentMeter = "4/4";
  let previousSourceIndex = -1;
  let previousMarker = "";
  let currentSection: SongCompositionSection | undefined;
  const tempoType = alphaTab.model.AutomationType.Tempo;
  for (const sourceIndex of expanded.order) {
      const masterBar = score.masterBars[sourceIndex];
      const rawMeter = `${masterBar.timeSignatureNumerator}/${masterBar.timeSignatureDenominator}`;
      const meter = supportedMeter(rawMeter) ? rawMeter : currentMeter;
      if (meter !== rawMeter) warnings.add(`Unsupported meter ${rawMeter} was imported as ${meter}.`);
      const marker = masterBar.section?.text?.trim() || "Verse";
      const repeated = sourceIndex <= previousSourceIndex;
      const boundary = !currentSection || repeated || Boolean(masterBar.section && marker !== previousMarker) || meter !== currentMeter;
      if (boundary) {
        if (composition.sections.length >= 64) throw new Error("Import up to 64 Guitar Pro sections at a time.");
        const title = meter !== currentMeter && composition.sections.length ? `${marker} · ${meter}` : marker;
        currentSection = { id: uid(), title: title.slice(0, 80), kind: sectionKind(title), repeats: 1, bpm: runningTempo, timeSignature: meter, measuresByTrack: Object.fromEntries(tracks.map((track) => [track.id, []])) };
        composition.sections.push(currentSection);
      }
      const targetSection = currentSection!;
      currentMeter = meter;
      const beatsInBar = measureQuarterBeats(meter);
      const sourceDuration = masterBar.calculateDuration(true);
      const fullDuration = masterBar.calculateDuration(false);
      const actualBeats = masterBar.isAnacrusis && fullDuration > 0 ? Math.max(0.25, Math.min(beatsInBar, beatsInBar * sourceDuration / fullDuration)) : beatsInBar;
      const tempoChanges: Array<{ beat: number; bpm: number }> = [];
      const tempoRamps: NonNullable<SongCompositionMeasure["tempoRamps"]> = [];
      let cursorBeat = 0;
      let cursorTempo = runningTempo;
      const automations = masterBar.tempoAutomations.filter((item) => item.type === tempoType).slice().sort((left, right) => left.ratioPosition - right.ratioPosition);
      for (const automation of automations) {
        const beat = Math.max(0, Math.min(actualBeats, automation.ratioPosition * beatsInBar));
        const target = Number.isFinite(automation.value) ? clampTempo(automation.value) : cursorTempo;
        if (!Number.isFinite(automation.value) || automation.value < 40 || automation.value > 240) warnings.add("Tempos outside 40–240 BPM were adjusted to the supported 40–240 BPM range.");
        if (automation.isLinear && beat > cursorBeat + 0.001) tempoRamps.push({ id: uid(), startBeat: cursorBeat, endBeat: beat, startBpm: cursorTempo, endBpm: target });
        else tempoChanges.push({ beat, bpm: target });
        cursorBeat = beat;
        cursorTempo = target;
      }
      runningTempo = cursorTempo;
      for (let trackIndex = 0; trackIndex < tracks.length; trackIndex += 1) {
        const track = tracks[trackIndex];
        const source = score.tracks[trackIndex];
        const measure = importBarTrack(source, track, sourceIndex, actualBeats, beatsInBar, sourceDuration);
        if (tempoChanges.length) measure.tempoChanges = tempoChanges;
        if (tempoRamps.length) measure.tempoRamps = tempoRamps;
        targetSection.measuresByTrack[track.id].push(measure);
      }
      previousSourceIndex = sourceIndex;
      previousMarker = marker;
  }
  if (!composition.sections.length) throw new Error("No playable measures were found in this Guitar Pro file.");
  composition.bpm = composition.sections[0].bpm ?? clampTempo(initialTempo);
  composition.timeSignature = composition.sections[0].timeSignature ?? "4/4";
  return { title: score.title?.trim() || "Imported Guitar Pro score", artist: score.artist?.trim() || "Imported Guitar Pro", composition, warnings: [...warnings] };
}

export async function exportGuitarProFromMusicXml(musicXml: Blob) {
  const alphaTab = await import("@coderline/alphatab");
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(await musicXml.arrayBuffer()));
  const bytes = new alphaTab.exporter.Gp7Exporter().export(score);
  const output = new Uint8Array(bytes.byteLength);
  output.set(bytes);
  return new Blob([output.buffer], { type: "application/octet-stream" });
}
