"use client";

import { useEffect, useMemo, useState } from "react";
import type { LibrarySong, SongComposition, SongCompositionEvent, SongCompositionMaster, SongCompositionMeasure, SongCompositionSection, SongCompositionTrack, SongLyricPronunciation, SongMidiAutomationPoint, SongMixAutomationPoint } from "@/lib/songLibrary";
import { alignSectionLyrics, checkComposition, editMeasure, eventLabel, findCompositionHarmonicClashes, optimizeSectionVoicings, pasteMeasures, suggestHarmonicChords, suggestVoicings, TECHNIQUES, transposeComposition, transposeEvent } from "@/lib/songBuilderEditing";
import { suggestFingerings, writeAcrossBars } from "@/lib/songBuilderStudio";
import { eventMidiPitches, measureQuarterBeats, midiNoteLabel, SONG_BUILDER_DRUMS, songBuilderDrumName } from "@/lib/songBuilder";
import { createSongBuilderAudio } from "@/lib/songBuilderAudio";
import { songCompatibilityReport, type SongExchangeFormat } from "@/lib/songBuilderCompatibility";
import SongBuilderReviewThreads from "./SongBuilderReviewThreads";
import SongBuilderHarmonyMap from "./SongBuilderHarmonyMap";
import SongBuilderMixAutomationLane from "./SongBuilderMixAutomationLane";
import { renderSongWav } from "@/lib/songBuilderWav";
import { songTrackMidiChannel } from "@/lib/songBuilderMidi";
import { reviewLyricProsody } from "@/lib/songBuilderProsody";
import { clearSongBuilderSoundFont, defaultSongBuilderSoundFontProgram, loadSongBuilderSoundFont, saveSongBuilderSoundFont } from "@/lib/songBuilderSoundfont";

const MIX_PRESETS_STORAGE_KEY = "chord-hero-song-builder-mix-presets-v1";
type EnsembleTonePack = { id: string; name: string; sounds: Partial<Record<SongCompositionTrack["instrument"], NonNullable<SongCompositionTrack["sound"]>>> };
const ENSEMBLE_TONE_PACKS: EnsembleTonePack[] = [
  { id: "acoustic-room", name: "Acoustic room", sounds: { guitar: "steel", ukulele: "nylon", bass: "upright-bass", piano: "soft-piano", vocals: "warm" } },
  { id: "indie-electric", name: "Indie electric", sounds: { guitar: "chorus", ukulele: "bright", bass: "synth-bass", piano: "organ", vocals: "warm" } },
  { id: "warm-rehearsal", name: "Warm rehearsal", sounds: { guitar: "warm", ukulele: "acoustic", bass: "round-bass", piano: "soft-piano", vocals: "clean" } },
];
const GROOVE_FEELS = [
  { id: "straight", name: "Straight", swing: 0, humanize: 0 },
  { id: "light-swing", name: "Light swing", swing: 0.15, humanize: 10 },
  { id: "shuffle", name: "Shuffle", swing: 0.35, humanize: 5 },
  { id: "loose-rehearsal", name: "Loose rehearsal", swing: 0.12, humanize: 28 },
];
type TrackMixPreset = { id: string; name: string; tracks: Array<{ key: string; volume: number; pan: number; reverb: number; muted: boolean; solo: boolean; sound?: SongCompositionTrack["sound"] }> };
function fingeringNumbers(frets: Array<number | null>) {
  const positions = [...new Set(frets.filter((fret): fret is number => fret !== null && fret > 0))].sort((left, right) => left - right);
  return frets.map((fret) => fret === null || fret === 0 ? null : Math.min(4, positions.indexOf(fret) + 1));
}

export type PracticeSettings = { enabled: boolean; start: number; end: number; beat: number; countIn: boolean; increase: number; maximum: number };
export type ScoreSettings = { barsPerLine: number; trackId: string; diagrams: boolean; sectionBreaks: boolean; paper: "letter" | "a4"; orientation: "landscape" | "portrait" };
type Props = {
  workspace: "compose" | "arrange" | "practice" | "export";
  song: LibrarySong; composition: SongComposition; section: SongCompositionSection; track: SongCompositionTrack; measureIndex: number;
  startBeat: number;
  selectedEventId: string; onSelectEvent: (id: string) => void; onChange: (composition: SongComposition) => void;
  onMessage: (message: string) => void; onLocate: (sectionId: string, trackId: string, measureIndex: number, eventId?: string) => void;
  practice: PracticeSettings; onPractice: (settings: PracticeSettings) => void; score: ScoreSettings; onScore: (settings: ScoreSettings) => void;
  onDownload: (format: "midi" | "musicxml" | "chordpro" | "guitarpro") => void; onImport: (file: File) => void;
  onRevision: (name: string) => void; onRestore: (composition: SongComposition) => void;
};

export default function SongBuilderTools(props: Props) {
  const { song, composition, section, track, measureIndex, startBeat, selectedEventId, onSelectEvent, onChange, practice, onPractice, score, onScore } = props;
  const [rangeStart, setRangeStart] = useState(1); const [rangeEnd, setRangeEnd] = useState(1);
  const [clipboard, setClipboard] = useState<SongCompositionMeasure[]>([]); const [transpose, setTranspose] = useState(0); const [shift, setShift] = useState(0);
  const [bulkEventIds, setBulkEventIds] = useState<string[]>([]);
  const [bulkTimeShift, setBulkTimeShift] = useState(0.25);
  const [bulkDuration, setBulkDuration] = useState(0.5);
  const [bulkVelocity, setBulkVelocity] = useState(0.75);
  const [bulkSemitones, setBulkSemitones] = useState(1);
  const [revisionName, setRevisionName] = useState("");
  const [songTranspose, setSongTranspose] = useState(0);
  const [mixPresetName, setMixPresetName] = useState("");
  const [mixPresets, setMixPresets] = useState<TrackMixPreset[]>([]);
  const [mixPresetsLoaded, setMixPresetsLoaded] = useState(false);
  const [tonePackId, setTonePackId] = useState<string>(ENSEMBLE_TONE_PACKS[0].id);
  const [exchangeFormat, setExchangeFormat] = useState<SongExchangeFormat>("midi");
  const [compareTrackA, setCompareTrackA] = useState(composition.tracks[0]?.id ?? "");
  const [compareTrackB, setCompareTrackB] = useState(composition.tracks[1]?.id ?? composition.tracks[0]?.id ?? "");
  const [automationVolume, setAutomationVolume] = useState(track.volume ?? 1);
  const [automationPan, setAutomationPan] = useState(track.pan ?? 0);
  const [automationReverb, setAutomationReverb] = useState(track.reverb ?? 0);
  const [automationTransition, setAutomationTransition] = useState<"hold" | "linear">("linear");
  const [midiAutomationKind, setMidiAutomationKind] = useState<SongMidiAutomationPoint["kind"]>("volume");
  const [midiAutomationValue, setMidiAutomationValue] = useState(96);
  const [mixAnalysis, setMixAnalysis] = useState("");
  const [soundfontLabel, setSoundfontLabel] = useState("No SoundFont loaded · built-in tones are active.");
  const [soundfontBusy, setSoundfontBusy] = useState(false);
  const measures = section.measuresByTrack[track.id] ?? [];
  const measure = measures[measureIndex]; const event = measure?.events.find((item) => item.id === selectedEventId);
  useEffect(() => { setBulkEventIds([]); }, [section.id, track.id, measureIndex]);
  const bulkEvents = (measure?.events ?? []).filter((item) => bulkEventIds.includes(item.id));
  const applyBulkEventPatch = (patcher: (item: SongCompositionEvent) => SongCompositionEvent, label: string) => {
    if (!measure || !bulkEvents.length) return;
    const ids = new Set(bulkEventIds);
    onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.map((item) => ids.has(item.id) ? patcher(item) : item) })));
    props.onMessage(`${label} applied to ${bulkEvents.length} selected ${bulkEvents.length === 1 ? "event" : "events"}.`);
  };
  const issues = useMemo(() => checkComposition(composition), [composition]);
  const lyricProsody = useMemo(() => reviewLyricProsody(composition, section.id, track), [composition, section.id, track]);
  const uniqueLyricWords = [...new Map(lyricProsody.words.map((item) => [item.word.toLowerCase().replace(/[^a-z']/g, ""), item] as const)).values()];
  const compatibility = useMemo(() => songCompatibilityReport(song, exchangeFormat), [song, exchangeFormat]);
  const harmonicClashes = useMemo(() => findCompositionHarmonicClashes(composition), [composition]);
  const previousChordEvent = measures.flatMap((bar, barIndex) => bar.events.filter((item) => item.kind === "chord" && (barIndex < measureIndex || barIndex === measureIndex && item.startBeat < (event?.startBeat ?? Infinity))).map((item) => ({ item, barIndex }))).sort((left, right) => left.barIndex - right.barIndex || left.item.startBeat - right.item.startBeat).at(-1)?.item;
  const previous = previousChordEvent?.voicing;
  const chord = event?.kind === "chord" ? event.chord ?? "C" : "C";
  const voicings = useMemo(() => suggestVoicings(track, chord, previous), [track, chord, previous]);
  const comfortShapes = useMemo(() => voicings.map((frets) => {
    const stopped = frets.filter((fret): fret is number => fret !== null && fret > 0);
    const position = stopped.length ? stopped.reduce((sum, fret) => sum + fret, 0) / stopped.length : 0;
    const span = stopped.length > 1 ? Math.max(...stopped) - Math.min(...stopped) : 0;
    const prior = previous?.filter((fret): fret is number => fret !== null && fret > 0) ?? [];
    const priorPosition = prior.length ? prior.reduce((sum, fret) => sum + fret, 0) / prior.length : position;
    const movement = Math.abs(position - priorPosition);
    return { frets, position: Math.round(position), span, movement: Math.round(movement * 10) / 10, score: span * 2 + movement + Math.max(0, position - 7) * 0.7 };
  }).sort((left, right) => left.score - right.score).slice(0, 3), [voicings, previous]);
  const harmonicChords = useMemo(() => suggestHarmonicChords(section.key ?? composition.key, chord, previousChordEvent?.chord ?? chord), [section.key, composition.key, chord, previousChordEvent?.chord]);
  const fretted = ["guitar", "ukulele", "bass"].includes(track.instrument);
  const compareA = composition.tracks.find((item) => item.id === compareTrackA) ?? composition.tracks[0];
  const compareB = composition.tracks.find((item) => item.id === compareTrackB) ?? composition.tracks[1] ?? compareA;
  const comparisonRows = compareA && compareB ? Array.from({ length: Math.max(section.measuresByTrack[compareA.id]?.length ?? 0, section.measuresByTrack[compareB.id]?.length ?? 0) }, (_, index) => {
    const eventsA = (section.measuresByTrack[compareA.id]?.[index]?.events ?? []).filter((item) => item.kind !== "rest");
    const eventsB = (section.measuresByTrack[compareB.id]?.[index]?.events ?? []).filter((item) => item.kind !== "rest");
    const aligned = eventsA.flatMap((left) => eventsB.filter((right) => Math.abs(left.startBeat - right.startBeat) < 0.09).map((right) => ({ left, right })));
    const shared = aligned.filter(({ left, right }) => eventMidiPitches(compareA, left).some((pitch) => eventMidiPitches(compareB, right).includes(pitch))).length;
    return { index, eventsA, eventsB, aligned: aligned.length, shared };
  }) : [];
  const sectionShape = (item: SongCompositionTrack) => {
    const instrument = item.instrument;
    const base = item.volume ?? 1;
    const scale = section.kind === "chorus" ? instrument === "bass" || instrument === "percussion" ? 1 : 0.92
      : section.kind === "verse" ? instrument === "percussion" ? 0.5 : instrument === "bass" ? 0.78 : 0.8
      : section.kind === "bridge" ? instrument === "percussion" ? 0.42 : instrument === "bass" ? 0.72 : 0.86
          : section.kind === "intro" || section.kind === "ending" || section.kind === "coda" ? instrument === "percussion" ? 0.28 : instrument === "bass" ? 0.55 : 0.68
            : 0.9;
    return Math.max(0, Math.min(1, base * scale));
  };
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MIX_PRESETS_STORAGE_KEY) ?? "[]");
      setMixPresets(Array.isArray(saved) ? saved.filter((item): item is TrackMixPreset => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.tracks)).slice(-24) : []);
    } catch { setMixPresets([]); }
    setMixPresetsLoaded(true);
  }, []);
  useEffect(() => {
    if (!mixPresetsLoaded) return;
    try { localStorage.setItem(MIX_PRESETS_STORAGE_KEY, JSON.stringify(mixPresets.slice(-24))); }
    catch { props.onMessage("Mix presets could not be saved. Browser storage may be full."); }
  }, [mixPresets, mixPresetsLoaded, props.onMessage]);
  useEffect(() => { void loadSongBuilderSoundFont().then((saved) => setSoundfontLabel(saved ? `${saved.name} · saved on this browser` : "No SoundFont loaded · built-in tones are active.")).catch(() => setSoundfontLabel("Local SoundFont storage is unavailable in this browser.")); }, []);
  const changeEvent = (patch: Partial<SongCompositionEvent>) => { if (!event)return;try{if(patch.durationBeats!==undefined||patch.startBeat!==undefined)onChange(writeAcrossBars(composition,section.id,track.id,measureIndex,{...event,...patch},event.id));else onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.map((item) => item.id === event.id ? { ...item, ...patch } : item) })));}catch(error){props.onMessage(error instanceof Error?error.message:"Could not update the event.");} };
  const changeLyricPronunciation = (word: string, patch: Partial<SongLyricPronunciation>) => {
    const key = word.toLowerCase().replace(/[^a-z']/g, "");
    if (!key) return;
    const current = composition.lyricPronunciations ?? [];
    const existing = current.find((item) => item.word.toLowerCase().replace(/[^a-z']/g, "") === key);
    const next: SongLyricPronunciation = { ...existing, ...patch, word: key, syllables: patch.syllables ?? existing?.syllables ?? 1 };
    onChange({ ...composition, lyricPronunciations: [...current.filter((item) => item !== existing), next] });
  };
  const changeTrack = (id: string, patch: Partial<SongCompositionTrack>) => onChange({ ...composition, tracks: composition.tracks.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const changeMaster = (patch: Partial<SongCompositionMaster>) => onChange({ ...composition, master: { lowCutHz: 20, lowDb: 0, midDb: 0, highDb: 0, compression: 0, limiter: false, outputDb: 0, ...composition.master, ...patch } });
  async function analyzeMasterMix() {
    let context: AudioContext | undefined;
    try {
      setMixAnalysis("Rendering the full mix…");
      const wav = await renderSongWav(song);
      context = new AudioContext();
      const rendered = await context.decodeAudioData(await wav.arrayBuffer());
      let peak = 0; let monoPeak = 0; let power = 0; let monoPower = 0; let count = 0;
      const left = rendered.getChannelData(0); const right = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : left;
      for (let index = 0; index < left.length; index += 1) {
        const l = left[index]; const r = right[index]; const mono = (l + r) * 0.5;
        peak = Math.max(peak, Math.abs(l), Math.abs(r)); monoPeak = Math.max(monoPeak, Math.abs(mono));
        power += (l * l + r * r) * 0.5; monoPower += mono * mono; count += 1;
      }
      const db = (value: number) => value > 0 ? Math.max(-120, 20 * Math.log10(value)) : -120;
      setMixAnalysis(`Peak ${db(peak).toFixed(1)} dBFS · RMS ${db(Math.sqrt(power / Math.max(1, count))).toFixed(1)} dBFS · mono peak ${db(monoPeak).toFixed(1)} dBFS${monoPeak > peak * 0.9 ? " · mono fold-down looks stable" : " · check possible phase cancellation in mono"}.`);
    } catch (error) { setMixAnalysis(error instanceof Error ? error.message : "Could not analyze the rendered mix."); }
    finally { await context?.close().catch(() => undefined); }
  }
  const changeSectionMix = (id: string, key: "volume" | "pan" | "reverb", value: number) => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, mixByTrack: { ...item.mixByTrack, [id]: { ...item.mixByTrack?.[id], [key]: value } } } : item) });
  const automationAtPosition = section.mixAutomation?.find((point) => point.trackId === track.id && point.measure === measureIndex + 1 && Math.abs(point.beat - startBeat) < 0.001);
  const midiAutomationAtPosition = section.midiAutomation?.find((point) => point.trackId === track.id && point.measure === measureIndex + 1 && Math.abs(point.beat - startBeat) < 0.001 && point.kind === midiAutomationKind);
  useEffect(() => { setAutomationVolume(automationAtPosition?.volume ?? track.volume ?? 1); setAutomationPan(automationAtPosition?.pan ?? track.pan ?? 0); setAutomationReverb(automationAtPosition?.reverb ?? track.reverb ?? 0); setAutomationTransition(automationAtPosition?.transition ?? "linear"); }, [section.id, measureIndex, startBeat, track.id, automationAtPosition?.id, automationAtPosition?.volume, automationAtPosition?.pan, automationAtPosition?.reverb, automationAtPosition?.transition, track.volume, track.pan, track.reverb]);
  useEffect(() => { setMidiAutomationValue(midiAutomationAtPosition?.value ?? (midiAutomationKind === "program" ? track.soundfontProgram ?? defaultSongBuilderSoundFontProgram(track.instrument) : midiAutomationKind === "volume" ? Math.round((track.volume ?? 1) * 127) : midiAutomationKind === "pan" ? Math.round(((track.pan ?? 0) + 1) * 63.5) : 0)); }, [section.id, measureIndex, startBeat, track.id, track.instrument, track.soundfontProgram, track.volume, track.pan, midiAutomationKind, midiAutomationAtPosition?.id, midiAutomationAtPosition?.value]);
  function saveAutomationPoint() {
    const matching = section.mixAutomation?.find((point) => point.trackId === track.id && point.measure === measureIndex + 1 && Math.abs(point.beat - startBeat) < 0.001);
    const point: SongMixAutomationPoint = { id: matching?.id ?? crypto.randomUUID(), trackId: track.id, measure: measureIndex + 1, beat: startBeat, volume: automationVolume, pan: automationPan, reverb: automationReverb, transition: automationTransition };
    const points = [...(section.mixAutomation ?? []).filter((item) => item.id !== matching?.id), point].sort((left, right) => left.measure - right.measure || left.beat - right.beat);
    onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, mixAutomation: points } : item) });
    props.onMessage(`Saved ${track.name} mix automation at bar ${measureIndex + 1}, beat ${Number((startBeat + 1).toFixed(2))}.`);
  }
  function saveMidiAutomationPoint() {
    const matching = midiAutomationAtPosition;
    const point: SongMidiAutomationPoint = { id: matching?.id ?? crypto.randomUUID(), trackId: track.id, measure: measureIndex + 1, beat: startBeat, kind: midiAutomationKind, value: Math.max(0, Math.min(127, Math.round(midiAutomationValue))) };
    const points = [...(section.midiAutomation ?? []).filter((item) => !(item.trackId === track.id && item.kind === midiAutomationKind && item.measure === point.measure && Math.abs(item.beat - point.beat) < 0.001)), point].sort((left, right) => left.measure - right.measure || left.beat - right.beat);
    onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, midiAutomation: points } : item) });
    props.onMessage(`Saved MIDI ${midiAutomationKind} automation at bar ${measureIndex + 1}, beat ${Number((startBeat + 1).toFixed(2))}.`);
  }
  const number = (value: string, min: number, max: number, fallback: number) => Math.max(min, Math.min(max, Number(value) || fallback));
  const selectedFeel = GROOVE_FEELS.find((item) => Math.abs(item.swing - (composition.swing ?? 0)) < 0.001 && Math.abs(item.humanize - (composition.humanize ?? 0)) < 0.001)?.id ?? "custom";
  async function previewVoicing(voicing: Array<number | null>) {
    const audio = createSongBuilderAudio();
    try { const soundfont = await loadSongBuilderSoundFont().catch(() => undefined); if (soundfont) await audio.loadSoundFont(soundfont.data, soundfont.revision); const pitches = eventMidiPitches(track, { id: "preview", kind: "chord", chord, voicing, startBeat: 0, durationBeats: 1 }); await audio.prepare(pitches, false, [track.instrument]); pitches.forEach((midi, i) => audio.play(midi, audio.context.currentTime + i * 0.025, 1, track.instrument, false, track)); }
    catch { props.onMessage("This browser could not play the chord preview."); }
    finally { window.setTimeout(() => audio.close(), 1800); }
  }
  async function previewTrackTone(target: SongCompositionTrack) {
    const midi = target.instrument === "bass" ? 40 : target.instrument === "guitar" ? 64 : target.instrument === "ukulele" ? 67 : target.instrument === "vocals" ? 60 : 60;
    const audio = createSongBuilderAudio();
    try {
      const soundfont = await loadSongBuilderSoundFont().catch(() => undefined); if (soundfont) await audio.loadSoundFont(soundfont.data, soundfont.revision);
      await audio.prepare([midi], false, [target.instrument]);
      audio.play(midi, audio.context.currentTime + 0.02, 1.05, target.instrument, false, target);
      props.onMessage(`Previewing ${target.name} · ${target.sound ?? "clean"} tone.`);
    } catch { props.onMessage(`Could not preview the ${target.name} tone in this browser.`); }
    finally { window.setTimeout(() => audio.close(), 1500); }
  }
  async function importSoundFont(file?: File) {
    if (!file) return;
    setSoundfontBusy(true);
    try {
      const saved = await saveSongBuilderSoundFont(file.name, await file.arrayBuffer());
      setSoundfontLabel(`${saved.name} · saved on this browser`);
      props.onMessage(`Loaded ${saved.name}. Choose each track's General MIDI program, then preview or play the arrangement.`);
    } catch (error) { props.onMessage(error instanceof Error ? error.message : "Could not load this SoundFont."); }
    finally { setSoundfontBusy(false); }
  }
  async function removeSoundFont() {
    try { await clearSongBuilderSoundFont(); setSoundfontLabel("No SoundFont loaded · built-in tones are active."); props.onMessage("Removed the local SoundFont. Built-in tones are active again."); }
    catch (error) { props.onMessage(error instanceof Error ? error.message : "Could not remove the SoundFont."); }
  }
  function applyTonePack() {
    const pack = ENSEMBLE_TONE_PACKS.find((item) => item.id === tonePackId);
    if (!pack) return;
    onChange({ ...composition, tracks: composition.tracks.map((item) => {
      const sound = pack.sounds[item.instrument];
      return sound ? { ...item, sound } : item;
    }) });
    props.onMessage(`Applied the ${pack.name} tone pack. Preview any part from the track mixer.`);
  }
  function resolveHarmonicClash(clash: (typeof harmonicClashes)[number]) {
    const targetSection = composition.sections.find((item) => item.id === clash.sectionId);
    const targetTrack = composition.tracks.find((item) => item.id === clash.trackId);
    const targetEvent = targetSection?.measuresByTrack[clash.trackId]?.[clash.measureIndex]?.events.find((item) => item.id === clash.eventId);
    if (!targetSection || !targetTrack || !targetEvent) return;
    const fretted = ["guitar", "ukulele", "bass"].includes(targetTrack.instrument);
    let updatedEvent: SongCompositionEvent;
    if (fretted) {
      const positions = targetTrack.tuning.flatMap((open, index) => {
        const fret = clash.suggestedPitch - open - targetTrack.capo;
        return fret >= 0 && fret <= 24 ? [{ string: targetTrack.tuning.length - index, fret }] : [];
      }).sort((left, right) => Math.abs(left.fret - (targetEvent.fret ?? 0)) - Math.abs(right.fret - (targetEvent.fret ?? 0)) || left.fret - right.fret);
      updatedEvent = { ...targetEvent, midiPitches: [clash.suggestedPitch], string: positions[0]?.string, fret: positions[0]?.fret };
    } else {
      const pitches = targetEvent.midiPitches?.length ? targetEvent.midiPitches.map((pitch) => pitch === clash.pitch ? clash.suggestedPitch : pitch) : [clash.suggestedPitch];
      updatedEvent = { ...targetEvent, midiPitches: pitches };
    }
    onChange(editMeasure(composition, clash.sectionId, clash.trackId, clash.measureIndex, (measure) => ({ ...measure, events: measure.events.map((item) => item.id === targetEvent.id ? updatedEvent : item) })));
    props.onLocate(clash.sectionId, clash.trackId, clash.measureIndex);
    props.onMessage(`Changed the note to ${midiNoteLabel(clash.suggestedPitch)} to fit ${clash.chord}. Undo restores the original note.`);
  }
  function transposeSelectedEvents() {
    if (!measure || !bulkEvents.length || track.instrument === "percussion") return;
    const semitones = Math.max(-24, Math.min(24, Math.round(bulkSemitones)));
    const ids = new Set(bulkEventIds);
    onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.map((item) => {
      if (!ids.has(item.id) || item.kind === "rest") return item;
      const pitches = eventMidiPitches(track, item).map((pitch) => Math.max(0, Math.min(127, pitch + semitones)));
      const shifted = { ...transposeEvent(item, semitones), id: item.id };
      if (["guitar", "ukulele", "bass"].includes(track.instrument)) {
        if (item.kind === "chord" && shifted.chord) {
          const shape = shifted.voicing?.every((fret) => fret === null || fret >= 0 && fret <= 24) ? shifted.voicing : suggestVoicings(track, shifted.chord, item.voicing)[0];
          return shape ? { ...shifted, voicing: shape, midiPitches: undefined } : { ...shifted, midiPitches: pitches };
        }
        const pitch = pitches[0];
        const candidate = track.tuning.flatMap((open, index) => { const fret = pitch - open - track.capo; return fret >= 0 && fret <= 24 ? [{ string: track.tuning.length - index, fret }] : []; }).sort((left, right) => Math.abs(left.fret - (item.fret ?? 0)) - Math.abs(right.fret - (item.fret ?? 0)) || left.fret - right.fret)[0];
        return { ...shifted, midiPitches: candidate ? undefined : pitches, string: candidate?.string, fret: candidate?.fret };
      }
      return { ...shifted, midiPitches: pitches };
    }) })));
    props.onMessage(`Transposed ${bulkEvents.length} selected events by ${semitones > 0 ? "+" : ""}${semitones} semitones.`);
  }

  return <section className="song-builder-card card builder-tools" aria-label="Composition tools">
    <h2>Composition tools</h2>
    <details open data-tool="compose"><summary>Edit notes and measures</summary>
      <p>Click a written event in the grid or choose it here. Change its settings directly; use Delete event to remove it.</p>
      <div className="song-builder-fields">
        <label>Event in current bar<select value={event?.id ?? ""} onChange={(e) => onSelectEvent(e.target.value)}><option value="">Select an event</option>{measure?.events.map((item) => <option key={item.id} value={item.id}>Beat {Number((item.startBeat + 1).toFixed(3))}: {track.instrument === "percussion" && item.kind === "note" ? songBuilderDrumName(item.midiPitches?.[0] ?? 36) : eventLabel(item)}</option>)}</select></label>
        {event ? <>
          <label>Start beat<input type="number" min={1} max={measureQuarterBeats(section.timeSignature ?? composition.timeSignature) + 1} step={1 / 12} value={event.startBeat + 1} onChange={(e) => changeEvent({ startBeat: Math.max(0, Math.min(measureQuarterBeats(section.timeSignature ?? composition.timeSignature) - 1 / 96, (Number(e.target.value) || 1) - 1)) })}/></label>
          <label>Length in quarter beats<input type="number" min={1 / 96} max={16} step={1 / 12} value={event.durationBeats} onChange={(e) => changeEvent({ durationBeats: number(e.target.value, 1 / 96, 16, 1) })}/></label>
          {event.kind === "chord" ? <label>Chord symbol<input value={event.chord ?? ""} onChange={(e) => changeEvent({ chord: e.target.value, voicing: undefined, midiPitches: undefined })}/></label> : event.kind === "note" ? fretted ? <>
            <label>Note string<input type="number" min={1} max={track.tuning.length} value={event.string ?? 1} onChange={(e) => changeEvent({ string: number(e.target.value, 1, track.tuning.length, 1), fret: event.fret ?? 0, midiPitches: undefined })}/></label>
            <label>Note fret<input type="number" min={0} max={24} value={event.fret ?? 0} onChange={(e) => changeEvent({ fret: number(e.target.value, 0, 24, 0), string: event.string ?? 1, midiPitches: undefined })}/></label>
          </> : track.instrument === "percussion" ? <label>Drum sound<select value={event.midiPitches?.[0] ?? 36} onChange={(e) => changeEvent({ midiPitches: [Number(e.target.value)], string: undefined, fret: undefined })}>{SONG_BUILDER_DRUMS.map((drum) => <option key={drum.pitch} value={drum.pitch}>{drum.label} · MIDI {drum.pitch}</option>)}</select></label> : <label>Pitch · MIDI number<input type="number" min={0} max={127} value={event.midiPitches?.[0] ?? 60} onChange={(e) => changeEvent({ midiPitches: [number(e.target.value, 0, 127, 60)], string: undefined, fret: undefined })}/></label> : null}
          {event.kind === "note" ? <label>Lyric or syllable<input maxLength={120} value={event.lyric ?? ""} placeholder="Align a word to this note" onChange={(e) => changeEvent({ lyric: e.target.value || undefined })}/></label> : null}
          {event.kind === "chord" ? <div className="song-builder-wide"><strong>Harmony coach · {composition.key}</strong><p>Explore diatonic triads and sevenths, borrowed chords, and secondary dominants. Bass motion is measured from the previous chord; choosing an idea keeps this event’s timing.</p><div className="builder-harmony-suggestions">{harmonicChords.slice(0, 12).map((idea) => <button key={idea.chord} type="button" className="btn" title={idea.explanation} aria-label={`${idea.roman} ${idea.chord}, ${idea.kind}: ${idea.explanation}`} onClick={() => { const shape = suggestVoicings(track, idea.chord, previous)[0]; changeEvent({ chord: idea.chord, voicing: shape, midiPitches: undefined }); }}>{idea.roman} · {idea.chord}<small>{idea.kind} · {idea.role}{idea.bassMotion !== undefined ? ` · bass ${idea.bassMotion} st` : ""}</small></button>)}</div>{harmonicChords.length ? <ul className="builder-harmony-notes">{harmonicChords.slice(0, 12).map((idea) => <li key={idea.chord}><strong>{idea.roman} · {idea.chord}:</strong> {idea.explanation}</li>)}</ul> : <p>No chord ideas are available for this key.</p>}</div> : null}
          <label>Technique<select value={event.technique ?? ""} onChange={(e) => changeEvent({ technique: e.target.value as SongCompositionEvent["technique"] || undefined })}><option value="">None</option>{TECHNIQUES.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Tuplet<select value={event.tuplet ?? ""} onChange={(e) => { const tuplet = Number(e.target.value) || undefined; changeEvent({ tuplet, durationBeats: tuplet ? (tuplet === 3 ? 1 : 2) / tuplet : 0.5 }); }}><option value="">None</option><option value={3}>Triplet eighth</option><option value={5}>Quintuplet eighth</option><option value={7}>Septuplet eighth</option></select></label>
          <label className="song-builder-check"><input type="checkbox" checked={event.tie ?? false} onChange={(e) => changeEvent({ tie: e.target.checked })}/>Tie to next matching note</label>
          <label className="song-builder-check"><input type="checkbox" checked={event.accent ?? false} onChange={(e) => changeEvent({ accent: e.target.checked })}/>Accent</label>
          <button type="button" className="btn" onClick={() => changeEvent({ durationBeats: Math.min(16, event.durationBeats * 1.5) })}>Dot duration ×1.5</button>
          <button type="button" className="btn" onClick={() => { onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.filter((item) => item.id !== event.id) }))); onSelectEvent(""); }}>Delete event</button>
        </> : null}
      </div>
      {event?.kind === "chord" ? <div><h3>Suggested chord diagrams</h3><p>Ranked for a small hand stretch and a short move from the previous chord. Digits inside the dots suggest left-hand fingers.</p><div className="builder-voicings">{voicings.map((frets) => { const fingers = fingeringNumbers(frets); const firstFret = Math.max(1, Math.min(...frets.filter((f): f is number => f !== null && f > 0))); return <div key={frets.join()}><svg role="img" aria-label={`${chord} frets ${frets.map((fret) => fret ?? "X").join(" ")}; fingers ${fingers.map((finger) => finger ?? "open").join(" ")}`} viewBox="0 0 130 110"><text x="65" y="12" textAnchor="middle">{chord}</text>{frets.map((fret, i) => { const x = 15 + i * 100 / Math.max(1, frets.length - 1); const y = 36 + ((fret === null ? firstFret : fret) - firstFret) * 17; return <g key={i}><line x1={x} y1="28" x2={x} y2="96" stroke="currentColor"/>{fret ? <><circle cx={x} cy={y} r="6" fill="currentColor"/><text x={x} y={y + 2.5} fill="var(--surface, white)" fontSize="7" fontWeight="700" textAnchor="middle">{fingers[i]}</text></> : null}<text x={x} y="24" textAnchor="middle">{fret ?? "×"}</text></g>; })}{[0, 1, 2, 3, 4].map((row) => <line key={row} x1="15" y1={28 + row * 17} x2="115" y2={28 + row * 17} stroke="currentColor"/>)}</svg><button className="btn" type="button" onClick={() => changeEvent({ voicing: frets, midiPitches: undefined })}>Use shape</button><button className="btn" type="button" onClick={() => void previewVoicing(frets)}>Hear shape</button></div>; })}</div></div> : null}
      <h3>Copy a passage</h3><div className="song-builder-fields">
        <label>First bar<input type="number" min={1} max={measures.length} value={rangeStart} onChange={(e) => setRangeStart(number(e.target.value, 1, measures.length, 1))}/></label>
        <label>Last bar<input type="number" min={rangeStart} max={measures.length} value={rangeEnd} onChange={(e) => setRangeEnd(number(e.target.value, rangeStart, measures.length, rangeStart))}/></label>
        <button className="btn" type="button" onClick={() => { const copied = structuredClone(measures.slice(rangeStart - 1, Math.max(rangeStart, rangeEnd))).map((measure) => ({ ...measure, events: measure.events.map((event) => ({ ...event, midiPitches: eventMidiPitches(track, event) })) })); setClipboard(copied); props.onMessage(`Copied ${copied.length} bars. Choose a track, section, and destination bar to paste.`); }}>Copy bars</button>
        <label>Transpose semitones<input type="number" min={-24} max={24} value={transpose} onChange={(e) => setTranspose(number(e.target.value, -24, 24, 0))}/></label>
        <label>Shift quarter beats<input type="number" min={-16} max={16} step={0.25} value={shift} onChange={(e) => setShift(number(e.target.value, -16, 16, 0))}/></label>
        <button className="btn" type="button" disabled={!clipboard.length || measureIndex + clipboard.length > 512} onClick={() => { onChange(pasteMeasures(composition, section.id, track.id, measureIndex, clipboard, transpose, shift)); props.onMessage(`Pasted ${clipboard.length} bars at bar ${measureIndex + 1}. Check the composition for fret and timing issues.`); }}>Paste at selected bar</button>
      </div>
    </details>
    <details className="builder-bulk-edit"><summary>Batch edit events in bar {measureIndex + 1} · {bulkEventIds.length} selected</summary><p>Select several events, then move, transpose, resize, change velocity, or delete them together. Timing changes stay inside this bar.</p>{measure?.events.length ? <><div className="builder-inline-actions"><button className="text-button" type="button" onClick={() => setBulkEventIds(measure.events.map((item) => item.id))}>Select all</button><button className="text-button" type="button" onClick={() => setBulkEventIds([])}>Clear selection</button></div><ul className="builder-bulk-event-list">{measure.events.map((item) => <li key={item.id}><label className="song-builder-check"><input type="checkbox" checked={bulkEventIds.includes(item.id)} onChange={(event) => setBulkEventIds((current) => event.target.checked ? [...new Set([...current, item.id])] : current.filter((id) => id !== item.id))}/><span>Beat {Number((item.startBeat + 1).toFixed(2))} · {track.instrument === "percussion" && item.kind === "note" ? songBuilderDrumName(item.midiPitches?.[0] ?? 36) : eventLabel(item)}</span></label></li>)}</ul><div className="song-builder-fields"><label>Move by beats<input type="number" min={-16} max={16} step={0.125} value={bulkTimeShift} onChange={(event) => setBulkTimeShift(Number(event.target.value) || 0)}/></label><button className="btn" type="button" disabled={!bulkEvents.length} onClick={() => applyBulkEventPatch((item) => { const beats = measure?.beats ?? measureQuarterBeats(section.timeSignature ?? composition.timeSignature); return { ...item, startBeat: Math.max(0, Math.min(beats - item.durationBeats, item.startBeat + bulkTimeShift)) }; }, "Timing shift")}>Move selected</button><label>Set duration · beats<input type="number" min={0.0625} max={16} step={0.0625} value={bulkDuration} onChange={(event) => setBulkDuration(Math.max(0.0625, Number(event.target.value) || 0.5))}/></label><button className="btn" type="button" disabled={!bulkEvents.length} onClick={() => applyBulkEventPatch((item) => ({ ...item, durationBeats: Math.max(1 / 96, Math.min(bulkDuration, (measure?.beats ?? measureQuarterBeats(section.timeSignature ?? composition.timeSignature)) - item.startBeat)) }), "Duration update")}>Set duration</button><label>Velocity · {Math.round(bulkVelocity * 100)}%<input type="range" min={0.05} max={1} step={0.05} value={bulkVelocity} onChange={(event) => setBulkVelocity(Number(event.target.value))}/></label><button className="btn" type="button" disabled={!bulkEvents.length} onClick={() => applyBulkEventPatch((item) => ({ ...item, velocity: bulkVelocity }), "Velocity update")}>Set velocity</button>{track.instrument !== "percussion" ? <><label>Transpose · semitones<input type="number" min={-24} max={24} value={bulkSemitones} onChange={(event) => setBulkSemitones(Math.max(-24, Math.min(24, Number(event.target.value) || 0)))}/></label><button className="btn" type="button" disabled={!bulkEvents.length || bulkSemitones === 0} onClick={transposeSelectedEvents}>Transpose selected</button></> : null}<button className="btn" type="button" disabled={!bulkEvents.length} onClick={() => { const ids = new Set(bulkEventIds); onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.filter((item) => !ids.has(item.id)) }))); setBulkEventIds([]); props.onMessage(`Deleted ${bulkEvents.length} selected events.`); }}>Delete selected</button></div></> : <p>This bar has no events to edit.</p>}</details>
    <details data-tool="arrange"><summary>Transpose the whole song</summary><p>Move every pitched track and the displayed key together. Fretted notes are reassigned to nearby playable positions when the tuning allows.</p><div className="builder-inline-actions"><label>Semitones<select value={songTranspose} onChange={(event) => setSongTranspose(Number(event.target.value))}>{Array.from({ length: 25 }, (_, index) => index - 12).map((value) => <option key={value} value={value}>{value > 0 ? `+${value}` : value} {value === 0 ? "· no change" : value === 12 || value === -12 ? "· octave" : ""}</option>)}</select></label><button className="btn primary" type="button" disabled={songTranspose === 0} onClick={() => { onChange(transposeComposition(composition, songTranspose)); props.onMessage(`Transposed the complete song by ${songTranspose > 0 ? "+" : ""}${songTranspose} semitones. Check any fretted notes reported as unplayable.`); setSongTranspose(0); }}>Transpose all tracks</button></div></details>
    <details data-tool="practice"><summary>Track mixer</summary><p>Mix, mute, or solo tracks for playback. Named mix presets are saved in this browser and can be reused across songs.</p><div className="builder-inline-actions builder-tone-packs"><label>Ensemble tone pack<select value={tonePackId} onChange={(event) => setTonePackId(event.target.value)}>{ENSEMBLE_TONE_PACKS.map((pack) => <option key={pack.id} value={pack.id}>{pack.name}</option>)}</select></label><button className="btn" type="button" onClick={applyTonePack}>Apply tone pack</button></div><fieldset className="builder-soundfont-tools"><legend>Optional SoundFont 2 bank</legend><label>Load a local .sf2<input type="file" accept=".sf2,application/octet-stream" disabled={soundfontBusy} onChange={(event) => { void importSoundFont(event.target.files?.[0]); event.target.value = ""; }} /></label><p role="status" aria-live="polite">{soundfontLabel}</p><p>The selected bank stays in this browser. Compressed SoundFont 3 files are not supported.</p><button className="text-button" type="button" disabled={soundfontBusy || soundfontLabel.startsWith("No SoundFont")} onClick={() => void removeSoundFont()}>Remove local SoundFont</button></fieldset><div className="builder-mixer">{composition.tracks.map((item) => <fieldset key={item.id}>
      <legend>{item.name}</legend>
      <label>Volume<input type="range" min={0} max={1} step={0.05} value={item.volume ?? 1} onChange={(e) => changeTrack(item.id, { volume: Number(e.target.value) })}/></label>
      <label>Pan<input type="range" min={-1} max={1} step={0.1} value={item.pan ?? 0} onChange={(e) => changeTrack(item.id, { pan: Number(e.target.value) })}/></label>
      <label>MIDI output channel<select value={item.midiChannel ?? ""} onChange={(event) => changeTrack(item.id, { midiChannel: event.target.value === "" ? undefined : Number(event.target.value) })}><option value="">Auto · channel {songTrackMidiChannel(item, composition.tracks) + 1}</option>{Array.from({ length: 16 }, (_, channel) => channel).filter((channel) => item.instrument === "percussion" || channel !== 9).map((channel) => <option key={channel} value={channel}>Channel {channel + 1}{channel === 9 ? " · percussion" : ""}</option>)}</select></label>
      {item.instrument !== "percussion" ? <><label>Tone preset<select value={item.sound ?? "clean"} onChange={(e) => changeTrack(item.id, { sound: e.target.value as SongCompositionTrack["sound"] })}>{[["clean", "Clean sampled guitar"], ["muted", "Muted guitar sample"], ["picked", "Bright picked attack"], ["acoustic", "Acoustic sample"], ["nylon", "Nylon-string synth"], ["steel", "Steel-string bright"], ["warm", "Warm sample"], ["bright", "Bright sample"], ["electric", "Electric lead synth"], ["overdrive", "Overdrive"], ["chorus", "Light chorus"], ["round-bass", "Round bass"], ["upright-bass", "Upright bass"], ["synth-bass", "Synth bass"], ["soft-piano", "Soft piano"], ["marimba", "Marimba"], ["organ", "Organ"], ["bell", "Bell"], ["synth", "Soft synth"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button className="btn" type="button" onClick={() => void previewTrackTone(item)}>Preview tone</button><label>SoundFont GM program · 0–127<input type="number" min={0} max={127} value={item.soundfontProgram ?? defaultSongBuilderSoundFontProgram(item.instrument)} onChange={(event) => changeTrack(item.id, { soundfontProgram: Math.max(0, Math.min(127, Number(event.target.value) || 0)) })} /></label></> : null}
      <label>Reverb · {Math.round((item.reverb ?? 0) * 100)}%<input type="range" min={0} max={1} step={0.05} value={item.reverb ?? 0} onChange={(e) => changeTrack(item.id, { reverb: Number(e.target.value) })}/></label>
      <label>Track swing · {Math.round((item.swing ?? composition.swing ?? 0) * 100)}%<input type="range" min={0} max={0.5} step={0.05} value={item.swing ?? composition.swing ?? 0} onChange={(e) => changeTrack(item.id, { swing: Number(e.target.value) })}/></label>
      <label>Track humanize · {Math.round(item.humanize ?? composition.humanize ?? 0)}%<input type="range" min={0} max={100} step={5} value={item.humanize ?? composition.humanize ?? 0} onChange={(e) => changeTrack(item.id, { humanize: Number(e.target.value) })}/></label>
      {(item.swing !== undefined || item.humanize !== undefined) ? <button className="text-button" type="button" onClick={() => changeTrack(item.id, { swing: undefined, humanize: undefined })}>Use song groove</button> : null}
      <label className="song-builder-check"><input type="checkbox" checked={item.muted ?? false} onChange={(e) => changeTrack(item.id, { muted: e.target.checked })}/>Mute</label>
      <label className="song-builder-check"><input type="checkbox" checked={item.solo ?? false} onChange={(e) => changeTrack(item.id, { solo: e.target.checked })}/>Solo</label>
    </fieldset>)}</div><fieldset className="builder-master-bus"><legend>Master bus</legend><p>Shape the full arrangement before listening or exporting audio.</p><div className="song-builder-fields">
      <label>Low cut · {Math.round(composition.master?.lowCutHz ?? 20)} Hz<input type="range" min={20} max={250} step={5} value={composition.master?.lowCutHz ?? 20} onChange={(e) => changeMaster({ lowCutHz: Number(e.target.value) })}/></label>
      <label>Bass EQ · {(composition.master?.lowDb ?? 0).toFixed(0)} dB<input type="range" min={-12} max={12} step={1} value={composition.master?.lowDb ?? 0} onChange={(e) => changeMaster({ lowDb: Number(e.target.value) })}/></label>
      <label>Mid EQ · {(composition.master?.midDb ?? 0).toFixed(0)} dB<input type="range" min={-12} max={12} step={1} value={composition.master?.midDb ?? 0} onChange={(e) => changeMaster({ midDb: Number(e.target.value) })}/></label>
      <label>High EQ · {(composition.master?.highDb ?? 0).toFixed(0)} dB<input type="range" min={-12} max={12} step={1} value={composition.master?.highDb ?? 0} onChange={(e) => changeMaster({ highDb: Number(e.target.value) })}/></label>
      <label>Compression · {composition.master?.compression ?? 0}%<input type="range" min={0} max={100} step={5} value={composition.master?.compression ?? 0} onChange={(e) => changeMaster({ compression: Number(e.target.value) })}/></label>
      <label>Output · {(composition.master?.outputDb ?? 0).toFixed(0)} dB<input type="range" min={-12} max={6} step={1} value={composition.master?.outputDb ?? 0} onChange={(e) => changeMaster({ outputDb: Number(e.target.value) })}/></label>
      <label className="song-builder-check"><input type="checkbox" checked={composition.master?.limiter ?? false} onChange={(e) => changeMaster({ limiter: e.target.checked })}/>Enable peak limiter</label>
      <button className="btn" type="button" onClick={() => void analyzeMasterMix()}>Analyze rendered mix</button>
    </div><p role="status" aria-live="polite">{mixAnalysis || "Analysis measures sample peak, RMS level, and stereo fold-down. RMS is a simple level estimate, not broadcast LUFS."}</p></fieldset><div className="builder-mix-presets"><div className="song-builder-fields"><label>Mix preset name<input maxLength={60} value={mixPresetName} onChange={(event) => setMixPresetName(event.target.value)} placeholder="Balanced rehearsal" /></label><button className="btn" type="button" disabled={composition.tracks.length === 0} onClick={() => { const preset: TrackMixPreset = { id: crypto.randomUUID(), name: mixPresetName.trim() || `${song.title} mix`, tracks: composition.tracks.map((item) => ({ key: `${item.instrument}:${item.name}`, volume: item.volume ?? 1, pan: item.pan ?? 0, reverb: item.reverb ?? 0, muted: item.muted ?? false, solo: item.solo ?? false, sound: item.sound })) }; setMixPresets((current) => [...current, preset].slice(-24)); setMixPresetName(""); props.onMessage(`Saved mix preset “${preset.name}” in this browser.`); }}>Save current mix</button><button className="btn" type="button" onClick={() => onChange({ ...composition, tracks: composition.tracks.map((item) => ({ ...item, volume: 1, pan: 0, reverb: 0, muted: false, solo: false, sound: "clean" })) })}>Reset mix</button></div>{mixPresets.map((preset) => <div className="builder-inline-actions" key={preset.id}><strong>{preset.name}</strong><button className="btn" type="button" onClick={() => { const settings = new Map(preset.tracks.map((item) => [item.key, item])); onChange({ ...composition, tracks: composition.tracks.map((item) => { const saved = settings.get(`${item.instrument}:${item.name}`); return saved ? { ...item, volume: saved.volume, pan: saved.pan, reverb: saved.reverb, muted: saved.muted, solo: saved.solo, sound: saved.sound } : item; }) }); props.onMessage(`Applied ${preset.name}. Tracks without a matching name and instrument kept their current mix.`); }}>Apply</button><button className="text-button" type="button" onClick={() => setMixPresets((current) => current.filter((item) => item.id !== preset.id))}>Remove</button></div>)}</div></details>
    <details data-tool="arrange"><summary>Compare tracks · {section.title}</summary><p>Compare note and chord onsets side by side for the selected section. Matched onsets show where parts reinforce or share pitches.</p><div className="song-builder-fields"><label>Part A<select value={compareA?.id ?? ""} onChange={(event) => setCompareTrackA(event.target.value)}>{composition.tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Part B<select value={compareB?.id ?? ""} onChange={(event) => setCompareTrackB(event.target.value)}>{composition.tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="btn" type="button" disabled={!compareA} onClick={() => onChange({ ...composition, tracks: composition.tracks.map((item) => ({ ...item, solo: item.id === compareA.id })) })}>Solo {compareA?.name ?? "part A"}</button><button className="btn" type="button" disabled={!compareB} onClick={() => onChange({ ...composition, tracks: composition.tracks.map((item) => ({ ...item, solo: item.id === compareB.id })) })}>Solo {compareB?.name ?? "part B"}</button><button className="text-button" type="button" onClick={() => onChange({ ...composition, tracks: composition.tracks.map((item) => ({ ...item, solo: false })) })}>Clear solos</button></div>{compareA && compareB ? <div className="builder-track-compare-scroll"><table className="builder-track-compare"><thead><tr><th scope="col">Bar</th><th scope="col">{compareA.name}</th><th scope="col">{compareB.name}</th><th scope="col">Aligned onsets</th></tr></thead><tbody>{comparisonRows.map((row) => <tr key={row.index}><th scope="row">{row.index + 1}</th><td>{row.eventsA.length ? row.eventsA.map((item) => `${Number((item.startBeat + 1).toFixed(2))}: ${eventLabel(item)}`).join(" · ") : "—"}</td><td>{row.eventsB.length ? row.eventsB.map((item) => `${Number((item.startBeat + 1).toFixed(2))}: ${eventLabel(item)}`).join(" · ") : "—"}</td><td>{row.aligned ? `${row.aligned} · ${row.shared} shared pitch${row.shared === 1 ? "" : "es"}` : "No shared onset"}</td></tr>)}</tbody></table></div> : <p>Add a second track to compare parts.</p>}</details>
    <details data-tool="arrange"><summary>Section arrangement coach · {section.title}</summary><p>{section.kind === "chorus" ? "Choruses often benefit from a fuller bass and percussion foundation." : section.kind === "verse" ? "A lighter backing can leave room for the melody and lyrics." : section.kind === "bridge" ? "A bridge can create contrast with a thinner rhythm bed." : section.kind === "intro" || section.kind === "ending" ? "A restrained entrance or release can frame the song." : "Try a small level contrast to help this section read clearly."} Apply a mix shape that you can adjust afterward.</p><ul className="builder-section-density">{composition.tracks.map((item) => { const count = (section.measuresByTrack[item.id] ?? []).reduce((sum, bar) => sum + bar.events.filter((event) => event.kind !== "rest").length, 0); return <li key={item.id}><span>{item.name}</span><span>{count} written events · suggested level {Math.round(sectionShape(item) * 100)}%</span></li>; })}</ul><button className="btn" type="button" onClick={() => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, mixByTrack: Object.fromEntries(composition.tracks.map((trackItem) => [trackItem.id, { ...item.mixByTrack?.[trackItem.id], volume: sectionShape(trackItem) }])) } : item) })}>Apply {section.kind} mix shape</button></details>
    <details data-tool="arrange"><summary>Section mix automation · {section.title}</summary><p>Set a section-specific mix. Playback and full-song WAV export glide to these levels at the start of this section.</p><div className="builder-section-mix">{composition.tracks.map((item) => { const mix = section.mixByTrack?.[item.id] ?? {}; return <fieldset key={item.id}><legend>{item.name}</legend><label>Volume · {Math.round((mix.volume ?? item.volume ?? 1) * 100)}%<input type="range" min={0} max={1} step={0.05} value={mix.volume ?? item.volume ?? 1} onChange={(event) => changeSectionMix(item.id, "volume", Number(event.target.value))}/></label><label>Pan · {Math.round((mix.pan ?? item.pan ?? 0) * 100)}%<input type="range" min={-1} max={1} step={0.1} value={mix.pan ?? item.pan ?? 0} onChange={(event) => changeSectionMix(item.id, "pan", Number(event.target.value))}/></label><label>Reverb · {Math.round((mix.reverb ?? item.reverb ?? 0) * 100)}%<input type="range" min={0} max={1} step={0.05} value={mix.reverb ?? item.reverb ?? 0} onChange={(event) => changeSectionMix(item.id, "reverb", Number(event.target.value))}/></label></fieldset>; })}</div><button className="btn" type="button" disabled={!section.mixByTrack} onClick={() => onChange({ ...composition, sections: composition.sections.map((item) => { if (item.id !== section.id) return item; const mixByTrack = { ...item.mixByTrack }; delete mixByTrack[track.id]; return { ...item, mixByTrack: Object.keys(mixByTrack).length ? mixByTrack : undefined }; }) })}>Reset {track.name} section mix</button></details>
    <details data-tool="arrange"><summary>Track mix automation · {section.mixAutomation?.length ?? 0} points</summary><p>Set volume, pan, and reverb at a bar and beat. Choose a smooth ramp into the keyframe or keep the traditional hold-until-next-point behavior. Playback and WAV renders use the same curves.</p><div className="song-builder-fields"><label>Volume · {Math.round(automationVolume * 100)}%<input type="range" min={0} max={1} step={0.05} value={automationVolume} onChange={(event) => setAutomationVolume(Number(event.target.value))}/></label><label>Pan · {Math.round(automationPan * 100)}%<input type="range" min={-1} max={1} step={0.1} value={automationPan} onChange={(event) => setAutomationPan(Number(event.target.value))}/></label><label>Reverb · {Math.round(automationReverb * 100)}%<input type="range" min={0} max={1} step={0.05} value={automationReverb} onChange={(event) => setAutomationReverb(Number(event.target.value))}/></label><label>Transition into this point<select value={automationTransition} onChange={(event) => setAutomationTransition(event.target.value as "hold" | "linear")}><option value="linear">Smooth ramp</option><option value="hold">Hold, then change</option></select></label><button className="btn" type="button" onClick={saveAutomationPoint}>{automationAtPosition ? "Update" : "Add"} point at bar {measureIndex + 1}, beat {Number((startBeat + 1).toFixed(2))}</button></div>
      <SongBuilderMixAutomationLane points={section.mixAutomation ?? []} track={track} measures={Math.max(1, ...composition.tracks.map((item) => section.measuresByTrack[item.id]?.length ?? 0))} measureBeats={Array.from({ length: Math.max(1, ...composition.tracks.map((item) => section.measuresByTrack[item.id]?.length ?? 0)) }, (_, index) => section.measuresByTrack[track.id]?.[index]?.beats ?? measureQuarterBeats(section.timeSignature ?? composition.timeSignature))} onLocate={(index) => props.onLocate(section.id, track.id, index)} />
      {section.mixAutomation?.length ? <ol>{section.mixAutomation.map((point) => { const pointTrack = composition.tracks.find((item) => item.id === point.trackId); return <li key={point.id}><button className="text-button" type="button" onClick={() => props.onLocate(section.id, point.trackId, point.measure - 1)}>{pointTrack?.name ?? "Track"} · bar {point.measure}, beat {Number((point.beat + 1).toFixed(2))} · {point.transition === "linear" ? "smooth ramp" : "hold"}</button><button className="text-button" type="button" aria-label={`Remove mix automation at bar ${point.measure}, beat ${point.beat + 1}`} onClick={() => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, mixAutomation: item.mixAutomation?.filter((entry) => entry.id !== point.id) } : item) })}>Remove</button></li>; })}</ol> : <p>No automation points in this section.</p>}</details>
    <details data-tool="arrange"><summary>External MIDI CC and program changes · {section.midiAutomation?.length ?? 0} points</summary><p>These keyframes are written into downloaded MIDI files for external synths and DAWs. Volume, pan, expression, modulation, sustain, and reverb use standard MIDI controllers; program changes select a General MIDI sound.</p><div className="song-builder-fields"><label>Change<select value={midiAutomationKind} onChange={(event) => setMidiAutomationKind(event.target.value as SongMidiAutomationPoint["kind"])}><option value="program" disabled={track.instrument === "percussion"}>Instrument program</option><option value="volume">Volume · CC 7</option><option value="pan">Pan · CC 10</option><option value="expression">Expression · CC 11</option><option value="modulation">Modulation · CC 1</option><option value="sustain">Sustain pedal · CC 64</option><option value="reverb">Reverb send · CC 91</option></select></label><label>{midiAutomationKind === "program" ? "GM program · 0–127" : "Controller value · 0–127"}<input type="number" min={0} max={127} value={midiAutomationValue} onChange={(event) => setMidiAutomationValue(Math.max(0, Math.min(127, Number(event.target.value) || 0)))}/></label><button className="btn" type="button" disabled={track.instrument === "percussion" && midiAutomationKind === "program"} onClick={saveMidiAutomationPoint}>{midiAutomationAtPosition ? "Update" : "Add"} at bar {measureIndex + 1}, beat {Number((startBeat + 1).toFixed(2))}</button></div>{section.midiAutomation?.length ? <ol>{section.midiAutomation.map((point) => { const pointTrack = composition.tracks.find((item) => item.id === point.trackId); return <li key={point.id}><button className="text-button" type="button" onClick={() => props.onLocate(section.id, point.trackId, point.measure - 1)}>{pointTrack?.name ?? "Track"} · {point.kind} {point.value} · bar {point.measure}, beat {Number((point.beat + 1).toFixed(2))}</button><button className="text-button" type="button" aria-label={`Remove MIDI ${point.kind} automation at bar ${point.measure}, beat ${point.beat + 1}`} onClick={() => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, midiAutomation: item.midiAutomation?.filter((entry) => entry.id !== point.id) } : item) })}>Remove</button></li>; })}</ol> : <p>No MIDI controller changes in this section.</p>}</details>
    <details data-tool="compose"><summary>Lyric prosody and rhyme coach · {lyricProsody.words.length} words</summary>
      <p>Check syllable fit and stress against the melody, review line-ending rhymes, then correct pronunciations to match how you sing each word. The built-in rhyme list is approximate.</p>
      <p><strong>{lyricProsody.summary}</strong></p>
      {lyricProsody.words.length ? <ol className="builder-lyric-prosody">{lyricProsody.words.map((item, index) => <li key={`${item.word}-${index}`}><span><strong>{item.word}</strong><small>{item.estimatedSyllables} syllable{item.estimatedSyllables === 1 ? "" : "s"} · {item.stress}</small></span><span>Bar {item.measure} · beat {item.beat}</span>{item.suggestion ? <em>{item.suggestion}</em> : <small>Fits the estimated strong-beat pattern.</small>}</li>)}</ol> : null}
      {lyricProsody.rhymeLines.length ? <div className="builder-rhyme-guide"><strong>Line endings</strong><ul>{lyricProsody.rhymeLines.map((line) => <li key={line.line}>Line {line.line}: <b>{line.ending}</b>{line.rhymesWith.length ? ` · echoes line ${line.rhymesWith.join(", ")}` : line.suggestions.length ? ` · sound matches: ${line.suggestions.join(", ")}` : " · add a rhyme key below to group this ending"}</li>)}</ul></div> : null}
      {uniqueLyricWords.length ? <div className="builder-lyric-edits"><strong>Pronunciation and rhyme notes</strong><div>{uniqueLyricWords.map((item) => { const key = item.word.toLowerCase().replace(/[^a-z']/g, ""); const saved = composition.lyricPronunciations?.find((entry) => entry.word.toLowerCase().replace(/[^a-z']/g, "") === key); return <fieldset key={key}><legend>{item.word}</legend><label>Syllables<input type="number" min={1} max={12} value={saved?.syllables ?? item.estimatedSyllables} onChange={(event) => changeLyricPronunciation(item.word, { syllables: Math.max(1, Math.min(12, Number(event.target.value) || 1)) })}/></label><label>Word stress<select value={saved?.stress ?? item.stressValue} onChange={(event) => changeLyricPronunciation(item.word, { stress: event.target.value as "light" | "stressed" })}><option value="stressed">Stressed</option><option value="light">Light</option></select></label><label>Rhyme key<input maxLength={24} value={saved?.rhymeKey ?? item.rhymeKey ?? ""} placeholder="e.g. ight" onChange={(event) => changeLyricPronunciation(item.word, { rhymeKey: event.target.value.toLowerCase().trim() || undefined })}/></label></fieldset>; })}</div><small>Use the same short key for line endings that should rhyme. Your edits are saved with this composition.</small></div> : null}
      <button className="btn" type="button" disabled={!lyricProsody.notes || !section.lyrics?.trim()} onClick={() => { onChange(alignSectionLyrics(composition, section.id, track.id)); props.onMessage(`Aligned lyric words across ${track.name}'s notes. Review the syllable and stress suggestions.`); }}>Distribute lyric words across {track.name} notes</button>
    </details>
    {fretted ? <details data-tool="compose"><summary>Voice leading for {section.title}</summary><p>Choose playable chord shapes across the whole section, favoring small fret changes between consecutive chords.</p><button className="btn" type="button" disabled={!measures.some((bar) => bar.events.some((item) => item.kind === "chord"))} onClick={() => { onChange(optimizeSectionVoicings(composition, section.id, track.id)); props.onMessage(`Suggested connected chord voicings for ${track.name} in ${section.title}. Undo restores the previous shapes.`); }}>Optimize section voicings</button></details> : null}
    <details data-tool="practice"><summary>Practice a passage</summary><div className="song-builder-fields">
      <label className="song-builder-check"><input type="checkbox" checked={practice.enabled} onChange={(e) => onPractice({ ...practice, enabled: e.target.checked })}/>Use bars from the selected playback range</label>
      <label>Start bar<input type="number" min={1} value={practice.start} onChange={(e) => onPractice({ ...practice, start: number(e.target.value, 1, 32768, 1) })}/></label>
      <label>End bar<input type="number" min={practice.start} value={practice.end} onChange={(e) => onPractice({ ...practice, end: number(e.target.value, practice.start, 32768, practice.start) })}/></label>
      <label>Start beat<input type="number" min={1} max={16} step={0.25} value={practice.beat} onChange={(e) => onPractice({ ...practice, beat: number(e.target.value, 1, 16, 1) })}/></label>
      <label className="song-builder-check"><input type="checkbox" checked={practice.countIn} onChange={(e) => onPractice({ ...practice, countIn: e.target.checked })}/>Count in</label>
      <label>Increase each loop · %<input type="number" min={0} max={20} value={practice.increase} onChange={(e) => onPractice({ ...practice, increase: number(e.target.value, 0, 20, 0) })}/></label>
      <label>Maximum tempo · %<input type="number" min={50} max={200} value={practice.maximum} onChange={(e) => onPractice({ ...practice, maximum: number(e.target.value, 50, 200, 120) })}/></label>
      <label>Groove feel<select value={selectedFeel} onChange={(event) => { const feel = GROOVE_FEELS.find((item) => item.id === event.target.value); if (feel) onChange({ ...composition, swing: feel.swing, humanize: feel.humanize }); }}><option value="custom">Custom feel</option>{GROOVE_FEELS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Swing · {Math.round((composition.swing ?? 0) * 100)}%<input type="range" min={0} max={0.5} step={0.05} value={composition.swing ?? 0} onChange={(e) => onChange({ ...composition, swing: Number(e.target.value) })}/></label>
      <label>Humanize playback · {Math.round(composition.humanize ?? 0)}%<input type="range" min={0} max={100} step={5} value={composition.humanize ?? 0} onChange={(e) => onChange({ ...composition, humanize: Number(e.target.value) })}/></label>
    </div><p>Use Shift+click or drag across the bar buttons to select a passage. Click a grid position, then “Start here” to practice from that beat.</p></details>
    <details data-tool="export"><summary>Score layout and file exchange</summary><div className="song-builder-fields">
      <label>Measures per line<select value={score.barsPerLine} onChange={(e) => onScore({ ...score, barsPerLine: Number(e.target.value) })}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
      <label>PDF paper<select value={score.paper} onChange={(e) => onScore({ ...score, paper: e.target.value as ScoreSettings["paper"] })}><option value="letter">Letter</option><option value="a4">A4</option></select></label>
      <label>PDF orientation<select value={score.orientation} onChange={(e) => onScore({ ...score, orientation: e.target.value as ScoreSettings["orientation"] })}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
      <label>Instrument part<select value={score.trackId} onChange={(e) => onScore({ ...score, trackId: e.target.value })}><option value="">All tracks</option>{composition.tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="song-builder-check"><input type="checkbox" checked={score.diagrams} onChange={(e) => onScore({ ...score, diagrams: e.target.checked })}/>Include chord diagrams</label>
      <label className="song-builder-check"><input type="checkbox" checked={score.sectionBreaks} onChange={(e) => onScore({ ...score, sectionBreaks: e.target.checked })}/>Start sections on a new page</label>
      <label className="song-builder-check"><input type="checkbox" checked={section.pageBreak ?? false} onChange={(e) => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, pageBreak: e.target.checked } : item) })}/>Page break before this section</label><label className="song-builder-check"><input type="checkbox" checked={Boolean(measures[measureIndex]?.systemBreakBefore)} disabled={!measures[measureIndex]} onChange={(event) => onChange({ ...composition, sections: composition.sections.map((item) => item.id !== section.id ? item : { ...item, measuresByTrack: { ...item.measuresByTrack, [track.id]: (item.measuresByTrack[track.id] ?? []).map((bar, index) => index === measureIndex ? { ...bar, systemBreakBefore: event.target.checked || undefined } : bar) } }) })}/>Start a new notation line before bar {measureIndex + 1}</label>
      <button className="btn" type="button" onClick={() => props.onDownload("midi")}>Download MIDI</button><button className="btn" type="button" onClick={() => props.onDownload("musicxml")}>Download MusicXML</button>
      <button className="btn" type="button" onClick={() => props.onDownload("guitarpro")}>Download Guitar Pro</button><button className="btn" type="button" onClick={() => props.onDownload("chordpro")}>Download ChordPro</button>
      <label>Import Guitar Pro, MIDI, MusicXML, or ChordPro<input type="file" accept=".gp,.gp3,.gp4,.gp5,.gp6,.gp7,.gp8,.gpx,.mid,.midi,.musicxml,.xml,.mxl,.json,.cho,.chordpro,.pro,.txt" onChange={(e) => { const file = e.target.files?.[0]; if (file) props.onImport(file); e.target.value = ""; }}/></label>
      </div><p>Imports create a new song. Use Guitar Pro (.gp/.gpx), MusicXML (.xml/.musicxml/.mxl), MIDI format 0/1, portable composition JSON, or ChordPro/plain lyric charts (.cho/.pro/.txt) with inline chord labels such as [C]words [G]here. MIDI files carry routed tracks, programs, key and tempo changes, dynamics, articulation, pitch bends, and controller automation. Written navigation is exported as the performed sequence.</p><details className="builder-exchange-review"><summary>Compatibility review</summary><p>Check what the selected format can carry before downloading or sharing a copy.</p><label>Exchange format<select value={exchangeFormat} onChange={(event) => setExchangeFormat(event.target.value as SongExchangeFormat)}><option value="midi">MIDI</option><option value="musicxml">MusicXML</option><option value="guitarpro">Guitar Pro 7+</option><option value="chordpro">ChordPro</option><option value="portable">Portable composition JSON</option></select></label><ul>{compatibility.map((notice, index) => <li className={`builder-compatibility-${notice.level}`} key={`${exchangeFormat}-${index}`}>{notice.message}</li>)}</ul></details></details>
    <details data-tool="arrange"><summary>Version history and recovery</summary><div className="song-builder-fields"><label>Revision name<input maxLength={80} value={revisionName} onChange={(e) => setRevisionName(e.target.value)}/></label><button className="btn" type="button" onClick={() => { props.onRevision(revisionName.trim() || "Named revision"); setRevisionName(""); }}>Save revision</button></div><p>Recent autosaves and named revisions are kept with Song Library backups. Restoring a revision can be undone.</p><ul>{song.builderRevisions?.slice().reverse().map((revision) => <li key={revision.id}><button type="button" className="btn" onClick={() => props.onRestore(revision.composition)}>Restore {revision.name} · {new Date(revision.savedAt).toLocaleString()}</button></li>)}</ul></details>
    <SongBuilderHarmonyMap composition={composition} onLocate={(sectionId, trackId, measureIndex, eventId) => props.onLocate(sectionId, trackId, measureIndex, eventId)} />
    <details><summary>Melody and chord review · {harmonicClashes.length} suggestions</summary><p>Strong-beat notes a semitone or tone away from another track’s active chord are listed as possible clashes. Chromatic and passing tones may be intentional.</p>{harmonicClashes.length ? <ul className="builder-harmony-clashes">{harmonicClashes.slice(0, 80).map((clash) => <li key={`${clash.sectionId}:${clash.trackId}:${clash.eventId}`}><span><strong>{clash.sectionTitle} · bar {clash.measureIndex + 1}:</strong> {midiNoteLabel(clash.pitch)} over {clash.chord}</span><button className="btn" type="button" onClick={() => resolveHarmonicClash(clash)}>Try {midiNoteLabel(clash.suggestedPitch)}</button></li>)}</ul> : <p>No likely strong-beat clashes found.</p>}</details>
    {event?.kind === "chord" && fretted ? <details className="builder-comfort-suggestions" open><summary>Comfortable voicings · {chord}</summary><p>Suggestions favor a small fret stretch, lower hand position, and movement from the previous chord. They are ergonomic starting points; choose the shape that feels right for your hand.</p><div className="builder-inline-actions">{comfortShapes.map((shape, index) => <button className="btn" type="button" key={shape.frets.join("-")} onClick={() => changeEvent({ voicing: shape.frets, midiPitches: undefined })}><strong>{index === 0 ? "Easiest" : `Option ${index + 1}`}</strong><span>Position {shape.position || "open"} · stretch {shape.span} frets · move {shape.movement}</span></button>)}</div></details> : null}
    <details data-tool="compose"><summary>Score cleanup · {section.title}</summary><p>Reorder written events by onset for this part and section. This changes display order only; pitch, timing, and duration stay the same.</p><button className="btn" type="button" onClick={() => { const currentMeasures = section.measuresByTrack[track.id] ?? []; const sorted = currentMeasures.map((bar) => ({ ...bar, events: [...bar.events].sort((left, right) => left.startBeat - right.startBeat || left.durationBeats - right.durationBeats) })); onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, measuresByTrack: { ...item.measuresByTrack, [track.id]: sorted } } : item) }); props.onMessage(`Sorted ${track.name} events by onset in ${section.title}.`); }}>Sort events by onset</button><p>Use Composition checks below to jump to gaps, overlaps, out-of-range notes, and unplayable voicings. Empty bars in an otherwise written part are flagged so you can add notes or mark the silence with a rest.</p></details>
    <details><summary>Composition checks · {issues.length} {issues.length === 1 ? "note" : "notes"}</summary>{issues.length ? <ul>{issues.slice(0, 100).map((issue, i) => <li key={i}><button type="button" className="text-button" onClick={() => props.onLocate(issue.sectionId, issue.trackId, issue.measureIndex)}>{issue.message}</button></li>)}</ul> : <p>No rhythm gaps, timing, overlap, pitch-range, voicing, or cross-track unison issues found.</p>}</details>
    <SongBuilderReviewThreads composition={composition} section={section} trackId={track.id} trackName={track.name} measureIndex={measureIndex} eventId={event?.id ?? ""} onChange={onChange} onLocate={props.onLocate} />
  </section>;
}
