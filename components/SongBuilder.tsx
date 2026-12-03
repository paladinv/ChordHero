"use client";

import SongBuilderTimeline from "./SongBuilderTimeline";
import SongBuilderPianoRoll from "./SongBuilderPianoRoll";
import SongBuilderAccessibleScore from "./SongBuilderAccessibleScore";
import SongBuilderStageMode from "./SongBuilderStageMode";
import SongBuilderStudio, { type BuilderWorkspace } from "./SongBuilderStudio";
import SongBuilderRecorder from "./SongBuilderRecorder";
import SongBuilderReferenceTracks from "./SongBuilderReferenceTracks";
import SongTempoAutomationLane from "./SongTempoAutomationLane";
import SongBuilderFeedback from "./SongBuilderFeedback";
import SongBuilderCommandPalette, { type SongBuilderCommand } from "./SongBuilderCommandPalette";
import SongBuilderChartCapture from "./SongBuilderChartCapture";
import { readPortableSong, writeAcrossBars } from "@/lib/songBuilderStudio";
import { extractMusicXml } from "@/lib/songBuilderZip";
import SongBuilderTools, { type PracticeSettings, type ScoreSettings } from "./SongBuilderTools";
import { createTemplate, suggestHarmonicChords, syncLinkedSections, transposeSectionToKey, TEMPLATES, type BuilderTemplate } from "@/lib/songBuilderEditing";
import { exportMidi, exportMusicXml, importMidi, importMusicXml } from "@/lib/songBuilderExchange";
import { exportGuitarProFromMusicXml, importGuitarPro } from "@/lib/songBuilderGuitarPro";
import { exportChordPro } from "@/lib/songBuilderChordPro";
import { exportNashvilleChart, type NashvilleChartMode } from "@/lib/songBuilderNashville";
import { parseChordChart } from "@/lib/songBuilderTextImport";
import LocalizedCopy from "./LocalizedCopy";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { CHORD_LOOKUP } from "@/lib/chords";
import { SONG_INSTRUMENTS, addSectionBookmark, deleteSectionBookmark, normalizeComposition, createManualSong, readSongLibraryState, writeSongLibraryState, type LibrarySong, type SongComposition, type SongCompositionEvent, type SongCompositionMeasure, type SongCompositionSection, type SongCompositionTrack, type SongInstrument, type SongLibraryState, type SongSection } from "@/lib/songLibrary";
import { barBeatSeconds, barSecondsBeat, addCompositionMeasure, addCompositionSection, addCompositionTrack, addOrRemoveEvent, buildSongTimeline, createSongComposition, defaultBeatGrouping, duplicateCompositionSection, measureClickCount, measureCount, measureQuarterBeats, measureStepCount, meterParts, midiNoteLabel, parseBeatGrouping, parseTuningNotes, removeCompositionMeasure, removeCompositionSection, removeCompositionTrack, reorderCompositionSection, resolveSongMixAt, SONG_BUILDER_DRUMS, songBuilderDrumName, SONG_BUILDER_KEYS, SONG_BUILDER_METERS, SONG_BUILDER_SUBDIVISIONS, SONG_BUILDER_TUNINGS, updateTrackTuning, writtenPitchOffset, type SongTimeline, type TimelineBar } from "@/lib/songBuilder";
import { createSongBuilderAudio, type SongBuilderAudio } from "@/lib/songBuilderAudio";
import { defaultSongBuilderSoundFontProgram, loadSongBuilderSoundFont } from "@/lib/songBuilderSoundfont";
import { songTrackMidiChannel } from "@/lib/songBuilderMidi";
import type { SharedRehearsalClock } from "@/lib/songLibraryRehearsalClock";
import { BUILDER_SHEET_HEIGHT, BUILDER_SHEET_WIDTH, canvasPng, canvasesPdf, drawNotationPage, makeLongPng, renderNotationPages, renderLeadSheetPages, notationPageGroups, type NotationView } from "@/lib/songBuilderExport";

type PlaybackState = "idle" | "loading" | "count-in" | "playing" | "paused" | "finished";
type PlaybackPosition = { barIndex: number; sectionId: string; measureIndex: number; fraction: number; beat: number };
type MeterCue = { at: number; accent: boolean };
type MidiAutomationCue = { at: number; trackId: string; channel: number; kind: "program" | "volume" | "pan" | "expression" | "modulation" | "sustain" | "reverb"; value: number };
type MidiOutputLike = { id: string; name?: string; state?: string; send: (data: number[], timestamp?: number) => void; clear?: () => void };
type MidiInputLike = { id: string; name?: string; state?: string; onmidimessage: ((event: { data: Uint8Array }) => void) | null };
type MidiAccessOutputLike = { outputs: { values: () => IterableIterator<MidiOutputLike> }; inputs: { values: () => IterableIterator<MidiInputLike> }; onstatechange: (() => void) | null };
type MidiCaptureInput = { sectionId: string; trackId: string; measureIndex: number; startBeat: number; startedAt: number; bpm: number; velocity: number };
type MidiCaptureContext = { sectionId: string; trackId: string; measureIndex: number; selectedBeat: number; duration: number; playbackState: PlaybackState; position: PlaybackPosition | null; bpm: number };
type PendingImportReview = { fileName: string; title: string; artist: string; composition: SongComposition; warnings: string[]; builderPhrases?: LibrarySong["builderPhrases"]; builderArrangements?: LibrarySong["builderArrangements"]; builderPartVariations?: LibrarySong["builderPartVariations"] };

const UID = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const safeName = (value: string) => value.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "chord-hero-song";
const DURATIONS = [
  { value: 1, label: "Quarter" },
  { value: 0.5, label: "Eighth" },
  { value: 1 / 3, label: "Triplet eighth" },
  { value: 0.25, label: "Sixteenth" },
  { value: 2, label: "Half" },
  { value: 4, label: "Whole" },
  { value: 1.5, label: "Dotted quarter" },
  { value: 0.75, label: "Dotted eighth" },
  { value: 0.4, label: "Quintuplet eighth" },
  { value: 2 / 7, label: "Septuplet eighth" },
];
const INSTRUMENTS: SongInstrument[] = SONG_INSTRUMENTS;
const isFrettedInstrument = (instrument: SongInstrument) => instrument === "guitar" || instrument === "ukulele" || instrument === "bass";
const instrumentLabel = (instrument: SongInstrument) => ({ "alto-sax": "Alto sax", "ukulele": "Ukulele", "vocals": "Vocals" } as Partial<Record<SongInstrument, string>>)[instrument] ?? instrument[0].toUpperCase() + instrument.slice(1);

function libraryVoicing(track: SongCompositionTrack, chord: string): Array<number | null> | undefined {
  const isStandardGuitar = track.instrument === "guitar" && track.tuning.join(",") === "40,45,50,55,59,64";
  return isStandardGuitar ? CHORD_LOOKUP.get(chord)?.frets.map((fret) => fret < 0 ? null : fret) : undefined;
}

function createMeasures(count: number): SongCompositionMeasure[] {
  return Array.from({ length: count }, (_, index) => ({ id: UID(`measure-${index + 1}`), events: [] }));
}

function compositionFromSong(song: LibrarySong): SongComposition {
  if (song.composition) return song.composition;
  const composition = createSongComposition(song.key || "C", song.bpm || 90, song.timeSignature || "4/4");
  const track = composition.tracks[0];
  const importedSections = song.sections.length ? song.sections : [{ id: UID("section"), title: "Verse", blocks: [] as SongSection["blocks"] }];
  composition.sections = importedSections.slice(0, 64).map((source, sectionIndex) => {
    const chords = source.blocks.filter((block) => block.type === "chords").flatMap((block) => block.chords ?? []).slice(0, 128);
    const count = Math.max(4, chords.length);
    const measures = createMeasures(count);
    chords.forEach((chord, index) => { measures[index].events.push({ id: UID("event"), kind: "chord", chord, startBeat: 0, durationBeats: measureQuarterBeats(song.timeSignature || "4/4") }); });
    const lyrics = source.blocks.filter((block) => block.type === "lyrics").map((block) => block.text ?? "").join("\n");
    const notes = source.blocks.filter((block) => block.type === "annotation").map((block) => block.text ?? "").join("\n");
    return {
      id: source.id || UID(`section-${sectionIndex + 1}`), title: source.title || `Section ${sectionIndex + 1}`, kind: source.kind || "other", repeats: 1,
      lyrics, notes, measuresByTrack: { [track.id]: measures },
    };
  });
  return composition;
}

function librarySections(composition: SongComposition): SongSection[] {
  return composition.sections.map((section) => {
    const chords = composition.tracks.flatMap((track) => section.measuresByTrack[track.id] ?? [])
      .flatMap((measure) => measure.events.filter((event) => event.kind === "chord").map((event) => event.chord ?? ""))
      .filter(Boolean);
    const tabTracks = composition.tracks.filter((track) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.kind === "note")));
    const tabLines = tabTracks.map((track) => {
      const notes = (section.measuresByTrack[track.id] ?? []).flatMap((measure) => measure.events.filter((event) => event.kind === "note").map((event) => event.string ? `s${event.string}f${event.fret}` : `midi:${event.midiPitches?.map((pitch) => track.instrument === "percussion" ? songBuilderDrumName(pitch) : String(pitch)).join("+") ?? "?"}`));
      return `${track.name}: ${notes.join(" ")}`;
    });
    return {
      id: section.id,
      title: section.title,
      kind: section.kind,
      blocks: [
        ...(section.lyrics?.trim() ? [{ type: "lyrics" as const, text: section.lyrics.trim() }] : []),
        ...(chords.length ? [{ type: "chords" as const, chords }] : []),
        ...(tabLines.length ? [{ type: "tab" as const, lines: tabLines }] : []),
        ...(section.notes?.trim() ? [{ type: "annotation" as const, text: section.notes.trim() }] : []),
      ],
    };
  });
}

function eventAtStep(measure: SongCompositionMeasure | undefined, step: number, subdivision: number) {
  if (!measure) return undefined;
  const beat = step * 4 / subdivision;
  return measure.events.find((event) => Math.abs(event.startBeat - beat) < 0.0001);
}

function timelineMetronome(timeline: SongTimeline): MeterCue[] {
  return timeline.bars.flatMap((bar) => {
    const { denominator } = meterParts(bar.meter);
    const pulseBeats = 4 / denominator;
    const groupStarts = new Set<number>();
    let unit = 0;
    for (const group of bar.beatGrouping) { groupStarts.add(unit); unit += group; }
    return Array.from({ length: measureClickCount(bar.meter) }, (_, index) => ({ at: bar.startsAt + barBeatSeconds(bar, index * pulseBeats), accent: groupStarts.has(index) })).filter((cue) => cue.at >= 0 && cue.at < bar.startsAt + bar.duration - 0.00001);
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function SongBuilder() {
  const [workspace,setWorkspace] = useState<BuilderWorkspace>("compose");
  const [libraryOpen,setLibraryOpen] = useState(false);
  const [commandsOpen,setCommandsOpen] = useState(false);
  const [pendingImport,setPendingImport] = useState<PendingImportReview | null>(null);
  const importReviewRef = useRef<HTMLElement | null>(null);
  const importFocusRef = useRef<HTMLElement | null>(null);
  const [guideStep,setGuideStep] = useState<number|null>(null);
  const guidedSongRef = useRef("");
  const scoreDragRef = useRef<number|null>(null);
  const scoreRangeSelectedRef = useRef(false);
  const [template, setTemplate] = useState<BuilderTemplate>("Blank");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedBeat, setSelectedBeat] = useState(0);
  const [keyboardGridStep, setKeyboardGridStep] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [stageMode, setStageMode] = useState(false);
  const [stageAutoFollow, setStageAutoFollow] = useState(true);
  const [stageFootswitchPitch, setStageFootswitchPitch] = useState(60);
  const [stageFootswitchAction, setStageFootswitchAction] = useState<"play-pause" | "next-page">("play-pause");
  const [practice, setPractice] = useState<PracticeSettings>({ enabled: false, start: 1, end: 4, beat: 1, countIn: true, increase: 0, maximum: 120 });
  const [score, setScore] = useState<ScoreSettings>({ barsPerLine: 4, trackId: "", diagrams: false, sectionBreaks: false, paper: "letter", orientation: "landscape" });
  const historyRef = useRef(new Map<string, { past: LibrarySong[]; future: LibrarySong[] }>());
  const [, setHistoryTick] = useState(0);
  const practiceRef = useRef(practice);
  const playbackTempoRef = useRef(100);
  const rangeAnchorRef = useRef<number | null>(null);
  const appliedSharedClockRef = useRef("");
  useEffect(() => { practiceRef.current = practice; }, [practice]);
  const [library, setLibrary] = useState<SongLibraryState | null>(null);
  const libraryRef = useRef<SongLibraryState | null>(null);
  const [selectedSongId, setSelectedSongId] = useState("");
  const [activeSectionId, setActiveSectionId] = useState("");
  const [activeTrackId, setActiveTrackId] = useState("");
  const [activeMeasureIndex, setActiveMeasureIndex] = useState(0);
  const [newTitle, setNewTitle] = useState("");
  const [newArtist, setNewArtist] = useState("");
  const [chordChartDraft, setChordChartDraft] = useState("");
  const [cueDraft, setCueDraft] = useState("");
  const [titleDraft, setTitleDraft] = useState("");
  const [artistDraft, setArtistDraft] = useState("");
  const [eventMode, setEventMode] = useState<"chord" | "note" | "rest">("chord");
  const [chordQuery, setChordQuery] = useState("C");
  const [voicingDraft, setVoicingDraft] = useState<Array<number | null>>([]);
  const [voicingEdited, setVoicingEdited] = useState(false);
  const [noteString, setNoteString] = useState(1);
  const [noteFret, setNoteFret] = useState(0);
  const [midiPitchDraft, setMidiPitchDraft] = useState(60);
  const [duration, setDuration] = useState(1);
  const [accentNext, setAccentNext] = useState(false);
  const [playbackState, setPlaybackState] = useState<PlaybackState>("idle");
  const playbackStateRef = useRef<PlaybackState>("idle");
  const [playbackPosition, setPlaybackPosition] = useState<PlaybackPosition | null>(null);
  const [countIn, setCountIn] = useState(0);
  const [playbackScope, setPlaybackScope] = useState("song");
  const [previewScope, setPreviewScope] = useState("song");
  const [leadChartMode, setLeadChartMode] = useState<NashvilleChartMode>("chords");
  const [leadChordTrackId, setLeadChordTrackId] = useState("");
  const [playbackTempo, setPlaybackTempo] = useState(100);
  const [hearTracks, setHearTracks] = useState(true);
  const [metronome, setMetronome] = useState(true);
  const [loop, setLoop] = useState(false);
  const [midiOutputs, setMidiOutputs] = useState<Array<{ id: string; name: string }>>([]);
  const [midiOutputId, setMidiOutputId] = useState("");
  const [midiInputs, setMidiInputs] = useState<Array<{ id: string; name: string }>>([]);
  const [midiInputId, setMidiInputId] = useState("");
  const [midiInputArmed, setMidiInputArmed] = useState(false);
  const [midiInputMode, setMidiInputMode] = useState<"step" | "live">("step");
  const [midiInputQuantize, setMidiInputQuantize] = useState(0.25);
  const [midiConnectionRevision, setMidiConnectionRevision] = useState(0);
  const [midiClockEnabled, setMidiClockEnabled] = useState(false);
  const [midiNotesEnabled, setMidiNotesEnabled] = useState(false);
  const [notationView, setNotationView] = useState<NotationView>("tab");
  const [page, setPage] = useState(0);
  const [customTuningDraft, setCustomTuningDraft] = useState("");
  const [mapQuery, setMapQuery] = useState("");
  const [message, setMessage] = useState("");
  const [saveMessage, setSaveMessage] = useState("Changes save on this device.");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<SongBuilderAudio | null>(null);
  const timerRef = useRef<number | null>(null);
  const timelineRef = useRef<SongTimeline | null>(null);
  const liveTracksRef = useRef<SongCompositionTrack[]>([]);
  const livePlaybackTracksRef = useRef<SongCompositionTrack[]>([]);
  const liveSectionsRef = useRef<SongCompositionSection[]>([]);
  const playbackMixSectionRef = useRef("");
  const playbackMixFingerprintRef = useRef("");
  const metronomeCuesRef = useRef<MeterCue[]>([]);
  const midiClockCuesRef = useRef<MeterCue[]>([]);
  const midiAutomationCuesRef = useRef<MidiAutomationCue[]>([]);
  const nextMidiAutomationRef = useRef(0);
  const nextMidiClockRef = useRef(0);
  const midiOutputRef = useRef<MidiOutputLike | null>(null);
  const midiProgrammedRef = useRef(new Set<string>());
  const midiBendConfiguredRef = useRef(new Set<string>());
  const midiAccessRef = useRef<MidiAccessOutputLike | null>(null);
  const midiInputContextRef = useRef<MidiCaptureContext | null>(null);
  const midiCaptureNotesRef = useRef(new Map<string, MidiCaptureInput>());
  const captureMidiNoteRef = useRef<((note: { pitch: number | number[]; startBeat: number; durationBeats: number; velocity: number; sectionId: string; trackId: string; measureIndex: number }) => void) | null>(null);
  const startedAtRef = useRef(0);
  const countInStartRef = useRef(0);
  const countInSecondsRef = useRef(0);
  const countInBeatDurationRef = useRef(0);
  const savedCountRemainingRef = useRef(0);
  const pausedElapsedRef = useRef(0);
  const nextEventRef = useRef(0);
  const nextClickRef = useRef(0);
  const lastCountBeatRef = useRef(-1);
  const lastPositionAtRef = useRef(0);
  const lastLoopRef = useRef(0);
  const playbackOptionsRef = useRef({ hearTracks, metronome, loop, midiNotesEnabled, midiClockEnabled });
  const recordingLoopRef = useRef<boolean | null>(null);

  function changePlaybackState(next: PlaybackState) {
    playbackStateRef.current = next;
    setPlaybackState(next);
  }

  useEffect(() => { playbackOptionsRef.current = { hearTracks, metronome, loop, midiNotesEnabled, midiClockEnabled }; }, [hearTracks, metronome, loop, midiNotesEnabled, midiClockEnabled]);

  function refreshMidiPorts(access: MidiAccessOutputLike) {
    const outputs = [...access.outputs.values()].filter((port) => port.state !== "disconnected");
    const inputs = [...access.inputs.values()].filter((port) => port.state !== "disconnected");
    setMidiOutputs(outputs.map((port) => ({ id: port.id, name: port.name || "MIDI device" })));
    setMidiInputs(inputs.map((port) => ({ id: port.id, name: port.name || "MIDI keyboard" })));
    setMidiOutputId((current) => outputs.some((port) => port.id === current) ? current : outputs[0]?.id ?? "");
    setMidiInputId((current) => inputs.some((port) => port.id === current) ? current : inputs[0]?.id ?? "");
    setMidiConnectionRevision((current) => current + 1);
  }

  async function connectMidiOutput() {
    const request = (navigator as Navigator & { requestMIDIAccess?: (options?: { sysex: boolean }) => Promise<MidiAccessOutputLike> }).requestMIDIAccess;
    if (!request) { setMessage("MIDI output is unavailable here. Try a Chromium browser on HTTPS or localhost."); return; }
    try {
      const access = await request.call(navigator, { sysex: false });
      access.onstatechange = () => refreshMidiPorts(access);
      midiAccessRef.current = access;
      refreshMidiPorts(access);
      setMessage("MIDI devices are ready. Choose an output for playback or arm an input for note entry.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not connect to MIDI output."); }
  }

  async function connectMidiInput() {
    const request = (navigator as Navigator & { requestMIDIAccess?: (options?: { sysex: boolean }) => Promise<MidiAccessOutputLike> }).requestMIDIAccess;
    if (!request) { setMessage("MIDI input is unavailable here. Try a Chromium browser on HTTPS or localhost."); return; }
    try {
      const access = await request.call(navigator, { sysex: false });
      access.onstatechange = () => refreshMidiPorts(access);
      midiAccessRef.current = access;
      refreshMidiPorts(access);
      setMessage("MIDI input is ready. Select your keyboard, then arm step entry or live recording.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not connect to MIDI input."); }
  }

  function selectedMidiOutput() {
    const access = midiAccessRef.current;
    const output = access ? [...access.outputs.values()].find((port) => port.id === midiOutputId && port.state !== "disconnected") : undefined;
    midiOutputRef.current = output ?? null;
    return midiOutputRef.current;
  }

  function flushMidiOutput(sendStop = true) {
    const output = midiOutputRef.current;
    if (!output) return;
    try { output.clear?.(); for (let channel = 0; channel < 16; channel += 1) { output.send([0xb0 | channel, 123, 0]); output.send([0xe0 | channel, 0, 64]); } if (sendStop && midiClockEnabled) output.send([0xfc]); } catch { /* device disconnected */ }
    midiProgrammedRef.current.clear();
    midiBendConfiguredRef.current.clear();
  }

  useEffect(() => {
    try { if (!localStorage.getItem("chord-builder-guide-seen")) setGuideStep(0); } catch {}
    const stored = readSongLibraryState();
    libraryRef.current = stored;
    setLibrary(stored);
    let lastSong="";try{lastSong=localStorage.getItem("chord-builder-last-song")??"";}catch{}
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("songId") || lastSong;
    const requestedSong = requested ? stored.songs.find((song) => song.id === requested) : undefined;
    const first = requestedSong ?? stored.songs.slice().reverse().find((song) => song.composition) ?? stored.songs.find((song) => song.origin === "manual");
    if (first) {
      setSelectedSongId(first.id);
      const requestedSection = first.composition?.sections.find((section) => section.id === params.get("sectionId"));
      setActiveSectionId(requestedSection?.id ?? first.composition?.sections[0]?.id ?? "");
      setActiveTrackId(first.composition?.tracks[0]?.id ?? "");
      const requestedMeasure = Number(params.get("measure"));
      const requestedMeasureCount = requestedSection ? Math.max(0, ...Object.values(requestedSection.measuresByTrack).map((items) => items.length)) : 0;
      if (requestedSection && Number.isInteger(requestedMeasure) && requestedMeasure > 0) setActiveMeasureIndex(Math.max(0, Math.min(requestedMeasureCount - 1, requestedMeasure - 1)));
    }
  }, []);

  useEffect(()=>{if(selectedSongId)try{localStorage.setItem("chord-builder-last-song",selectedSongId);}catch{}},[selectedSongId]);

  const songs = useMemo(() => (library?.songs ?? []).filter((song) => song.origin === "manual" || Boolean(song.composition)).slice().reverse(), [library]);
  const song = songs.find((item) => item.id === selectedSongId);
  const composition = song?.composition;
  const recordingSignature=useMemo(()=>composition?JSON.stringify(normalizeComposition(composition)):"",[composition]);
  const section = composition?.sections.find((item) => item.id === activeSectionId) ?? composition?.sections[0];
  const track = composition?.tracks.find((item) => item.id === activeTrackId) ?? composition?.tracks[0];
  const selectedSongIdValue = song?.id ?? "";
  const selectedSongTitle = song?.title ?? "";
  const selectedSongArtist = song?.artist ?? "";
  const selectedTrackId = track?.id ?? "";
  const selectedTrackTuning = track?.tuning.map(midiNoteLabel).join(" ") ?? "";
  const selectedTrackTuningKey = track?.tuning.join(",") ?? "";
  const selectedTrackCapo = track?.capo ?? 0;
  const matchingTuningPreset = track ? SONG_BUILDER_TUNINGS[track.instrument].find((preset) => preset.midi.join(",") === track.tuning.join(",")) : undefined;
  const isCustomTuning = Boolean(track && (track.tuningLabel.startsWith("Custom") || !matchingTuningPreset));
  const sectionMeasures = section && track ? section.measuresByTrack[track.id] ?? [] : [];
  const songBookmarks = library?.sectionBookmarks.filter((item) => item.songId === song?.id) ?? [];
  const mapItems = useMemo(() => {
    if (!composition) return [] as Array<{ sectionId: string; sectionTitle: string; kind: string; trackId: string; measureIndex: number; summary: string }>;
    const query = mapQuery.trim().toLowerCase();
    return composition.sections.flatMap((item) => Array.from({ length: measureCount(item) }, (_, measureIndex) => {
      const parts = composition.tracks.map((part) => ({ trackId: part.id, text: (item.measuresByTrack[part.id]?.[measureIndex]?.events ?? []).map((event) => event.kind === "chord" ? event.chord ?? "chord" : event.kind === "rest" ? "rest" : event.lyric || (event.midiPitches?.map(midiNoteLabel).join(" ") ?? `${event.string ?? ""}:${event.fret ?? ""}`)).join(" · ") }));
      const barSummary = parts.map((part) => part.text).filter(Boolean).join(" · ");
      const matchingPart = query ? parts.find((part) => part.text.toLowerCase().includes(query)) : undefined;
      return { sectionId: item.id, sectionTitle: item.title, kind: item.kind, trackId: matchingPart?.trackId ?? track?.id ?? composition.tracks[0]?.id ?? "", measureIndex, summary: barSummary || "Empty bar", searchText: `${item.title} ${item.kind} ${item.notes ?? ""} ${item.lyrics ?? ""} ${barSummary}`.toLowerCase() };
    })).filter((item) => !query || item.searchText.includes(query)).slice(0, query ? 80 : 16);
  }, [composition, mapQuery, track?.id]);
  const activeMeasure = sectionMeasures[activeMeasureIndex];
  const meter = section?.timeSignature || composition?.timeSignature || "4/4";
  const stepCount = Math.max(1,Math.ceil((activeMeasure?.beats??measureQuarterBeats(meter))*(composition?.subdivision??8)/4));
  const queryChords = useMemo(() => [...CHORD_LOOKUP.keys()].filter((name) => name.toLowerCase().includes(chordQuery.trim().toLowerCase())).slice(0, 16), [chordQuery]);
  const displayedVoicing = track ? (voicingEdited
    ? Array.from({ length: track.tuning.length }, (_, index) => voicingDraft[index] ?? null)
    : libraryVoicing(track, chordQuery)) : undefined;
  const notationTimeline = useMemo(() => song ? buildSongTimeline(song, previewScope === "song" ? undefined : previewScope) : { bars: [], events: [], duration: 0 }, [song, previewScope]);
  const playbackTimeline = useMemo(() => song ? buildSongTimeline(song, playbackScope === "song" ? undefined : playbackScope) : { bars: [], events: [], duration: 0 }, [song, playbackScope]);
  const midiPlaybackBar = playbackPosition ? playbackTimeline.bars[playbackPosition.barIndex] : undefined;
  midiInputContextRef.current = { sectionId: section?.id ?? "", trackId: track?.id ?? "", measureIndex: activeMeasureIndex, selectedBeat, duration, playbackState, position: playbackPosition, bpm: (midiPlaybackBar?.bpm ?? section?.bpm ?? composition?.bpm ?? 90) * playbackTempo / 100 };
  const feedbackBar = playbackPosition ? playbackTimeline.bars.find((item) => item.index === playbackPosition.barIndex) : undefined;
  const playbackSection = playbackPosition ? composition?.sections.find((item) => item.id === playbackPosition.sectionId) : undefined;
  const feedbackSection = composition?.sections.find((item) => item.id === (feedbackBar?.sectionId ?? section?.id));
  const activeArrangementCue = playbackPosition ? playbackSection?.cues?.filter((cue) => cue.measure < playbackPosition.measureIndex + 1 || cue.measure === playbackPosition.measureIndex + 1 && cue.beat <= playbackPosition.beat + 1.0001).at(-1) : undefined;
  const feedbackTime = feedbackBar && playbackPosition ? feedbackBar.startsAt + barBeatSeconds(feedbackBar, playbackPosition.beat) : 0;
  const feedbackCue = feedbackBar ? feedbackBar.events.filter((cue) => cue.pitches.length && cue.track.instrument !== "percussion" && !cue.track.muted && (!composition?.tracks.some((item) => item.solo) || cue.track.solo)).sort((left, right) => left.at - right.at).find((cue) => cue.at + cue.duration >= feedbackTime - 0.08) : undefined;
  const notationPages = useMemo(() => song ? notationPageGroups(song, notationTimeline.bars, notationView, score) : [], [song, notationTimeline.bars, notationView, score]);
  const pageCount = Math.max(1, notationPages.length);
  const followPage = playbackPosition && ["playing", "count-in", "paused"].includes(playbackState) ? notationPages.findIndex((blocks) => blocks.some((block) => block.bars.some((bar) => bar.index === playbackPosition.barIndex))) : -1;
  const boundedPage = Math.max(0, Math.min(followPage >= 0 ? followPage : page, pageCount - 1));
  const stageNotationPages = useMemo(() => song ? notationPageGroups(song, playbackTimeline.bars, notationView, score) : [], [song, playbackTimeline.bars, notationView, score]);
  const stagePageCount = Math.max(1, stageNotationPages.length);
  const stageFollowPage = playbackPosition && ["playing", "count-in", "paused"].includes(playbackState) ? stageNotationPages.findIndex((blocks) => blocks.some((block) => block.bars.some((bar) => bar.index === playbackPosition.barIndex))) : -1;
  const stagePage = Math.max(0, Math.min(stagePageCount - 1, stageAutoFollow && stageFollowPage >= 0 ? stageFollowPage : page));
  const previewPosition = playbackPosition && playbackScope === previewScope ? playbackPosition : null;
  const availableInstruments = composition && composition.tracks.length >= 15 ? [] : INSTRUMENTS;

  useEffect(() => {
    if (track?.instrument === "percussion") { setEventMode("note"); setMidiPitchDraft(36); }
  }, [selectedTrackId, track?.instrument]);
  useEffect(() => {
    if (pendingImport) importReviewRef.current?.focus();
    else if (importFocusRef.current) { importFocusRef.current.focus(); importFocusRef.current = null; }
  }, [pendingImport]);

  useEffect(() => {
    setTitleDraft(selectedSongTitle);
    setArtistDraft(selectedSongArtist);
  }, [selectedSongIdValue, selectedSongTitle, selectedSongArtist]);

  useEffect(() => {
    setCustomTuningDraft(selectedTrackTuning);
  }, [selectedTrackId, selectedTrackTuning]);

  useEffect(() => {
    setVoicingEdited(false);
    setVoicingDraft([]);
  }, [chordQuery, selectedTrackId, selectedTrackTuningKey, selectedTrackCapo]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !song) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    try {
      const pageCanvas = drawNotationPage(song, notationTimeline.bars, notationView, boundedPage, previewPosition, score);
      canvas.width = BUILDER_SHEET_WIDTH;
      canvas.height = BUILDER_SHEET_HEIGHT;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(pageCanvas, 0, 0);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not draw the notation preview.");
    }
  }, [song, notationTimeline, notationView, boundedPage, previewPosition, score]);

  function stopClock() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
  }

  function stopPlayback() {
    stopClock();
    audioRef.current?.stop();
    flushMidiOutput();
    changePlaybackState("idle");
    setPlaybackPosition(null);
    setCountIn(0);
    timelineRef.current = null;
    nextEventRef.current = 0;
    nextClickRef.current = 0;
    nextMidiClockRef.current = 0;
    lastLoopRef.current = 0;
    savedCountRemainingRef.current = 0;
    pausedElapsedRef.current = 0;
  }

  function stopRecordingPlayback() {
    stopPlayback();
    if (recordingLoopRef.current !== null) {
      const restoreLoop = recordingLoopRef.current;
      recordingLoopRef.current = null;
      playbackOptionsRef.current = { ...playbackOptionsRef.current, loop: restoreLoop };
      setLoop(restoreLoop);
    }
  }

  async function playRecordingRange(range: { start: number; end: number }, targetSectionId: string, countInEnabled: boolean) {
    const targetSection = composition?.sections.find((item) => item.id === targetSectionId);
    if (!targetSection) { setMessage("The section saved with this take no longer exists. Choose a new recording range."); return; }
    const maxBars = measureCount(targetSection);
    const start = Math.max(1, Math.min(maxBars, Math.min(range.start, range.end)));
    const end = Math.max(start, Math.min(maxBars, Math.max(range.start, range.end)));
    if (recordingLoopRef.current === null) recordingLoopRef.current = loop;
    playbackOptionsRef.current = { ...playbackOptionsRef.current, loop: true };
    setLoop(true);
    setPlaybackTempo(100);
    setPlaybackScope(targetSection.id);
    await startPlayback({ ...practice, enabled: true, start, end, beat: 1, countIn: countInEnabled }, targetSection.id, 100);
  }

  useEffect(() => { const release = () => { rangeAnchorRef.current = null; }; window.addEventListener("pointerup", release); return () => window.removeEventListener("pointerup", release); }, []);

  useEffect(() => () => {
    stopClock();
    audioRef.current?.close();
  }, []);

  function persistSong(updatedSong: LibrarySong, recordHistory = true) {
    const current = libraryRef.current;
    if (!current) return;
    const oldSong = current.songs.find((item) => item.id === updatedSong.id);
    const withoutMix = (value: SongComposition | undefined) => value ? { ...value, tracks: value.tracks.map(({ volume, pan, solo, muted, sound, reverb, ...track }) => track) } : value;
    const mixOnly = oldSong?.id === updatedSong.id && JSON.stringify(withoutMix(oldSong.composition)) === JSON.stringify(withoutMix(updatedSong.composition));
    if (["playing", "count-in", "loading", "paused"].includes(playbackState) && !mixOnly) stopPlayback();
    if (updatedSong.composition) { liveTracksRef.current = updatedSong.composition.tracks; livePlaybackTracksRef.current = updatedSong.composition.tracks; liveSectionsRef.current = updatedSong.composition.sections; playbackMixSectionRef.current = ""; audioRef.current?.updateMix(updatedSong.composition.tracks); audioRef.current?.updateMaster(updatedSong.composition.master); }
    const previous = current.songs.find((item) => item.id === updatedSong.id);
    if (recordHistory && previous) {
      const history = historyRef.current.get(previous.id) ?? { past: [], future: [] };
      history.past = [...history.past, previous].slice(-60); history.future = [];
      historyRef.current.set(previous.id, history); setHistoryTick((tick) => tick + 1);
    }
    let revisions = updatedSong.builderRevisions ?? [];
    const lastAuto = revisions.filter((item) => item.name === "Autosave").at(-1);
    if (previous?.composition && recordHistory && (!lastAuto || Date.now() - Date.parse(lastAuto.savedAt) >= 30000)) {
      revisions = [...revisions, { id: UID("revision"), name: "Autosave", savedAt: new Date().toISOString(), composition: previous.composition }].slice(-20);
    }
    const nextSong = { ...updatedSong, builderRevisions: revisions, updatedAt: new Date().toISOString() };
    const next = { ...current, songs: [...current.songs.filter((item) => item.id !== nextSong.id), nextSong] };
    libraryRef.current = next;
    setLibrary(next);
    try {
      writeSongLibraryState(next);
      setSaveMessage("All changes saved on this device.");
    } catch {
      setSaveMessage("Storage is full. Export a Song Library backup before continuing.");
    }
  }

  function applySyncedLibrary(nextLibrary: SongLibraryState) {
    stopPlayback();
    const normalized = nextLibrary;
    libraryRef.current = normalized;
    setLibrary(normalized);
    try { writeSongLibraryState(normalized); setSaveMessage("Synced library saved on this device."); }
    catch { setSaveMessage("The synced library exceeds this browser’s storage. Download a backup before editing."); }
  }

  function saveLibraryMetadata(nextLibrary: SongLibraryState) {
    libraryRef.current = nextLibrary;
    setLibrary(nextLibrary);
    try { writeSongLibraryState(nextLibrary); setSaveMessage("All changes saved on this device."); }
    catch { setSaveMessage("Storage is full. Export a Song Library backup before continuing."); }
  }

  function bookmarkCurrentPosition() {
    if (!library || !song || !section) return;
    const selected = section.measuresByTrack[track?.id ?? ""]?.[activeMeasureIndex]?.events.find((item) => item.id === selectedEventId);
    const next = addSectionBookmark(library, { songId: song.id, sectionId: section.id, label: `${section.title} · bar ${activeMeasureIndex + 1}`, marker: { measure: activeMeasureIndex + 1, beat: Number((selectedBeat + 1).toFixed(3)), chord: selected?.chord, lyric: selected?.lyric } });
    saveLibraryMetadata(next);
    setMessage(`Bookmarked ${section.title}, bar ${activeMeasureIndex + 1}.`);
  }

  function saveComposition(nextComposition: SongComposition) {
    if (!song) return;
    const latest = libraryRef.current?.songs.find((item) => item.id === song.id) ?? song;
    // Edits made through a linked occurrence update its original section.
    let linked = nextComposition;
    for (const item of nextComposition.sections.filter((entry) => entry.linkedTo)) {
      const old = composition?.sections.find((entry) => entry.id === item.id);
      const oldSource = composition?.sections.find((entry) => entry.id === item.linkedTo);
      const source = linked.sections.find((entry) => entry.id === item.linkedTo);
      if (old && source && JSON.stringify(source.measuresByTrack) === JSON.stringify(oldSource?.measuresByTrack) && JSON.stringify(old.measuresByTrack) !== JSON.stringify(item.measuresByTrack)) linked = { ...linked, sections: linked.sections.map((entry) => entry.id === source.id ? { ...entry, measuresByTrack: item.measuresByTrack } : entry) };
    }
    nextComposition = syncLinkedSections(linked);
    const nextSong = { ...latest, key: nextComposition.key, bpm: nextComposition.bpm, timeSignature: nextComposition.timeSignature, composition: nextComposition, sections: librarySections(nextComposition) };
    persistSong(nextSong);
  }

  function updateComposition(change: (current: SongComposition) => SongComposition) {
    if (!composition) return;
    saveComposition(change(composition));
  }

  function createSong(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newTitle.trim() || !newArtist.trim()) return;
    const comp = createTemplate(template);
    const base = createManualSong({ title: newTitle.trim(), artist: newArtist.trim(), key: comp.key, timeSignature: comp.timeSignature, bpm: comp.bpm, chords: [] });
    const fresh = { ...base, sections: librarySections(comp), composition: comp };
    persistSong(fresh);
    setSelectedSongId(fresh.id);
    setSelectedEventId(""); setPractice((current) => ({ ...current, enabled: false })); setScore((current) => ({ ...current, trackId: "" }));
    setActiveSectionId(comp.sections[0].id);
    setActiveTrackId(comp.tracks[0].id);
    setActiveMeasureIndex(0);
    setNewTitle("");
    setNewArtist("");
    setMessage("New song created. Add a chord or a note to start composing.");
  }

  function importChordChart(text: string) {
    try {
      const imported = parseChordChart(text);
      const comp = imported.composition;
      const base = createManualSong({ title: imported.title, artist: imported.artist, key: comp.key, bpm: comp.bpm, timeSignature: comp.timeSignature, chords: [] });
      const fresh = { ...base, composition: comp, sections: librarySections(comp) };
      persistSong(fresh);
      openSong(fresh);
      setChordChartDraft("");
      setMessage(`Imported “${imported.title}” as an editable ${comp.sections.length}-section composition. Review the chord timing before playback.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not import this chord chart.");
    }
  }

  function openSong(selected: LibrarySong) {
    stopPlayback();
    setSelectedSongId(selected.id);
    setSelectedEventId(""); setPractice((current) => ({ ...current, enabled: false })); setScore((current) => ({ ...current, trackId: "" }));
    const comp = compositionFromSong(selected);
    setActiveSectionId(comp.sections[0]?.id ?? "");
    setActiveTrackId(comp.tracks[0]?.id ?? "");
    setActiveMeasureIndex(0);
    setPreviewScope("song");
    setPlaybackScope("song");
    if (!selected.composition) {
      persistSong({ ...selected, composition: comp, sections: librarySections(comp) });
      setMessage("Song opened as an editable arrangement.");
    }
  }

  function updateSongField(field: "title" | "artist", value: string) {
    if (!song) return;
    const updated = { ...song, [field]: value.trim() || (field === "title" ? song.title : song.artist) };
    if (field === "title") setTitleDraft(value); else setArtistDraft(value);
    if (value.trim() && value.trim() !== song[field]) persistSong(updated);
  }

  function toggleGridEvent(step: number) {
    if (!composition || !section || !track) return;
    const startBeat = step * 4 / composition.subdivision;
    setSelectedBeat(startBeat);
    const existing = eventAtStep(activeMeasure, step, composition.subdivision);
    if (existing) { setSelectedEventId(existing.id); setMessage("Event selected. Open Composition tools to change its settings or delete it."); return; }
    setSelectedEventId("");
    if (track.instrument === "percussion" && eventMode === "chord") {
      setMessage("Percussion parts use individual drum hits. Choose a drum sound from the pitch list.");
      return;
    }
    const base = { id: UID("event"), startBeat, durationBeats: duration, accent: accentNext, tuplet: Math.abs(duration - 1 / 3) < 0.001 ? 3 : Math.abs(duration - 0.4) < 0.001 ? 5 : Math.abs(duration - 2 / 7) < 0.001 ? 7 : undefined };
    let nextEvent: SongCompositionEvent;
    if (eventMode === "chord") {
      const chord = chordQuery.trim();
      if (!CHORD_LOOKUP.has(chord) && !/^[A-G](?:#|b)?(?:m|maj|min|dim|aug|sus[24]?|add\d|\d|°|\+)?(?:\/[A-G](?:#|b)?)?$/.test(chord)) {
        setMessage("Choose a chord from the chord suggestions.");
        return;
      }
      const voicing = voicingEdited ? voicingDraft.slice(0, track.tuning.length) : libraryVoicing(track, chord);
      nextEvent = { ...base, kind: "chord", chord, voicing };
    } else if (eventMode === "rest") {
      nextEvent = { ...base, kind: "rest" };
    } else {
      nextEvent = isFrettedInstrument(track.instrument) ? { ...base, kind: "note", string: noteString, fret: noteFret } : { ...base, kind: "note", midiPitches: [midiPitchDraft] };
    }
    const next = writeAcrossBars(composition, section.id, track.id, activeMeasureIndex, nextEvent);
    saveComposition(next);
    setSelectedEventId(nextEvent.id);
    setAccentNext(false);
  }

  function togglePianoRollNote(pitch: number, startBeat: number, durationBeats: number, existing?: SongCompositionEvent) {
    togglePianoRollNoteAtMeasure(activeMeasureIndex, pitch, startBeat, durationBeats, existing);
  }

  function togglePianoRollNoteAtMeasure(targetMeasureIndex: number, pitch: number, startBeat: number, durationBeats: number, existing?: SongCompositionEvent) {
    if (!composition || !section || !track) return;
    if (!existing) {
      try { updateComposition((current) => writeAcrossBars(current, section.id, track.id, targetMeasureIndex, { id: UID("roll-note"), kind: "note", startBeat, durationBeats: Math.max(1 / 96, durationBeats), midiPitches: [pitch] })); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Could not add this note to the piano roll."); }
      return;
    }
    updateComposition((current) => {
      const currentSection = current.sections.find((item) => item.id === section.id);
      const measures = currentSection?.measuresByTrack[track.id] ?? [];
      const selectedEvent = measures[targetMeasureIndex]?.events.find((item) => item.id === existing.id) ?? existing;
      const splitGroup = selectedEvent.splitGroup;
      const targetIds = splitGroup ? new Set(measures.flatMap((measure) => measure.events.filter((item) => item.splitGroup === splitGroup).map((item) => item.id))) : new Set([selectedEvent.id]);
      const remaining = (selectedEvent.midiPitches ?? []).filter((item) => item !== pitch);
      return { ...current, sections: current.sections.map((item) => item.id !== section.id ? item : { ...item, measuresByTrack: { ...item.measuresByTrack, [track.id]: measures.map((measure) => ({ ...measure, events: measure.events.flatMap((event) => {
        if (!targetIds.has(event.id)) return [event];
        return remaining.length ? [{ ...event, midiPitches: remaining }] : [];
      }) })) } }) };
    });
  }

  function captureNote(note: { pitch: number | number[]; startBeat: number; durationBeats: number; velocity: number; sectionId: string; trackId: string; measureIndex: number }) {
    const latest = libraryRef.current?.songs.find((item) => item.id === selectedSongId)?.composition ?? composition;
    const targetSection = latest?.sections.find((item) => item.id === note.sectionId);
    const targetTrack = latest?.tracks.find((item) => item.id === note.trackId);
    if (!latest || !targetSection || !targetTrack) { setMessage("The selected section or track changed before the captured note could be added."); return; }
    let measureIndex = Math.max(0, note.measureIndex);
    const startBeat = note.startBeat;
    try {
      const pitches = Array.isArray(note.pitch) ? [...new Set(note.pitch)].slice(0, 12) : [note.pitch];
      const eventPitches = !isFrettedInstrument(targetTrack.instrument) && targetTrack.instrument !== "percussion" && pitches.length > 1 ? [pitches] : pitches.map((pitch) => [pitch]);
      let next = latest;
      let firstEvent: SongCompositionEvent | undefined;
      for (const chordPitches of eventPitches) {
        const pitch = chordPitches[0];
        const playable = isFrettedInstrument(targetTrack.instrument) ? targetTrack.tuning.map((open, index) => ({ string: targetTrack.tuning.length - index, fret: pitch - open - targetTrack.capo })).filter((position) => position.fret >= 0 && position.fret <= 24).sort((left, right) => left.fret - right.fret)[0] : undefined;
        const event: SongCompositionEvent = { id: UID("captured-note"), kind: "note", startBeat, durationBeats: note.durationBeats, midiPitches: chordPitches, velocity: note.velocity, ...(playable ? { string: playable.string, fret: playable.fret } : {}) };
        if (!firstEvent) firstEvent = event;
        next = writeAcrossBars(next, note.sectionId, note.trackId, measureIndex, event);
      }
      measureIndex = next.sections.find((item) => item.id === note.sectionId)?.measuresByTrack[note.trackId]?.findIndex((bar) => bar.events.some((item) => item.id === firstEvent?.id)) ?? measureIndex;
      const inserted = next.sections.find((item) => item.id === note.sectionId)?.measuresByTrack[note.trackId]?.[measureIndex]?.events.find((item) => item.id === firstEvent?.id);
      saveComposition(next);
      setActiveSectionId(note.sectionId);
      setActiveTrackId(note.trackId);
      setActiveMeasureIndex(measureIndex);
      setSelectedEventId(firstEvent?.id ?? "");
      setMessage(`${pitches.map(midiNoteLabel).join(" + ")} ${pitches.length > 1 ? "chord tones" : "note"} added to ${targetTrack.name} at bar ${measureIndex + 1}, beat ${Number(((inserted?.startBeat ?? startBeat) + 1).toFixed(2))}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add the captured note.");
    }
  }

  captureMidiNoteRef.current = captureNote;

  useEffect(() => {
    const access = midiAccessRef.current;
    const input = access ? [...access.inputs.values()].find((port) => port.id === midiInputId && port.state !== "disconnected") : undefined;
    if ((!midiInputArmed && !stageMode) || !input) { midiCaptureNotesRef.current.clear(); return; }
    const quantize = (beat: number) => midiInputQuantize > 0 ? Math.max(0, Math.round(beat / midiInputQuantize) * midiInputQuantize) : Math.max(0, beat);
    const onMidiMessage = (message: { data: Uint8Array }) => {
      const [statusByte, pitch, rawVelocity] = message.data;
      if (statusByte === undefined || pitch === undefined || rawVelocity === undefined || pitch > 127) return;
      const command = statusByte & 0xf0;
      const channel = statusByte & 0x0f;
      const noteKey = `${channel}:${pitch}`;
      const noteOn = command === 0x90 && rawVelocity > 0;
      const noteOff = command === 0x80 || command === 0x90 && rawVelocity === 0;
      if (stageMode && noteOn && pitch === stageFootswitchPitch) {
        if (stageFootswitchAction === "next-page") setPage((current) => Math.min(pageCount - 1, current + 1));
        else if (["playing", "count-in", "loading"].includes(playbackState)) pausePlayback();
        else if (playbackState === "paused") resumePlayback();
        else void startPlayback({ ...practice, enabled: false, countIn: true }, playbackScope, playbackTempo);
        return;
      }
      if (!midiInputArmed) return;
      const context = midiInputContextRef.current;
      if (!context) return;
      if (noteOn) {
        if (midiInputMode === "step") {
          if (!context.sectionId || !context.trackId) { setMessage("Open a song and select a destination track before entering MIDI notes."); return; }
          captureMidiNoteRef.current?.({ pitch, startBeat: context.selectedBeat, durationBeats: context.duration, velocity: rawVelocity / 127, sectionId: context.sectionId, trackId: context.trackId, measureIndex: context.measureIndex });
          return;
        }
        if (context.playbackState !== "playing" || !context.position) { setMessage("Start score playback to record live MIDI input, or switch to step entry."); return; }
        midiCaptureNotesRef.current.set(noteKey, { sectionId: context.position.sectionId, trackId: context.trackId, measureIndex: context.position.measureIndex, startBeat: quantize(context.position.beat), startedAt: performance.now(), bpm: Math.max(30, context.bpm), velocity: rawVelocity / 127 });
        return;
      }
      if (noteOff && midiInputMode === "live") {
        const started = midiCaptureNotesRef.current.get(noteKey);
        if (!started) return;
        midiCaptureNotesRef.current.delete(noteKey);
        const rawDuration = Math.max(0.0625, (performance.now() - started.startedAt) / 1000 * started.bpm / 60);
        const durationBeats = midiInputQuantize > 0 ? Math.max(midiInputQuantize, Math.round(rawDuration / midiInputQuantize) * midiInputQuantize) : rawDuration;
        captureMidiNoteRef.current?.({ pitch, startBeat: started.startBeat, durationBeats, velocity: started.velocity, sectionId: started.sectionId, trackId: started.trackId, measureIndex: started.measureIndex });
      }
    };
    input.onmidimessage = onMidiMessage;
    return () => { if (input.onmidimessage === onMidiMessage) input.onmidimessage = null; midiCaptureNotesRef.current.clear(); };
  }, [midiInputId, midiInputArmed, midiInputMode, midiInputQuantize, midiConnectionRevision, stageMode, stageFootswitchPitch, stageFootswitchAction, pageCount, playbackState, practice, playbackScope, playbackTempo]);

  function createSection() {
    if (!composition) return;
    if (composition.sections.length >= 64) { setMessage("A composition supports up to 64 sections."); return; }
    const next = addCompositionSection(composition, "New section");
    saveComposition(next);
    setActiveSectionId(next.sections.at(-1)?.id ?? "");
    setActiveMeasureIndex(0);
  }

  function addTrack(instrument: SongInstrument) {
    if (!composition || composition.tracks.length >= 15) return;
    const next = addCompositionTrack(composition, instrument);
    saveComposition(next);
    setActiveTrackId(next.tracks.at(-1)?.id ?? "");
    setSelectedEventId("");
  }

  function updateTrack(trackId: string, change: (current: SongCompositionTrack) => SongCompositionTrack) {
    if (!composition) return;
    updateComposition((current) => ({ ...current, tracks: current.tracks.map((item) => item.id === trackId ? change(item) : item) }));
  }

  function updateSection(sectionId: string, change: (current: SongCompositionSection) => SongCompositionSection) {
    if (!composition) return;
    updateComposition((current) => {
      const selected = current.sections.find((item) => item.id === sectionId);
      if (!selected) return current;
      const changed = change(selected);
      const occurrenceFields = { title: changed.title, repeats: changed.repeats, linkedTo: changed.linkedTo, pageBreak: changed.pageBreak };
      return { ...current, sections: current.sections.map((item) => item.id === sectionId ? { ...changed, ...occurrenceFields } : selected.linkedTo === item.id && changed.linkedTo ? { ...item, bpm: changed.bpm, key: changed.key, timeSignature: changed.timeSignature, kind: changed.kind, notes: changed.notes, lyrics: changed.lyrics, navigationMark: changed.navigationMark, navigationJump: changed.navigationJump } : item) };
    });
  }

  function updateMeasureStructure(sectionId: string, measureIndex: number, change: (current: SongCompositionMeasure) => SongCompositionMeasure) {
    if (!composition) return;
    updateComposition((current) => {
      const selected = current.sections.find((item) => item.id === sectionId);
      if (!selected) return current;
      const sourceId = selected.linkedTo ?? selected.id;
      return syncLinkedSections({ ...current, sections: current.sections.map((item) => item.id !== sourceId ? item : { ...item, measuresByTrack: Object.fromEntries(Object.entries(item.measuresByTrack).map(([trackId, measures]) => [trackId, measures.map((bar, index) => index === measureIndex ? change(bar) : bar)])) }) });
    });
  }

  function addArrangementCue(label: string) {
    if (!section || !composition || !label.trim()) return;
    if ((section.cues?.length ?? 0) >= 128) { setMessage("This section already has the maximum of 128 arrangement cues."); return; }
    const cue = { id: UID("cue"), label: label.trim().slice(0, 80), measure: activeMeasureIndex + 1, beat: 1 };
    updateSection(section.id, (current) => ({ ...current, cues: [...(current.cues ?? []), cue].sort((left, right) => left.measure - right.measure || left.beat - right.beat) }));
    setCueDraft("");
    setMessage(`Added “${cue.label}” at ${section.title}, bar ${cue.measure}.`);
  }

  function clearMeasure() {
    if (!composition || !section || !track || !activeMeasure) return;
    updateComposition((current) => ({ ...current, sections: current.sections.map((item) => item.id !== section.id ? item : {
      ...item, measuresByTrack: { ...item.measuresByTrack, [track.id]: (item.measuresByTrack[track.id] ?? []).map((measure, index) => index === activeMeasureIndex ? { ...measure, events: [] } : measure) },
    }) }));
  }

  function moveScoreEvent(sectionId: string, trackId: string, sourceMeasureIndex: number, eventId: string, targetMeasureIndex: number, targetBeat: number) {
    if (!composition) return;
    const occurrence = composition.sections.find((item) => item.id === sectionId);
    const sourceId = occurrence?.linkedTo ?? sectionId;
    const source = composition.sections.find((item) => item.id === sourceId);
    const measure = source?.measuresByTrack[trackId]?.[sourceMeasureIndex];
    const dragged = measure?.events.find((item) => item.id === eventId);
    if (!source || !dragged) return;
    const groupId = dragged.splitGroup ?? dragged.id;
    const sourceMeasures = source.measuresByTrack[trackId] ?? [];
    const pieces = sourceMeasures.flatMap((item) => item.events.filter((event) => event.id === groupId || event.splitGroup === groupId)).sort((left, right) => left.startBeat - right.startBeat);
    const representative = pieces[0] ?? dragged;
    const duration = pieces.reduce((sum, item) => sum + item.durationBeats, 0);
    const finalTie = pieces.at(-1)?.tie ?? false;
    let next: SongComposition = { ...composition, sections: composition.sections.map((item) => item.id !== sourceId ? item : { ...item, measuresByTrack: { ...item.measuresByTrack, [trackId]: (item.measuresByTrack[trackId] ?? []).map((bar) => ({ ...bar, events: bar.events.filter((event) => event.id !== groupId && event.splitGroup !== groupId) })) } }) };
    next = syncLinkedSections(next);
    try {
      next = writeAcrossBars(next, sectionId, trackId, targetMeasureIndex, { ...representative, id: groupId, splitGroup: undefined, tie: finalTie, startBeat: Math.max(0, targetBeat), durationBeats: duration });
      saveComposition(next);
      setActiveSectionId(sectionId); setActiveTrackId(trackId); setActiveMeasureIndex(targetMeasureIndex); setSelectedEventId(groupId); setWorkspace("compose");
      setMessage(`Moved ${representative.kind === "chord" ? representative.chord : representative.kind === "note" ? "note" : "rest"} to bar ${targetMeasureIndex + 1}, beat ${Number((targetBeat + 1).toFixed(2))}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not move that score event."); }
  }

  function makePlaybackCues(timeline: SongTimeline) {
    return timelineMetronome(timeline);
  }

  function makeMidiClockCues(timeline: SongTimeline): MeterCue[] {
    return timeline.bars.flatMap((bar) => Array.from({ length: Math.max(0, Math.floor(bar.measureBeats * 24)) }, (_, pulse) => ({ at: bar.startsAt + barBeatSeconds(bar, pulse / 24), accent: false })));
  }

  function makeMidiAutomationCues(timeline: SongTimeline): MidiAutomationCue[] {
    return timeline.bars.flatMap((bar) => {
      const occurrence = liveSectionsRef.current.find((item) => item.id === bar.sectionId);
      const source = occurrence?.linkedTo ? liveSectionsRef.current.find((item) => item.id === occurrence.linkedTo) : undefined;
      const points = new Map([...(source?.midiAutomation ?? []), ...(occurrence?.midiAutomation ?? [])].map((point) => [`${point.trackId}:${point.kind}:${point.measure}:${point.beat}`, point] as const));
      const midiCues = [...points.values()].flatMap((point) => {
        const target = liveTracksRef.current.find((item) => item.id === point.trackId);
        if (!target || point.measure !== bar.measureIndex + 1) return [];
        return [{ at: bar.startsAt + barBeatSeconds(bar, point.beat), trackId: target.id, channel: songTrackMidiChannel(target, liveTracksRef.current), kind: point.kind, value: point.value }];
      });
      const cues: MidiAutomationCue[] = [];
      const addMixCue = (trackId: string, kind: "volume" | "pan" | "reverb", value: number, beat: number) => {
        const target = liveTracksRef.current.find((item) => item.id === trackId);
        if (!target) return;
        const midiValue = kind === "pan" ? Math.round(((value + 1) / 2) * 127) : Math.round(value * 127);
        cues.push({ at: bar.startsAt + barBeatSeconds(bar, beat), trackId, channel: songTrackMidiChannel(target, liveTracksRef.current), kind, value: Math.max(0, Math.min(127, midiValue)) });
      };
      if (bar.measureIndex === 0) {
        const hasSolo = liveTracksRef.current.some((track) => track.solo);
        liveTracksRef.current.forEach((track) => {
          const silent = track.muted || hasSolo && !track.solo;
          addMixCue(track.id, "volume", silent ? 0 : track.volume ?? 1, 0);
          addMixCue(track.id, "pan", track.pan ?? 0, 0);
          addMixCue(track.id, "reverb", track.reverb ?? 0, 0);
        });
        const sectionMix = { ...(source?.mixByTrack ?? {}), ...(occurrence?.mixByTrack ?? {}) };
        Object.entries(sectionMix).forEach(([trackId, mix]) => {
          if (mix.volume !== undefined) addMixCue(trackId, "volume", mix.volume, 0);
          if (mix.pan !== undefined) addMixCue(trackId, "pan", mix.pan, 0);
          if (mix.reverb !== undefined) addMixCue(trackId, "reverb", mix.reverb, 0);
        });
      }
      const mixPoints = new Map([...(source?.mixAutomation ?? []), ...(occurrence?.mixAutomation ?? [])].map((point) => [`${point.trackId}:${point.measure}:${point.beat}`, point] as const));
      for (const point of mixPoints.values()) {
        if (point.measure !== bar.measureIndex + 1) continue;
        if (point.volume !== undefined) addMixCue(point.trackId, "volume", point.volume, point.beat);
        if (point.pan !== undefined) addMixCue(point.trackId, "pan", point.pan, point.beat);
        if (point.reverb !== undefined) addMixCue(point.trackId, "reverb", point.reverb, point.beat);
      }
      return [...cues, ...midiCues];
    }).sort((left, right) => left.at - right.at);
  }

  function tickPlayback() {
    const player = audioRef.current;
    const timeline = timelineRef.current;
    if (!player || !timeline || !timeline.bars.length) return;
    const now = player.context.currentTime;
    const startAt = startedAtRef.current;
    if (now < startAt) {
      changePlaybackState("count-in");
      const elapsed = Math.max(0, now - countInStartRef.current);
      const beatIndex = Math.max(0, Math.min(Math.ceil(countInSecondsRef.current / Math.max(0.01, countInBeatDurationRef.current)) - 1, Math.floor(elapsed / Math.max(0.01, countInBeatDurationRef.current))));
      const beatChanged = beatIndex !== lastCountBeatRef.current;
      if (beatChanged) {
        lastCountBeatRef.current = beatIndex;
        setCountIn(Math.max(1, Math.ceil(Math.max(0, countInSecondsRef.current - elapsed) / Math.max(0.01, countInBeatDurationRef.current))));
        if (playbackOptionsRef.current.metronome) player.click(now + 0.01, beatIndex === 0);
      }
      return;
    }
    changePlaybackState("playing");
    const elapsed = now - startAt;
    const looping = playbackOptionsRef.current.loop;
    if (elapsed >= timeline.duration && !looping) {
      const last = timeline.bars.at(-1);
      if (last) setPlaybackPosition({ barIndex: last.index, sectionId: last.sectionId, measureIndex: last.measureIndex, fraction: 1, beat: last.measureBeats });
      stopClock();
      flushMidiOutput();
      changePlaybackState("finished");
      return;
    }
    const cycle = looping && timeline.duration > 0 ? Math.floor(elapsed / timeline.duration) : 0;
    const localTime = timeline.duration > 0 ? elapsed - cycle * timeline.duration : elapsed;
    if (cycle !== lastLoopRef.current && practiceRef.current.increase > 0 && playbackTempoRef.current < practiceRef.current.maximum) {
      const nextTempo = Math.min(practiceRef.current.maximum, playbackTempoRef.current + practiceRef.current.increase);
      const factor = playbackTempoRef.current / nextTempo;
      timeline.bars = timeline.bars.map((bar) => ({ ...bar, startsAt: bar.startsAt * factor, duration: bar.duration * factor, bpm: bar.bpm / factor, tempoChanges: bar.tempoChanges?.map((mark) => ({ ...mark, bpm: mark.bpm / factor })), tempoRamps: bar.tempoRamps?.map((ramp) => ({ ...ramp, startBpm: ramp.startBpm / factor, endBpm: ramp.endBpm / factor })) }));
      timeline.events = timeline.events.map((cue) => ({ ...cue, at: cue.at * factor, duration: cue.duration * factor })); timeline.duration *= factor;
      metronomeCuesRef.current = makePlaybackCues(timeline); midiClockCuesRef.current = makeMidiClockCues(timeline); midiAutomationCuesRef.current = makeMidiAutomationCues(timeline); startedAtRef.current = now;
      nextEventRef.current = 0; nextClickRef.current = 0; nextMidiClockRef.current = 0; nextMidiAutomationRef.current = 0; lastLoopRef.current = 0;
      playbackTempoRef.current = nextTempo; setPlaybackTempo(nextTempo); return;
    }
    if (cycle !== lastLoopRef.current) {
      lastLoopRef.current = cycle;
      nextEventRef.current = 0;
      nextClickRef.current = 0;
      nextMidiClockRef.current = 0;
      nextMidiAutomationRef.current = 0;
      if (cycle > 0 && playbackOptionsRef.current.midiClockEnabled) { const output = selectedMidiOutput(); try { output?.send([0xfa], performance.now()); } catch { /* device disconnected */ } }
    }
    const cycleOffset = cycle * timeline.duration;
    const bar = timeline.bars.find((item) => localTime >= item.startsAt && localTime < item.startsAt + item.duration);
    if (bar) {
      const occurrence = liveSectionsRef.current.find((item) => item.id === bar.sectionId);
      const source = occurrence?.linkedTo ? liveSectionsRef.current.find((item) => item.id === occurrence.linkedTo) : undefined;
      const points = [...(source?.mixAutomation ?? []), ...(occurrence?.mixAutomation ?? [])].sort((left, right) => left.measure - right.measure || left.beat - right.beat);
      const beat = barSecondsBeat(bar, localTime - bar.startsAt);
      const baseMix = { ...(source?.mixByTrack ?? {}), ...(occurrence?.mixByTrack ?? {}) };
      const mix = resolveSongMixAt(liveTracksRef.current, points, timeline.bars, bar.index, beat, baseMix);
      const fingerprint = `${bar.sectionId}:${mix.map((item) => `${item.id}:${(item.volume ?? 1).toFixed(3)}:${(item.pan ?? 0).toFixed(3)}:${(item.reverb ?? 0).toFixed(3)}`).join("|")}`;
      if (fingerprint !== playbackMixFingerprintRef.current) {
        livePlaybackTracksRef.current = mix;
        player.updateMix(livePlaybackTracksRef.current);
        playbackMixFingerprintRef.current = fingerprint;
      }
      playbackMixSectionRef.current = bar.sectionId;
    }
    while (nextMidiAutomationRef.current < midiAutomationCuesRef.current.length && midiAutomationCuesRef.current[nextMidiAutomationRef.current].at <= localTime + 0.12) {
      const cue = midiAutomationCuesRef.current[nextMidiAutomationRef.current++];
      if (cue.at < localTime - 0.075 || !playbackOptionsRef.current.midiNotesEnabled) continue;
      const output = selectedMidiOutput();
      if (!output) continue;
      const at = performance.now() + Math.max(0, cue.at - localTime) * 1000;
      const controller: Record<Exclude<MidiAutomationCue["kind"], "program">, number> = { volume: 7, pan: 10, expression: 11, modulation: 1, sustain: 64, reverb: 91 };
      try {
        if (cue.kind === "program") {
          output.send([0xc0 | cue.channel, cue.value], at);
          midiProgrammedRef.current.add(`${output.id}:${cue.trackId}:${cue.channel}`);
        } else output.send([0xb0 | cue.channel, controller[cue.kind], cue.value], at);
      } catch { /* device disconnected */ }
    }
    while (nextEventRef.current < timeline.events.length && timeline.events[nextEventRef.current].at <= localTime + 0.12) {
      const cue = timeline.events[nextEventRef.current++];
      const liveTrack = livePlaybackTracksRef.current.find((track) => track.id === cue.track.id) ?? cue.track;
      const muted = liveTrack.muted || (liveTracksRef.current.some((track) => track.solo) && !liveTrack.solo);
      if (cue.at < localTime - 0.075 || muted) continue;
      const pitches = cue.event.technique === "strum-up" ? [...cue.pitches].reverse() : cue.pitches;
      const strumOffset = (index: number) => cue.event.kind === "chord" ? index * (cue.event.strumSeconds ?? 0.012) : 0;
      if (playbackOptionsRef.current.midiNotesEnabled) {
        const output = selectedMidiOutput();
        if (output) pitches.forEach((midi, index) => {
          const channel = songTrackMidiChannel(liveTrack, liveTracksRef.current);
          const pitch = Math.max(0, Math.min(127, Math.round(midi)));
          const at = performance.now() + Math.max(0, cue.at - localTime + strumOffset(index)) * 1000;
          const programKey = `${output.id}:${liveTrack.id}:${channel}`;
          const dynamicLevel: Record<string, number> = { pp: 0.34, p: 0.5, mp: 0.69, mf: 0.91, f: 1.15, ff: 1.32 };
          const velocity = Math.max(1, Math.min(127, Math.round((cue.event.velocity ?? 0.75) / 0.75 * 90 * (dynamicLevel[cue.event.dynamic ?? ""] ?? 1) * (cue.event.accent || cue.event.articulation === "marcato" ? 1.15 : 1))));
          const articulationDuration = cue.event.articulation === "staccato" ? 0.55 : cue.event.articulation === "tenuto" ? 1 : cue.event.articulation === "marcato" ? 0.68 : cue.event.technique === "palm-mute" ? 0.55 : 0.82;
          const noteOffAt = at + Math.max(80, cue.duration * articulationDuration * 1000);
          try {
            if (liveTrack.instrument !== "percussion" && !midiProgrammedRef.current.has(programKey)) {
              const program = liveTrack.soundfontProgram ?? defaultSongBuilderSoundFontProgram(liveTrack.instrument);
              output.send([0xc0 | channel, program], Math.max(performance.now(), at - 2));
              midiProgrammedRef.current.add(programKey);
            }
            if (liveTrack.instrument !== "percussion" && cue.event.kind === "note" && pitches.length === 1 && ["bend", "slide", "vibrato"].includes(cue.event.technique ?? "")) {
              const bendKey = `${output.id}:${channel}`;
              if (!midiBendConfiguredRef.current.has(bendKey)) {
                output.send([0xb0 | channel, 101, 0], Math.max(performance.now(), at - 5)); output.send([0xb0 | channel, 100, 0], Math.max(performance.now(), at - 4)); output.send([0xb0 | channel, 6, 12], Math.max(performance.now(), at - 3)); output.send([0xb0 | channel, 38, 0], Math.max(performance.now(), at - 2)); output.send([0xb0 | channel, 101, 127], Math.max(performance.now(), at - 1)); output.send([0xb0 | channel, 100, 127], at);
                midiBendConfiguredRef.current.add(bendKey);
              }
              const wheel = (amount: number) => Math.max(0, Math.min(16383, Math.round(8192 + amount / 12 * 8192)));
              output.send([0xe0 | channel, 0, 64], at);
              if (cue.event.technique === "vibrato") {
                const cycles = Math.max(1, Math.min(12, Math.floor(cue.duration * 4)));
                for (let step = 0; step <= cycles * 2; step += 1) { const amount = step % 2 ? -0.25 : 0.25; const value = wheel(amount); output.send([0xe0 | channel, value & 127, value >> 7], at + cue.duration * step / (cycles * 2) * 1000); }
              } else {
                const target = cue.event.technique === "slide" && cue.event.string ? liveTrack.tuning[liveTrack.tuning.length - cue.event.string] + liveTrack.capo + (cue.event.slideToFret ?? cue.event.fret ?? 0) : pitch + (cue.event.bendSemitones ?? 2);
                const semitones = cue.event.technique === "slide" ? target - pitch : cue.event.bendSemitones ?? 2;
                const value = wheel(semitones); const bendAt = cue.event.technique === "bend" ? at + Math.min(120, cue.duration * 180) : at;
                output.send([0xe0 | channel, value & 127, value >> 7], bendAt);
              }
              output.send([0xe0 | channel, 0, 64], noteOffAt);
            }
            output.send([0x90 | channel, pitch, velocity], at); output.send([0x80 | channel, pitch, 0], noteOffAt);
          } catch { /* device disconnected */ }
        });
      }
      if (playbackOptionsRef.current.hearTracks) pitches.forEach((midi, index) => player.play(midi, startAt + cycleOffset + cue.at + strumOffset(index), cue.duration, liveTrack.instrument, cue.event.accent, liveTrack, cue.event.technique, { ...cue.event, targetMidi: cue.event.connectedTo ? timeline.events.find((item) => item.event.id === cue.event.connectedTo && item.track.id === liveTrack.id)?.pitches[0] : undefined }));
    }
    while (nextMidiClockRef.current < midiClockCuesRef.current.length && midiClockCuesRef.current[nextMidiClockRef.current].at <= localTime + 0.12) {
      const cue = midiClockCuesRef.current[nextMidiClockRef.current++];
      if (cue.at >= localTime - 0.075 && playbackOptionsRef.current.midiClockEnabled) {
        const output = selectedMidiOutput();
        try { output?.send([0xf8], performance.now() + Math.max(0, cue.at - localTime) * 1000); } catch { /* device disconnected */ }
      }
    }
    const clicks = metronomeCuesRef.current;
    while (nextClickRef.current < clicks.length && clicks[nextClickRef.current].at <= localTime + 0.12) {
      const cue = clicks[nextClickRef.current++];
      if (cue.at >= localTime - 0.075 && playbackOptionsRef.current.metronome) player.click(startAt + cycleOffset + cue.at, cue.accent);
    }
    if (bar && now - lastPositionAtRef.current > 0.08) {
      lastPositionAtRef.current = now;
      const barElapsed = localTime - bar.startsAt;
      const beat = barSecondsBeat(bar, barElapsed);
      setPlaybackPosition({ barIndex: bar.index, sectionId: bar.sectionId, measureIndex: bar.measureIndex, fraction: Math.min(1, beat / bar.measureBeats), beat });
    }
  }

  async function startPlayback(settings = practice, scopeOverride = playbackScope, tempoOverride = playbackTempo, synchronized?: { elapsedSeconds: number; startInSeconds: number; loop: boolean; paused?: boolean }) {
    if (!song || !composition) return;
    const synchronizedReceivedAt = performance.now();
    stopPlayback();
    if (synchronized) {
      setLoop(synchronized.loop);
      playbackOptionsRef.current = { ...playbackOptionsRef.current, loop: synchronized.loop };
    }
    const scope = scopeOverride === "song" ? undefined : scopeOverride;
    let timeline = buildSongTimeline(song, scope, tempoOverride / 100);
    playbackTempoRef.current = tempoOverride;
    if (settings.enabled) {
      const selected = timeline.bars.slice(Math.max(0, settings.start - 1), Math.max(settings.start, settings.end));
      const first = selected[0]; const last = selected.at(-1);
      if (first && last) {
        const offset = first.startsAt + barBeatSeconds(first, Math.min(first.measureBeats - 1 / 96, Math.max(0, settings.beat - 1)));
        const end = last.startsAt + last.duration;
        const events = timeline.events.filter((cue) => cue.at >= offset - 0.0001 && cue.at < end).map((cue) => ({ ...cue, at: cue.at - offset }));
        timeline = { bars: selected.map((bar) => ({ ...bar, startsAt: bar.startsAt - offset })), events, duration: end - offset };
      } else { setMessage("The practice range is outside this song or section."); return; }
    }
    if (!timeline.bars.length || timeline.duration <= 0) { setMessage("Add a section and measure before starting playback."); return; }
    const player = audioRef.current ?? createSongBuilderAudio();
    audioRef.current = player;
    liveTracksRef.current = composition.tracks; livePlaybackTracksRef.current = composition.tracks; liveSectionsRef.current = composition.sections; playbackMixSectionRef.current = ""; playbackMixFingerprintRef.current = ""; player.updateMix(composition.tracks); player.updateMaster(composition.master);
    timelineRef.current = timeline;
    metronomeCuesRef.current = makePlaybackCues(timeline);
    midiClockCuesRef.current = makeMidiClockCues(timeline);
    midiAutomationCuesRef.current = makeMidiAutomationCues(timeline);
    changePlaybackState("loading");
    setMessage("Preparing the arrangement…");
    try {
      const soundfont = await loadSongBuilderSoundFont().catch(() => undefined);
      if (soundfont) await player.loadSoundFont(soundfont.data, soundfont.revision);
      if (hearTracks) await player.prepare(timeline.events.filter((cue) => !cue.track.muted && cue.track.instrument !== "percussion").flatMap((cue) => cue.pitches), timeline.events.some((cue) => !cue.track.muted && cue.track.instrument === "percussion"), [...new Set(timeline.events.filter((cue) => !cue.track.muted).map((cue) => cue.track.instrument))]);
      else if (player.context.state === "suspended") await player.context.resume();
    } catch {
      setMessage("Audio could not start in this browser. Visual follow-along is still available.");
    }
    if (timelineRef.current !== timeline) return;
    const firstBar = timeline.bars[0];
    const { denominator } = meterParts(firstBar.meter);
    const beatDuration = 60 / firstBar.bpm * 4 / denominator;
    const clickCount = measureClickCount(firstBar.meter);
    const synchronizedDelay = synchronized ? Math.max(0, (performance.now() - synchronizedReceivedAt) / 1000) : 0;
    const synchronizedElapsed = synchronized ? synchronized.elapsedSeconds + Math.max(0, synchronizedDelay - synchronized.startInSeconds) : 0;
    const synchronizedLead = synchronized ? Math.max(0, synchronized.startInSeconds - synchronizedDelay) : 0;
    countInBeatDurationRef.current = beatDuration;
    countInSecondsRef.current = synchronized ? synchronizedLead : settings.countIn ? beatDuration * clickCount : 0;
    countInStartRef.current = player.context.currentTime;
    startedAtRef.current = countInStartRef.current + countInSecondsRef.current - synchronizedElapsed;
    midiProgrammedRef.current.clear();
    midiBendConfiguredRef.current.clear();
    const output = selectedMidiOutput();
    if (midiClockEnabled && output) { try { output.send([0xfa], performance.now() + countInSecondsRef.current * 1000); } catch { /* device disconnected */ } }
    savedCountRemainingRef.current = 0;
    pausedElapsedRef.current = 0;
    const initialElapsed = Math.max(0, synchronizedElapsed);
    const looping = playbackOptionsRef.current.loop && timeline.duration > 0;
    const initialLocal = looping ? initialElapsed % timeline.duration : initialElapsed;
    nextEventRef.current = initialLocal ? timeline.events.findIndex((cue) => cue.at >= initialLocal - 0.075) : 0;
    if (nextEventRef.current < 0) nextEventRef.current = timeline.events.length;
    nextClickRef.current = initialLocal ? metronomeCuesRef.current.findIndex((cue) => cue.at >= initialLocal - 0.075) : 0;
    if (nextClickRef.current < 0) nextClickRef.current = metronomeCuesRef.current.length;
    nextMidiAutomationRef.current = initialLocal ? midiAutomationCuesRef.current.findIndex((cue) => cue.at >= initialLocal - 0.075) : 0;
    if (nextMidiAutomationRef.current < 0) nextMidiAutomationRef.current = midiAutomationCuesRef.current.length;
    lastCountBeatRef.current = -1;
    lastPositionAtRef.current = 0;
    lastLoopRef.current = looping ? Math.floor(initialElapsed / timeline.duration) : 0;
    setCountIn(countInSecondsRef.current > 0 ? Math.max(1, Math.ceil(countInSecondsRef.current / beatDuration)) : 0);
    setPreviewScope(scope ?? "song");
    setPage(0);
    if (synchronized?.paused) {
      pausedElapsedRef.current = initialElapsed;
      setCountIn(0);
      const pausedBar = timeline.bars.find((bar) => initialLocal >= bar.startsAt && initialLocal < bar.startsAt + bar.duration) ?? (initialElapsed >= timeline.duration ? timeline.bars.at(-1) : undefined);
      if (pausedBar) {
        const beat = initialElapsed >= timeline.duration && !looping ? pausedBar.measureBeats : barSecondsBeat(pausedBar, Math.max(0, initialLocal - pausedBar.startsAt));
        setPlaybackPosition({ barIndex: pausedBar.index, sectionId: pausedBar.sectionId, measureIndex: pausedBar.measureIndex, fraction: Math.min(1, beat / pausedBar.measureBeats), beat });
      }
      setMessage("Shared rehearsal is paused at the current score position.");
      changePlaybackState("paused");
      return;
    }
    setMessage(hearTracks ? "Playing the arrangement. Turn off Hear tracks to follow along silently." : "Follow along with the moving playhead.");
    changePlaybackState(countInSecondsRef.current > 0 ? "count-in" : "playing");
    timerRef.current = window.setInterval(() => tickPlayback(), 20);
  }

  function pausePlayback() {
    if (playbackStateRef.current !== "playing" && playbackStateRef.current !== "count-in") return;
    const now = audioRef.current?.context.currentTime ?? 0;
    savedCountRemainingRef.current = Math.max(0, startedAtRef.current - now);
    pausedElapsedRef.current = Math.max(0, now - startedAtRef.current);
    stopClock();
    audioRef.current?.stop();
    flushMidiOutput();
    changePlaybackState("paused");
  }

  function resumePlayback() {
    const player = audioRef.current;
    if (!player || playbackStateRef.current !== "paused" || !timelineRef.current) return;
    const now = player.context.currentTime;
    if (savedCountRemainingRef.current > 0) {
      const elapsedCount = countInSecondsRef.current - savedCountRemainingRef.current;
      countInStartRef.current = now - elapsedCount;
      startedAtRef.current = now + savedCountRemainingRef.current;
      lastCountBeatRef.current = Math.floor(elapsedCount / Math.max(0.01, countInBeatDurationRef.current));
      if (playbackOptionsRef.current.midiClockEnabled && midiOutputRef.current) { try { midiOutputRef.current.send([0xfa], performance.now() + savedCountRemainingRef.current * 1000); } catch { /* device disconnected */ } }
    } else {
      startedAtRef.current = now - pausedElapsedRef.current;
      const timeline = timelineRef.current;
      const local = playbackOptionsRef.current.loop && timeline.duration > 0 ? pausedElapsedRef.current % timeline.duration : pausedElapsedRef.current;
      nextEventRef.current = timeline.events.findIndex((cue) => cue.at >= local - 0.0001);
      if (nextEventRef.current < 0) nextEventRef.current = timeline.events.length;
      nextClickRef.current = metronomeCuesRef.current.findIndex((cue) => cue.at >= local - 0.0001);
      if (nextClickRef.current < 0) nextClickRef.current = metronomeCuesRef.current.length;
      nextMidiClockRef.current = midiClockCuesRef.current.findIndex((cue) => cue.at >= local - 0.0001);
      if (nextMidiClockRef.current < 0) nextMidiClockRef.current = midiClockCuesRef.current.length;
      nextMidiAutomationRef.current = midiAutomationCuesRef.current.findIndex((cue) => cue.at >= local - 0.0001);
      if (nextMidiAutomationRef.current < 0) nextMidiAutomationRef.current = midiAutomationCuesRef.current.length;
      lastLoopRef.current = timeline.duration > 0 ? Math.floor(pausedElapsedRef.current / timeline.duration) : 0;
      if (playbackOptionsRef.current.midiClockEnabled && midiOutputRef.current) { try { midiOutputRef.current.send([0xfb], performance.now()); } catch { /* device disconnected */ } }
    }
    changePlaybackState(savedCountRemainingRef.current > 0 ? "count-in" : "playing");
    timerRef.current = window.setInterval(() => tickPlayback(), 20);
  }

  async function applySharedTransport(clock: SharedRehearsalClock, elapsedSeconds: number, startInSeconds: number) {
    if (!song || !composition || clock.songId !== song.id) return;
    const signature = `${clock.runId}:${clock.updatedAt}:${clock.status}`;
    if (signature === appliedSharedClockRef.current) return;
    appliedSharedClockRef.current = signature;
    const scope = clock.scope === "song" || composition.sections.some((item) => item.id === clock.scope) ? clock.scope ?? "song" : "song";
    const tempo = Math.max(50, Math.min(200, Math.round((clock.tempoScale ?? 1) * 100)));
    setPlaybackScope(scope);
    setPlaybackTempo(tempo);
    if (clock.status === "stopped") {
      setLoop(false);
      stopPlayback();
      return;
    }
    if (clock.status === "paused") {
      await startPlayback({ ...practice, enabled: false, countIn: false }, scope, tempo, { elapsedSeconds, startInSeconds: 0, loop: clock.loop ?? false, paused: true });
      return;
    }
    await startPlayback({ ...practice, enabled: false, countIn: false }, scope, tempo, { elapsedSeconds, startInSeconds, loop: clock.loop ?? false });
  }

  async function exportNotation(format: "png" | "pdf", sheet: "score" | "lead" = "score") {
    if (!song || !composition) return;
    const scope = previewScope === "song" ? undefined : previewScope;
    try {
      const pages = sheet === "lead" ? renderLeadSheetPages(song, scope, leadChartMode, leadChordTrackId || undefined) : renderNotationPages(song, notationView, scope, null, score);
      const base = `${safeName(song.title)}-${sheet === "lead" ? `lead-sheet-${leadChartMode}` : notationView}`;
      if (format === "pdf") downloadBlob(canvasesPdf(pages, score.paper, score.orientation), `${base}.pdf`);
      else downloadBlob(await canvasPng(makeLongPng(pages)), `${base}.png`);
      setMessage(`${format.toUpperCase()} ${sheet === "lead" ? `${leadChartMode === "chords" ? "chord" : "Nashville number"} lead sheet` : notationView === "tab" ? "tablature" : "notation"} downloaded.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The notation export failed.");
    }
  }

  async function exportPartBook() {
    if (!song || !composition) return;
    const scope = previewScope === "song" ? undefined : previewScope;
    try {
      const pages = composition.tracks.flatMap((part) => renderNotationPages(song, notationView, scope, null, { ...score, trackId: part.id, diagrams: true }));
      if (!pages.length) throw new Error("There are no instrument parts to export.");
      downloadBlob(canvasesPdf(pages, score.paper, score.orientation), `${safeName(song.title)}-individual-parts.pdf`);
      setMessage(`Downloaded a part book with ${composition.tracks.length} separate instrument part${composition.tracks.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The instrument part book could not be exported.");
    }
  }

  function travelHistory(direction: "undo" | "redo") {
    const id = selectedSongId; const history = historyRef.current.get(id); const latest = libraryRef.current?.songs.find((item) => item.id === id);
    if (!history || !latest) return;
    const from = direction === "undo" ? history.past : history.future; const to = direction === "undo" ? history.future : history.past;
    const snapshot = from.pop(); if (!snapshot) return; to.push(latest); stopPlayback();
    persistSong(snapshot, false); setActiveMeasureIndex(0); setSelectedEventId(""); setHistoryTick((tick) => tick + 1); setMessage(direction === "undo" ? "Change undone." : "Change redone.");
  }
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".song-builder")) return;
      const editable = target.matches("input, textarea, select, [contenteditable=true]");
      if (stageMode && !editable && !target.closest("button, a")) {
        if (event.key === "Escape") { event.preventDefault(); setStageMode(false); return; }
        if (event.code === "Space") {
          event.preventDefault();
          if (["playing", "count-in", "loading"].includes(playbackState)) pausePlayback();
          else if (playbackState === "paused") resumePlayback();
          else void startPlayback({ ...practice, enabled: false, countIn: true }, playbackScope, playbackTempo);
          return;
        }
        if (event.key === "ArrowRight" && !stageAutoFollow) { event.preventDefault(); setPage((current) => Math.min(pageCount - 1, current + 1)); return; }
        if (event.key === "ArrowLeft" && !stageAutoFollow) { event.preventDefault(); setPage((current) => Math.max(0, current - 1)); return; }
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && key === "k") { event.preventDefault(); setCommandsOpen(true); return; }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && ["z", "y"].includes(key)) {
        if (editable) return;
        event.preventDefault(); travelHistory(event.shiftKey || key === "y" ? "redo" : "undo");
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || editable) return;
      if (key === "[") {
        event.preventDefault(); setActiveMeasureIndex((current) => Math.max(0, current - 1)); setSelectedEventId("");
      } else if (key === "]") {
        event.preventDefault(); setActiveMeasureIndex((current) => Math.min(Math.max(0, sectionMeasures.length - 1), current + 1)); setSelectedEventId("");
      } else if (target.closest('[data-builder-panel="compose"]')) {
        if (key === "c" && track?.instrument !== "percussion") setEventMode("chord");
        else if (key === "n") setEventMode("note");
        else if (key === "r") setEventMode("rest");
      }
    };
    window.addEventListener("keydown", handle); return () => window.removeEventListener("keydown", handle);
  }, [sectionMeasures.length, track?.instrument, stageMode, stageAutoFollow, playbackState, practice, playbackScope, playbackTempo, pageCount]);
  function saveRevision(name: string) {
    if (!song || !composition) return;
    persistSong({ ...song, builderRevisions: [...(song.builderRevisions ?? []), { id: UID("revision"), name, savedAt: new Date().toISOString(), composition }].slice(-20) });
    setMessage("Revision saved.");
  }
  function acceptPendingImport() {
    if (!pendingImport) return;
    const imported = pendingImport;
    const composition = imported.composition;
    const base = createManualSong({ title: imported.title, artist: imported.artist, key: composition.key, bpm: composition.bpm, timeSignature: composition.timeSignature, chords: [] });
    const fresh = { ...base, composition, sections: librarySections(composition), ...(imported.builderPhrases ? { builderPhrases: imported.builderPhrases } : {}), ...(imported.builderArrangements ? { builderArrangements: imported.builderArrangements } : {}), ...(imported.builderPartVariations ? { builderPartVariations: imported.builderPartVariations } : {}) };
    persistSong(fresh); openSong(fresh); setPendingImport(null);
    setMessage(`Imported ${imported.fileName}. ${imported.warnings.join(" ")}`);
  }

  async function importFile(file: File) {
    importFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (file.size > 20 * 1024 * 1024) { setMessage("Choose a file smaller than 20 MB."); return; }
    try {
      setPendingImport(null);
      if (/\.(?:cho|chordpro|pro|txt)$/i.test(file.name)) {
        const parsed = parseChordChart(await file.text());
        setPendingImport({ fileName: file.name, title: parsed.title, artist: parsed.artist, composition: parsed.composition, warnings: [] });
        return;
      }
      const imported = /\.gp(?:3|4|5|6|7|8|x)?$/i.test(file.name) ? await importGuitarPro(await file.arrayBuffer()) : /\.json$/i.test(file.name) ? { ...readPortableSong(await file.text()), warnings: [] as string[] } : /\.midi?$/i.test(file.name) ? importMidi(await file.arrayBuffer()) : importMusicXml(/\.mxl$/i.test(file.name) ? await extractMusicXml(await file.arrayBuffer()) : await file.text());
      const composition = imported.composition;
      if (!composition) throw new Error("The imported composition is invalid.");
      setPendingImport({ fileName: file.name, title: imported.title, artist: imported.artist, composition, warnings: imported.warnings ?? [], ...("builderPhrases" in imported ? { builderPhrases: imported.builderPhrases, builderArrangements: imported.builderArrangements, builderPartVariations: imported.builderPartVariations } : {}) });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not import this file."); }
  }

  const commandList: SongBuilderCommand[] = [
    { id: "workspace-compose", label: "Open Compose workspace", keywords: "write notes chords", run: () => setWorkspace("compose") },
    { id: "workspace-arrange", label: "Open Arrange workspace", keywords: "sections tracks timeline", run: () => setWorkspace("arrange") },
    { id: "workspace-practice", label: "Open Practice workspace", keywords: "play follow feedback", run: () => setWorkspace("practice") },
    { id: "workspace-export", label: "Open Export workspace", keywords: "notation pdf png midi", run: () => setWorkspace("export") },
    { id: "play", label: playbackState === "paused" ? "Resume playback" : playbackState === "playing" ? "Pause playback" : "Play arrangement", keywords: "listen preview", disabled: !song, run: () => playbackState === "paused" ? resumePlayback() : playbackState === "playing" ? pausePlayback() : void startPlayback() },
    { id: "stop", label: "Stop playback", keywords: "rewind", disabled: playbackState === "idle", run: stopPlayback },
    { id: "add-section", label: "Add arrangement section", keywords: "verse chorus bridge", disabled: !composition || composition.sections.length >= 64, run: createSection },
    { id: "duplicate-section", label: `Duplicate ${section?.title ?? "current section"}`, keywords: "copy arrangement", disabled: !composition || !section || composition.sections.length >= 64, run: () => { if (!composition || !section) return; const index = composition.sections.findIndex((item) => item.id === section.id); const next = duplicateCompositionSection(composition, section.id); saveComposition(next); const duplicate = next.sections[index + 1]; if (duplicate) { setActiveSectionId(duplicate.id); setActiveMeasureIndex(0); } } },
    { id: "add-measure", label: "Add bar to current section", keywords: "measure bar", disabled: !composition || !section || !track || (section.measuresByTrack[track.id]?.length ?? 0) >= 512, run: () => { if (composition && section) saveComposition(addCompositionMeasure(composition, section.id)); } },
    { id: "add-guitar", label: "Add guitar track", keywords: "instrument part", disabled: !composition || composition.tracks.length >= 15, run: () => addTrack("guitar") },
    { id: "undo", label: "Undo last edit", shortcut: "⌘/Ctrl Z", disabled: !historyRef.current.get(song?.id ?? "")?.past.length, run: () => travelHistory("undo") },
    { id: "redo", label: "Redo last edit", shortcut: "⌘/Ctrl ⇧Z", disabled: !historyRef.current.get(song?.id ?? "")?.future.length, run: () => travelHistory("redo") },
    { id: "revision", label: "Save named revision", keywords: "snapshot history", disabled: !song, run: () => saveRevision(`Revision ${new Date().toLocaleDateString()}`) },
    { id: "download-pdf", label: "Download score as PDF", keywords: "print notation export", disabled: !song, run: () => void exportNotation("pdf") },
    { id: "download-png", label: "Download score as PNG", keywords: "image notation export", disabled: !song, run: () => void exportNotation("png") },
  ];
  const sharedTransportSection = composition?.sections.find((item) => item.id === playbackScope) ?? composition?.sections[0];
  const sharedTransportBpm = sharedTransportSection?.bpm ?? composition?.bpm ?? 90;
  const sharedTransportMeter = sharedTransportSection?.timeSignature ?? composition?.timeSignature ?? "4/4";

  if (!library) return <section className="song-builder card"><p>Loading Song Builder…</p></section>;

  return <div className={`song-builder builder-workspace ${song ? "builder-has-song" : ""} ${libraryOpen ? "builder-library-open" : ""} ${focusMode ? "builder-focus-mode" : ""} ${stageMode ? "builder-stage-active" : ""}`} data-workspace={workspace}>
    <header className="song-builder-heading">
      <div><span className="label">Compose and rehearse</span><h1><LocalizedCopy id="songBuilderTitle" /></h1><p>Compose fretted, keyboard, vocal, orchestral, and percussion parts in one arrangement.</p></div>
      <Link className="btn" href="/song-library">Open Song Library</Link>
    </header>

    {stageMode && song && composition ? <SongBuilderStageMode song={song} composition={composition} bars={playbackTimeline.bars} view={notationView} score={score} page={stagePage} pageCount={stagePageCount} position={playbackPosition} playbackState={playbackState} currentSection={playbackSection ?? section} currentBpm={(feedbackBar?.bpm ?? section?.bpm ?? composition.bpm) * playbackTempo / 100} cue={activeArrangementCue?.label ?? (feedbackCue?.event.chord || (feedbackCue?.event.lyric ? `“${feedbackCue.event.lyric}”` : undefined))} autoFollow={stageAutoFollow} loop={loop} tempo={playbackTempo} countIn={countIn} midiInputs={midiInputs} midiInputId={midiInputId} footswitchPitch={stageFootswitchPitch} footswitchAction={stageFootswitchAction} onStart={() => { void startPlayback({ ...practice, enabled: false, countIn: true }, playbackScope, playbackTempo); }} onPause={pausePlayback} onResume={resumePlayback} onStop={stopPlayback} onPage={(next) => { setStageAutoFollow(false); setPage(Math.max(0, Math.min(stagePageCount - 1, next))); }} onAutoFollow={(enabled) => { setStageAutoFollow(enabled); if (enabled && stageFollowPage >= 0) setPage(stageFollowPage); }} onLoop={setLoop} onTempo={(next) => { stopPlayback(); setPlaybackTempo(next); }} onConnectMidi={() => void connectMidiInput()} onMidiInput={setMidiInputId} onFootSwitchPitch={setStageFootswitchPitch} onFootswitchAction={setStageFootswitchAction} onExit={() => setStageMode(false)} /> : null}

    {guideStep!==null?<section className="card builder-guide" aria-label="Song Builder introduction"><h2>Your first four bars · step {guideStep+1} of 4</h2><p>{["Create a separate practice song with four empty bars.","Write a C–G–Am–F progression, then try changing one chord in the grid.","Hear the four bars and follow the playhead. Stop playback when ready.","Export your score and keep a portable composition backup."][Math.min(guideStep,3)]}</p><button className="btn primary" type="button" onClick={()=>{if(guideStep===0){const comp=createSongComposition();const base=createManualSong({title:"My first four bars",artist:"Me",key:comp.key,bpm:comp.bpm,timeSignature:comp.timeSignature,chords:[]});const fresh={...base,composition:comp,sections:librarySections(comp)};persistSong(fresh);openSong(fresh);guidedSongRef.current=fresh.id;setWorkspace("compose");setGuideStep(1);}else if(guideStep===1){if(song?.id!==guidedSongRef.current){setMessage("Use Start again to create a separate guide song.");return;}const comp=createTemplate("Pop song");comp.sections=comp.sections.slice(0,1);saveComposition(comp);setActiveSectionId(comp.sections[0].id);setActiveTrackId(comp.tracks[0].id);setGuideStep(2);}else if(guideStep===2){void startPlayback();setWorkspace("practice");setGuideStep(3);}else{stopPlayback();setWorkspace("export");void exportNotation("pdf");setGuideStep(null);try{localStorage.setItem("chord-builder-guide-seen","yes");}catch{}}}}>{["Create guide song","Fill four-bar progression","Play and follow along","Download score"][Math.min(guideStep,3)]}</button><button className="btn" type="button" onClick={()=>setGuideStep(0)}>Start again</button><button className="btn" type="button" onClick={()=>{setGuideStep(null);try{localStorage.setItem("chord-builder-guide-seen","yes");}catch{}}}>Dismiss guide</button></section>:null}
    <div className="song-builder-shell">
      <aside className="song-builder-side card">
        <span className="label">Your songs</span>
        <h2>Start a composition</h2>
        <form className="song-builder-create" onSubmit={createSong}>
          <label>Song title<input required maxLength={160} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="e.g. The Long Way Home" /></label>
          <label>Artist<input required maxLength={160} value={newArtist} onChange={(event) => setNewArtist(event.target.value)} placeholder="Your name" /></label>
          <label>Starting template<select value={template} onChange={(e) => setTemplate(e.target.value as BuilderTemplate)}>{TEMPLATES.map((item) => <option key={item}>{item}</option>)}</select></label><button className="btn primary" type="submit">Create song</button><label>Import Guitar Pro, MIDI, MusicXML, or ChordPro<input type="file" accept=".gp,.gp3,.gp4,.gp5,.gp6,.gp7,.gp8,.gpx,.mid,.midi,.musicxml,.xml,.mxl,.json,.cho,.chordpro,.pro,.txt" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = ""; }}/></label>
        </form>
        <details className="builder-chord-chart-import"><summary>Paste a ChordPro or chord chart</summary><p>Use inline chord labels such as <code>[C]Words [G]continue</code>. Chords become editable events and lyric lines are kept in each section.</p><SongBuilderChartCapture onText={setChordChartDraft} onMessage={setMessage}/><label>Chord chart<textarea rows={6} maxLength={1000000} value={chordChartDraft} onChange={(event) => setChordChartDraft(event.target.value)} placeholder="{title: My song}\n{artist: Me}\n{key: G}\n{start_of_verse}\n[G]I wrote a [D]line\n[Em]Then another [C]line\n{end_of_verse}" /></label><button type="button" className="btn" disabled={!chordChartDraft.trim()} onClick={() => importChordChart(chordChartDraft)}>Review and import chart</button></details>
        <p className="song-builder-save-note">Genre starters include editable chord, bass, keyboard, and drum parts where they fit the style.</p>
        <p className="song-builder-save-note">Songs autosave in this browser and appear in Song Library.</p>
        <div className="song-builder-saved-list" aria-label="Saved songs">
          {songs.map((item) => <button key={item.id} type="button" className={selectedSongId === item.id ? "active" : ""} onClick={() => openSong(item)}><strong>{item.title}</strong><span>{item.artist}{item.composition ? " · editable" : " · convert to edit"}</span></button>)}
          {!songs.length ? <p>Your original songs will appear here.</p> : null}
        </div>
      </aside>

      {song && composition && section && track ? <main className="song-builder-main">
        <div className="builder-edit-toolbar card" role="toolbar" aria-label="Editing controls">
          <nav className="builder-workspace-nav" aria-label="Song Builder workspace">{(["compose","arrange","practice","export"] as const).map(view=><button className="btn" key={view} type="button" aria-pressed={workspace===view} onClick={()=>setWorkspace(view)}>{view[0].toUpperCase()+view.slice(1)}</button>)}</nav><button className="btn" type="button" onClick={() => setCommandsOpen(true)}>Commands ⌘/Ctrl K</button><button className="btn" type="button" onClick={()=>setLibraryOpen(!libraryOpen)} aria-expanded={libraryOpen}>Songs</button><button className="btn" type="button" onClick={()=>setGuideStep(0)}>Quick guide</button>
          <button className="btn" type="button" disabled={!historyRef.current.get(song.id)?.past.length} onClick={() => travelHistory("undo")}>Undo</button>
          <button className="btn" type="button" disabled={!historyRef.current.get(song.id)?.future.length} onClick={() => travelHistory("redo")}>Redo</button>
          <button className="btn" type="button" aria-pressed={focusMode} onClick={() => setFocusMode(!focusMode)}>{focusMode ? "Full workspace" : "Focus note entry"}</button>
          {focusMode ? <><label>Section<select value={section.id} onChange={(e) => { setActiveSectionId(e.target.value); setActiveMeasureIndex(0); }}>{composition.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label>Track<select value={track.id} onChange={(e) => { setActiveTrackId(e.target.value); setActiveMeasureIndex(0); }}>{composition.tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Bar<select value={activeMeasureIndex} onChange={(e) => setActiveMeasureIndex(Number(e.target.value))}>{sectionMeasures.map((_, index) => <option key={index} value={index}>{index + 1}</option>)}</select></label></> : null}
          <small>Editor keys: C chord · N note · R rest · [ / ] previous/next bar · arrows/Home/End move in the step grid. ⌘/Ctrl+Z undo · Shift+⌘/Ctrl+Z redo.</small>
        </div>
        <div className="builder-panel-stack"><section className="song-builder-card card" data-builder-panel="metadata">
          <div className="song-builder-card-head"><div><span className="label">Song details</span><h2>{song.title}</h2></div><span className="song-builder-save" role="status">{saveMessage}</span></div>
          <div className="song-builder-fields">
            <label>Title<input value={titleDraft || song.title} maxLength={160} onChange={(event) => setTitleDraft(event.target.value)} onBlur={() => updateSongField("title", titleDraft)} /></label>
            <label>Artist<input value={artistDraft || song.artist} maxLength={160} onChange={(event) => setArtistDraft(event.target.value)} onBlur={() => updateSongField("artist", artistDraft)} /></label>
            <label>Key<select value={composition.key} onChange={(event) => updateComposition((current) => ({ ...current, key: event.target.value }))}>{SONG_BUILDER_KEYS.map((key) => <option key={key} value={key}>{key}</option>)}</select></label>
            <label>Tempo · BPM<input type="number" min={40} max={240} value={composition.bpm} onChange={(event) => updateComposition((current) => ({ ...current, bpm: Math.max(40, Math.min(240, Number(event.target.value) || 90)) }))} /></label>
            <label>Time signature<select value={composition.timeSignature} onChange={(event) => updateComposition((current) => ({ ...current, timeSignature: event.target.value }))}>{!SONG_BUILDER_METERS.includes(composition.timeSignature) ? <option>{composition.timeSignature}</option> : null}{SONG_BUILDER_METERS.map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
        </section>

        <section className="song-builder-card card" data-builder-panel="arrange" aria-label="Arrangement sections">
          <div className="song-builder-card-head"><div><span className="label">Arrangement</span><h2>Sections and measures</h2></div><div className="builder-inline-actions"><button className="btn" type="button" onClick={createSection}>Add section</button><button className="btn" type="button" disabled={composition.sections.length >= 64} onClick={() => { const sourceId = section.linkedTo ?? section.id; const sourceIndex = composition.sections.findIndex((item) => item.id === sourceId); const source = composition.sections[sourceIndex]; if (!source) return; const next = duplicateCompositionSection(composition, sourceId); const occurrence = next.sections[sourceIndex + 1]; if (!occurrence) return; next.sections[sourceIndex + 1] = { ...occurrence, title: `${source.title} repeat`, repeats: 1, linkedTo: source.id }; saveComposition(syncLinkedSections(next)); setActiveSectionId(occurrence.id); setActiveMeasureIndex(0); setMessage(`Added a linked repeat of ${source.title}. Editing either occurrence updates both.`); }}>Add linked repeat</button></div></div>
          <div className="song-builder-section-list">{composition.sections.map((item, index) => <div className={item.id === section.id ? "active" : ""} key={item.id}>
            <button type="button" className="song-builder-section-select" aria-pressed={item.id === section.id} onClick={() => { setActiveSectionId(item.id); setActiveMeasureIndex(0); }}><strong>{item.title}</strong><span>{item.kind} · {measureCount(item)} bars · repeats {item.repeats}</span></button>
            <div className="song-builder-icon-actions"><button type="button" aria-label={`Move ${item.title} up`} disabled={index === 0} onClick={() => updateComposition((current) => reorderCompositionSection(current, item.id, -1))}>↑</button><button type="button" aria-label={`Move ${item.title} down`} disabled={index === composition.sections.length - 1} onClick={() => updateComposition((current) => reorderCompositionSection(current, item.id, 1))}>↓</button><button type="button" aria-label={`Duplicate ${item.title}`} disabled={composition.sections.length >= 64} onClick={() => { const next = duplicateCompositionSection(composition, item.id); next.sections[index + 1].linkedTo = undefined; saveComposition(next); setActiveSectionId(next.sections[index + 1]?.id ?? item.id); }}>＋</button><button type="button" aria-label={`Delete ${item.title}`} disabled={composition.sections.length < 2} onClick={() => { const next = removeCompositionSection(composition, item.id); next.sections = next.sections.map((entry) => entry.linkedTo === item.id ? { ...entry, linkedTo: undefined } : entry); saveComposition(next); if (item.id === activeSectionId) { setActiveSectionId(next.sections[0]?.id ?? ""); setActiveMeasureIndex(0); } }}>×</button></div>
          </div>)}</div>
          <details className="builder-song-map"><summary>Search song map and bookmarks · {songBookmarks.length}</summary>
            <p>Search section names, lyrics, notes, chord symbols, and note names to jump directly to a bar.</p>
            <div className="builder-inline-actions"><label>Find a section, lyric, chord, or note<input type="search" maxLength={120} value={mapQuery} onChange={(event) => setMapQuery(event.target.value)} placeholder="Try chorus, Am, or a lyric" /></label><button className="btn" type="button" onClick={bookmarkCurrentPosition}>Bookmark selected bar</button></div>
            <ul className="builder-song-map-results">{mapItems.map((item) => <li key={`${item.sectionId}:${item.measureIndex}`}><button className="text-button" type="button" onClick={() => { setActiveSectionId(item.sectionId); setActiveTrackId(item.trackId); setActiveMeasureIndex(item.measureIndex); setSelectedEventId(""); setSelectedBeat(0); }}>{item.sectionTitle} · bar {item.measureIndex + 1}<small>{item.kind} · {item.summary}</small></button></li>)}{!mapItems.length ? <li className="song-builder-muted">No bars match this search.</li> : null}</ul>
            {songBookmarks.length ? <ul className="builder-song-map-bookmarks">{songBookmarks.map((bookmark) => <li key={bookmark.id}><button className="text-button" type="button" onClick={() => { const destination = composition.sections.find((item) => item.id === bookmark.sectionId); if (!destination) { setMessage("This bookmark points to a section that was removed."); return; } setActiveSectionId(destination.id); setActiveMeasureIndex(Math.min(measureCount(destination) - 1, Math.max(0, (bookmark.marker?.measure ?? 1) - 1))); setSelectedBeat(Math.max(0, (bookmark.marker?.beat ?? 1) - 1)); }}>{bookmark.label}{bookmark.marker?.chord ? ` · ${bookmark.marker.chord}` : ""}</button><button className="text-button" type="button" aria-label={`Remove bookmark ${bookmark.label}`} onClick={() => library && saveLibraryMetadata(deleteSectionBookmark(library, bookmark.id))}>Remove</button></li>)}</ul> : <p className="song-builder-muted">No bookmarks saved for this song yet.</p>}
          </details>
          <div className="builder-link-controls"><label>Link this occurrence to<select value={section.linkedTo ?? ""} onChange={(e) => updateSection(section.id, (current) => ({ ...current, linkedTo: e.target.value || undefined }))}><option value="">Independent section</option>{composition.sections.filter((item) => item.id !== section.id && !item.linkedTo && !composition.sections.some((linked) => linked.linkedTo === item.id)).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>{section.linkedTo ? <p>Notes follow the original section. Select “Independent section” to edit a separate copy.</p> : null}</div>
          <div className="song-builder-fields song-builder-section-fields">
            <label>Section name<input value={section.title} maxLength={120} onChange={(event) => updateSection(section.id, (current) => ({ ...current, title: event.target.value }))} /></label>
            <label>Section type<select value={section.kind} onChange={(event) => updateSection(section.id, (current) => ({ ...current, kind: event.target.value as SongCompositionSection["kind"] }))}>{["intro", "verse", "pre-chorus", "chorus", "bridge", "solo", "coda", "ending", "other"].map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select></label>
            <label>Repeats<input type="number" min={1} max={32} value={section.repeats} onChange={(event) => updateSection(section.id, (current) => ({ ...current, repeats: Math.max(1, Math.min(32, Number(event.target.value) || 1)) }))} /></label>
            <label>Section key · transpose parts<select aria-label={`Transpose ${section.title} to key`} value={section.key ?? composition.key} onChange={(event) => { const targetKey = event.target.value; saveComposition(transposeSectionToKey(composition, section.id, targetKey)); setMessage(`${section.title} transposed to ${targetKey}; its linked source remains unchanged.`); }}>{SONG_BUILDER_KEYS.map((key) => <option key={key} value={key}>{key}</option>)}</select></label>
            <label>Navigation mark<select value={section.navigationMark ?? ""} onChange={(event) => updateSection(section.id, (current) => ({ ...current, navigationMark: (event.target.value || undefined) as SongCompositionSection["navigationMark"] }))}><option value="">None</option><option value="segno">Segno · D.S. target</option><option value="coda">Coda · To Coda target</option></select></label>
            <label>After this section<select value={section.navigationJump ?? ""} onChange={(event) => updateSection(section.id, (current) => ({ ...current, navigationJump: (event.target.value || undefined) as SongCompositionSection["navigationJump"] }))}><option value="">Continue</option><option value="da-capo">D.C. · return to beginning once</option><option value="dal-segno">D.S. · return to Segno once</option><option value="to-coda">To Coda · after D.C./D.S.</option><option value="fine">Fine · stop after D.C./D.S.</option></select></label>
            <label>Section tempo<input type="number" min={40} max={240} placeholder={`${composition.bpm} BPM`} value={section.bpm ?? ""} onChange={(event) => updateSection(section.id, (current) => ({ ...current, bpm: event.target.value ? Math.max(40, Math.min(240, Number(event.target.value) || composition.bpm)) : undefined }))} /></label>
            <label>Section meter<select value={section.timeSignature ?? composition.timeSignature} onChange={(event) => updateSection(section.id, (current) => ({ ...current, timeSignature: event.target.value === composition.timeSignature ? undefined : event.target.value }))}>{!SONG_BUILDER_METERS.includes(section.timeSignature ?? composition.timeSignature) ? <option>{section.timeSignature ?? composition.timeSignature}</option> : null}{SONG_BUILDER_METERS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Section notes<input value={section.notes ?? ""} maxLength={2000} onChange={(event) => updateSection(section.id, (current) => ({ ...current, notes: event.target.value }))} placeholder="Arrangement notes" /></label>
            <label className="song-builder-wide">Lyrics<textarea value={section.lyrics ?? ""} maxLength={4000} rows={2} onChange={(event) => updateSection(section.id, (current) => ({ ...current, lyrics: event.target.value }))} placeholder="Optional lyrics for this section" /></label>
          </div>
          <details className="builder-arrangement-cues"><summary>Arrangement cues · {section.cues?.length ?? 0}</summary><p>Add rehearsal markers such as Build or Drop at the start of the selected bar. The active cue appears during playback and is saved with the composition.</p>
            <div className="builder-inline-actions"><label>Cue label<input maxLength={80} value={cueDraft} onChange={(event) => setCueDraft(event.target.value)} placeholder="Build, drop, solo…" /></label><button className="btn" type="button" disabled={!cueDraft.trim() || (section.cues?.length ?? 0) >= 128} onClick={() => addArrangementCue(cueDraft)}>Add cue at bar {activeMeasureIndex + 1}</button>{["Build", "Drop", "Repeat", "Solo"].map((label) => <button className="text-button" key={label} type="button" disabled={(section.cues?.length ?? 0) >= 128} onClick={() => addArrangementCue(label)}>{label}</button>)}</div>
            {section.cues?.length ? <ol>{section.cues.map((cue) => <li key={cue.id}><button className="text-button" type="button" onClick={() => { setActiveMeasureIndex(Math.min(sectionMeasures.length - 1, cue.measure - 1)); setSelectedEventId(""); setSelectedBeat(Math.max(0, cue.beat - 1)); }}>{cue.label} · bar {cue.measure}, beat {cue.beat}</button><button className="text-button" type="button" aria-label={`Remove ${cue.label} arrangement cue`} onClick={() => updateSection(section.id, (current) => ({ ...current, cues: current.cues?.filter((item) => item.id !== cue.id) }))}>Remove</button></li>)}</ol> : <p>No arrangement cues yet.</p>}
          </details>
          <div className="song-builder-measures"><strong>Bars</strong><div>{sectionMeasures.map((_, index) => { const cueLabels = section.cues?.filter((cue) => cue.measure === index + 1).map((cue) => cue.label) ?? []; return <button type="button" key={index} className={activeMeasureIndex === index ? "active" : ""} data-has-cue={cueLabels.length ? "true" : undefined} title={cueLabels.length ? `Bar ${index + 1}: ${cueLabels.join(", ")}` : `Bar ${index + 1}`} aria-label={cueLabels.length ? `Bar ${index + 1}, cues: ${cueLabels.join(", ")}` : `Bar ${index + 1}`} aria-pressed={activeMeasureIndex === index} onPointerDown={(e) => { if (e.shiftKey) { setPractice({ ...practice, enabled: true, start: Math.min(activeMeasureIndex, index) + 1, end: Math.max(activeMeasureIndex, index) + 1 }); setPlaybackScope(section.id); setLoop(true); } else rangeAnchorRef.current = index; }} onPointerEnter={(e) => { if (e.buttons === 1 && rangeAnchorRef.current !== null) { setPractice({ ...practice, enabled: true, start: Math.min(rangeAnchorRef.current, index) + 1, end: Math.max(rangeAnchorRef.current, index) + 1 }); setPlaybackScope(section.id); setLoop(true); } }} onPointerUp={() => { rangeAnchorRef.current = null; }} onClick={() => { setActiveMeasureIndex(index); setSelectedEventId(""); }}>{index + 1}</button>; })}<button type="button" disabled={sectionMeasures.length >= 512} onClick={() => { updateComposition((current) => addCompositionMeasure(current, section.id)); setActiveMeasureIndex(sectionMeasures.length); }}>＋ Add bar</button>{sectionMeasures.length > 1 ? <button type="button" className="text-button" onClick={() => { const index = Math.min(activeMeasureIndex, sectionMeasures.length - 1); updateComposition((current) => removeCompositionMeasure(current, section.id, activeMeasureIndex)); setActiveMeasureIndex(Math.max(0, index - (index === sectionMeasures.length - 1 ? 1 : 0))); }}>Remove selected bar</button> : null}</div></div>
        </section>

        <section className="song-builder-card card" data-builder-panel="tracks" aria-label="Instrument tracks">
          <div className="song-builder-card-head"><div><span className="label">Tracks</span><h2>Choose the part to edit</h2></div>{availableInstruments.length ? <div className="song-builder-add-track">{availableInstruments.map((instrument) => <button key={instrument} className="btn" type="button" onClick={() => addTrack(instrument)}>Add {instrumentLabel(instrument)}</button>)}</div> : <span className="song-builder-muted">All instrument tracks added</span>}</div>
          <div className="song-builder-track-list">{composition.tracks.map((item) => <button key={item.id} type="button" aria-pressed={item.id === track.id} className={item.id === track.id ? "active" : ""} onClick={() => { setActiveTrackId(item.id); setNoteString(Math.min(noteString, item.tuning.length)); setActiveMeasureIndex((current) => Math.min(current, Math.max(0, (section?.measuresByTrack[item.id]?.length ?? 1) - 1))); }}><strong>{item.name}</strong><span>{instrumentLabel(item.instrument)} · {item.tuningLabel}</span></button>)}</div>
          <div className="song-builder-fields song-builder-track-fields">
            <label>Track name<input value={track.name} maxLength={80} onChange={(event) => updateTrack(track.id, (current) => ({ ...current, name: event.target.value }))} /></label>
            {isFrettedInstrument(track.instrument) ? <>
              <label>Tuning<select value={isCustomTuning ? "custom" : matchingTuningPreset?.label ?? "custom"} onChange={(event) => { const preset = SONG_BUILDER_TUNINGS[track.instrument].find((item) => item.label === event.target.value); if (preset) updateTrack(track.id, (current) => updateTrackTuning(current, preset.midi, preset.label)); else { setCustomTuningDraft(track.tuning.map(midiNoteLabel).join(" ")); updateTrack(track.id, (current) => updateTrackTuning(current, current.tuning, "Custom tuning")); } }}><optgroup label={`${track.instrument} presets`}>{SONG_BUILDER_TUNINGS[track.instrument].map((preset) => <option key={preset.label} value={preset.label}>{preset.label}</option>)}</optgroup><option value="custom">Custom tuning</option></select></label>
              <label>Capo<input type="number" min={0} max={12} value={track.capo} onChange={(event) => updateTrack(track.id, (current) => ({ ...current, capo: Math.max(0, Math.min(12, Number(event.target.value) || 0)) }))} /></label>
            </> : <p className="song-builder-muted">MIDI part · enter or record notes at concert pitch. {writtenPitchOffset(track.instrument) !== 0 ? "The printed part uses its conventional written octave and transposition." : ""}</p>}
            <label className="song-builder-check"><input type="checkbox" checked={track.muted === true} onChange={(event) => updateTrack(track.id, (current) => ({ ...current, muted: event.target.checked }))} /> Mute during listen-back</label>
            {isFrettedInstrument(track.instrument) && isCustomTuning ? <label className="song-builder-wide">Open strings · low to high<input value={customTuningDraft || track.tuning.map(midiNoteLabel).join(" ")} onChange={(event) => setCustomTuningDraft(event.target.value)} onBlur={() => { const pitches = parseTuningNotes(customTuningDraft); if (pitches) updateTrack(track.id, (current) => updateTrackTuning(current, pitches, `Custom · ${customTuningDraft.trim()}`)); else if (customTuningDraft.trim()) setMessage("Use note names with octaves, such as E2 A2 D3 G3 B3 E4."); }} placeholder="E2 A2 D3 G3 B3 E4" /></label> : null}
          </div>
          {composition.tracks.length > 1 ? <button className="text-button song-builder-remove-track" type="button" onClick={() => { const next = removeCompositionTrack(composition, track.id); saveComposition(next); setActiveTrackId(next.tracks[0]?.id ?? ""); }}>Remove {track.name} track</button> : null}
        </section>

        <section className="song-builder-card card" data-builder-panel="compose" aria-label="Chord and note editor">
          <div className="song-builder-card-head"><div><span className="label">Bar {activeMeasureIndex + 1} · {section.title}</span><h2>{track.name} part</h2></div><span className="song-builder-muted">{stepCount} grid positions · {meter} · {section.bpm ?? composition.bpm} BPM</span></div>
          <div className="song-builder-fields song-builder-entry-fields">
            <label>Entry type<select value={eventMode} onChange={(event) => setEventMode(event.target.value as "chord" | "note" | "rest")}>
              {track.instrument !== "percussion" ? <option value="chord">Chord</option> : null}<option value="note">{track.instrument === "percussion" ? "Drum hit" : "Single note"}</option><option value="rest">Rest</option>
            </select></label>
            {eventMode === "chord" ? <label>Chord name<input list="song-builder-chord-list" value={chordQuery} onChange={(event) => setChordQuery(event.target.value)} placeholder="Search chord names" /><datalist id="song-builder-chord-list">{queryChords.map((name) => <option key={name} value={name} />)}</datalist><small>{CHORD_LOOKUP.has(chordQuery) ? "Chord from Chord Hero library" : queryChords.length ? "Choose a suggested chord" : "Type a chord name"}</small></label> : eventMode === "note" ? isFrettedInstrument(track.instrument) ? <><label>String<select value={noteString} onChange={(event) => setNoteString(Number(event.target.value))}>{Array.from({ length: track.tuning.length }, (_, index) => track.tuning.length - index).map((number) => <option key={number} value={number}>String {number} · {midiNoteLabel(track.tuning[track.tuning.length - number])}</option>)}</select></label><label>Fret<input type="number" min={0} max={24} value={noteFret} onChange={(event) => setNoteFret(Math.max(0, Math.min(24, Number(event.target.value) || 0)))} /></label></> : track.instrument === "percussion" ? <label>Drum sound<select value={midiPitchDraft} onChange={(event) => setMidiPitchDraft(Number(event.target.value))}>{SONG_BUILDER_DRUMS.map(({ pitch, label }) => <option key={pitch} value={pitch}>{label} · MIDI {pitch}</option>)}</select></label> : <label>Pitch<select value={midiPitchDraft} onChange={(event) => setMidiPitchDraft(Number(event.target.value))}>{Array.from({ length: 61 }, (_, index) => index + 36).map((pitch) => <option key={pitch} value={pitch}>{midiNoteLabel(pitch)}</option>)}</select></label> : null}
            <label>Duration<select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>{DURATIONS.map((item) => <option key={item.label} value={item.value}>{item.label}</option>)}</select></label>
            <label className="song-builder-check"><input type="checkbox" checked={accentNext} onChange={(event) => setAccentNext(event.target.checked)} /> Accent next event</label>
          </div>
          <p className="song-builder-help">Choose a chord or enter a note, then select a position. Fretboard parts use strings and frets; piano and vocal parts use concert-pitch MIDI notes; percussion uses individual General MIDI drum sounds. In the score, drag an event to another measure on the same part to move it. Empty positions are silent; explicit rests are available in Entry type.</p>
          {eventMode !== "rest" && isFrettedInstrument(track.instrument) ? <div className="song-builder-fretboard" role="group" aria-label={eventMode === "note" ? "Choose a string and fret for a note" : "Choose a fret for each string in the chord voicing"}>
            <div className="song-builder-fretboard-row song-builder-fretboard-heading"><span>{eventMode === "note" ? "String" : "Voicing"}</span><span>{eventMode === "chord" ? "X" : ""}</span>{Array.from({ length: 13 }, (_, fret) => <span key={fret}>{fret}</span>)}</div>
            {Array.from({ length: track.tuning.length }, (_, row) => {
              const stringNumber = row + 1;
              const tuningIndex = track.tuning.length - stringNumber;
              return <div className="song-builder-fretboard-row" key={stringNumber}>
                <strong>String {stringNumber}<small>{midiNoteLabel(track.tuning[tuningIndex])}</small></strong>
                {eventMode === "chord" ? <button type="button" className={displayedVoicing?.[tuningIndex] === null ? "selected" : ""} aria-label={`Mute string ${stringNumber} in ${chordQuery}`} aria-pressed={displayedVoicing?.[tuningIndex] === null} onClick={() => { const next = displayedVoicing ? [...displayedVoicing] : Array.from({ length: track.tuning.length }, () => null); next[tuningIndex] = null; setVoicingDraft(next); setVoicingEdited(true); }}>×</button> : <span />}
                {Array.from({ length: 13 }, (_, fret) => <button type="button" key={fret} className={eventMode === "note" ? noteString === stringNumber && noteFret === fret ? "selected" : "" : displayedVoicing?.[tuningIndex] === fret ? "selected" : ""} aria-label={`String ${stringNumber}, fret ${fret}${eventMode === "note" ? ", select note" : ` for ${chordQuery} voicing`}`} aria-pressed={eventMode === "note" ? noteString === stringNumber && noteFret === fret : displayedVoicing?.[tuningIndex] === fret} onClick={() => {
                  if (eventMode === "note") { setNoteString(stringNumber); setNoteFret(fret); return; }
                  const next = displayedVoicing ? [...displayedVoicing] : Array.from({ length: track.tuning.length }, () => null); next[tuningIndex] = fret; setVoicingDraft(next); setVoicingEdited(true);
                }}>{eventMode === "chord" && displayedVoicing?.[tuningIndex] === fret ? fret : eventMode === "note" && noteString === stringNumber && noteFret === fret ? fret : ""}</button>)}
              </div>;
            })}
            <p>{eventMode === "note" ? `Selected: string ${noteString}, fret ${noteFret}.` : voicingEdited ? "Tap a fret or × for each string. The voicing is saved with the chord." : displayedVoicing ? "Known guitar shapes start from Chord Hero’s voicing. Tap frets to customize." : "Tap frets to enter a custom chord voicing for this instrument."}</p>
          </div>
          : null}
          <div className="song-builder-grid-scroll"><div className="song-builder-step-grid" style={{ "--steps": stepCount } as CSSProperties} role="group" aria-label={`${track.name} bar ${activeMeasureIndex + 1} composition grid`}>
            {Array.from({ length: stepCount }, (_, step) => {
              const event = eventAtStep(activeMeasure, step, composition.subdivision);
              const isPlayhead = playbackPosition?.sectionId === section.id && playbackPosition.measureIndex === activeMeasureIndex && Math.floor(playbackPosition.beat * composition.subdivision / 4) === step;
              const text = event ? event.kind === "rest" ? "Rest" : event.kind === "chord" ? event.chord : event.string ? `${event.string}:${event.fret}` : event.midiPitches?.map((pitch) => track.instrument === "percussion" ? songBuilderDrumName(pitch) : midiNoteLabel(pitch)).join(" + ") ?? "Note" : "·";
              return <button key={step} data-grid-step={step} tabIndex={Math.min(keyboardGridStep, stepCount - 1) === step ? 0 : -1} type="button" className={`${event ? "filled" : ""} ${event?.accent ? "accented" : ""} ${isPlayhead ? "playhead" : ""}`} aria-pressed={Boolean(event)} aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter Space" aria-label={`Grid position ${step + 1}: ${event ? `${event.kind} ${text}` : "rest"}. Activate to ${event ? "edit" : `add ${eventMode}`}.`} onFocus={() => setKeyboardGridStep(step)} onKeyDown={(keyEvent) => {
                const destination = keyEvent.key === "ArrowLeft" ? Math.max(0, step - 1) : keyEvent.key === "ArrowRight" ? Math.min(stepCount - 1, step + 1) : keyEvent.key === "Home" ? 0 : keyEvent.key === "End" ? stepCount - 1 : null;
                if (destination !== null) { keyEvent.preventDefault(); setKeyboardGridStep(destination); keyEvent.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-grid-step="${destination}"]`)?.focus(); }
              }} onClick={(click) => { setKeyboardGridStep(step); if (click.shiftKey) { setSelectedBeat(step * 4 / composition.subdivision); setMessage(`Start here is set to beat ${1 + step * 4 / composition.subdivision}.`); } else toggleGridEvent(step); }}><small>{step + 1}</small><strong>{text}</strong></button>;
            })}
          </div></div>
          <p className="song-builder-help">Keyboard access: Tab to one grid position, then use ←/→ to move by step, Home/End to jump, and Enter or Space to add or select an event. Use C, N, or R to change the entry type while the editor is focused.</p>
          {track.instrument === "piano" || track.instrument === "vocals" ? <SongBuilderPianoRoll events={activeMeasure?.events ?? []} measures={section.measuresByTrack[track.id] ?? []} activeMeasureIndex={activeMeasureIndex} measureBeats={activeMeasure?.beats ?? measureQuarterBeats(meter)} subdivision={composition.subdivision} durationBeats={duration} onToggle={togglePianoRollNote} onToggleAtMeasure={togglePianoRollNoteAtMeasure} /> : null}
          <div className="song-builder-fields"><label>Pickup / measure length · quarter beats<input type="number" min={.25} max={16} step={.25} value={activeMeasure?.beats??measureQuarterBeats(meter)} onChange={e=>{const beats=Math.max(.25,Math.min(16,Number(e.target.value)||measureQuarterBeats(meter)));updateSection(section.id,current=>({...current,measuresByTrack:Object.fromEntries(Object.entries(current.measuresByTrack).map(([id,measures])=>[id,measures.map((bar,index)=>index===activeMeasureIndex?{...bar,beats}:bar)]))}));}}/></label><label>Tempo changes · beat:BPM<input key={`${section.id}-${activeMeasureIndex}`} placeholder="2:100, 3:120" defaultValue={activeMeasure?.tempoChanges?.map(mark=>`${mark.beat+1}:${mark.bpm}`).join(", ")??""} onBlur={e=>{const marks=e.target.value.trim()?e.target.value.split(",").map(item=>item.trim().split(":").map(Number)).map(([beat,bpm])=>({beat:beat-1,bpm})):[];if(marks.some(mark=>!Number.isFinite(mark.beat)||!Number.isFinite(mark.bpm)||mark.beat<0||mark.beat>=(activeMeasure?.beats??measureQuarterBeats(meter))||mark.bpm<40||mark.bpm>240)){setMessage("Use beat:BPM pairs within this measure, at 40–240 BPM.");return;}updateSection(section.id,current=>({...current,measuresByTrack:Object.fromEntries(Object.entries(current.measuresByTrack).map(([id,measures])=>[id,measures.map((bar,index)=>index===activeMeasureIndex?{...bar,tempoChanges:marks}:bar)]))}));}}/></label><label>Alternate ending · play on repeats<input key={`${section.id}-${activeMeasureIndex}-ending`} maxLength={40} placeholder={section.repeats > 1 ? `1–${section.repeats}, e.g. 2` : "Set section repeats first"} defaultValue={activeMeasure?.endingPasses?.join(", ") ?? ""} onBlur={event=>{const value=event.target.value.trim();const passes=value?value.split(",").map(item=>Number(item.trim())):[];if(passes.some(pass=>!Number.isInteger(pass)||pass<1||pass>section.repeats)){setMessage(`Use repeat numbers from 1 to ${section.repeats}.`);return;}updateComposition(current=>({...current,sections:current.sections.map(item=>item.id!==section.id?item:{...item,measuresByTrack:Object.fromEntries(Object.entries(item.measuresByTrack).map(([id,measures])=>[id,measures.map((bar,index)=>index!==activeMeasureIndex?bar:passes.length?{...bar,endingPasses:[...new Set(passes)].sort((a,b)=>a-b)}:{...bar,endingPasses:undefined})]))})}));setMessage(value?`Bar ${activeMeasureIndex+1} is assigned to repeat${passes.length===1?"":"s"} ${[...new Set(passes)].sort((a,b)=>a-b).join(", ")}.`:"Alternate ending removed from this bar.");}}/></label></div>
          <div className="song-builder-fields"><label>Beat grouping · denominator-note units<input key={`${section.id}-${activeMeasureIndex}-grouping`} defaultValue={activeMeasure?.beatGrouping?.join("+") ?? defaultBeatGrouping(meter, activeMeasure?.beats).join("+")} placeholder={defaultBeatGrouping(meter, activeMeasure?.beats).join("+")} aria-describedby="song-builder-beat-grouping-help" onBlur={(event) => { const beats = activeMeasure?.beats ?? measureQuarterBeats(meter); const parsed = parseBeatGrouping(event.target.value, meter, beats); if (parsed === null) { const { denominator } = meterParts(meter); const units = beats * denominator / 4; const unitName = denominator === 2 ? "half-note" : denominator === 4 ? "quarter-note" : denominator === 8 ? "eighth-note" : "sixteenth-note"; setMessage(`Beat groups must total ${Number(units.toFixed(2))} ${unitName} units for this bar, such as ${defaultBeatGrouping(meter, beats).join("+")}.`); event.currentTarget.value = activeMeasure?.beatGrouping?.join("+") ?? defaultBeatGrouping(meter, activeMeasure?.beats).join("+"); return; } const defaults = defaultBeatGrouping(meter, beats); const grouping = parsed?.join("+") === defaults.join("+") ? undefined : parsed; updateSection(section.id, (current) => ({ ...current, measuresByTrack: Object.fromEntries(Object.entries(current.measuresByTrack).map(([id, measures]) => [id, measures.map((bar, index) => index === activeMeasureIndex ? { ...bar, beatGrouping: grouping } : bar)])) })); setMessage(grouping ? `Beat grouping ${grouping.join("+")} saved for bar ${activeMeasureIndex + 1}.` : `Default ${meter} grouping restored for bar ${activeMeasureIndex + 1}.`); }} /><small id="song-builder-beat-grouping-help">Group beats for compound or asymmetric meters. Leave the default, or enter groups such as 2+2+3 in 7/8.</small></label></div>
          {activeMeasure ? <SongTempoAutomationLane ramps={activeMeasure.tempoRamps ?? []} measureBeats={activeMeasure.beats ?? measureQuarterBeats(meter)} baseBpm={activeMeasure.tempoChanges?.find((mark) => mark.beat <= 0)?.bpm ?? section.bpm ?? composition.bpm} onChange={(ramps) => updateSection(section.id, (current) => ({ ...current, measuresByTrack: Object.fromEntries(Object.entries(current.measuresByTrack).map(([id, measures]) => [id, measures.map((bar, index) => index === activeMeasureIndex ? { ...bar, tempoRamps: ramps } : bar)])) }))} /> : null}
          <details className="builder-nested-repeat-tools"><summary>Nested repeats · bar {activeMeasureIndex + 1}</summary><p>Mark repeat boundaries on bars. Repeats can nest up to eight levels; alternate endings use the active repeat pass.</p><div className="song-builder-fields"><label className="song-builder-check"><input type="checkbox" checked={Boolean(activeMeasure?.repeatStart)} disabled={!activeMeasure} onChange={(event) => updateMeasureStructure(section.id, activeMeasureIndex, (bar) => ({ ...bar, repeatStart: event.target.checked || undefined }))}/>Start repeat here</label><label className="song-builder-check"><input type="checkbox" checked={Boolean(activeMeasure?.repeatEnd)} disabled={!activeMeasure} onChange={(event) => updateMeasureStructure(section.id, activeMeasureIndex, (bar) => ({ ...bar, repeatEnd: event.target.checked || undefined }))}/>End repeat here</label><label>Repeat passes<input type="number" min={2} max={16} value={activeMeasure?.repeatTimes ?? 2} disabled={!activeMeasure?.repeatEnd} onChange={(event) => updateMeasureStructure(section.id, activeMeasureIndex, (bar) => ({ ...bar, repeatTimes: Math.max(2, Math.min(16, Number(event.target.value) || 2)) }))}/></label></div></details>
          <div className="song-builder-grid-footer"><label>Grid subdivision<select value={composition.subdivision} onChange={(event) => updateComposition((current) => ({ ...current, subdivision: Number(event.target.value) as SongComposition["subdivision"] }))}>{SONG_BUILDER_SUBDIVISIONS.map((value) => <option key={value} value={value}>{value === 4 ? "Quarter notes" : value === 8 ? "Eighth notes" : value === 12 ? "Triplets" : "Sixteenth notes"}</option>)}</select></label><button className="btn" type="button" onClick={clearMeasure} disabled={!activeMeasure?.events.length}>Clear bar</button></div>
        </section>

        {workspace==="arrange"?<SongBuilderTimeline hasSelection={Boolean(selectedEventId)} onEdit={()=>setWorkspace("compose")} composition={composition} onChange={saveComposition} onSelect={(sectionId,trackId,index,eventId)=>{setActiveSectionId(sectionId);setActiveTrackId(trackId);setActiveMeasureIndex(index);setSelectedEventId(eventId??"");}} onMessage={setMessage} position={playbackPosition} selectedSectionId={section.id} selectedMeasureIndex={activeMeasureIndex}/>:null}
        <SongBuilderStudio sharedPhrases={library.songs.flatMap(item=>item.builderPhrases??[]).slice(-200)} library={library} song={song} composition={composition} section={section} track={track} measureIndex={activeMeasureIndex} eventId={selectedEventId} workspace={workspace} startBeat={selectedBeat} onCapture={captureNote} onLocate={(sectionId, trackId, index) => { setActiveSectionId(sectionId); setActiveTrackId(trackId); setActiveMeasureIndex(index); setWorkspace("compose"); }} onChange={saveComposition} onSaveSong={persistSong} onApplyLibrary={applySyncedLibrary} onMessage={setMessage} onDownload={downloadBlob} transport={{ songId: song.id, songTitle: song.title, bpm: sharedTransportBpm, meter: sharedTransportMeter, scope: playbackScope, tempoScale: playbackTempo / 100, loop, onClock: applySharedTransport }}/>
        {workspace === "practice" ? <><SongBuilderReferenceTracks song={song} composition={composition} library={library} sectionId={section.id} playbackState={playbackState} timeline={playbackTimeline} position={playbackPosition} currentBpm={feedbackBar?.bpm ?? section.bpm ?? composition.bpm} onApplyLibrary={applySyncedLibrary} onMessage={setMessage}/><SongBuilderRecorder key={`${song.id}:${section.id}`} song={song} tracks={composition.tracks} signature={recordingSignature} sectionId={section.id} measureCount={sectionMeasures.length} selectedMeasure={activeMeasureIndex} preferredRange={practice.enabled ? { start: practice.start, end: Math.min(sectionMeasures.length, practice.end) } : undefined} onPlay={async (range, sectionId) => { await playRecordingRange(range, sectionId, true); return countInSecondsRef.current; }} onReplay={async (range, sectionId) => { await playRecordingRange(range, sectionId, false); }} onStop={stopRecordingPlayback} onMessage={setMessage} onDownload={downloadBlob}/><SongBuilderFeedback expectedPitches={feedbackCue?.pitches ?? []} expectedKey={feedbackCue ? `${feedbackCue.barIndex}:${feedbackCue.event.id}` : ""} expectedSecondsUntil={feedbackCue ? feedbackCue.at - feedbackTime : null} expectedMeasure={feedbackBar ? feedbackBar.measureIndex + 1 : null} active={playbackState === "playing"} sectionId={feedbackBar?.sectionId ?? section.id} sectionName={feedbackBar?.sectionTitle ?? section.title} measureCount={Math.max(0, ...(feedbackSection ? composition.tracks.map((item) => feedbackSection.measuresByTrack[item.id]?.length ?? 0) : []))} currentTempo={feedbackBar?.bpm ?? section.bpm ?? composition.bpm} history={song.builderPracticeSessions ?? []} goals={song.builderPracticeGoals ?? []} onSaveSession={(sessions) => { const latest = libraryRef.current?.songs.find((item) => item.id === song.id) ?? song; persistSong({ ...latest, builderPracticeSessions: [...(latest.builderPracticeSessions ?? []), ...sessions].slice(-100) }, false); }} onSaveGoals={(goals) => { const latest = libraryRef.current?.songs.find((item) => item.id === song.id) ?? song; persistSong({ ...latest, builderPracticeGoals: goals }, false); }} onLocateMeasure={(index) => { const targetSectionId = feedbackBar?.sectionId ?? section.id; stopPlayback(); setActiveSectionId(targetSectionId); setActiveTrackId(track.id); setActiveMeasureIndex(index); setPlaybackScope(targetSectionId); setPractice((current) => ({ ...current, enabled: true, start: index + 1, end: index + 1, beat: 1 })); setMessage(`Selected bar ${index + 1} in ${feedbackBar?.sectionTitle ?? section.title} for focused practice.`); }} onSetPracticeTempo={(sectionId, bpm) => { const targetSection = composition.sections.find((item) => item.id === sectionId); const baseTempo = targetSection?.bpm ?? composition.bpm; stopPlayback(); setPlaybackScope(sectionId); setPlaybackTempo(Math.max(50, Math.min(200, Math.round(bpm / baseTempo * 100)))); setMessage(`Practice tempo set to ${bpm} BPM for ${targetSection?.title ?? section.title}. Start playback when ready.`); }}/></> : null}
        <SongBuilderTools workspace={workspace} song={song} composition={composition} section={section} track={track} measureIndex={activeMeasureIndex} startBeat={selectedBeat} selectedEventId={selectedEventId} onSelectEvent={setSelectedEventId} onChange={saveComposition} onMessage={setMessage} onLocate={(sectionId, trackId, index, eventId) => { stopPlayback(); setActiveSectionId(sectionId); setActiveTrackId(trackId); setActiveMeasureIndex(index); setSelectedEventId(eventId ?? ""); const located = composition.sections.find((item) => item.id === sectionId)?.measuresByTrack[trackId]?.[index]?.events.find((item) => item.id === eventId); if (located) setSelectedBeat(located.startBeat); setWorkspace("compose"); }} practice={practice} onPractice={(settings) => { stopPlayback(); setPractice(settings); }} score={score} onScore={setScore} onDownload={async (format) => { try { if (format === "chordpro") { downloadBlob(exportChordPro(song, previewScope === "song" ? undefined : previewScope), `${safeName(song.title)}.pro`); } else if (format === "guitarpro") { downloadBlob(await exportGuitarProFromMusicXml(exportMusicXml(song)), `${safeName(song.title)}.gp`); } else { downloadBlob(format === "midi" ? exportMidi(song) : exportMusicXml(song), `${safeName(song.title)}.${format === "midi" ? "mid" : "musicxml"}`); } setMessage(`${format === "guitarpro" ? "Guitar Pro" : format.toUpperCase()} downloaded.`); } catch (error) { setMessage(error instanceof Error ? error.message : "Export failed."); } }} onImport={(file) => void importFile(file)} onRevision={saveRevision} onRestore={saveComposition}/>
        <section className="song-builder-card card" data-builder-panel="playback" aria-label="Follow along and listen">
          <div className="song-builder-card-head"><div><span className="label">Follow along and listen</span><h2>Play the arrangement</h2></div><div className="builder-play-status"><span className={`song-builder-play-state state-${playbackState}`} role="status">{playbackState === "count-in" ? `Count-in · ${countIn}` : playbackState === "idle" || playbackState === "finished" ? "Ready" : playbackState}</span>{activeArrangementCue ? <span className="builder-active-cue" aria-live="polite">Cue: {activeArrangementCue.label}</span> : null}</div></div>
          <div className="song-builder-transport">
            <label>Play<select value={playbackScope} disabled={["playing", "loading", "count-in"].includes(playbackState)} onChange={(event) => setPlaybackScope(event.target.value)}><option value="song">Full song</option>{composition.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
            {playbackState === "idle" || playbackState === "finished" ? <button className="btn primary" type="button" onClick={() => void startPlayback()}>{playbackState === "finished" ? "Play again" : "Play"}</button> : playbackState === "paused" ? <button className="btn primary" type="button" onClick={resumePlayback}><LocalizedCopy id="resume" /></button> : <button className="btn primary" type="button" onClick={pausePlayback} disabled={playbackState === "loading"}><LocalizedCopy id="pause" /></button>}
            <button className="btn" type="button" onClick={() => { stopPlayback(); setPractice({ ...practice, enabled: true, start: activeMeasureIndex + 1, end: sectionMeasures.length, beat: selectedBeat + 1 }); setPlaybackScope(section.id); void startPlayback({ ...practice, enabled: true, start: activeMeasureIndex + 1, end: sectionMeasures.length, beat: selectedBeat + 1 }, section.id); }}>Start here</button><button className="btn" type="button" onClick={stopPlayback} disabled={playbackState === "idle" || playbackState === "finished"}>Stop</button><button className="btn" type="button" aria-pressed={stageMode} onClick={() => { setStageAutoFollow(true); setPage(0); setStageMode(true); }}>Stage mode · hands-free</button>
            <label className="song-builder-check"><input type="checkbox" checked={hearTracks} disabled={["playing", "loading", "count-in"].includes(playbackState)} onChange={(event) => setHearTracks(event.target.checked)} /> Hear tracks</label>
            <label className="song-builder-check"><input type="checkbox" checked={metronome} onChange={(event) => setMetronome(event.target.checked)} /> Metronome</label>
            <label className="song-builder-check"><input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} /> Loop selected range</label>
            <label className="song-builder-tempo">Playback tempo · {playbackTempo}%<input type="range" min={50} max={200} step={5} value={playbackTempo} onChange={(event) => { stopPlayback(); setPlaybackTempo(Number(event.target.value)); }} /></label>
          </div>
          <div className="song-builder-fields builder-midi-output">
            <button className="btn" type="button" onClick={() => void connectMidiOutput()}>Connect MIDI output</button>
            <label>MIDI device<select value={midiOutputId} onChange={(event) => setMidiOutputId(event.target.value)}><option value="">No device selected</option>{midiOutputs.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label>
            <label className="song-builder-check"><input type="checkbox" checked={midiNotesEnabled} disabled={!midiOutputId} onChange={(event) => setMidiNotesEnabled(event.target.checked)} /> Send MIDI notes</label>
            <label className="song-builder-check"><input type="checkbox" checked={midiClockEnabled} disabled={!midiOutputId} onChange={(event) => setMidiClockEnabled(event.target.checked)} /> Send MIDI clock</label>
          </div>
          <p className="song-builder-help">Live MIDI uses each track’s selected channel and General MIDI program, applies note dynamics and track program/controller changes, then sends MIDI clock separately when enabled. Use separate channels for parts that need independent sounds.</p>
          <div className="song-builder-fields builder-midi-input">
            <button className="btn" type="button" onClick={() => void connectMidiInput()}>Connect MIDI input</button>
            <label>MIDI keyboard<select value={midiInputId} onChange={(event) => setMidiInputId(event.target.value)}><option value="">No input selected</option>{midiInputs.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label>
            <label>Input mode<select value={midiInputMode} onChange={(event) => setMidiInputMode(event.target.value as "step" | "live")}><option value="step">Step entry · selected beat and note length</option><option value="live">Live capture · while score plays</option></select></label>
            <label>Quantize<select value={midiInputQuantize} onChange={(event) => setMidiInputQuantize(Number(event.target.value))}><option value={0.25}>1/16 note</option><option value={0.5}>1/8 note</option><option value={1}>Quarter note</option><option value={0}>Off</option></select></label>
            <label className="song-builder-check"><input type="checkbox" checked={midiInputArmed} disabled={!midiInputId || !track} onChange={(event) => { setMidiInputArmed(event.target.checked); if (event.target.checked) setMessage(midiInputMode === "step" ? `MIDI step entry armed for ${track?.name}. Play a key to add it at the selected beat.` : "MIDI live capture armed. Start score playback, then play your part."); else setMessage("MIDI input disarmed."); }} /> Arm MIDI input · {track?.name ?? "no track"}</label>
          </div>
          <p className="song-builder-help">Hear tracks plays the composed notes. MIDI input overdubs onto the selected track and keeps existing notes. Step entry uses the selected beat and note length; live capture records note durations while the score plays. Turn Hear tracks off to follow the moving score with only the metronome.</p>
        </section>

        </div><section className="song-builder-card card builder-score-preview" aria-label="Notation preview and export">
          <div className="song-builder-card-head"><div><span className="label">Print and export</span><h2>Notation preview</h2></div><div className="song-builder-export-buttons"><label>Show<select value={previewScope} onChange={(event) => { setPreviewScope(event.target.value); setPage(0); }}><option value="song">Full song</option>{composition.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><button className="btn" type="button" onClick={() => void exportNotation("png")}>Download PNG</button><button className="btn primary" type="button" onClick={() => void exportNotation("pdf")}>Download PDF</button><button className="btn" type="button" onClick={() => void exportPartBook()}>All instrument parts PDF</button><button className="btn" type="button" onClick={() => void exportNotation("png", "lead")}>Lead sheet PNG</button><button className="btn" type="button" onClick={() => void exportNotation("pdf", "lead")}>Lead sheet PDF</button><button className="btn" type="button" onClick={() => { try { downloadBlob(exportChordPro(song, previewScope === "song" ? undefined : previewScope), `${safeName(song.title)}${previewScope === "song" ? "" : `-${safeName(composition.sections.find((item) => item.id === previewScope)?.title ?? "section")}`}.pro`); setMessage("ChordPro sheet downloaded."); } catch (error) { setMessage(error instanceof Error ? error.message : "ChordPro export failed."); } }}>ChordPro</button></div></div>
          <div className="builder-lead-sheet-options"><label>Lead sheet format<select value={leadChartMode} onChange={(event) => setLeadChartMode(event.target.value as NashvilleChartMode)}><option value="chords">Chord symbols</option><option value="numbers">Nashville numbers</option><option value="capo-numbers">Capo numbers · guitarist shapes</option></select></label><label>Chord source<select value={leadChordTrackId} onChange={(event) => setLeadChordTrackId(event.target.value)}><option value="">Choose a chord track automatically</option>{composition.tracks.filter((item) => item.instrument !== "percussion" && composition.sections.some((sectionItem) => (sectionItem.measuresByTrack[item.id] ?? []).some((bar) => bar.events.some((cue) => cue.kind === "chord")))).map((item) => <option key={item.id} value={item.id}>{item.name} · {instrumentLabel(item.instrument)}</option>)}</select></label>{leadChartMode !== "chords" ? <button className="btn" type="button" onClick={() => { try { const scope = previewScope === "song" ? undefined : previewScope; const formatSuffix = leadChartMode === "capo-numbers" ? "nashville-capo" : "nashville"; downloadBlob(exportNashvilleChart(song, scope, leadChordTrackId || undefined, leadChartMode === "capo-numbers"), `${safeName(song.title)}-${formatSuffix}${previewScope === "song" ? "" : `-${safeName(composition.sections.find((item) => item.id === previewScope)?.title ?? "section")}`}.txt`); setMessage("Nashville number chart downloaded."); } catch (error) { setMessage(error instanceof Error ? error.message : "The number chart export failed."); } }}>Download Nashville TXT</button> : null}</div>
          <div className="song-builder-notation-switch" role="group" aria-label="Notation view"><button type="button" aria-pressed={notationView === "tab"} className={notationView === "tab" ? "active" : ""} onClick={() => setNotationView("tab")}>Tablature</button><button type="button" aria-pressed={notationView === "staff"} className={notationView === "staff" ? "active" : ""} onClick={() => setNotationView("staff")}>Standard notation</button><button type="button" aria-pressed={notationView === "both"} className={notationView === "both" ? "active" : ""} onClick={() => setNotationView("both")}>Staff + tab</button><span>Guitar uses octave treble; ukulele and piano use treble; bass uses bass clef. MIDI parts print on staff.</span></div>
          {pageCount > 1 ? <div className="song-builder-pages"><button type="button" disabled={boundedPage === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous page</button><span>Page {boundedPage + 1} of {pageCount}</span><button type="button" disabled={boundedPage >= pageCount - 1} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}>Next page</button></div> : null}
          <div className="builder-interactive-score"><canvas ref={canvasRef} className="song-builder-canvas" aria-label={`${notationView === "both" ? "Staff and tablature" : notationView === "tab" ? "Tablature" : "Standard notation"} preview for ${song.title}`} />
          <div className="builder-score-hit-regions" aria-label="Interactive score">{(()=>{let top=126;return (notationPages[boundedPage]??[]).flatMap((block,blockIndex)=>{const blockTop=top;top+=block.height;return block.bars.map((bar,local)=>{const width=966/block.bars.length;return <div key={`${blockIndex}-${bar.index}`} className="builder-score-bar" style={{left:`${(172+local*width)/12}%`,top:`${blockTop/9}%`,width:`${width/12}%`,height:`${block.height/9}%`}}><button className="builder-score-bar-target" type="button" aria-label={`Play ${bar.sectionTitle} measure ${bar.measureIndex+1}`} onPointerDown={()=>{scoreDragRef.current=bar.index;scoreRangeSelectedRef.current=false;}} onPointerUp={()=>{const start=scoreDragRef.current;scoreDragRef.current=null;if(start!==null&&start!==bar.index){scoreRangeSelectedRef.current=true;setPractice({...practice,enabled:true,start:Math.min(start,bar.index)+1,end:Math.max(start,bar.index)+1,beat:1});setPlaybackScope(previewScope);setLoop(true);setMessage("Score passage selected for looping.");}}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();scoreRangeSelectedRef.current=true;try{const source=JSON.parse(event.dataTransfer.getData("application/x-chord-hero-score-event")) as {sectionId:string;trackId:string;measureIndex:number;eventId:string};if(source.trackId!==block.trackId)return;const rect=event.currentTarget.getBoundingClientRect();const targetBeat=Math.max(0,Math.min(bar.measureBeats,((event.clientX-rect.left)/rect.width)*bar.measureBeats));moveScoreEvent(source.sectionId,source.trackId,source.measureIndex,source.eventId,bar.measureIndex,targetBeat);}catch{setMessage("Drag a score note or chord into a measure to move it.");}}} onClick={e=>{if(scoreRangeSelectedRef.current){scoreRangeSelectedRef.current=false;return;}if(e.shiftKey){setPractice({...practice,enabled:true,start:bar.index+1,end:bar.index+1,beat:1});setPlaybackScope(previewScope);setLoop(true);setWorkspace("practice");}else{setPlaybackScope(previewScope);void startPlayback({...practice,enabled:true,start:bar.index+1,end:notationTimeline.bars.length,beat:1},previewScope);}}}/>{bar.events.filter(cue=>cue.track.id===block.trackId).map((cue,j)=><button key={`${cue.event.id}-${j}`} className="builder-score-event-target" type="button" draggable onDragStart={event=>{event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("application/x-chord-hero-score-event",JSON.stringify({sectionId:bar.sectionId,trackId:block.trackId,measureIndex:bar.measureIndex,eventId:cue.event.id}));}} aria-label={`Edit ${cue.event.kind} ${cue.event.chord??cue.event.fret??""} in ${bar.sectionTitle} measure ${bar.measureIndex+1}`} style={{left:`${cue.event.startBeat/bar.measureBeats*88+3}%`}} onClick={()=>{stopPlayback();setActiveSectionId(bar.sectionId);setActiveTrackId(block.trackId);setActiveMeasureIndex(bar.measureIndex);setSelectedEventId(cue.event.id);setWorkspace("compose");}}/>)}</div>;});});})()}</div></div>
          <SongBuilderAccessibleScore bars={notationTimeline.bars} onLocate={(sectionId, trackId, measureIndex, eventId) => { stopPlayback(); setActiveSectionId(sectionId); setActiveTrackId(trackId); setActiveMeasureIndex(measureIndex); setSelectedEventId(eventId ?? ""); setWorkspace("compose"); }} />
        </section>
      </main> : <main className="song-builder-empty card"><span className="label">Original music starts here</span><h2>Write the part you hear.</h2><p>Create a song or open one of your existing manual songs to turn its chords into an editable arrangement.</p><Link className="btn primary" href="/song-library">Browse Song Library</Link></main>}
    </div>
    <p className="song-builder-message" role="status">{message}</p>
    <SongBuilderCommandPalette open={commandsOpen} commands={commandList} onClose={() => setCommandsOpen(false)} />
    {pendingImport ? <div className="builder-import-overlay"><section ref={importReviewRef} className="builder-import-review" role="dialog" aria-modal="true" aria-labelledby="builder-import-title" tabIndex={-1} onKeyDown={(event) => { if (event.key === "Escape") { setPendingImport(null); return; } if (event.key === "Tab") { const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled])')]; const first = focusable[0]; const last = focusable.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } } }}><span className="label">Import review · {pendingImport.fileName}</span><h2 id="builder-import-title">Review this composition before adding it</h2><p><strong>{pendingImport.title}</strong> · {pendingImport.artist}</p><p>{pendingImport.composition.sections.length} sections · {pendingImport.composition.tracks.length} tracks · {pendingImport.composition.sections.reduce((sum, item) => sum + Math.max(0, ...Object.values(item.measuresByTrack).map((measures) => measures.length)), 0)} source bars · {pendingImport.composition.bpm} BPM · {pendingImport.composition.timeSignature}</p><ul>{pendingImport.warnings.length ? pendingImport.warnings.map((warning, index) => <li className="builder-compatibility-warning" key={`${index}-${warning}`}>{warning}</li>) : <li className="builder-compatibility-info">The importer found no format-specific warnings. Check track names, timing, lyrics, and chord labels after import.</li>}</ul><p>The original file stays unchanged. Import creates a separate editable song in your local Song Library.</p><div className="builder-inline-actions"><button className="btn primary" type="button" onClick={acceptPendingImport}>Import as new song</button><button className="btn" type="button" onClick={() => setPendingImport(null)}>Cancel</button></div></section></div> : null}
  </div>;
}
