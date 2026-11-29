"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ChordDiagram from "../../components/ChordDiagram";
import type { ChordLibraryItem } from "../../lib/chords";
import { chordStringMidiNotes } from "../../lib/chordChartEnhancements";
import { identifyChordNotes, spellChordName, type ChordSpellingPreference } from "../../lib/chordChartShape";
import { normalizeCustomChordFormulas, removeCustomChordFormula, upsertCustomChordFormula, type CustomChordFormula } from "../../lib/chordChartCustomFormulas";
import { composeChordFormula, formatLocalReviewQueue, normalizeLocalReviewQueue, updateLocalReviewQueue, type ReviewQueueItem } from "../../lib/chordChartNext";
import {
  INSTRUMENT_TUNINGS,
  buildSyntheticStrumPlan,
  analyzeVoicingCoverage,
  CHORD_FAMILY_QUALITIES,
  chordFamilyDifferential,
  chordLearningNote,
  compareChartVersions,
  explainOpenStringResonance,
  analyzeVoicingBass,
  estimateFrettingEffort,
  fingeringReviewHints,
  formatLocalVoicingReviewReport,
  generateSyntheticPluckSamples,
  generateInstrumentVoicings,
  mapIdentityVoicings,
  mapShapeContacts,
  neckChordTones,
  type GeneratedVoicing,
  type AudioPreviewSettings,
  type SupportedInstrument,
  type VoicingRegister,
  type VoicingStringMode,
} from "../../lib/chordChartDeepTools";
import { optimizeVoicingSequence } from "../../lib/chordChartVoiceLeading";

type InstrumentProfile = "guitar" | SupportedInstrument;
type VersionLike = {
  savedAt?: string;
  selectedIds: string[];
  practiceBpm: number;
  rhythmPattern: string;
  flashcards: string;
  annotations?: { notes?: string };
  tags?: string[];
};
type SavedChartLike = { name: string; selectedIds: string[]; settings: { practiceBpm: number; rhythmPattern: string; flashcards: string }; annotations?: { notes?: string }; tags?: string[]; history?: VersionLike[] };

const stringLabel = (count: number, index: number) => count === 4 ? ["G", "C", "E", "A"][index] : count === 7 ? ["low B", "E", "A", "D", "G", "B", "high E"][index] : ["low", "A", "D", "G", "B", "high"][index];
const midiFrequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const parseGeneratorNotes = (value: string) => value.split(/[\s,]+/).map((note) => note.trim().replace("♯", "#").replace("♭", "b")).filter(Boolean).slice(0, 7);
const clampGeneratorCapo = (value: string) => Math.max(0, Math.min(24, Math.round(Number(value) || 0)));

function GeneratedVoicingView({ voicing, instrument, tuningLabel }: { voicing: GeneratedVoicing; instrument: SupportedInstrument; tuningLabel?: string }) {
  return <article className="chart-generated-voicing">
    <strong>Frets {voicing.frets.map((fret) => fret < 0 ? "×" : fret).join(" · ")}</strong>
    <div className="chart-generated-strings" role="img" aria-label={`${tuningLabel ?? INSTRUMENT_TUNINGS[instrument].label} voicing. ${voicing.frets.map((fret, index) => `${stringLabel(voicing.frets.length, index)} ${fret < 0 ? "muted" : `fret ${fret}, ${voicing.notes[index]}, ${voicing.intervals[index]}`}`).join("; ")}.`}>
      {voicing.frets.map((fret, index) => <span key={index} className={voicing.intervals[index] === "R" ? "is-root" : ""}><small>{stringLabel(voicing.frets.length, index)}</small><b>{fret < 0 ? "×" : fret}</b><em>{voicing.notes[index]} · {voicing.intervals[index]}</em></span>)}
    </div>
    <small>Bass {voicing.bass} · top note {voicing.topNote} · {estimateFrettingEffort(voicing.frets).label} shape (effort estimate {voicing.effort}/100) · complete {voicing.coverage.join("–")} formula · generated locally</small>
  </article>;
}

function ChordTransitionAnimator({ from, to }: { from: ChordLibraryItem; to: ChordLibraryItem }) {
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<number | null>(null);
  useEffect(() => () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); }, []);
  const stop = () => { if (timerRef.current !== null) window.clearInterval(timerRef.current); timerRef.current = null; };
  const play = () => {
    stop(); setProgress(0);
    let next = 0;
    timerRef.current = window.setInterval(() => {
      next = Math.min(100, next + 5);
      setProgress(next);
      if (next >= 100) stop();
    }, 90);
  };
  const count = Math.min(from.chord.frets.length, to.chord.frets.length);
  const positionLabel = (fret: number, finger?: number | null) => fret < 0 ? "muted" : fret === 0 ? "open" : "fret " + fret + (finger ? ", finger " + finger : "");
  return <div className="chart-transition-animation">
    <div className="chart-action-row"><button className="btn" type="button" onClick={play}>Play slow transition</button><button className="btn ghost" type="button" onClick={() => { stop(); setProgress(0); }}>Reset</button><label>Transition step<input aria-label="Chord transition progress" type="range" min={0} max={100} value={progress} onChange={(event) => { stop(); setProgress(Number(event.target.value)); }} /></label><span>{progress}%</span></div>
    <div className="chart-transition-board" role="img" aria-label={from.chord.name + " to " + to.chord.name + " finger-position transition. The marker moves between fret positions."}>
      {Array.from({ length: count }, (_, string) => {
        const fromFret = from.chord.frets[string];
        const toFret = to.chord.frets[string];
        const fromX = fromFret < 0 ? 0 : Math.max(0, Math.min(24, fromFret)) / 24 * 100;
        const toX = toFret < 0 ? 0 : Math.max(0, Math.min(24, toFret)) / 24 * 100;
        const x = fromX + (toX - fromX) * progress / 100;
        const label = progress < 50 ? positionLabel(fromFret, from.chord.fingers?.[string]) : positionLabel(toFret, to.chord.fingers?.[string]);
        return <div className="chart-transition-string" key={string}><strong>{stringLabel(count, string)}</strong><div className="chart-transition-track"><i /><span className="chart-transition-marker" style={{ left: x + "%" }}>{label === "muted" ? "×" : label === "open" ? "0" : progress < 50 ? from.chord.fingers?.[string] ?? "•" : to.chord.fingers?.[string] ?? "•"}</span></div><small>{positionLabel(fromFret, from.chord.fingers?.[string])}{fromFret === toFret ? " · hold" : " → " + positionLabel(toFret, to.chord.fingers?.[string])}</small></div>;
      })}
    </div>
    <p className="muted">Fret positions are interpolated as a visual aid, not a biomechanical fingering simulation. Use the per-string labels to check holds, shifts, opens, and mutes.</p>
  </div>;
}

export default function ChordChartDeepTools({ selectedEntries, library, instrument, tuningNotes, capo, bpm, progressionEntries, savedCharts, comparedSavedCharts, audioSettings, onAudioSettingsChange, spellingKey, spellingPreference }: {
  selectedEntries: ChordLibraryItem[];
  library: ChordLibraryItem[];
  instrument: InstrumentProfile;
  tuningNotes: string[];
  capo: number;
  bpm: number;
  progressionEntries: ChordLibraryItem[];
  savedCharts: SavedChartLike[];
  comparedSavedCharts: SavedChartLike[];
  audioSettings: AudioPreviewSettings;
  onAudioSettingsChange: (settings: AudioPreviewSettings) => void;
  spellingKey: string;
  spellingPreference: ChordSpellingPreference;
}) {
  const [activeId, setActiveId] = useState("");
  const [intervalsVisible, setIntervalsVisible] = useState(false);
  const [neckVisible, setNeckVisible] = useState(false);
  const [generated, setGenerated] = useState<GeneratedVoicing[] | null>(null);
  const [instrumentPlan, setInstrumentPlan] = useState<Array<{ chord: string; instrument: SupportedInstrument; voicing: GeneratedVoicing | null }> | null>(null);
  const [optimizedPath, setOptimizedPath] = useState<Array<{ entry: ChordLibraryItem; voicing: GeneratedVoicing; transitionCost: number }> | null>(null);
  const [generatorTuningText, setGeneratorTuningText] = useState(() => tuningNotes.join(" "));
  const [generatorGlobalCapo, setGeneratorGlobalCapo] = useState(capo);
  const [generatorCapoText, setGeneratorCapoText] = useState("");
  const [partialCapoText, setPartialCapoText] = useState("");
  const [generatorBass, setGeneratorBass] = useState("");
  const [generatorTopNote, setGeneratorTopNote] = useState("");
  const [avoidLikelyBarre, setAvoidLikelyBarre] = useState(false);
  const [generatorRegister, setGeneratorRegister] = useState<VoicingRegister>("any");
  const [generatorMaxPosition, setGeneratorMaxPosition] = useState(15);
  const [generatorMaxSpan, setGeneratorMaxSpan] = useState(4);
  const [generatorStringModes, setGeneratorStringModes] = useState<VoicingStringMode[]>([]);
  const [familyVisible, setFamilyVisible] = useState(false);
  const [familyBaseline, setFamilyBaseline] = useState("major");
  const [compareShapeId, setCompareShapeId] = useState("");
  const [versionPair, setVersionPair] = useState("0:1");
  const [audioStatus, setAudioStatus] = useState("Synthetic progression audition is idle.");
  const [navigationStatus, setNavigationStatus] = useState("");
  const [inspectedContact, setInspectedContact] = useState<{ string: number; fret: number } | null>(null);
  const [noteQuery, setNoteQuery] = useState("");
  const [noteBass, setNoteBass] = useState("");
  const [noteLookup, setNoteLookup] = useState<ReturnType<typeof identifyChordNotes> | null>(null);
  const [reviewFlags, setReviewFlags] = useState<string[]>([]);
  const [reviewCopyStatus, setReviewCopyStatus] = useState("");
  const [reviewQueue, setReviewQueue] = useState<ReviewQueueItem[]>([]);
  const [reviewNote, setReviewNote] = useState("");
  const [formulaRoot, setFormulaRoot] = useState("C");
  const [formulaTokens, setFormulaTokens] = useState("1 b3 5 b7 9");
  const [formulaNameDraft, setFormulaNameDraft] = useState("");
  const [savedFormulas, setSavedFormulas] = useState<CustomChordFormula[]>([]);
  const [formulaShelfHydrated, setFormulaShelfHydrated] = useState(false);
  const reviewQueueHydrated = useRef(false);
  const audioNodes = useRef<AudioScheduledSourceNode[]>([]);
  const audioTimer = useRef<number | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const active = selectedEntries.find((entry) => entry.id === activeId) ?? selectedEntries[0] ?? null;
  useEffect(() => { setGeneratorTuningText(tuningNotes.join(" ")); }, [instrument, tuningNotes.join(" ")]);
  const coverage = useMemo(() => active ? analyzeVoicingCoverage(active.chord.frets, tuningNotes, active.root, active.quality, capo) : null, [active, tuningNotes, capo]);
  const identityMap = useMemo(() => active ? mapIdentityVoicings(library, active) : [], [library, active]);
  const neck = useMemo(() => neckVisible && active ? neckChordTones(active.root, active.quality, tuningNotes, 12, capo) : [], [neckVisible, active, tuningNotes, capo]);
  const transitionCandidates = useMemo(() => {
    const ids = new Set<string>(selectedEntries.filter((entry) => entry.id !== active?.id).map((entry) => entry.id));
    identityMap.forEach((entry) => ids.add(entry.id));
    return Array.from(ids).flatMap((id) => { const entry = library.find((candidate) => candidate.id === id); return entry ? [entry] : []; }).slice(0, 40);
  }, [active, selectedEntries, identityMap, library]);
  const comparisonEntry = [...selectedEntries, ...transitionCandidates].find((entry) => entry.id === compareShapeId && entry.id !== active?.id) ?? null;
  const activeContacts = useMemo(() => neckVisible && active ? mapShapeContacts(active.chord.frets, tuningNotes, active.root, capo, 12) : [], [neckVisible, active, tuningNotes, capo]);
  const comparisonContacts = useMemo(() => neckVisible && comparisonEntry ? mapShapeContacts(comparisonEntry.chord.frets, tuningNotes, comparisonEntry.root, capo, 12) : [], [neckVisible, comparisonEntry, tuningNotes, capo]);
  const family = useMemo(() => active && familyVisible ? chordFamilyDifferential(active.root, CHORD_FAMILY_QUALITIES, familyBaseline) : [], [active, familyVisible, familyBaseline]);
  const resonance = useMemo(() => active ? explainOpenStringResonance(active.chord.frets, tuningNotes, active.root, active.quality, capo) : [], [active, tuningNotes, capo]);
  const generatorTuning = useMemo(() => parseGeneratorNotes(generatorTuningText), [generatorTuningText]);
  const generatorCapoByString = useMemo(() => generatorTuning.map((_, index) => clampGeneratorCapo(generatorCapoText.split(/[\s,]+/)[index] ?? "0")), [generatorTuning, generatorCapoText]);
  const partialCapoByString = useMemo(() => tuningNotes.map((_, index) => clampGeneratorCapo(partialCapoText.split(/[\s,]+/)[index] ?? "0")), [tuningNotes, partialCapoText]);
  const generatorModes = useMemo(() => generatorTuning.map((_, index) => generatorStringModes[index] ?? "any"), [generatorTuning, generatorStringModes]);
  const activePartialBass = useMemo(() => active ? analyzeVoicingBass(active.chord.frets, tuningNotes, active.root, active.quality, capo, partialCapoByString) : null, [active, tuningNotes, capo, partialCapoByString]);
  const fingeringHints = useMemo(() => active ? fingeringReviewHints(active) : [], [active]);
  const inspectedTone = useMemo(() => {
    if (!active || !inspectedContact) return null;
    const midi = chordStringMidiNotes(active.chord.frets, tuningNotes, capo)[inspectedContact.string];
    const formula = coverage?.contacts.find((item) => item.string === inspectedContact.string && item.fret === inspectedContact.fret);
    return midi === null || midi === undefined ? null : { midi, note: `${["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`, interval: formula?.label ?? "tone" };
  }, [active, inspectedContact, tuningNotes, capo, coverage]);

  const versions = useMemo(() => {
    if (comparedSavedCharts.length === 2) return comparedSavedCharts.map((chart) => ({ label: chart.name, snapshot: { selectedIds: chart.selectedIds, practiceBpm: chart.settings.practiceBpm, rhythmPattern: chart.settings.rhythmPattern, flashcards: chart.settings.flashcards, annotations: chart.annotations, tags: chart.tags } }));
    const chart = comparedSavedCharts[0] ?? savedCharts.find((item) => (item.history?.length ?? 0) > 0);
    if (!chart) return [];
    return [...(chart.history ?? []).map((history, index) => ({ label: `${chart.name} · saved ${index + 1}${history.savedAt ? ` · ${new Date(history.savedAt).toLocaleString()}` : ""}`, snapshot: history })), { label: `${chart.name} · current`, snapshot: { selectedIds: chart.selectedIds, practiceBpm: chart.settings.practiceBpm, rhythmPattern: chart.settings.rhythmPattern, flashcards: chart.settings.flashcards, annotations: chart.annotations, tags: chart.tags } }].slice(-8);
  }, [comparedSavedCharts, savedCharts]);
  const [beforeIndex, afterIndex] = versionPair.split(":").map(Number);
  const formula = useMemo(() => composeChordFormula(formulaRoot, formulaTokens), [formulaRoot, formulaTokens]);
  useEffect(() => { try { const raw = window.localStorage.getItem("chord-hero:chart-voicing-review-v1"); if (raw) setReviewQueue(normalizeLocalReviewQueue(JSON.parse(raw))); } catch { /* local queue remains empty if storage is unavailable */ } finally { reviewQueueHydrated.current = true; } }, []);
  useEffect(() => { try { setSavedFormulas(normalizeCustomChordFormulas(JSON.parse(window.localStorage.getItem("chord-hero:custom-chord-formulas-v1") ?? "[]"))); } catch { setSavedFormulas([]); } finally { setFormulaShelfHydrated(true); } }, []);
  useEffect(() => { if (!formulaShelfHydrated) return; try { window.localStorage.setItem("chord-hero:custom-chord-formulas-v1", JSON.stringify(savedFormulas)); } catch { /* Keep this small personal shelf in memory if storage is full. */ } }, [savedFormulas, formulaShelfHydrated]);
  useEffect(() => { if (!reviewQueueHydrated.current) return; try { window.localStorage.setItem("chord-hero:chart-voicing-review-v1", JSON.stringify(reviewQueue.slice(-40))); } catch { /* queue is still available in this session */ } }, [reviewQueue]);
  const versionDiff = versions.length > 1 ? compareChartVersions(versions[beforeIndex]?.snapshot ?? versions[0].snapshot, versions[afterIndex]?.snapshot ?? versions[versions.length - 1].snapshot) : null;
  const nameFor = (id: string) => library.find((entry) => entry.id === id)?.chord.name ?? id;

  const stopAudio = () => {
    if (audioTimer.current !== null) window.clearTimeout(audioTimer.current);
    audioTimer.current = null;
    audioNodes.current.forEach((node) => { try { node.stop(); } catch { /* stopped */ } });
    audioNodes.current = [];
    if (audioContext.current) void audioContext.current.close();
    audioContext.current = null;
    setAudioStatus("Synthetic progression audition stopped; audio nodes released.");
  };
  const playInspectedTone = () => {
    if (!inspectedTone) return;
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) { setAudioStatus("Web Audio is unavailable in this browser."); return; }
    stopAudio();
    const context = new AudioContextCtor(); audioContext.current = context;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.045, context.currentTime + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.8);
    let source: AudioScheduledSourceNode;
    if (audioSettings.tone === "pluck") { const samples = generateSyntheticPluckSamples(context.sampleRate, inspectedTone.midi); const buffer = context.createBuffer(1, samples.length, context.sampleRate); buffer.copyToChannel(samples, 0); const pluck = context.createBufferSource(); pluck.buffer = buffer; source = pluck; }
    else { const oscillator = context.createOscillator(); oscillator.type = audioSettings.tone; oscillator.frequency.value = midiFrequency(inspectedTone.midi); source = oscillator; }
    source.connect(gain).connect(context.destination); source.start(); source.stop(context.currentTime + 0.84); audioNodes.current = [source];
    audioTimer.current = window.setTimeout(() => { audioNodes.current = []; audioTimer.current = null; audioContext.current = null; void context.close(); }, 900);
    setAudioStatus(`Playing isolated ${inspectedTone.note} (${inspectedTone.interval}) from string ${inspectedContact?.string! + 1}, fret ${inspectedContact?.fret}.`);
  };
  const runNoteLookup = () => {
    const notes = noteQuery.split(/[\s,]+/).map((note) => note.trim()).filter(Boolean);
    setNoteLookup(identifyChordNotes(notes, library, noteBass));
  };
  const copyReviewReport = async () => {
    if (!active) return;
    if (!navigator.clipboard?.writeText) { setReviewCopyStatus("Clipboard access is unavailable here. No report was sent."); return; }
    try {
      await navigator.clipboard.writeText(formatLocalVoicingReviewReport(active, tuningNotes, capo));
      setReviewCopyStatus("Local review report copied to clipboard. Nothing was sent.");
    } catch {
      setReviewCopyStatus("Clipboard copy failed or was denied. No report was sent.");
    }
  };
  const copyReviewQueue = async () => {
    if (!navigator.clipboard?.writeText) { setReviewCopyStatus("Clipboard access is unavailable here. The queue remains stored locally."); return; }
    try {
      await navigator.clipboard.writeText(formatLocalReviewQueue(reviewQueue));
      setReviewCopyStatus("Local review queue copied; it was not sent.");
    } catch {
      setReviewCopyStatus("Clipboard copy failed or was denied. The queue remains stored locally.");
    }
  };
  useEffect(() => () => {
    if (audioTimer.current !== null) window.clearTimeout(audioTimer.current);
    audioNodes.current.forEach((node) => { try { node.stop(); } catch { /* stopped */ } });
    if (audioContext.current) void audioContext.current.close();
  }, []);

  const playProgression = () => {
    stopAudio();
    if (instrument !== "guitar") { setAudioStatus(`${INSTRUMENT_TUNINGS[instrument].label} is selected. Progression audio is disabled because the progression still contains six-string guitar voicings; generate individual verified shapes above instead.`); return; }
    const entries = (progressionEntries.length ? progressionEntries : selectedEntries).slice(0, 16);
    if (!entries.length) { setAudioStatus("Select chords or load a progression first."); return; }
    const AudioContextCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) { setAudioStatus("Web Audio is unavailable in this browser."); return; }
    const context = new AudioContextCtor(); audioContext.current = context;
    const beatSeconds = 60 / Math.max(30, Math.min(240, bpm));
    const chordSeconds = beatSeconds * 2;
    const nodes: AudioScheduledSourceNode[] = [];
    const pluckBuffersByMidi = new Map<number, AudioBuffer>();
    entries.forEach((entry, chordIndex) => {
      const coverageNotes = chordStringMidiNotes(entry.chord.frets, tuningNotes, capo).flatMap((midi) => midi === null ? [] : [midi]);
      const plan = buildSyntheticStrumPlan(coverageNotes.slice(0, 7), audioSettings, chordIndex, 0.018);
      plan.forEach((event) => {
        const start = context.currentTime + 0.04 + chordIndex * chordSeconds + event.offset;
        const gain = context.createGain(); const filter = context.createBiquadFilter();
        let source: AudioScheduledSourceNode;
        if (event.syntheticPluck) { let buffer = pluckBuffersByMidi.get(event.midi); if (!buffer) { const samples = generateSyntheticPluckSamples(context.sampleRate, event.midi, event.duration); buffer = context.createBuffer(1, samples.length, context.sampleRate); buffer.copyToChannel(samples, 0); pluckBuffersByMidi.set(event.midi, buffer); } const pluck = context.createBufferSource(); pluck.buffer = buffer; source = pluck; }
        else { const oscillator = context.createOscillator(); oscillator.type = event.oscillator; oscillator.frequency.value = midiFrequency(event.midi); source = oscillator; }
        filter.type = "lowpass"; filter.frequency.value = event.filterHz;
        const duration = Math.min(event.duration, chordSeconds * 0.9); gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(event.peakGain, start + (event.syntheticPluck ? 0.003 : 0.018)); gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        source.connect(filter).connect(gain).connect(context.destination); source.start(start); source.stop(start + duration + 0.04); nodes.push(source);
      });
    });
    audioNodes.current = nodes;
    const totalMs = Math.ceil(entries.length * chordSeconds * 1000 + 200);
    audioTimer.current = window.setTimeout(() => { audioNodes.current = []; audioTimer.current = null; audioContext.current = null; setAudioStatus(`Finished ${entries.length}-chord synthetic audition at ${bpm} BPM.`); void context.close(); }, totalMs);
    setAudioStatus(`Playing ${entries.length} chart voicings at ${bpm} BPM (two beats each, synthetic tone).`);
  };

  const generate = () => {
    if (!active || generatorTuning.length < 4 || generatorTuning.length > 7 || generatorTuning.some((note) => NOTE_PITCH[note] === undefined)) { setGenerated([]); return; }
    const generatorInstrument: SupportedInstrument = instrument;
    setGenerated(generateInstrumentVoicings(active.root, active.quality, generatorInstrument, 5, {
      tuningNotes: generatorTuning,
      globalCapo: generatorGlobalCapo,
      capoByString: generatorCapoByString,
      bassPitchClass: generatorBass ? NOTE_PITCH[generatorBass] : null,
      targetTopPitchClass: generatorTopNote ? NOTE_PITCH[generatorTopNote] : null,
      avoidLikelyBarre,
      register: generatorRegister,
      maxFretPosition: generatorMaxPosition,
      maxFretSpan: generatorMaxSpan,
      stringModes: generatorModes,
    }));
  };
  const generateInstrumentPlan = () => {
    const source = (progressionEntries.length ? progressionEntries : selectedEntries).slice(0, 8);
    const instruments: SupportedInstrument[] = ["guitar", "ukulele", "baritone-guitar", "seven-string"];
    setInstrumentPlan(source.flatMap((entry) => instruments.map((targetInstrument) => {
      const tuning = targetInstrument === "guitar" ? tuningNotes : INSTRUMENT_TUNINGS[targetInstrument].notes;
      const voicing = generateInstrumentVoicings(entry.root, entry.quality, targetInstrument, 1, {
        tuningNotes: tuning,
        globalCapo: targetInstrument === "guitar" ? capo : 0,
        maxFretPosition: 12,
        maxFretSpan: 4,
        maxSearchLeaves: 8_000,
      })[0] ?? null;
      return { chord: entry.chord.name, instrument: targetInstrument, voicing };
    })));
  };
  const generateOptimizedPath = () => {
    const source = (progressionEntries.length ? progressionEntries : selectedEntries).slice(0, 8);
    const candidates = source.map((entry) => generateInstrumentVoicings(entry.root, entry.quality, instrument, 4, {
      tuningNotes, globalCapo: capo, maxFretPosition: 12, maxFretSpan: 4, maxSearchLeaves: 1_800,
    }));
    const result = optimizeVoicingSequence(candidates.map((set) => set.map((voicing) => ({ frets: voicing.frets, effort: voicing.effort }))));
    setOptimizedPath(result ? result.candidateIndexes.flatMap((candidateIndex, chordIndex) => {
      const voicing = candidates[chordIndex]?.[candidateIndex];
      const entry = source[chordIndex];
      return voicing && entry ? [{ entry, voicing, transitionCost: result.transitionCosts[chordIndex] ?? 0 }] : [];
    }) : []);
  };
  const openVoicingCard = (id: string, name: string) => {
    const target = document.getElementById(`chart-card-${id}`);
    if (!target) { setNavigationStatus(`${name} is not currently rendered. Clear filters or expand that chord identity in Browse, then try again.`); return; }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.focus({ preventScroll: true });
    setNavigationStatus(`Moved to the rendered ${name} chord card.`);
  };

  if (!active) return <section className="chart-control-group chart-deep-tools" aria-label="Chord map and analysis tools"><span className="label">Deeper chord tools</span><h2>Select a chord to inspect its neck map and voicing formula</h2></section>;
  return <section className="chart-control-group chart-deep-tools" aria-label="Deeper chord chart tools">
    <span className="label">Deeper chord tools · opt in</span>
    <div className="chart-control-heading"><div><h2>Map, hear, and compare the actual voicing</h2><p className="muted">All searches are local, capped, and run only after you open a view or request shapes.</p></div><label>Chord<select value={active.id} onChange={(event) => { setActiveId(event.target.value); setGenerated(null); }}>{selectedEntries.map((entry) => <option key={entry.id} value={entry.id}>{entry.chord.name} · {entry.position}</option>)}</select></label></div>

    <div className="chart-deep-grid">
      <article className="chart-transition-coach"><h3>Animated finger path</h3><p className="muted">Scrub or play the move between the active voicing and a selected next shape. The marker shows approximate fret travel and finger labels.</p><label>Destination shape<select aria-label="Destination chord shape for transition animation" value={comparisonEntry?.id ?? ""} onChange={(event) => setCompareShapeId(event.target.value)}><option value="">Choose a destination…</option>{transitionCandidates.map((entry) => <option key={entry.id} value={entry.id}>{spellChordName(entry.chord.name, spellingKey, spellingPreference)} · {entry.position}</option>)}</select></label>{comparisonEntry ? <ChordTransitionAnimator from={active} to={comparisonEntry} /> : <p className="muted">Select a destination shape, such as the next chord in the chart.</p>}</article>
      <article><h3>Melody and comfort constraints</h3><p className="muted">Narrow voicing search to the top melody pitch and avoid shapes that likely require a barre. Barre detection is a visible heuristic, not a fingering verdict.</p><label>Desired top note<select aria-label="Voicing generator top melody note" value={generatorTopNote} onChange={(event) => { setGeneratorTopNote(event.target.value); setGenerated(null); }}><option value="">Any melody note</option>{NOTE_NAMES.map((note) => <option key={note}>{note}</option>)}</select></label><label className="chart-checkbox"><input type="checkbox" checked={avoidLikelyBarre} onChange={(event) => { setAvoidLikelyBarre(event.target.checked); setGenerated(null); }} />Exclude likely barre shapes</label><button className="btn" type="button" onClick={generate}>Apply constraints and generate</button></article>
      <article><h3>Cross-instrument arrangement preview</h3><p className="muted">Generate one bounded local voicing per chord for guitar, ukulele, baritone guitar, and seven-string. This previews alternatives; it does not overwrite the chart or claim an instrument part was recorded.</p><button className="btn" type="button" onClick={generateInstrumentPlan} disabled={!progressionEntries.length && !selectedEntries.length}>Build instrument comparison</button>{instrumentPlan ? <div className="chart-cross-instrument-plan" aria-live="polite">{instrumentPlan.map((item, index) => <div key={`${item.chord}-${item.instrument}-${index}`}><strong>{item.chord} · {INSTRUMENT_TUNINGS[item.instrument].label}</strong>{item.voicing ? <GeneratedVoicingView voicing={item.voicing} instrument={item.instrument} /> : <p className="muted">No complete voicing found inside the conservative fret/span limits.</p>}</div>)}</div> : null}</article>
      <article><h3>Progression-wide voicing path</h3><p className="muted">Searches up to 8 chord positions and 4 shapes per position after an explicit request, then ranks a complete path by estimated fret movement, held notes, and shape effort. This is a practice suggestion, not guaranteed fingering.</p><button className="btn" type="button" onClick={generateOptimizedPath} disabled={!progressionEntries.length && !selectedEntries.length}>Find an easier shape sequence</button>{optimizedPath ? optimizedPath.length ? <ol className="chart-optimized-path" aria-live="polite">{optimizedPath.map((item, index) => <li key={`${item.entry.id}-${index}`}><strong>{index + 1}. {spellChordName(item.entry.chord.name, spellingKey, spellingPreference)} · transition estimate {Math.round(item.transitionCost)}</strong><GeneratedVoicingView voicing={item.voicing} instrument={instrument} /></li>)}</ol> : <p className="chart-health-warn" role="status">No complete voicing path was found inside the bounded search; try a wider fret/span range for an individual chord.</p> : null}</article>
      <article><h3>Chord formula composer</h3><p className="muted">Explore a custom pitch formula without implying that a playable guitar shape exists. Reusable formulas stay in a separate device-local shelf and are not inserted into chart exports.</p><div className="chart-settings-grid"><label>Root note<input aria-label="Formula root note" maxLength={3} value={formulaRoot} onChange={(event) => setFormulaRoot(event.target.value)} /></label><label>Interval tokens<input aria-label="Formula interval tokens" maxLength={48} value={formulaTokens} onChange={(event) => setFormulaTokens(event.target.value)} /></label><label>Formula name<input aria-label="Formula name" maxLength={60} value={formulaNameDraft} onChange={(event) => setFormulaNameDraft(event.target.value)} placeholder="e.g. altered dominant" /></label></div><p className="chart-evidence" role="status" aria-live="polite">{formula.valid ? `${formula.tokens.join(" · ")} → ${formula.notes.join(" · ")}` : formula.errors.join(" ")}</p><button className="btn" type="button" disabled={!formula.valid} onClick={() => { const name = formulaNameDraft.trim() || `${formulaRoot} ${formulaTokens}`; setSavedFormulas((current) => upsertCustomChordFormula(current, { id: `formula-${Date.now()}`, name, root: formulaRoot, tokens: formulaTokens })); setFormulaNameDraft(""); }}>Save reusable formula</button>{savedFormulas.length ? <ul className="chart-health-list" aria-label="Saved custom chord formulas">{savedFormulas.map((item) => <li key={item.id}><strong>{item.name}</strong><span>{item.root} · {item.tokens}</span><div className="chart-action-row"><button className="btn ghost" type="button" onClick={() => { setFormulaRoot(item.root); setFormulaTokens(item.tokens); setFormulaNameDraft(item.name); }}>Load</button><button className="btn ghost" type="button" onClick={() => setSavedFormulas((current) => removeCustomChordFormula(current, item.id))}>Remove</button></div></li>)}</ul> : null}</article>
      <article><h3>Synthetic pluck timbre</h3><label>Playback timbre<select aria-label="Synthetic playback timbre" value={audioSettings.tone} onChange={(event) => onAudioSettingsChange({ ...audioSettings, tone: event.target.value as AudioPreviewSettings["tone"] })}><option value="triangle">Triangle synthetic</option><option value="sine">Sine synthetic</option><option value="sawtooth">Bright saw synthetic</option><option value="pluck">Procedural synthetic pluck</option></select></label><p className="muted">Procedural pluck uses a short filtered triangle oscillator and bounded envelope; it is not sampled guitar audio. Playback remains explicit and capped.</p></article>
      <article><h3>Local questionable-entry queue</h3><p className="muted">Stored on this device with entry and library-version context. Nothing is sent automatically.</p><label>Correction or review note<textarea aria-label="Local chord review correction note" maxLength={500} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder="What should be checked or corrected?" /></label><button className="btn" type="button" disabled={!reviewNote.trim()} onClick={() => { setReviewQueue((current) => updateLocalReviewQueue(current, { entryId: active.id, source: "Bundled chord library", libraryVersion: "current", note: reviewNote.trim(), updatedAt: new Date().toISOString() })); setReviewNote(""); }}>Save local review note</button><button className="btn ghost" type="button" disabled={!reviewQueue.length} onClick={() => void copyReviewQueue()}>Copy/export queue</button><p role="status" aria-live="polite">{reviewCopyStatus}</p>{reviewQueue.length ? <ul>{reviewQueue.slice(-8).map((item) => <li key={item.entryId}><strong>{item.entryId}</strong> · {item.source} · library {item.libraryVersion}<p>{item.note}</p></li>)}</ul> : <p>No flagged entries are queued.</p>}</article>
      <article><h3>Interval diagram and coverage</h3><button className="btn" type="button" onClick={() => { setIntervalsVisible((value) => !value); setInspectedContact(null); }}>{intervalsVisible ? "Hide interval diagram" : "Show interval diagram"}</button>{intervalsVisible && coverage ? <><ChordDiagram chord={active.chord} contactLabels={coverage.contacts} onContactSelect={setInspectedContact} /><p className="chart-evidence">{coverage.summary}</p><p className="muted">Root, third, fifth, and seventh receive distinct emphasis; omitted formula tones are named rather than silently treated as complete. Activate a played contact by mouse, Enter, or Space to inspect its note.</p>{inspectedTone && inspectedContact ? <div className="chart-tone-inspector" aria-live="polite"><strong>{inspectedTone.note} · {inspectedTone.interval}</strong><span>String {inspectedContact.string + 1}, fret {inspectedContact.fret} · MIDI {inspectedTone.midi}</span><button className="btn ghost" type="button" onClick={playInspectedTone}>Play isolated tone</button></div> : <p className="muted">Choose a played string contact to inspect its note and octave.</p>}</> : null}</article>

      <article><h3>Reverse lookup by notes</h3><label>Notes, comma-separated<input value={noteQuery} maxLength={48} placeholder="e.g. C E G" onChange={(event) => setNoteQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") runNoteLookup(); }} /></label><label>Bass note (optional)<input value={noteBass} maxLength={4} placeholder="e.g. E" onChange={(event) => setNoteBass(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") runNoteLookup(); }} /></label><button className="btn" type="button" onClick={runNoteLookup}>Find local chord names</button><p className="muted">Uses pitch classes and distinct identities from the bundled chart library. Enharmonic spellings and alternate voicings are grouped; bass context ranks root/third/fifth interpretations. No network search.</p>{noteLookup ? <div className="chart-evidence" role="status" aria-live="polite"><strong>{noteLookup.message}</strong>{noteLookup.matches.length ? <ul>{noteLookup.matches.slice(0, 6).map((match) => <li key={`${match.root}-${match.quality}`}><strong>{match.root} {match.quality}</strong> · {match.shapeCount} local shape{match.shapeCount === 1 ? "" : "s"} · bass {match.bassRole} · {match.names.slice(0, 3).join(", ")}</li>)}</ul> : null}</div> : null}</article>

      <article><h3>Same identity across the neck</h3><ol className="chart-position-map">{identityMap.map((item) => <li key={item.id} className={item.selected ? "is-current" : ""}><span><strong>{item.name}</strong><span>{item.form} · {item.position} · {item.region}</span></span><button className="btn ghost" type="button" onClick={() => openVoicingCard(item.id, `${item.name} ${item.position}`)}>Open card</button></li>)}</ol><p className="muted">Form names appear only when the local position metadata explicitly names a CAGED form.</p><p className="chart-evidence" role="status" aria-live="polite">{navigationStatus}</p></article>

      <article><h3>Bounded voicing generator</h3><p className="muted">Search runs only after you click Generate. Tuning and capo changes are draft/session-only; the selected library shape is never rewritten.</p><label>Search tuning, low to high<input aria-label="Voicing search tuning" value={generatorTuningText} onChange={(event) => { setGeneratorTuningText(event.target.value); setGenerated(null); }} placeholder="E A D G B E" /></label><div className="chart-settings-grid"><label>Global capo<input aria-label="Voicing generator global capo" type="number" min={0} max={24} value={generatorGlobalCapo} onChange={(event) => { setGeneratorGlobalCapo(clampGeneratorCapo(event.target.value)); setGenerated(null); }} /></label><label>Bass note<select aria-label="Voicing generator bass note" value={generatorBass} onChange={(event) => { setGeneratorBass(event.target.value); setGenerated(null); }}><option value="">Any bass</option>{NOTE_NAMES.map((note) => <option key={note} value={note}>{note}</option>)}</select></label><label>Register<select aria-label="Voicing generator register" value={generatorRegister} onChange={(event) => { setGeneratorRegister(event.target.value as VoicingRegister); setGenerated(null); }}><option value="any">Any</option><option value="low">Low</option><option value="middle">Middle</option><option value="high">High</option></select></label><label>Max fret position<input aria-label="Voicing generator max fret position" type="number" min={1} max={24} value={generatorMaxPosition} onChange={(event) => { setGeneratorMaxPosition(Math.max(1, Math.min(24, Number(event.target.value) || 1))); setGenerated(null); }} /></label><label>Max fret span<input aria-label="Voicing generator max fret span" type="number" min={0} max={12} value={generatorMaxSpan} onChange={(event) => { setGeneratorMaxSpan(Math.max(0, Math.min(12, Number(event.target.value) || 0))); setGenerated(null); }} /></label></div><label>Extra capo frets, one per string<input aria-label="Per-string extra capo frets" value={generatorCapoText} onChange={(event) => { setGeneratorCapoText(event.target.value); setGenerated(null); }} placeholder={`0 ${generatorTuning.map(() => "0").join(" ")}`} /><small>Offsets are added to the global capo only for this search. Leave blank for none.</small></label><div className="chart-generated-string-modes"><span className="label">Per-string behavior</span>{generatorTuning.map((note, index) => <label key={`${note}-${index}`}>{stringLabel(generatorTuning.length, index)}<select aria-label={`${stringLabel(generatorTuning.length, index)} search behavior`} value={generatorModes[index]} onChange={(event) => { const value = event.target.value as VoicingStringMode; setGeneratorStringModes((current) => generatorTuning.map((_, itemIndex) => itemIndex === index ? value : current[itemIndex] ?? "any")); setGenerated(null); }}><option value="any">Any</option><option value="open">Open only</option><option value="fretted">Fretted only</option><option value="mute">Mute only</option></select></label>)}</div><button className="btn primary" type="button" onClick={generate}>Generate up to 5 playable shapes</button>{generated ? generated.length ? <div className="chart-generated-list">{generated.map((voicing) => <GeneratedVoicingView key={voicing.frets.join(",")} voicing={voicing} instrument={instrument === "guitar" ? "baritone-guitar" : instrument} tuningLabel={`Search tuning · ${generatorTuning.join(" ")}`} />)}</div> : <p role="status">No complete voicing matched the current tuning, capo, bass, register, string behavior, fret position, and span limits. The bounded search returned no guidance-only shape.</p> : <p className="muted">Enter 4–7 valid note names, then generate to check actual sounding pitches.</p>}</article>

      <article><h3>Partial capo simulator</h3><p className="muted">Explicit session-only simulator. These extra frets do not change the global capo, selected library fingering, saved chart, or exports.</p><div className="chart-generated-string-modes">{tuningNotes.map((note, index) => { const extra = generatorCapoByString[index] ?? 0; const pitch = NOTE_PITCH[note]; const sounding = pitch === undefined ? "?" : NOTE_NAMES[(pitch + capo + extra) % 12]; return <label key={`${note}-${index}`}>{stringLabel(tuningNotes.length, index)} · {note}<input aria-label={`Partial capo extra fret for string ${index + 1}`} type="number" min={0} max={24} value={extra} onChange={(event) => { const next = tuningNotes.map((_, itemIndex) => itemIndex === index ? clampGeneratorCapo(event.target.value) : generatorCapoByString[itemIndex] ?? 0); setPartialCapoText(next.join(" ")); setGenerated(null); }} /><small>Sounds {sounding} (+{extra})</small></label>; })}</div><p role="status" aria-live="polite">Selected shape lowest sounding note with these offsets: {activePartialBass ? `${activePartialBass.note} · ${activePartialBass.degree}` : "not available"}. The generator has its own search offsets above; these simulator offsets remain session-only.</p></article>

      <article><h3>Chord-family differential drill</h3><button className="btn" type="button" onClick={() => setFamilyVisible((value) => !value)}>{familyVisible ? "Hide family" : "Build family from local formulas"}</button>{familyVisible ? <><label>Compare against<select value={familyBaseline} onChange={(event) => setFamilyBaseline(event.target.value)}>{CHORD_FAMILY_QUALITIES.map((quality) => <option key={quality} value={quality}>{quality}</option>)}</select></label><table className="chart-family-table"><thead><tr><th>Quality</th><th>Formula</th><th>Notes</th><th>Change from {familyBaseline}</th></tr></thead><tbody>{family.map((item) => <tr key={item.quality}><th>{item.quality}</th><td>{item.formula.join("–")}</td><td>{item.notes.map((note) => spellChordName(note, spellingKey, spellingPreference)).join(" ")}</td><td>{item.added.length || item.removed.length ? `${item.removed.length ? `remove ${item.removed.join(", ")}` : ""}${item.added.length ? ` add ${item.added.join(", ")}` : ""}` : "baseline"}</td></tr>)}</tbody></table></> : null}</article>

      <article className="chart-neck-panel"><h3>Neck-wide chord tones</h3><button className="btn" type="button" onClick={() => setNeckVisible((value) => !value)}>{neckVisible ? "Hide 12-fret map" : "Build 12-fret map"}</button>{neckVisible ? <><label>Compare a selected shape<select value={comparisonEntry?.id ?? ""} onChange={(event) => setCompareShapeId(event.target.value)}><option value="">No second shape</option>{selectedEntries.filter((entry) => entry.id !== active.id).map((entry) => <option key={entry.id} value={entry.id}>{spellChordName(entry.chord.name, spellingKey, spellingPreference)} · {entry.position}</option>)}</select></label><p className="muted" id="chart-neck-legend">A/B mark fretted contacts for the active/compared shape; R, 3, 5, and other intervals show all-neck chord-tone context. Contacts are physical fret positions, including capo.</p><div className="chart-neck-map" role="img" aria-describedby="chart-neck-legend" aria-label={`${spellChordName(active.chord.name, spellingKey, spellingPreference)}${comparisonEntry ? ` compared with ${spellChordName(comparisonEntry.chord.name, spellingKey, spellingPreference)}` : ""}: A and B show selected shape contacts; interval labels show chord-tone context from fret 0 through 12.`}><div className="chart-neck-frets" aria-hidden="true"><b>String</b>{Array.from({ length: 13 }, (_, fret) => <b key={fret}>{fret}</b>)}</div>{tuningNotes.map((open, string) => <div key={`${open}-${string}`}><b>{spellChordName(open, spellingKey, spellingPreference)}</b>{Array.from({ length: 13 }, (_, fret) => { const tone = neck.find((item) => item.string === string && item.fret === fret); const a = activeContacts.some((item) => item.string === string && item.fret === fret); const b = comparisonContacts.some((item) => item.string === string && item.fret === fret); const marker = a && b ? "A/B" : a ? "A" : b ? "B" : tone?.interval ?? "·"; return <span key={fret} className={`${tone?.root ? "is-root" : tone ? "is-tone" : ""}${a ? " is-shape-a" : ""}${b ? " is-shape-b" : ""}`} title={`${spellChordName(open, spellingKey, spellingPreference)}, fret ${fret}: ${marker}${tone ? ` · ${spellChordName(tone.note, spellingKey, spellingPreference)} ${tone.interval} all-neck chord tone` : ""}`} aria-hidden="true">{marker}</span>; })}</div>)}</div></> : null}</article>

      <article><h3>Card and progression sound</h3><div className="chart-settings-grid"><label>Strum direction<select value={audioSettings.direction} onChange={(event) => onAudioSettingsChange({ ...audioSettings, direction: event.target.value as AudioPreviewSettings["direction"] })}><option value="down">Down</option><option value="up">Up</option><option value="alternate">Alternate by chord</option></select></label><label>Articulation<select value={audioSettings.articulation} onChange={(event) => onAudioSettingsChange({ ...audioSettings, articulation: event.target.value as AudioPreviewSettings["articulation"] })}><option value="ring">Let ring</option><option value="short">Short</option><option value="muted">Muted</option></select></label><label>Synthetic tone<select value={audioSettings.tone} onChange={(event) => onAudioSettingsChange({ ...audioSettings, tone: event.target.value as AudioPreviewSettings["tone"] })}><option value="triangle">Triangle synthetic</option><option value="sine">Sine synthetic</option><option value="sawtooth">Bright saw synthetic</option></select></label></div><div className="chart-action-row"><button className="btn primary" type="button" onClick={playProgression} disabled={instrument !== "guitar"}>Play progression</button><button className="btn ghost" type="button" onClick={stopAudio}>Stop</button></div><p className="chart-evidence" role="status">{instrument === "guitar" ? audioStatus : `${INSTRUMENT_TUNINGS[instrument].label} selected: progression playback is disabled because its cards are six-string guitar voicings.`}</p><p className="muted">Controls also apply to card Strum and Arpeggio buttons. This is oscillator synthesis, not a sampled guitar. Playback is capped at 16 chords and releases nodes when stopped.</p></article>

      <article><h3>Chord-specific learning note</h3><p>{chordLearningNote(active)}</p>{active.inversion === "inverted" || active.chord.name.includes("/") ? <p className="muted">This label has bass-context ambiguity: the same pitch classes can have alternate chord names or inversion labels. Compare the actual lowest note and displayed formula before preferring one spelling.</p> : null}{resonance.length ? <div className="chart-tuning-warning"><strong>Open-string resonance conflict</strong>{resonance.map((item) => <p key={item.string}>{item.reason}</p>)}</div> : <p className="chart-evidence">Every open string used by this shape belongs to the chord formula.</p>}<div className="chart-tuning-warning"><strong>Voicing review</strong>{fingeringHints.length ? <><p className="muted">Heuristic prompts are conservative and not authoritative fingering judgments.</p>{fingeringHints.map((hint) => <p key={hint}>{hint}</p>)}</> : <p className="muted">No heuristic fingering prompts were found. You can still flag this card for a pitch, label, or other manual concern.</p>}<button className="btn ghost" type="button" onClick={() => { setReviewFlags((current) => current.includes(active.id) ? current : [...current, active.id].slice(-40)); setReviewCopyStatus(""); }}>{reviewFlags.includes(active.id) ? "Flagged for local review" : "Flag this voicing for local review"}</button>{reviewFlags.includes(active.id) ? <><small role="status">Flag stored in this page session only; no report is sent.</small><button className="btn ghost" type="button" onClick={() => void copyReviewReport()}>Copy review report</button>{reviewCopyStatus ? <small role="status" aria-live="polite">{reviewCopyStatus}</small> : null}</> : null}</div></article>

      <article><h3>Visual saved-version diff</h3>{versions.length > 1 ? <><div className="chart-settings-grid"><label>Before<select value={beforeIndex} onChange={(event) => setVersionPair(`${event.target.value}:${afterIndex}`)}>{versions.map((version, index) => <option key={`before-${index}`} value={index}>{version.label}</option>)}</select></label><label>After<select value={afterIndex} onChange={(event) => setVersionPair(`${beforeIndex}:${event.target.value}`)}>{versions.map((version, index) => <option key={`after-${index}`} value={index}>{version.label}</option>)}</select></label></div>{versionDiff ? <div className="chart-version-diff" aria-live="polite">{versionDiff.unchanged ? <p>No card, order, setting, tag, or note changes.</p> : <><div className="added"><strong>Added</strong>{versionDiff.added.map((id) => <span key={id}>+ {nameFor(id)}</span>)}</div><div className="removed"><strong>Removed</strong>{versionDiff.removed.map((id) => <span key={id}>− {nameFor(id)}</span>)}</div><div><strong>Moved</strong>{versionDiff.moved.map((item) => <span key={item.id}>{nameFor(item.id)} {item.from} → {item.to}</span>)}</div><div><strong>Settings</strong>{versionDiff.changedSettings.map((item) => <span key={item.key}>{item.key}: {item.before} → {item.after}</span>)}{versionDiff.notesChanged ? <span>Teacher/chart notes changed</span> : null}{versionDiff.tagAdded.map((tag) => <span key={`tag+${tag}`}>+ tag {tag}</span>)}{versionDiff.tagRemoved.map((tag) => <span key={`tag-${tag}`}>− tag {tag}</span>)}</div></>}</div> : null}</> : <p className="muted">Save at least two versions of a chart, or choose two saved charts with Compare, to see card-level changes.</p>}</article>
    </div>
  </section>;
}
