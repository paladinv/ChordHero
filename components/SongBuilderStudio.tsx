"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LibrarySong, SongComposition, SongCompositionEvent, SongCompositionSection, SongCompositionTrack, SongLibraryState, SongSetlist } from "@/lib/songLibrary";
import { addCompositionMeasure, buildSongTimeline, eventMidiPitches, measureQuarterBeats } from "@/lib/songBuilder";
import { notationPageGroups } from "@/lib/songBuilderExport";
import { editMeasure, pasteMeasures, suggestVoicings } from "@/lib/songBuilderEditing";
import { generatePattern, generateStepGroove, generateStrumPattern, portableSong, RHYTHM_VALUES, suggestFingerings, writeAcrossBars, type PatternKind, type StepGroove, type StrumPattern } from "@/lib/songBuilderStudio";
import { renderClickTrackWav, renderSetlistWav, renderSongWav, renderSongWavWithBackingTracks } from "@/lib/songBuilderWav";
import { renderSongStemsZip } from "@/lib/songBuilderStemBundle";
import { renderSongCompressedAudio, supportedSongCompressedFormats, type SongCompressedFormat } from "@/lib/songBuilderCompressed";
import { createSongBuilderQrSvg } from "@/lib/songBuilderQr";
import { encodeSongShareToken } from "@/lib/songBuilderShare";
import { applyChordProgression, chordsForProgression, PROGRESSION_PATTERNS, type ProgressionPattern } from "@/lib/songBuilderProgressions";
import { generateSongSketch, type SongSketchForm, type SongSketchRange, type SongSketchStyle } from "@/lib/songBuilderSketch";
import { createHarmonyVocalTrack, generateVocalHarmony, type SongVocalHarmonyInterval } from "@/lib/songBuilderVocalHarmony";
import type { AudioReferenceSection } from "@/lib/songBuilderPitch";
import SongBuilderCapture, { type CapturedSongChord, type CapturedSongNote } from "./SongBuilderCapture";
import SongBuilderSync from "./SongBuilderSync";
import type { SharedRehearsalClock } from "@/lib/songLibraryRehearsalClock";
import SongBuilderProjectBundleExport from "./SongBuilderProjectBundleExport";
import { addSongAnnotation, normalizeComposition } from "@/lib/songLibrary";
const BUILDER_TEMPLATES_STORAGE_KEY = "chord-hero-song-builder-templates-v1";
const BUILDER_GROOVES_STORAGE_KEY = "chord-hero-song-builder-grooves-v1";
const BUILDER_STRUM_PATTERNS_STORAGE_KEY = "chord-hero-song-builder-strum-patterns-v1";
export type BuilderWorkspace = "compose" | "arrange" | "practice" | "export";
type Props = {
  sharedPhrases: NonNullable<LibrarySong["builderPhrases"]>;
  library: SongLibraryState;
  song: LibrarySong;
  composition: SongComposition;
  section: SongCompositionSection;
  track: SongCompositionTrack;
  measureIndex: number;
  eventId: string;
  workspace: BuilderWorkspace;
  startBeat: number;
  onCapture: (note: CapturedSongNote) => void;
  onLocate: (sectionId: string, trackId: string, measureIndex: number) => void;
  onChange: (composition: SongComposition) => void;
  onSaveSong: (song: LibrarySong) => void;
  onApplyLibrary: (state: SongLibraryState) => void;
  onMessage: (text: string) => void;
  onDownload: (blob: Blob, name: string) => void;
  transport: { songId: string; songTitle: string; bpm: number; meter: string; scope: string; tempoScale: number; loop: boolean; onClock: (clock: SharedRehearsalClock, elapsedSeconds: number, startInSeconds: number) => void };
};
export default function SongBuilderStudio({ sharedPhrases, library, song, composition, section, track, measureIndex, eventId, workspace, startBeat, onCapture, onLocate, onChange, onSaveSong, onApplyLibrary, onMessage, onDownload, transport }: Props) {
  const [pattern, setPattern] = useState<PatternKind>("strum");
  const [sourceId, setSourceId] = useState("");
  const [phraseName, setPhraseName] = useState("");
  const [phraseBars, setPhraseBars] = useState(1);
  const [partVariationName, setPartVariationName] = useState("");
  const [harmonySourceId, setHarmonySourceId] = useState("");
  const [harmonyTargetId, setHarmonyTargetId] = useState("");
  const [harmonyInterval, setHarmonyInterval] = useState<SongVocalHarmonyInterval>("third-above");
  const [arrangementName, setArrangementName] = useState("");
  const [wavBusy, setWavBusy] = useState(false);
  const [compressedFormats, setCompressedFormats] = useState<SongCompressedFormat[]>([]);
  const [compressedFormatId, setCompressedFormatId] = useState("");
  const [compressedProgress, setCompressedProgress] = useState(0);
  const [compressedBusy, setCompressedBusy] = useState(false);
  const [compressedCancelRequested, setCompressedCancelRequested] = useState(false);
  const compressedAbortRef = useRef<AbortController | null>(null);
  const [auditioning, setAuditioning] = useState("");
  const [wavPart, setWavPart] = useState("");
  const [builderSetlistName, setBuilderSetlistName] = useState("");
  const [builderSetlistId, setBuilderSetlistId] = useState("");
  const [builderSetlistSongId, setBuilderSetlistSongId] = useState("");
  const [builderSetlistTempo, setBuilderSetlistTempo] = useState(90);
  const [builderSetlistBusy, setBuilderSetlistBusy] = useState(false);
  const [builderSetlistUrl, setBuilderSetlistUrl] = useState("");
  const [dotted, setDotted] = useState(false);
  const [rest, setRest] = useState(false);
  const [tie, setTie] = useState(false);
  const [bytes, setBytes] = useState(0);
  const [quota, setQuota] = useState("");
  const [lastBackup, setLastBackup] = useState("");
  const [readOnlyShareLink, setReadOnlyShareLink] = useState("");
  const [progression, setProgression] = useState<ProgressionPattern>("pop");
  const [sketchForm, setSketchForm] = useState<SongSketchForm>("pop");
  const [sketchBars, setSketchBars] = useState<4 | 8>(4);
  const [sketchBass, setSketchBass] = useState(true);
  const [sketchDrums, setSketchDrums] = useState(true);
  const [sketchStyle, setSketchStyle] = useState<SongSketchStyle>("acoustic");
  const [sketchDifficulty, setSketchDifficulty] = useState(2);
  const [sketchDensity, setSketchDensity] = useState(2);
  const [sketchMelody, setSketchMelody] = useState(false);
  const [sketchMelodyRange, setSketchMelodyRange] = useState<SongSketchRange>("middle");
  const [compareId, setCompareId] = useState("");
  const [annotationDraft, setAnnotationDraft] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [personalTemplates, setPersonalTemplates] = useState<Array<{ id: string; name: string; savedAt: string; composition: SongComposition }>>([]);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [grooveRows, setGrooveRows] = useState<StepGroove>({ kick: Array.from({ length: 16 }, (_, step) => step === 0 || step === 8), snare: Array.from({ length: 16 }, (_, step) => step === 4 || step === 12), hat: Array.from({ length: 16 }, (_, step) => step % 2 === 0), ghostSnare: Array(16).fill(false), fill: false });
  const [grooveName, setGrooveName] = useState("My custom groove");
  const [savedGrooves, setSavedGrooves] = useState<Array<{ id: string; name: string; rows: StepGroove }>>([]);
  const [strumPattern, setStrumPattern] = useState<StrumPattern>(() => Array.from({ length: 16 }, (_, index) => ({ direction: index % 2 ? "rest" : (index / 2) % 2 ? "up" : "down", accent: index % 4 === 0 })));
  const [strumPatternName, setStrumPatternName] = useState("My strum pattern");
  const [savedStrumPatterns, setSavedStrumPatterns] = useState<Array<{ id: string; name: string; pattern: StrumPattern }>>([]);
  const [strumPatternsLoaded, setStrumPatternsLoaded] = useState(false);
  const auditionRef = useRef<HTMLAudioElement | null>(null);
  const auditionUrlRef = useRef("");
  const auditionRequestRef = useRef(0);
  const stopAudition = () => {
    auditionRequestRef.current += 1;
    if (auditionRef.current) { auditionRef.current.onended = null; auditionRef.current.onerror = null; auditionRef.current.pause(); auditionRef.current.src = ""; }
    auditionRef.current = null;
    if (auditionUrlRef.current) URL.revokeObjectURL(auditionUrlRef.current);
    auditionUrlRef.current = "";
    setAuditioning("");
  };
  useEffect(() => {
    const formats = supportedSongCompressedFormats();
    setCompressedFormats(formats);
    setCompressedFormatId((current) => formats.some((format) => format.mimeType === current) ? current : formats[0]?.mimeType ?? "");
  }, []);
  useEffect(() => () => { if (builderSetlistUrl) URL.revokeObjectURL(builderSetlistUrl); }, [builderSetlistUrl]);
  useEffect(() => () => {
    auditionRequestRef.current += 1;
    if (auditionRef.current) { auditionRef.current.onended = null; auditionRef.current.onerror = null; auditionRef.current.pause(); }
    if (auditionUrlRef.current) URL.revokeObjectURL(auditionUrlRef.current);
  }, []);
  useEffect(() => {
    auditionRequestRef.current += 1;
    if (auditionRef.current) { auditionRef.current.onended = null; auditionRef.current.onerror = null; auditionRef.current.pause(); }
    auditionRef.current = null;
    if (auditionUrlRef.current) URL.revokeObjectURL(auditionUrlRef.current);
    auditionUrlRef.current = "";
    setAuditioning("");
    setReadOnlyShareLink("");
  }, [song.id]);
  function applyDetectedTempoMap(points: Array<{ startSeconds: number; bpm: number }>, baseBpm: number) {
    if (!points.length) return;
    const quarterBeats = measureQuarterBeats(section.timeSignature ?? composition.timeSignature);
    let next = { ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, bpm: baseBpm } : item) };
    for (const point of points.filter((item) => item.startSeconds > 0.05).sort((left, right) => left.startSeconds - right.startSeconds)) {
      const absoluteBeat = measureIndex * quarterBeats + startBeat + point.startSeconds * baseBpm / 60;
      const targetMeasure = Math.max(0, Math.floor(absoluteBeat / quarterBeats));
      const targetBeat = Number((absoluteBeat - targetMeasure * quarterBeats).toFixed(3));
      let targetSection = next.sections.find((item) => item.id === section.id);
      while (targetSection && Math.max(0, ...Object.values(targetSection.measuresByTrack).map((measures) => measures.length)) <= targetMeasure) {
        next = addCompositionMeasure(next, section.id);
        targetSection = next.sections.find((item) => item.id === section.id);
      }
      next = { ...next, sections: next.sections.map((item) => {
        if (item.id !== section.id) return item;
        const measuresByTrack = Object.fromEntries(composition.tracks.map((part) => {
          const measures = [...(item.measuresByTrack[part.id] ?? [])];
          const measure = measures[targetMeasure];
          if (!measure) return [part.id, measures];
          const tempoChanges = [...(measure.tempoChanges ?? []).filter((mark) => Math.abs(mark.beat - targetBeat) > 0.04), { beat: targetBeat, bpm: point.bpm }].sort((left, right) => left.beat - right.beat);
          measures[targetMeasure] = { ...measure, tempoChanges };
          return [part.id, measures];
        }));
        return { ...item, measuresByTrack };
      }) };
    }
    onChange(next);
    onMessage(`Added ${points.length} tempo-map mark(s) to ${section.title}. Review measure placement and adjust the marks in the measure controls.`);
  }
  function applyReferenceArrangement(suggestions: AudioReferenceSection[], key: string, meter: string) {
    if (!suggestions.length) return;
    if (track.instrument === "percussion") { onMessage("Select a pitched track before applying the reference chord map."); return; }
    const chordTrack = track;
    const quarterBeats = measureQuarterBeats(meter);
    const sections: SongCompositionSection[] = suggestions.map((suggestion, sectionIndex) => {
      let previousVoicing: Array<number | null> | undefined;
      const baseBpm = suggestion.measures[0]?.bpm ?? composition.bpm;
      const measures = suggestion.measures.map((measure) => {
        const voicing = suggestVoicings(chordTrack, measure.chord, previousVoicing)[0];
        if (voicing) previousVoicing = voicing;
        return {
          id: crypto.randomUUID(),
          tempoChanges: measure.bpm === baseBpm ? undefined : [{ beat: 0, bpm: measure.bpm }],
          events: [{ id: crypto.randomUUID(), kind: "chord" as const, chord: measure.chord, voicing, startBeat: 0, durationBeats: quarterBeats, velocity: 0.76 }],
        };
      });
      const measuresByTrack = Object.fromEntries(composition.tracks.map((part) => [part.id, Array.from({ length: measures.length }, (_, measureIndex) => part.id === chordTrack.id ? measures[measureIndex] : { id: crypto.randomUUID(), events: [], tempoChanges: measures[measureIndex]?.tempoChanges })]));
      return { id: crypto.randomUUID(), title: suggestion.title.trim() || `Section ${sectionIndex + 1}`, kind: suggestion.kind, repeats: 1, bpm: baseBpm, timeSignature: meter, notes: "Reference-audio outline · check chord symbols and section boundaries.", measuresByTrack };
    });
    onChange({ ...composition, key, timeSignature: meter, bpm: sections[0]?.bpm ?? composition.bpm, sections });
    onLocate(sections[0].id, chordTrack.id, 0);
    onMessage(`Created ${sections.length} editable sections from the reference audio. Review its estimated chords and boundaries before sharing.`);
  }
  async function audition(compositionToPlay: SongComposition, label: string) {
    stopAudition();
    const requestId = auditionRequestRef.current;
    setAuditioning(`Rendering ${label.toLowerCase()} version…`);
    try {
      const blob = await renderSongWav({ ...song, composition: compositionToPlay });
      if (requestId !== auditionRequestRef.current) return;
      const url = URL.createObjectURL(blob);
      const player = new Audio(url);
      auditionRef.current = player;
      auditionUrlRef.current = url;
      player.onended = () => { if (auditionRef.current === player) stopAudition(); };
      player.onerror = () => { if (auditionRef.current === player) stopAudition(); };
      await player.play();
      if (requestId !== auditionRequestRef.current) return;
      setAuditioning(`Playing ${label.toLowerCase()} version`);
    } catch (error) {
      if (requestId !== auditionRequestRef.current) return;
      stopAudition();
      onMessage(error instanceof Error ? error.message : `Could not preview the ${label.toLowerCase()} version.`);
    }
  }
  useEffect(() => { setPattern((current) => track.instrument === "percussion" ? current.startsWith("drum-") ? current : "drum-rock" : current.startsWith("drum-") ? "strum" : current); }, [track.instrument]);
  useEffect(() => { try { const stored = JSON.parse(localStorage.getItem(BUILDER_GROOVES_STORAGE_KEY) ?? "[]"); if (Array.isArray(stored)) setSavedGrooves(stored.filter((item) => item && typeof item.name === "string" && item.rows?.kick?.length === 16 && item.rows?.snare?.length === 16 && item.rows?.hat?.length === 16).map((item) => ({ ...item, rows: { ...item.rows, ghostSnare: item.rows.ghostSnare?.length === 16 ? item.rows.ghostSnare : Array(16).fill(false), fill: item.rows.fill === true } })).slice(-24)); } catch { setSavedGrooves([]); } }, []);
  useEffect(() => { try { localStorage.setItem(BUILDER_GROOVES_STORAGE_KEY, JSON.stringify(savedGrooves.slice(-24))); } catch { onMessage("Custom grooves could not be saved in this browser."); } }, [savedGrooves, onMessage]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(BUILDER_STRUM_PATTERNS_STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) setSavedStrumPatterns(stored.flatMap((item) => item && typeof item.name === "string" && Array.isArray(item.pattern) && item.pattern.length === 16 && item.pattern.every((step: { direction?: string; accent?: unknown }) => ["down", "up", "rest"].includes(step?.direction ?? "")) ? [{ id: String(item.id || crypto.randomUUID()), name: item.name.slice(0, 60), pattern: item.pattern.map((step: { direction: "down" | "up" | "rest"; accent?: unknown }) => ({ direction: step.direction, accent: step.accent === true })) }] : []).slice(-24));
    } catch { setSavedStrumPatterns([]); }
    setStrumPatternsLoaded(true);
  }, []);
  useEffect(() => {
    if (!strumPatternsLoaded) return;
    try { localStorage.setItem(BUILDER_STRUM_PATTERNS_STORAGE_KEY, JSON.stringify(savedStrumPatterns.slice(-24))); }
    catch { onMessage("Strum patterns could not be saved. Browser storage may be full."); }
  }, [savedStrumPatterns, strumPatternsLoaded, onMessage]);
  const events = section.measuresByTrack[track.id]?.[measureIndex]?.events ?? [];
  const event = events.find(item => item.id === eventId);
  const previous = events.filter(item => item.startBeat < (event?.startBeat ?? 0)).at(-1)?.fret ?? 0;
  const fingerings = useMemo(() => event?.kind === "note" ? suggestFingerings(track, event, previous) : [], [event, track, previous]);
  const versions = useMemo(() => [
    ...(song.builderArrangements ?? []).map((item) => ({ id: `arrangement:${item.id}`, name: item.name, composition: item.composition, savedAt: "" })),
    ...(song.builderRevisions ?? []).map((item) => ({ id: `revision:${item.id}`, name: item.name, composition: item.composition, savedAt: item.savedAt })),
  ].slice().reverse(), [song.builderArrangements, song.builderRevisions]);
  const comparedVersion = versions.find((item) => item.id === compareId);
  const comparedSection = comparedVersion?.composition.sections.find((item) => item.id === section.id);
  const barAnnotations = useMemo(() => library.annotations.filter((item) => item.songId === song.id && item.sectionId === section.id && item.marker?.measure === measureIndex + 1), [library.annotations, song.id, section.id, measureIndex]);
  const progressionPreview = useMemo(() => {
    try { return chordsForProgression(section.key ?? composition.key, progression).join(" · "); }
    catch { return "Choose a supported major or minor key."; }
  }, [composition.key, section.key, progression]);
  const defaultChordSourceId = composition.tracks.find((candidate) => (section.measuresByTrack[candidate.id] ?? []).some((measure) => measure.events.some((entry) => entry.kind === "chord")))?.id ?? composition.tracks[0].id;
  const selectedChordSourceId = sourceId || defaultChordSourceId;
  const partVariations = song.builderPartVariations ?? [];
  const compatiblePartVariations = partVariations.filter((item) => item.instrument === track.instrument);
  const vocalTracks = composition.tracks.filter((item) => item.instrument === "vocals");
  const activeHarmonySource = vocalTracks.find((item) => item.id === harmonySourceId) ?? vocalTracks[0];
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(BUILDER_TEMPLATES_STORAGE_KEY) ?? "[]") as Array<{ id?: unknown; name?: unknown; savedAt?: unknown; composition?: unknown }>;
      setPersonalTemplates(Array.isArray(raw) ? raw.slice(-24).flatMap((item) => { const value = normalizeComposition(item?.composition); return value ? [{ id: String(item.id || crypto.randomUUID()).slice(0, 100), name: String(item.name || "Personal template").slice(0, 80), savedAt: String(item.savedAt || ""), composition: value }] : []; }) : []);
    } catch { setPersonalTemplates([]); }
    setTemplatesLoaded(true);
  }, []);
  useEffect(() => {
    if (!templatesLoaded) return;
    try { localStorage.setItem(BUILDER_TEMPLATES_STORAGE_KEY, JSON.stringify(personalTemplates.slice(-24))); }
    catch { onMessage("Personal templates could not be saved. Browser storage may be full."); }
  }, [personalTemplates, templatesLoaded, onMessage]);
  function downloadTemplate(template: { name: string; composition: SongComposition }) {
    const fileName = template.name.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "song-template";
    onDownload(new Blob([JSON.stringify({ format: "chord-hero-song-template", version: 1, name: template.name, composition: template.composition }, null, 2)], { type: "application/json" }), fileName + ".song-template.json");
    onMessage(`Downloaded ${template.name} as a portable Song Builder template.`);
  }
  async function importTemplate(file: File) {
    if (file.size > 2_000_000) { onMessage("Template files must be smaller than 2 MB."); return; }
    if (personalTemplates.length >= 24) { onMessage("Remove a personal template before importing another. This browser keeps up to 24 templates."); return; }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const envelope = parsed && typeof parsed === "object" ? parsed as { name?: unknown; composition?: unknown } : null;
      const normalized = normalizeComposition(envelope?.composition ?? parsed);
      if (!normalized) throw new Error("This file does not contain a valid Song Builder composition.");
      const importedName = typeof envelope?.name === "string" ? envelope.name.trim().slice(0, 80) : file.name.replace(/\.json$/i, "").slice(0, 80);
      const template = { id: crypto.randomUUID(), name: importedName || "Imported template", savedAt: new Date().toISOString(), composition: normalized };
      setPersonalTemplates((items) => [...items, template].slice(-24));
      onMessage(`Imported ${template.name}. It is ready in personal templates.`);
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not read this template file."); }
  }
  const differences = useMemo(() => {
    if (!comparedVersion) return [];
    const previousComposition = comparedVersion.composition;
    const changes: Array<{ sectionId: string; trackId: string; measureIndex: number; label: string; current: string; previous: string; canLocate: boolean }> = [];
    const eventLabel = (item: SongCompositionEvent) => {
      const pitch = item.kind === "rest" ? "rest" : item.kind === "chord" ? `${item.chord ?? "chord"}${item.voicing ? ` [${item.voicing.map((fret) => fret === null ? "x" : fret).join("-")}]` : ""}` : `${item.midiPitches?.join("/") ?? `${item.string ?? "?"}:${item.fret ?? "?"}`} note`;
      return `${pitch} @ ${Number((item.startBeat + 1).toFixed(2))} · ${Number(item.durationBeats.toFixed(2))} beats${item.technique ? ` · ${item.technique}` : ""}${item.articulation ? ` · ${item.articulation}` : ""}${item.dynamic ? ` · ${item.dynamic}` : ""}${item.velocity === undefined ? "" : ` · vel ${Math.round(item.velocity * 100)}`}${item.lyric ? ` · “${item.lyric}”` : ""}${item.tie ? " · tied" : ""}`;
    };
    const sectionIds = [...new Set([...composition.sections.map((item) => item.id), ...previousComposition.sections.map((item) => item.id)])];
    const trackIds = [...new Set([...composition.tracks.map((item) => item.id), ...previousComposition.tracks.map((item) => item.id)])];
    for (const sectionId of sectionIds) {
      const currentSection = composition.sections.find((item) => item.id === sectionId);
      const oldSection = previousComposition.sections.find((item) => item.id === sectionId);
      for (const trackId of trackIds) {
        const currentTrack = composition.tracks.find((item) => item.id === trackId);
        const oldTrack = previousComposition.tracks.find((item) => item.id === trackId);
        const currentMeasures = currentSection?.measuresByTrack[trackId] ?? [];
        const oldMeasures = oldSection?.measuresByTrack[trackId] ?? [];
        for (let index = 0; index < Math.max(currentMeasures.length, oldMeasures.length); index += 1) {
          const current = currentMeasures[index]?.events.map(eventLabel).join(", ") ?? "—";
          const previousValue = oldMeasures[index]?.events.map(eventLabel).join(", ") ?? "—";
          if (current !== previousValue) changes.push({ sectionId, trackId, measureIndex: index, label: `${currentSection?.title ?? oldSection?.title ?? "Removed section"} · ${currentTrack?.name ?? oldTrack?.name ?? "Removed track"} · bar ${index + 1}`, current, previous: previousValue, canLocate: Boolean(currentSection && currentTrack) });
        }
      }
    }
    return changes;
  }, [composition, comparedVersion]);
  const metadataDifferences = comparedVersion ? [
    ["Key", composition.key, comparedVersion.composition.key],
    ["Tempo", `${composition.bpm} BPM`, `${comparedVersion.composition.bpm} BPM`],
    ["Meter", composition.timeSignature, comparedVersion.composition.timeSignature],
    ["Groove", `${Math.round((composition.swing ?? 0) * 100)}% swing · ${composition.humanize ?? 0}% humanize`, `${Math.round((comparedVersion.composition.swing ?? 0) * 100)}% swing · ${comparedVersion.composition.humanize ?? 0}% humanize`],
    ["Tracks", composition.tracks.map((item) => `${item.name} (${item.instrument}, ${item.tuningLabel}, capo ${item.capo})`).join("; "), comparedVersion.composition.tracks.map((item) => `${item.name} (${item.instrument}, ${item.tuningLabel}, capo ${item.capo})`).join("; ")],
    ["Song form", composition.sections.map((item) => `${item.title} ×${item.repeats}${item.linkedTo ? " linked" : ""}`).join(" → "), comparedVersion.composition.sections.map((item) => `${item.title} ×${item.repeats}${item.linkedTo ? " linked" : ""}`).join(" → ")],
  ].filter(([, current, previous]) => current !== previous) : [];
  function restoreComparedTrack() {
    if (!comparedVersion || !comparedSection) return;
    const savedMeasures = structuredClone(comparedSection.measuresByTrack[track.id] ?? []);
    onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, measuresByTrack: { ...item.measuresByTrack, [track.id]: savedMeasures } } : item) });
    onMessage(`Restored ${track.name} in ${section.title} from ${comparedVersion.name}.`);
  }
  function restoreComparedSection() {
    if (!comparedVersion || !comparedSection) return;
    const restored = structuredClone(comparedSection);
    restored.measuresByTrack = Object.fromEntries(composition.tracks.map((item) => [item.id, structuredClone(restored.measuresByTrack[item.id] ?? [])]));
    const index = comparedVersion.composition.sections.findIndex((item) => item.id === section.id);
    const sections = [...composition.sections];
    const currentIndex = sections.findIndex((item) => item.id === section.id);
    if (currentIndex >= 0) sections[currentIndex] = restored;
    else sections.splice(Math.min(Math.max(0, index), sections.length), 0, restored);
    onChange({ ...composition, sections });
    onMessage(`Restored ${section.title} from ${comparedVersion.name}.`);
  }
  useEffect(() => {
    try {
      let total = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)!;
        total += new Blob([key, localStorage.getItem(key) ?? ""]).size;
      }
      setBytes(total);
      setLastBackup(localStorage.getItem("chord-builder-last-backup") ?? "");
    }
    catch { } navigator.storage?.estimate?.().then(estimate => setQuota(`${((estimate.usage ?? 0) / 1048576).toFixed(1)} MB of ${((estimate.quota ?? 0) / 1048576).toFixed(0)} MB browser quota`)).catch(() => { });
  }, [song]);
  useEffect(() => setAnnotationDraft(""), [song.id, section.id, measureIndex]);
  const update = (patch: Partial<SongCompositionEvent>) => {
    if (event)
      onChange(editMeasure(composition, section.id, track.id, measureIndex, measure => ({ ...measure, events: measure.events.map(item => item.id === event.id ? { ...item, ...patch } : item) })));
  };
  function rhythm(beats: number) {
    if (!event) {
      onMessage("Select a note or rest in the grid or score first.");
      return;
    } try {
      onChange(writeAcrossBars(composition, section.id, track.id, measureIndex, { ...event, kind: rest ? "rest" : event.kind === "rest" ? "note" : event.kind, string: event.string ?? 1, fret: event.fret ?? 0, durationBeats: beats * (dotted ? 1.5 : 1), tie }, event.id));
    }
    catch (error) {
      onMessage(String(error));
    }
  }
  async function wav() {
    setWavBusy(true); try {
      const audio = wavPart ? await renderSongWav(song, wavPart) : await renderSongWavWithBackingTracks(song, library.backingTracks);
      onDownload(audio, `${song.title.replace(/[^a-z0-9-]/gi, "-")}${wavPart ? "-" + composition.tracks.find(item => item.id === wavPart)?.name : ""}.wav`);
      onMessage(wavPart ? "Instrument stem WAV rendered and downloaded." : "Full mix WAV rendered and downloaded, including enabled local audio clips.");
    }
      catch (error) {
        onMessage(error instanceof Error ? error.message : "Audio export failed.");
      }
      finally {
      setWavBusy(false);
    }
  }
  async function compressedAudio() {
    const format = compressedFormats.find((item) => item.mimeType === compressedFormatId);
    if (!format) { onMessage("This browser does not provide an MP3, AAC, or Opus encoder. Download WAV instead."); return; }
    const controller = new AbortController();
    compressedAbortRef.current = controller;
    setWavBusy(true);
    setCompressedBusy(true);
    setCompressedCancelRequested(false);
    setCompressedProgress(-1);
    try {
      const audio = await renderSongCompressedAudio(song, format, (fraction) => setCompressedProgress(Math.round(fraction * 100)), controller.signal, library.backingTracks);
      onDownload(audio, `${song.title.replace(/[^a-z0-9-]/gi, "-")}.${format.extension}`);
      onMessage(`${format.label} audio rendered and downloaded. The browser’s codec encodes the mix in real time.`);
    } catch (error) {
      onMessage(error instanceof Error && error.name === "AbortError" ? "Compressed audio export cancelled." : error instanceof Error ? error.message : "Compressed audio export failed.");
    } finally {
      compressedAbortRef.current = null;
      setWavBusy(false);
      setCompressedBusy(false);
      setCompressedCancelRequested(false);
      setCompressedProgress(0);
    }
  }
  async function clickWav() {
    setWavBusy(true);
    try { onDownload(await renderClickTrackWav(song), `${song.title.replace(/[^a-z0-9-]/gi, "-")}-click-track.wav`); onMessage("Arrangement-length click track downloaded."); }
    catch (error) { onMessage(error instanceof Error ? error.message : "Click-track export failed."); }
    finally { setWavBusy(false); }
  }
  async function allStems() {
    setWavBusy(true);
    try { onDownload(await renderSongStemsZip(song), `${song.title.replace(/[^a-z0-9-]/gi, "-")}-stems.zip`); onMessage("Aligned WAV stems downloaded as a ZIP."); }
    catch (error) { onMessage(error instanceof Error ? error.message : "Stem bundle export failed."); }
    finally { setWavBusy(false); }
  }
  const builderSetlists = library.setlists;
  const selectedBuilderSetlist = builderSetlists.find((item) => item.id === builderSetlistId);
  const compositionSongs = library.songs.filter((item) => item.composition);
  function saveBuilderSetlist(next: SongSetlist) {
    if (builderSetlistUrl) setBuilderSetlistUrl("");
    onApplyLibrary({ ...library, setlists: library.setlists.map((item) => item.id === next.id ? { ...next, updatedAt: new Date().toISOString() } : item) });
  }
  function createBuilderSetlist() {
    const now = new Date().toISOString();
    const next: SongSetlist = { id: `setlist-${crypto.randomUUID()}`, name: builderSetlistName.trim() || "Song Builder setlist", targetDurationMinutes: 30, entries: [], transitionBreakSeconds: 0, createdAt: now, updatedAt: now };
    onApplyLibrary({ ...library, setlists: [next, ...library.setlists].slice(0, 100) });
    setBuilderSetlistId(next.id); setBuilderSetlistName(""); setBuilderSetlistTempo(composition.bpm);
    onMessage(`Created ${next.name}. Add compositions to set its practice order.`);
  }
  function addSongToBuilderSetlist(songId: string) {
    if (!selectedBuilderSetlist || !songId || !compositionSongs.some((item) => item.id === songId)) return;
    saveBuilderSetlist({ ...selectedBuilderSetlist, entries: [...selectedBuilderSetlist.entries, { songId, tuningId: "standard", performance: { tempo: library.songs.find((item) => item.id === songId)?.composition?.bpm ?? 90 } }] });
    setBuilderSetlistSongId("");
  }
  function moveBuilderSetlistEntry(index: number, direction: -1 | 1) {
    if (!selectedBuilderSetlist) return;
    const destination = index + direction;
    if (destination < 0 || destination >= selectedBuilderSetlist.entries.length) return;
    const entries = [...selectedBuilderSetlist.entries]; [entries[index], entries[destination]] = [entries[destination], entries[index]];
    saveBuilderSetlist({ ...selectedBuilderSetlist, entries });
  }
  function applyBuilderSetlistTempo() {
    if (!selectedBuilderSetlist) return;
    saveBuilderSetlist({ ...selectedBuilderSetlist, entries: selectedBuilderSetlist.entries.map((entry) => ({ ...entry, performance: { ...entry.performance, tempo: Math.max(40, Math.min(240, builderSetlistTempo)) } })) });
    onMessage(`Set every composition in ${selectedBuilderSetlist.name} to ${builderSetlistTempo} BPM.`);
  }
  async function renderBuilderSetlist() {
    if (!selectedBuilderSetlist) return;
    setBuilderSetlistBusy(true);
    try {
      const blob = await renderSetlistWav(selectedBuilderSetlist, library.songs, library.backingTracks);
      if (builderSetlistUrl) URL.revokeObjectURL(builderSetlistUrl);
      setBuilderSetlistUrl(URL.createObjectURL(blob));
      onDownload(blob, `${selectedBuilderSetlist.name.replace(/[^a-z0-9-]/gi, "-").toLowerCase() || "song-builder-setlist"}.wav`);
      onMessage("Setlist WAV rendered and downloaded. Use the player to preview it here.");
    } catch (error) { onMessage(error instanceof Error ? error.message : "Setlist audio export failed."); }
    finally { setBuilderSetlistBusy(false); }
  }
  async function buildReadOnlyShareLink() {
    const payload = JSON.stringify({ format: "chord-hero-composition", version: 1, song: { title: song.title, artist: song.artist, composition } });
    const bytes = new TextEncoder().encode(payload);
    if (bytes.length > 700_000) { onMessage("This composition is too large for a read-only link. Download the portable composition file to share it instead."); return ""; }
    if (notationPageGroups(song, buildSongTimeline({ ...song, composition }).bars, "both").length > 80) { onMessage("This score is too long for a read-only link preview. Share the portable composition file or export a PDF instead."); return ""; }
    const encoded = await encodeSongShareToken(payload);
    const link = `${window.location.origin}/song-builder/share#song=${encoded}`;
    return link;
  }
  async function createReadOnlyShareLink() {
    const link = await buildReadOnlyShareLink();
    if (!link) return;
    setReadOnlyShareLink(link);
    try { await navigator.clipboard.writeText(link); onMessage("Read-only score link copied. Anyone with the link can view this snapshot; it does not grant edit access."); }
    catch { onMessage("Read-only score link created. Select and copy the link below to share this snapshot."); }
  }
  async function downloadRehearsalSheet() {
    try {
      const link = readOnlyShareLink || await buildReadOnlyShareLink();
      if (!link) return;
      if (!readOnlyShareLink) setReadOnlyShareLink(link);
      const qr = createSongBuilderQrSvg(link);
      const escape = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character] ?? character));
      const sections = composition.sections.map((item) => {
        const bars = Math.max(0, ...composition.tracks.map((part) => item.measuresByTrack[part.id]?.length ?? 0));
        const trackSummary = composition.tracks.map((part) => `${part.name}: ${item.measuresByTrack[part.id]?.reduce((sum, bar) => sum + bar.events.filter((event) => event.kind !== "rest").length, 0) ?? 0} events`).join(" · ");
        return `<tr><th>${escape(item.title)}</th><td>${escape(item.kind)}${item.repeats > 1 ? ` · ${item.repeats} repeats` : ""}</td><td>${bars} bars</td><td>${escape(trackSummary)}</td><td>${escape(item.notes ?? "")}</td></tr>`;
      }).join("");
      const tunings = composition.tracks.map((part) => `<li><strong>${escape(part.name)}</strong> · ${escape(part.instrument)} · ${escape(part.tuningLabel)} · capo ${part.capo}</li>`).join("");
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(song.title)} · rehearsal sheet</title><style>body{font:15px/1.45 Arial,sans-serif;color:#18252a;margin:36px auto;max-width:920px;padding:0 24px}header{border-bottom:3px solid #1f7a74;padding-bottom:14px}h1{font-size:30px;margin:4px 0}h2{font-size:18px;margin:26px 0 8px}small,.muted{color:#52656b}.qr{float:right;width:210px;margin:2px 0 16px 24px}.qr svg{width:100%;height:auto}.scan{font-weight:700;margin:8px 0}.link{font-size:10px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border-bottom:1px solid #ccd5d6;padding:8px;text-align:left;vertical-align:top}th{white-space:nowrap}ul{padding-left:20px}button{background:#1f7a74;color:white;border:0;border-radius:6px;padding:10px 16px;font-weight:700}@media print{body{margin:0 auto;padding:10mm;max-width:none}button{display:none}.qr{width:190px}tr{break-inside:avoid}h2{break-after:avoid}}</style></head><body><header><div class="qr">${qr}<p class="scan">Scan to open the playable score</p></div><p class="muted">CHORD HERO · REHEARSAL SHEET</p><h1>${escape(song.title)}</h1><p>${escape(song.artist)} · Key ${escape(composition.key)} · ${composition.bpm} BPM · ${escape(composition.timeSignature)}</p><p>Scan the code to view, hear, and print this read-only arrangement snapshot.</p><p class="link"><a href="${escape(link)}">${escape(link)}</a></p><div style="clear:both"></div></header><h2>Parts and tuning</h2><ul>${tunings}</ul><h2>Arrangement</h2><table><thead><tr><th>Section</th><th>Feel</th><th>Length</th><th>Parts</th><th>Rehearsal notes</th></tr></thead><tbody>${sections}</tbody></table><p class="muted">This sheet links to a read-only snapshot. If the arrangement changes, create a new sheet to share the latest version.</p><button type="button" onclick="window.print()">Print / save as PDF</button></body></html>`;
      onDownload(new Blob([html], { type: "text/html;charset=utf-8" }), `${song.title.replace(/[^a-z0-9-]/gi, "-").toLowerCase() || "song"}-rehearsal.html`);
      onMessage("Rehearsal sheet downloaded with a QR link to the playable score. Open it in a browser and choose Print / save as PDF.");
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not create the rehearsal sheet."); }
  }
  async function copyReadOnlyShareLink() {
    if (!navigator.clipboard?.writeText) { onMessage("Clipboard access is unavailable. Select the read-only link and copy it manually."); return; }
    try { await navigator.clipboard.writeText(readOnlyShareLink); onMessage("Read-only score link copied."); }
    catch { onMessage("Copy the selected link using your browser’s copy command."); }
  }
  function savePartVariation() {
    const name = partVariationName.trim() || `${section.title} · ${track.name}`;
    const trackSettings = { muted: track.muted, volume: track.volume, pan: track.pan, solo: track.solo, sound: track.sound, reverb: track.reverb, swing: track.swing, humanize: track.humanize, soundfontProgram: track.soundfontProgram };
    const variation = { id: crypto.randomUUID(), name, instrument: track.instrument, tuning: [...track.tuning], tuningLabel: track.tuningLabel, capo: track.capo, trackSettings, measures: structuredClone(section.measuresByTrack[track.id] ?? []), savedAt: new Date().toISOString() };
    onSaveSong({ ...song, builderPartVariations: [...(song.builderPartVariations ?? []), variation].slice(-40) });
    setPartVariationName("");
    onMessage(`Saved ${track.name} for ${section.title} as a reusable part variation.`);
  }
  function clonePartVariationMeasures(measures: NonNullable<LibrarySong["builderPartVariations"]>[number]["measures"]) {
    const eventIds = new Map(measures.flatMap((measure) => measure.events.map((event) => [event.id, crypto.randomUUID()] as const)));
    return measures.map((measure) => ({ ...structuredClone(measure), id: crypto.randomUUID(), events: measure.events.map((event) => ({ ...event, id: eventIds.get(event.id) ?? crypto.randomUUID(), connectedTo: event.connectedTo ? eventIds.get(event.connectedTo) : undefined, splitGroup: event.splitGroup ? eventIds.get(event.splitGroup) ?? event.splitGroup : undefined })) }));
  }
  function applyPartVariation(variation: NonNullable<LibrarySong["builderPartVariations"]>[number]) {
    if (variation.instrument !== track.instrument) { onMessage(`Choose a ${variation.instrument} track to use ${variation.name}.`); return; }
    const linkedSource = section.linkedTo ? composition.sections.find((item) => item.id === section.linkedTo) : undefined;
    const baseSection = linkedSource ? { ...linkedSource, id: section.id, title: section.title, kind: section.kind, repeats: section.repeats, bpm: section.bpm ?? linkedSource.bpm, timeSignature: section.timeSignature ?? linkedSource.timeSignature, lyrics: section.lyrics ?? linkedSource.lyrics, notes: section.notes ?? linkedSource.notes, pageBreak: section.pageBreak, linkedTo: undefined } : section;
    const updatedSection = { ...baseSection, measuresByTrack: { ...baseSection.measuresByTrack, [track.id]: clonePartVariationMeasures(variation.measures) } };
    onChange({ ...composition, tracks: composition.tracks.map((item) => item.id === track.id ? { ...item, ...variation.trackSettings, tuning: [...variation.tuning], tuningLabel: variation.tuningLabel, capo: variation.capo } : item), sections: composition.sections.map((item) => item.id === section.id ? updatedSection : item) });
    onMessage(`Applied ${variation.name} to ${section.title} · ${track.name}.${section.linkedTo ? " The linked section was detached so only this section changes." : ""}`);
  }
  function generateHarmonyPart() {
    const vocalTracks = composition.tracks.filter((item) => item.instrument === "vocals");
    const source = vocalTracks.find((item) => item.id === harmonySourceId) ?? vocalTracks[0];
    if (!source) { onMessage("Add or generate a vocal lead part before creating harmony."); return; }
    let next = composition;
    let targetId = harmonyTargetId;
    if (!targetId) {
      next = createHarmonyVocalTrack(composition);
      targetId = next.tracks.at(-1)?.id ?? "";
      setHarmonyTargetId(targetId);
    }
    try {
      const result = generateVocalHarmony(next, section.id, source.id, targetId, harmonyInterval);
      onChange(result);
      onMessage(`Generated a ${harmonyInterval.replace(/-/g, " ")} harmony for ${section.title}. Review the line and adjust notes that need expressive or chromatic changes.`);
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not generate a vocal harmony."); }
  }
  return <section className="song-builder-card card builder-studio" aria-label="Song creation studio">
    {workspace === "compose" ? <>
      <h2>Rhythm and expression</h2>
      <div className="builder-rhythm-palette" role="group" aria-label="Rhythm palette">{RHYTHM_VALUES.map(value => <button className="btn" type="button" key={value.label} onClick={() => rhythm(value.beats)} aria-label={`Set ${value.label.toLowerCase()} duration`}>
        <b aria-hidden="true">{value.symbol}</b>{value.label}</button>)}<label>
          <input type="checkbox" checked={dotted} onChange={e => setDotted(e.target.checked)} />Dotted</label>
        <label>
          <input type="checkbox" checked={rest} onChange={e => setRest(e.target.checked)} />Rest</label>
        <label>
          <input type="checkbox" checked={tie} onChange={e => setTie(e.target.checked)} />Tie onward</label>
      </div>
      <p>Choose a value for the selected event. Notes crossing a barline split automatically into tied fragments.</p>{event ? <div className="song-builder-fields">
        <label>Bend amount · semitones<input type="number" min={-12} max={12} step={.5} value={event.bendSemitones ?? 2} onChange={e => update({ bendSemitones: Math.max(-12, Math.min(12, Number(e.target.value))) })} />
        </label>
        <label>Slide destination fret<input type="number" min={0} max={24} value={event.slideToFret ?? event.fret ?? 0} onChange={e => update({ slideToFret: Math.max(0, Math.min(24, Number(e.target.value))) })} />
        </label>
        <label>Connect technique to<select value={event.connectedTo ?? ""} onChange={e => update({ connectedTo: e.target.value || undefined })}>
          <option value="">No connection</option>{section.measuresByTrack[track.id]?.flatMap((bar, index) => bar.events.filter(item => item.id !== event.id && item.kind !== "rest").map(item => <option key={item.id} value={item.id}>Bar {index + 1} beat {item.startBeat + 1} · {item.chord ?? `${item.string}:${item.fret}`}</option>))}</select>
        </label>
        <label>Strum time per string · ms<input type="number" min={0} max={500} step={5} value={Math.round((event.strumSeconds ?? .012) * 1000)} onChange={e => update({ strumSeconds: Math.max(0, Math.min(.5, Number(e.target.value) / 1000)) })} />
        </label>
        <label>Dynamics<select value={event.dynamic ?? ""} onChange={e => update({ dynamic: e.target.value as SongCompositionEvent["dynamic"] || undefined })}>
          <option value="">Default</option>{["pp", "p", "mp", "mf", "f", "ff"].map(item => <option key={item}>{item}</option>)}</select>
        </label>
        <label>Articulation<select value={event.articulation ?? ""} onChange={e => update({ articulation: e.target.value as SongCompositionEvent["articulation"] || undefined })}>
          <option value="">Normal</option>{["staccato", "tenuto", "marcato"].map(item => <option key={item}>{item}</option>)}</select>
        </label>
        <label>Velocity<input type="range" min={.05} max={1} step={.05} value={event.velocity ?? .75} onChange={e => update({ velocity: Number(e.target.value) })} />
        </label>
        <label>
          <input type="checkbox" checked={event.grace ?? false} onChange={e => update({ grace: e.target.checked })} />Grace note before beat</label>
      </div> : null}
      <details>
        <summary>Build a progression from the selected key</summary>
        <div className="song-builder-fields">
          <label>Progression<select value={progression} onChange={(item) => setProgression(item.target.value as ProgressionPattern)}>{PROGRESSION_PATTERNS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <p>{PROGRESSION_PATTERNS.find((item) => item.id === progression)?.feel}</p>
          <p><strong>Chord sequence:</strong> {progressionPreview}</p>
          <button className="btn" type="button" onClick={() => {
            try { onChange(applyChordProgression(composition, section.id, track.id, progression, section.key ?? composition.key)); onMessage(`Added the ${PROGRESSION_PATTERNS.find((item) => item.id === progression)?.name} progression in ${section.key ?? composition.key} to ${section.title}.`); }
            catch (error) { onMessage(error instanceof Error ? error.message : "Could not build that progression."); }
          }}>Apply to {section.title}</button>
        </div>
        <p>Replaces chord events in the selected track’s first progression bars. Existing melody and rhythm notes are kept; missing bars are added automatically.</p>
      </details>
      {track.instrument === "percussion" ? <details className="builder-custom-groove"><summary>Edit a 16-step drum groove · {savedGrooves.length} saved</summary>
        <p>Toggle kick, snare, and closed hi-hat hits. Mark quiet ghost snares, then add a short fill at the end of the section.</p>
        <div className="builder-groove-grid" role="group" aria-label="Custom 16-step drum groove">{(["kick", "snare", "hat", "ghostSnare"] as const).map((row) => <div className={`builder-groove-row${row === "ghostSnare" ? " builder-groove-ghost-row" : ""}`} key={row}><strong>{row === "kick" ? "Kick" : row === "snare" ? "Snare" : row === "hat" ? "Hi-hat" : "Ghost snare"}</strong>{(row === "ghostSnare" ? grooveRows.ghostSnare ?? Array(16).fill(false) : grooveRows[row]).map((active, step) => <button key={step} type="button" className={`${active ? "active" : ""}${row === "ghostSnare" && active ? " ghost" : ""}`} aria-label={`${row === "ghostSnare" ? "Ghost snare" : row} step ${step + 1}`} aria-pressed={active} onClick={() => setGrooveRows((current) => row === "ghostSnare" ? ({ ...current, snare: current.snare.map((value, index) => index === step ? true : value), ghostSnare: (current.ghostSnare ?? Array(16).fill(false)).map((value, index) => index === step ? !value : value) }) : ({ ...current, [row]: current[row].map((value, index) => index === step ? !value : value), ...(row === "snare" ? { ghostSnare: (current.ghostSnare ?? Array(16).fill(false)).map((value, index) => index === step ? false : value) } : {}) }))}>{row === "ghostSnare" && active ? "g" : step + 1}</button>)}</div>)}</div>
        <div className="song-builder-fields"><label className="song-builder-check"><input type="checkbox" checked={grooveRows.fill ?? false} onChange={(event) => setGrooveRows((current) => ({ ...current, fill: event.target.checked }))} />Add a tom and snare fill on the last bar</label><label>Groove name<input maxLength={60} value={grooveName} onChange={(event) => setGrooveName(event.target.value)} /></label><button className="btn" type="button" onClick={() => { const item = { id: crypto.randomUUID(), name: grooveName.trim() || "Custom groove", rows: structuredClone(grooveRows) }; setSavedGrooves((current) => [...current, item].slice(-24)); onMessage(`Saved groove: ${item.name}.`); }}>Save groove</button><button className="btn primary" type="button" onClick={() => { try { onChange(generateStepGroove(composition, section.id, track.id, grooveRows)); onMessage(`Applied the custom groove to ${section.title}.`); } catch (error) { onMessage(error instanceof Error ? error.message : "Could not apply the custom groove."); } }}>Apply to section</button></div>
        {savedGrooves.map((item) => <div className="builder-inline-actions" key={item.id}><strong>{item.name}</strong><button className="btn" type="button" onClick={() => setGrooveRows({ ...item.rows, ghostSnare: item.rows.ghostSnare?.length === 16 ? item.rows.ghostSnare : Array(16).fill(false), fill: item.rows.fill === true })}>Load groove</button><button className="text-button" type="button" onClick={() => setSavedGrooves((current) => current.filter((groove) => groove.id !== item.id))}>Remove</button></div>)}
      </details> : null}
      {["guitar", "ukulele"].includes(track.instrument) ? <details className="builder-strum-pattern-tools"><summary>Build and save a custom strum pattern · {savedStrumPatterns.length} saved</summary>
        <p>Each of 16 positions is a down strum, up strum, or rest. Add accents, save the groove for another song, then apply it to the selected section’s chord changes.</p>
        <div className="builder-strum-grid" role="group" aria-label="Custom 16-step strum pattern">
          <div className="builder-strum-row"><strong>Direction</strong>{strumPattern.map((step, index) => <button key={index} type="button" className={step.direction !== "rest" ? "active" : ""} aria-label={`Step ${index + 1}: ${step.direction} strum. Activate to cycle direction.`} title={`Step ${index + 1}`} onClick={() => setStrumPattern((current) => current.map((item, at) => at !== index ? item : { ...item, direction: item.direction === "down" ? "up" : item.direction === "up" ? "rest" : "down" }))}>{step.direction === "down" ? "D" : step.direction === "up" ? "U" : "·"}</button>)}</div>
          <div className="builder-strum-row builder-strum-accents"><strong>Accent</strong>{strumPattern.map((step, index) => <label key={index} aria-label={`Accent step ${index + 1}`}><input type="checkbox" checked={step.accent} disabled={step.direction === "rest"} onChange={(event) => setStrumPattern((current) => current.map((item, at) => at === index ? { ...item, accent: event.target.checked } : item))} /></label>)}</div>
        </div>
        <div className="song-builder-fields"><label>Pattern name<input maxLength={60} value={strumPatternName} onChange={(event) => setStrumPatternName(event.target.value)} /></label><button className="btn" type="button" disabled={savedStrumPatterns.length >= 24} onClick={() => { const item = { id: crypto.randomUUID(), name: strumPatternName.trim() || "Custom strum", pattern: structuredClone(strumPattern) }; setSavedStrumPatterns((current) => [...current, item].slice(-24)); onMessage(`Saved strum pattern: ${item.name}.`); }}>Save pattern</button><button className="btn primary" type="button" onClick={() => { try { onChange(generateStrumPattern(composition, section.id, selectedChordSourceId, track.id, strumPattern)); onMessage(`Applied ${strumPatternName.trim() || "custom strum"} to ${section.title}.`); } catch (error) { onMessage(error instanceof Error ? error.message : "Could not apply this strum pattern."); } }}>Apply to section</button></div>
        {savedStrumPatterns.map((item) => <div className="builder-inline-actions" key={item.id}><strong>{item.name}</strong><span className="song-builder-muted">{item.pattern.filter((step) => step.direction !== "rest").length} strokes</span><button className="btn" type="button" onClick={() => { setStrumPattern(structuredClone(item.pattern)); setStrumPatternName(item.name); }}>Load</button><button className="btn" type="button" onClick={() => { try { onChange(generateStrumPattern(composition, section.id, selectedChordSourceId, track.id, item.pattern)); onMessage(`Applied ${item.name} to ${section.title}.`); } catch (error) { onMessage(error instanceof Error ? error.message : "Could not apply this strum pattern."); } }}>Apply</button><button className="text-button" type="button" onClick={() => setSavedStrumPatterns((current) => current.filter((pattern) => pattern.id !== item.id))}>Remove</button></div>)}
      </details> : null}
      <SongBuilderCapture composition={composition} sectionId={section.id} track={track} measureIndex={measureIndex} startBeat={startBeat} onCapture={onCapture} onChordSuggestions={(chords: CapturedSongChord[]) => {
        if (track.instrument === "percussion") { onMessage("Select a pitched track before importing chord suggestions."); return; }
        let next = composition;
        let previousVoicing: Array<number | null> | undefined;
        for (const suggestion of chords) {
          const voicing = suggestVoicings(track, suggestion.chord, previousVoicing)[0];
          if (voicing) previousVoicing = voicing;
          next = writeAcrossBars(next, section.id, track.id, measureIndex, { id: crypto.randomUUID(), kind: "chord", chord: suggestion.chord, voicing, startBeat: suggestion.startBeat, durationBeats: suggestion.durationBeats, velocity: Math.max(.3, Math.min(1, suggestion.confidence)) });
        }
        onChange(next);
      }} onAudioAnalysis={({ key, meter, bpm }) => { onChange({ ...composition, key, timeSignature: meter, bpm }); onMessage(`Audio estimates applied: ${key}, ${meter}, ${bpm} BPM. Review the chord map before exporting.`); }} onMessage={onMessage} onTempoDetected={(bpm) => { onChange({ ...composition, bpm }); onMessage(`Composition tempo updated to ${bpm} BPM. Review the transcription timing before importing.`); }} onTempoMapDetected={applyDetectedTempoMap} onReferenceArrangement={applyReferenceArrangement} />
      {fingerings.length ? <>
        <h3>Playable melody positions</h3>
        <p>Closest positions to the previous fret appear first. Pitches are preserved when changing positions.</p>
        <div className="builder-inline-actions">{fingerings.map(fingering => <button className="btn" type="button" key={fingering.string} onClick={() => update({ string: fingering.string, fret: fingering.fret, midiPitches: undefined })}>String {fingering.string} · fret {fingering.fret} · {fingering.finger ? `finger ${fingering.finger}` : "open string"} · move {fingering.distance}</button>)}</div>
      </> : event?.kind === "note" ? <p>No playable position for {eventMidiPitches(track, event).join(", ")} in this tuning.</p> : null}
      <details className="builder-bar-notes">
        <summary>Notes and collaboration for bar {measureIndex + 1} · {barAnnotations.length}</summary>
        <p>Bar notes are included in the local Song Library and travel when you sync or export a library backup.</p>
        <label>New note for this bar<textarea rows={2} maxLength={500} value={annotationDraft} onChange={(e) => setAnnotationDraft(e.target.value)} placeholder="Leave a rehearsal or editing note" /></label>
        <button className="btn" type="button" disabled={!annotationDraft.trim()} onClick={() => { onApplyLibrary(addSongAnnotation(library, { songId: song.id, sectionId: section.id, marker: { measure: measureIndex + 1, beat: startBeat + 1 }, body: annotationDraft.trim() })); setAnnotationDraft(""); onMessage(`Note added to ${section.title}, bar ${measureIndex + 1}.`); }}>Add bar note</button>
        {barAnnotations.length ? <ul>{barAnnotations.map((item) => <li key={item.id}><span>{item.body}</span><small>{new Date(item.createdAt).toLocaleString()}</small><button className="text-button" type="button" onClick={() => onApplyLibrary({ ...library, annotations: library.annotations.filter((note) => note.id !== item.id) })}>Remove</button></li>)}</ul> : <p>No notes for this bar yet.</p>}
      </details>
      <details>
        <summary>{track.instrument === "percussion" ? "Generate a drum groove" : "Generate a chord-aware pattern"}</summary>
        <div className="song-builder-fields">
          <label>Chord source track<select value={selectedChordSourceId} onChange={e => setSourceId(e.target.value)}>{composition.tracks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <label>Pattern<select value={pattern} onChange={e => setPattern(e.target.value as PatternKind)}>
            {track.instrument === "percussion" ? <><option value="drum-pop">Pop backbeat</option><option value="drum-rock">Rock backbeat</option><option value="drum-shuffle">Shuffle ride</option><option value="drum-half-time">Half-time groove</option><option value="drum-disco">Disco four-on-the-floor</option></> : <><option value="strum">Alternating strum</option><option value="fingerpick">Fingerpicking</option><option value="bass">Root and fifth bass</option></>}
          </select>
          </label>
          <button className="btn" type="button" onClick={() => {
            try {
              onChange(generatePattern(composition, section.id, sourceId || composition.tracks[0].id, track.id, pattern));
              onMessage(`Generated ${pattern.replace("drum-", "").replace(/-/g, " ")} pattern on ${track.name}. Undo restores its previous notes.`);
            }
            catch (error) {
              onMessage(String(error));
            }
          }}>Replace selected track part with pattern</button>
        </div>
        <p>{track.instrument === "percussion" ? "Drum grooves use common kick, snare, hi-hat, ride, and shuffle placements across the section. The selected track is replaced." : "Uses the selected section’s chord progression. The selected track is the destination."}</p>
      </details>
      <details>
        <summary>Personal phrase library</summary>
        <div className="song-builder-fields">
          <label>Phrase name<input value={phraseName} maxLength={80} onChange={e => setPhraseName(e.target.value)} />
          </label>
          <label>Bars from selected bar<input type="number" min={1} max={32} value={phraseBars} onChange={e => setPhraseBars(Math.max(1, Math.min(32, Number(e.target.value) || 1)))} />
          </label>
          <button className="btn" type="button" onClick={() => { const measures = structuredClone(section.measuresByTrack[track.id].slice(measureIndex, measureIndex + phraseBars)).map(bar => ({ ...bar, events: bar.events.map(item => ({ ...item, midiPitches: eventMidiPitches(track, item) })) })); onSaveSong({ ...song, builderPhrases: [...(song.builderPhrases ?? []), { id: crypto.randomUUID(), name: phraseName.trim() || "My phrase", tuning: track.tuning, capo: track.capo, measures }].slice(-40) }); setPhraseName(""); }}>Save phrase</button>
        </div>{sharedPhrases.map(phrase => <div className="builder-inline-actions" key={phrase.id}>
          <strong>{phrase.name} · {phrase.measures.length} bars</strong>
          <button className="btn" type="button" onClick={() => onChange(pasteMeasures(composition, section.id, track.id, measureIndex, phrase.measures))}>Insert phrase here</button>{song.builderPhrases?.some(item => item.id === phrase.id) ? <button className="btn" type="button" onClick={() => onSaveSong({ ...song, builderPhrases: song.builderPhrases?.filter(item => item.id !== phrase.id) })}>Remove phrase</button> : null}</div>)}</details>
    </> : null}
    {workspace === "arrange" ? <>
      <h2>Arrangement variations</h2>
      <p>Save acoustic, simplified, fingerstyle, or live arrangements within this song. Loading a version can be undone.</p>
      <details className="builder-part-variations" open>
        <summary>Section-level part variations · {compatiblePartVariations.length} for {track.name}</summary>
        <p>Save this part’s notes, tuning, capo, and sound settings from {section.title}. Reuse the part in another section without replacing the rest of that section’s arrangement.</p>
        <div className="song-builder-fields"><label>Variation name<input maxLength={80} value={partVariationName} onChange={(event) => setPartVariationName(event.target.value)} placeholder={`${section.title} · ${track.name}`} /></label><button className="btn" type="button" onClick={savePartVariation}>Save this section part</button></div>
        {compatiblePartVariations.map((variation) => <div className="builder-inline-actions" key={variation.id}><strong>{variation.name}</strong><span className="song-builder-muted">{variation.measures.length} bars · capo {variation.capo} · saved {new Date(variation.savedAt).toLocaleDateString()}</span><button className="btn" type="button" onClick={() => applyPartVariation(variation)}>Apply to {section.title} · {track.name}</button><button className="text-button" type="button" onClick={() => onSaveSong({ ...song, builderPartVariations: partVariations.filter((item) => item.id !== variation.id) })}>Remove</button></div>)}
        {!compatiblePartVariations.length ? <p>No {track.instrument} part variations saved yet.</p> : null}
      </details>
      <details className="builder-vocal-harmony">
        <summary>Generate a vocal harmony · {section.title}</summary>
        {vocalTracks.length ? <><p>Create a second singable line from a vocal melody. Chord tones are preferred when a chord is written at the same point. The generated notes are editable and replace the selected harmony part in this section.</p><div className="song-builder-fields"><label>Lead vocal<select value={activeHarmonySource?.id ?? ""} onChange={(event) => setHarmonySourceId(event.target.value)}>{vocalTracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Harmony part<select value={harmonyTargetId} onChange={(event) => setHarmonyTargetId(event.target.value)}><option value="">Create a new harmony track</option>{vocalTracks.filter((item) => item.id !== activeHarmonySource?.id).map((item) => <option key={item.id} value={item.id}>{item.name} · replace this section</option>)}</select></label><label>Harmony interval<select value={harmonyInterval} onChange={(event) => setHarmonyInterval(event.target.value as SongVocalHarmonyInterval)}><option value="third-above">Diatonic third above</option><option value="third-below">Diatonic third below</option><option value="sixth-below">Diatonic sixth below</option></select></label><button className="btn primary" type="button" disabled={!activeHarmonySource || Boolean(harmonyTargetId && harmonyTargetId === activeHarmonySource.id)} onClick={generateHarmonyPart}>Generate harmony line</button></div></> : <p>Add a vocal track and write or capture its melody before generating a harmony.</p>}
      </details>
      <details className="builder-song-sketch" open>
        <summary>Generate a full-song sketch</summary>
        <p>Create a common song form with editable parts. Constrain the groove style, playing difficulty, part density, and optional lead register before generating alternatives.</p>
        <div className="song-builder-fields">
          <label>Song form<select value={sketchForm} onChange={(event) => setSketchForm(event.target.value as SongSketchForm)}><option value="pop">Pop · intro, verses, pre-chorus, chorus, bridge, outro</option><option value="simple">Verse / chorus / bridge</option><option value="aaba">AABA · verse and bridge</option></select></label>
          <label>Bars per section<select value={sketchBars} onChange={(event) => setSketchBars(Number(event.target.value) as 4 | 8)}><option value={4}>4 bars</option><option value={8}>8 bars</option></select></label>
          <label>Chord progression<select value={progression} onChange={(event) => setProgression(event.target.value as ProgressionPattern)}>{PROGRESSION_PATTERNS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Style<select value={sketchStyle} onChange={(event) => setSketchStyle(event.target.value as SongSketchStyle)}><option value="acoustic">Acoustic pop</option><option value="rock">Rock</option><option value="folk">Folk</option><option value="soul">Soul</option></select></label>
          <label>Playing difficulty · {sketchDifficulty}/5<input type="range" min={1} max={5} step={1} value={sketchDifficulty} onChange={(event) => setSketchDifficulty(Number(event.target.value))} /></label>
          <label>Part density · {sketchDensity}/5<input type="range" min={1} max={5} step={1} value={sketchDensity} onChange={(event) => setSketchDensity(Number(event.target.value))} /></label>
          <label className="song-builder-check"><input type="checkbox" checked={sketchBass} onChange={(event) => setSketchBass(event.target.checked)} />Include bass foundation</label>
          <label className="song-builder-check"><input type="checkbox" checked={sketchDrums} onChange={(event) => setSketchDrums(event.target.checked)} />Include drum groove</label>
          <label className="song-builder-check"><input type="checkbox" checked={sketchMelody} onChange={(event) => setSketchMelody(event.target.checked)} />Generate a constrained lead motif</label>
          {sketchMelody ? <label>Lead register<select value={sketchMelodyRange} onChange={(event) => setSketchMelodyRange(event.target.value as SongSketchRange)}><option value="low">Low · 48–60 MIDI</option><option value="middle">Middle · 55–72 MIDI</option><option value="high">High · 64–84 MIDI</option></select></label> : null}
        </div>
        <p><strong>Preview:</strong> {(() => { try { return chordsForProgression(composition.key, progression).join(" · "); } catch { return "Select a supported key to preview the progression."; } })()}</p>
        <button className="btn primary" type="button" onClick={() => { try { onChange(generateSongSketch(composition, { progression, form: sketchForm, barsPerSection: sketchBars, includeBass: sketchBass, includeDrums: sketchDrums, style: sketchStyle, difficulty: sketchDifficulty, density: sketchDensity, includeMelody: sketchMelody, melodyRange: sketchMelodyRange })); onMessage(`Generated a ${sketchStyle} sketch at difficulty ${sketchDifficulty}/5 and density ${sketchDensity}/5. Edit each part; undo restores the previous layout.`); } catch (error) { onMessage(error instanceof Error ? error.message : "Could not generate this song sketch."); } }}>Generate constrained sketch</button>
      </details>
      <div className="song-builder-fields">
        <label>Arrangement name<input value={arrangementName} onChange={e => setArrangementName(e.target.value)} maxLength={80} placeholder="Acoustic" />
        </label>
        <button className="btn" type="button" onClick={() => { onSaveSong({ ...song, builderArrangements: [...(song.builderArrangements ?? []), { id: crypto.randomUUID(), name: arrangementName.trim() || "My arrangement", composition }].slice(-12) }); setArrangementName(""); }}>Save arrangement</button>
      </div>{song.builderArrangements?.map(item => <div className="builder-inline-actions" key={item.id}>
        <strong>{item.name}</strong>
        <button className="btn" type="button" onClick={() => onChange(item.composition)}>Load arrangement</button>
        <button className="btn" type="button" onClick={() => onSaveSong({ ...song, builderArrangements: song.builderArrangements?.filter(version => version.id !== item.id) })}>Remove arrangement</button>
      </div>)}
      <details className="builder-personal-templates">
        <summary>Personal composition templates · {personalTemplates.length}</summary>
        <p>Save a reusable arrangement with its sections, tracks, tuning, tempo, and groove. Templates stay in this browser.</p>
        <div className="song-builder-fields"><label>Template name<input maxLength={80} value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="My starting arrangement" /></label><button className="btn" type="button" disabled={personalTemplates.length >= 24} onClick={() => { const template = { id: crypto.randomUUID(), name: templateName.trim() || `${song.title} template`, savedAt: new Date().toISOString(), composition: structuredClone(composition) }; setPersonalTemplates((items) => [...items, template].slice(-24)); setTemplateName(""); onMessage(`Saved ${template.name} to personal templates.`); }}>Save current composition as template</button><label className="btn builder-template-import">Import template<input type="file" accept=".json,application/json" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void importTemplate(file); event.currentTarget.value = ""; }} /></label></div>
        {personalTemplates.map((item) => <div className="builder-inline-actions" key={item.id}><strong>{item.name}</strong><span className="song-builder-muted">{item.composition.tracks.length} tracks · {item.composition.sections.length} sections · {item.composition.bpm} BPM</span><button className="btn" type="button" onClick={() => { onChange(structuredClone(item.composition)); onMessage(`Loaded ${item.name}. Undo restores the previous arrangement.`); }}>Load template</button><button className="btn" type="button" onClick={() => downloadTemplate(item)}>Download</button><button className="text-button" type="button" onClick={() => setPersonalTemplates((items) => items.filter((template) => template.id !== item.id))}>Remove</button></div>)}
      </details>
      <details className="builder-arrangement-compare">
        <summary>Compare with a saved arrangement or revision</summary>
        <label>Saved version<select value={compareId} onChange={(e) => setCompareId(e.target.value)}><option value="">Choose a saved version</option>{versions.map((item) => <option key={item.id} value={item.id}>{item.name}{item.savedAt ? ` · ${new Date(item.savedAt).toLocaleString()}` : ""}</option>)}</select></label>
        {comparedVersion ? <><p>{metadataDifferences.length ? metadataDifferences.map(([label, current, previous]) => `${label}: ${previous} → ${current}`).join(" · ") : "Song settings, tracks, and form match."} · {differences.length} changed {differences.length === 1 ? "bar" : "bars"} compared with {comparedVersion.name}.</p><div className="builder-inline-actions">{comparedSection ? <><button className="btn" type="button" onClick={restoreComparedTrack}>Restore {track.name} in this section</button><button className="btn" type="button" onClick={restoreComparedSection}>Restore this section</button></> : null}<button className="btn" type="button" disabled={auditioning.startsWith("Rendering")} onClick={() => void audition(composition, "current")}>Hear current version</button><button className="btn" type="button" disabled={auditioning.startsWith("Rendering")} onClick={() => void audition(comparedVersion.composition, comparedVersion.name)}>Hear saved version</button><button className="text-button" type="button" disabled={!auditionRef.current && !auditioning} onClick={stopAudition}>Stop preview</button><span role="status" aria-live="polite">{auditioning}</span></div>{differences.length ? <ul className="builder-version-differences">{differences.slice(0, 24).map((item) => <li key={`${item.sectionId}-${item.trackId}-${item.measureIndex}`}>{item.canLocate ? <button className="text-button" type="button" onClick={() => onLocate(item.sectionId, item.trackId, item.measureIndex)}>{item.label}</button> : <strong>{item.label}</strong>}<span><strong>Current:</strong> {item.current} <strong>Saved:</strong> {item.previous}</span>{item.canLocate ? <button className="btn" type="button" onClick={() => { const savedSection = comparedVersion.composition.sections.find((entry) => entry.id === item.sectionId); const savedMeasure = savedSection?.measuresByTrack[item.trackId]?.[item.measureIndex]; onChange({ ...composition, sections: composition.sections.map((entry) => { if (entry.id !== item.sectionId) return entry; const measures = [...(entry.measuresByTrack[item.trackId] ?? [])]; while (measures.length <= item.measureIndex) measures.push({ id: crypto.randomUUID(), events: [] }); measures[item.measureIndex] = savedMeasure ? structuredClone(savedMeasure) : { ...measures[item.measureIndex], events: [] }; return { ...entry, measuresByTrack: { ...entry.measuresByTrack, [item.trackId]: measures } }; }) }); onMessage(`Restored ${item.label} from ${comparedVersion.name}.`); }}>Restore bar</button> : null}</li>)}</ul> : <p>These arrangements have the same written events.</p>}</> : versions.length ? null : <p>Save an arrangement or revision to compare it with the current song.</p>}
      </details>
      </> : null}
    {workspace === "export" ? <>
      <h2>Audio and portable composition</h2>
      <details className="builder-setlist-tools"><summary>Build and rehearse a setlist · {builderSetlists.length} saved</summary>
        <p>Arrange saved Song Builder compositions into a practice order. Set a shared tempo, adjust the gaps, then render and preview one continuous WAV.</p>
        <div className="song-builder-fields"><label>Saved setlist<select value={builderSetlistId} onChange={(event) => { const nextId = event.target.value; setBuilderSetlistId(nextId); if (builderSetlistUrl) setBuilderSetlistUrl(""); const selected = builderSetlists.find((item) => item.id === nextId); setBuilderSetlistTempo(selected?.entries[0]?.performance?.tempo ?? composition.bpm); }}><option value="">Choose a setlist</option>{builderSetlists.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.entries.length} songs</option>)}</select></label><label>New setlist name<input maxLength={80} value={builderSetlistName} onChange={(event) => setBuilderSetlistName(event.target.value)} placeholder="Rehearsal order" /></label><button className="btn" type="button" disabled={builderSetlists.length >= 100} onClick={createBuilderSetlist}>Create setlist</button></div>
        {selectedBuilderSetlist ? <>
          <div className="builder-inline-actions"><button className="btn" type="button" onClick={() => addSongToBuilderSetlist(song.id)}>Add current song · {song.title}</button><label>Add another composition<select value={builderSetlistSongId} onChange={(event) => { setBuilderSetlistSongId(event.target.value); addSongToBuilderSetlist(event.target.value); }}><option value="">Choose a saved composition</option>{compositionSongs.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.artist}</option>)}</select></label></div>
          {selectedBuilderSetlist.entries.length ? <ol className="builder-setlist-entries">{selectedBuilderSetlist.entries.map((entry, index) => { const item = library.songs.find((candidate) => candidate.id === entry.songId); return <li key={`${entry.songId}-${index}`}><span><strong>{item?.title ?? "Missing song"}</strong><small>{entry.performance?.tempo ?? item?.composition?.bpm ?? item?.bpm ?? 90} BPM · {item?.artist ?? ""}</small></span><button className="text-button" type="button" aria-label={`Move ${item?.title ?? "song"} up`} disabled={index === 0} onClick={() => moveBuilderSetlistEntry(index, -1)}>↑</button><button className="text-button" type="button" aria-label={`Move ${item?.title ?? "song"} down`} disabled={index === selectedBuilderSetlist.entries.length - 1} onClick={() => moveBuilderSetlistEntry(index, 1)}>↓</button><button className="text-button" type="button" aria-label={`Remove ${item?.title ?? "song"}`} onClick={() => saveBuilderSetlist({ ...selectedBuilderSetlist, entries: selectedBuilderSetlist.entries.filter((_, at) => at !== index) })}>Remove</button></li>; })}</ol> : <p>This setlist is empty. Add the current composition or choose another saved composition.</p>}
          <div className="song-builder-fields"><label>Shared tempo · BPM<input type="number" min={40} max={240} value={builderSetlistTempo} onChange={(event) => setBuilderSetlistTempo(Math.max(40, Math.min(240, Number(event.target.value) || 90)))}/></label><button className="btn" type="button" disabled={!selectedBuilderSetlist.entries.length} onClick={applyBuilderSetlistTempo}>Apply tempo to all songs</button><label>Gap between songs · seconds<input type="number" min={0} max={600} value={selectedBuilderSetlist.transitionBreakSeconds ?? 0} onChange={(event) => saveBuilderSetlist({ ...selectedBuilderSetlist, transitionBreakSeconds: Math.max(0, Math.min(600, Number(event.target.value) || 0)) })}/></label><button className="btn primary" type="button" disabled={builderSetlistBusy || !selectedBuilderSetlist.entries.length} onClick={() => void renderBuilderSetlist()}>{builderSetlistBusy ? "Rendering setlist…" : "Render and download setlist WAV"}</button></div>
          {builderSetlistUrl ? <audio className="builder-setlist-player" controls src={builderSetlistUrl} aria-label={`Preview ${selectedBuilderSetlist.name} setlist`} /> : null}
        </> : <p>Create a setlist or open the Song Library to make one first.</p>}
      </details>
      <div className="song-builder-fields">
        <label>WAV part<select value={wavPart} onChange={e => setWavPart(e.target.value)}>
          <option value="">Current mix</option>{composition.tracks.map(item => <option value={item.id} key={item.id}>{item.name} stem</option>)}</select>
        </label>
        <button className="btn" type="button" disabled={wavBusy} onClick={() => void wav()}>{wavBusy ? "Rendering audio…" : "Download WAV"}</button>
        <label>Compressed format<select value={compressedFormatId} disabled={!compressedFormats.length || wavBusy} onChange={(event) => setCompressedFormatId(event.target.value)}>{compressedFormats.map((format) => <option key={format.mimeType} value={format.mimeType}>{format.label}</option>)}</select></label>
        <button className="btn" type="button" disabled={wavBusy || !compressedFormats.length} onClick={() => void compressedAudio()}>{compressedBusy ? `Encoding… ${compressedProgress < 0 ? "preparing" : `${compressedProgress}%`}` : "Download compressed audio"}</button>
        {compressedBusy ? <button className="text-button" type="button" disabled={compressedCancelRequested} onClick={() => { setCompressedCancelRequested(true); compressedAbortRef.current?.abort(); }}>{compressedCancelRequested ? "Cancelling export…" : "Cancel compressed export"}</button> : null}
        <button className="btn" type="button" disabled={wavBusy || composition.tracks.every((item) => item.muted)} onClick={() => void allStems()}>{wavBusy ? "Rendering stems…" : "Download all track stems · ZIP"}</button>
        <button className="btn" type="button" disabled={wavBusy} onClick={() => void clickWav()}>{wavBusy ? "Rendering audio…" : "Download click track WAV"}</button>
        <button className="btn" type="button" onClick={() => {
          onDownload(new Blob([JSON.stringify(portableSong(song), null, 2)], { type: "application/json" }), `${song.title.replace(/[^a-z0-9-]/gi, "-")}.chordsong.json`); const now = new Date().toISOString(); try {
            localStorage.setItem("chord-builder-last-backup", now);
          }
            catch { } setLastBackup(now);
        }}>Download portable composition</button>
        <button className="btn" type="button" onClick={async () => {
          const file = new File([JSON.stringify(portableSong(song), null, 2)], `${song.title.replace(/[^a-z0-9-]/gi, "-")}.chordsong.json`, { type: "application/json" });
          try {
            if (navigator.share && navigator.canShare?.({ files: [file] })) await navigator.share({ title: song.title, text: `Song composition by ${song.artist}`, files: [file] });
            else { onDownload(file, file.name); onMessage("This browser cannot attach composition files to its share sheet. The portable file was downloaded so you can send it."); }
          } catch (error) { if (error instanceof Error && error.name !== "AbortError") onMessage("Could not open the share sheet. Download the portable composition instead."); }
        }}>Share composition file</button>
        <button className="btn" type="button" onClick={() => void createReadOnlyShareLink()}>Create read-only score link</button>
        <button className="btn" type="button" onClick={() => void downloadRehearsalSheet()}>Download rehearsal sheet with QR</button>
      </div>
      <p>{compressedFormats.length ? "MP3 or AAC appears when this browser provides that encoder; otherwise compressed Opus formats are offered. Browser encoding runs in real time after the mix is rendered." : "This browser does not expose an MP3, AAC, or Opus encoder. WAV export remains available."}</p>
      <SongBuilderProjectBundleExport song={song} backingTracks={library.backingTracks.filter((item) => item.songId === song.id)} onDownload={onDownload} onMessage={onMessage} />
      {readOnlyShareLink ? <div className="builder-share-link"><label>Read-only score snapshot<input readOnly value={readOnlyShareLink} onFocus={(event) => event.currentTarget.select()} /></label><p>Anyone with this link can view and print this snapshot. The song data is stored in the link itself and does not grant Song Library or edit access. Edits do not update this link; create another one to share a newer version.</p><button className="btn" type="button" onClick={() => void copyReadOnlyShareLink()}>Copy link</button></div> : null}
      <p>Composition files include phrases, section-level part variations, and full arrangement variations. Recorded takes are downloaded separately. WAV exports render up to ten minutes; compressed browser-supported formats are encoded in real time. MusicXML from Composition tools imports into Guitar Pro and other notation editors.</p>
      <h3>Storage and backups</h3>
      <p>Local text data: {(bytes / 1048576).toFixed(2)} MB. {quota}</p>
      <p>{lastBackup ? `Last composition backup: ${new Date(lastBackup).toLocaleString()}` : "No composition backup downloaded yet."}</p>{!lastBackup || Date.now() - Date.parse(lastBackup) > 7 * 86400000 ? <p role="status">Download a composition file or Song Library backup to keep a copy outside this browser.</p> : null}<a className="btn" href="/song-library">Open library backups</a>
    </> : null}
    <SongBuilderSync library={library} location={{ songId: song.id, songTitle: song.title, sectionTitle: section.title, measure: measureIndex + 1, trackName: track.name, beat: startBeat + 1, selection: event ? `${event.kind}${event.chord ? ` · ${event.chord}` : event.lyric ? ` · ${event.lyric}` : ""}` : undefined }} onApply={onApplyLibrary} onMessage={onMessage} transport={transport} />
  </section>;
}
