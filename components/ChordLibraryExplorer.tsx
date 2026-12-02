"use client";

import LocalizedCopy from "./LocalizedCopy";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import ChordDiagram, { type Chord, type ChordContact } from "./ChordDiagram";
import {
  CHORD_DIFFICULTY_TAGS,
  CHORD_FUNCTION_KEYS,
  CHORD_ITEM_LOOKUP,
  CHORD_LIBRARY,
  CHORD_LIBRARY_ROOTS,
  CHORD_QUALITY_OPTIONS,
  HARMONIC_FUNCTION_OPTIONS,
  PROGRESSION_PACKS,
  type ChordLibraryItem,
  type DifficultyTag,
  type HarmonicRole,
  type ProgressionPack,
  type ProgressionTimeline
} from "../lib/chords";
import {
  analyzeChordFunction,
  analyzeProgression,
  getCircleOfFifths,
  getConfusableRoles,
  getFunctionOptions,
  getNextRoles,
  scoreTransition,
  type HarmonicEvent,
  type HarmonicFunction,
  type HarmonyMode
} from "../lib/harmony";
import { loadRecordedAudio } from "../lib/recordedAudio";
import { audioSampleCompensationGains } from "../lib/audioSampleBalance";
import { loadGuitarSampleManifest, selectGuitarSamplePaths, type GuitarSampleManifest, type GuitarSampleVoice } from "../lib/guitarSampleManifest";
import { librarySearchFeedback, matchesLibrarySearch, resolveSelectedLibraryEntry, searchLibraryEntries } from "../lib/librarySearchSafety";
import { DEFAULT_LEARNING_STATE, normalizeLearningState, type HandPreference, type LearningState, type PracticeGoal } from "../lib/chordLearning";
import { createStudentProfileSyncClient } from "../lib/profileSyncClient";
import {
  DEFAULT_INSTRUMENT_PROFILE,
  DEFAULT_LEARNING_PREFERENCES,
  mergeStudentCloudStates,
  normalizeStudentCloudState,
  normalizeStudentProfile,
  normalizePracticeStats,
  normalizeTeacherAssignment,
  type InstrumentProfile,
  type PracticeStats,
  type StudentCloudState,
  type StudentProfile,
  type TeacherAssignment
} from "../lib/studentProfile";
import { createLibraryShareState, parseLibraryShareState, validateSavedSearches, type LibraryFilters } from "../lib/chordLibraryWorkspace";
import { actualChordName, groupSoundEquivalentVoicings, optimizeProgressionRoutes, voicingIntent, type ProgressionRoute } from "../lib/chordLab";
import { validateChordOverrides, type ChordOverride } from "../lib/chordOverrides";
import { chordSpellingContext, normalizeNoteSpelling, spellPitchClass, type KeySpellingContext, type NoteSpelling } from "../lib/noteSpelling";
import { soundingShapeBassPitchClass, soundingShapeTopPitchClass } from "../lib/chordChartShape";
import { chordFunctionCoverage, chordLibraryCoverage, rankVoicings, scoreVoicing, type VoicingRankingPreference } from "../lib/chordLibraryEnhancements";
import { classifyFingerMovements, findCatalogChordMatches, provenanceConfidence, TRANSITION_LOG_KEY, validateSoundingHarmony, validateTransitionLog, type TransitionEvent } from "../lib/chordLibraryWorkflow";
import { analyzeFingeringFeasibility, chordInversionLabel, chordInversionOptions, findNearEquivalentVoicings, inversionLabelForBass, normalizeEarEvidence, recordEarEvidence, skillEvidenceForChord, type EarEvidence } from "../lib/chordLibraryExperience";
import { createProgressionPackExport, importProgressionPacks, type PortableProgressionPack, type UnresolvedChordReference } from "../lib/progressionPackExchange";
import { chordChartTextDescription } from "../lib/chordAccessibility";
import { normalizePartialCapoOffsets, tuningWithPartialCapo } from "../lib/chordLibrarySetup";
import type { ChordAudioEstimate } from "../lib/chordChartAudioAnalysis";
import {
  addChartFeedback,
  addChartIssueReport,
  chordSearchSuggestions,
  coverageRoadmap,
  matchesShapeConstraints,
  normalizeChartFeedback,
  normalizeChartIssueReports,
  normalizePersonalShapeRatings,
  perStringPitchRows,
  voicingCoverage,
  type ChartFeedback,
  type ChartFeedbackCategory,
  type ChartIssueReport,
  type PersonalShapeRatings
} from "../lib/chordLibraryInsights";

const ChordPracticePlanner = dynamic(() => import("./ChordPracticePlanner"), {
  ssr: false,
  loading: () => <section className="chord-practice-planner planner-loading" aria-label="Loading practice planner"><span className="label">Practice planner</span><strong>Loading local planning tools...</strong></section>
});
const ChordLearningStudio = dynamic(() => import("./ChordLearningStudio"), {
  ssr: false,
  loading: () => <section className="learning-studio learning-studio-loading" aria-label="Loading learning studio"><span className="label">Optional learning studio</span><strong>Loading guided practice tools...</strong></section>
});
const GuitarTechnique3D = dynamic(() => import("./GuitarTechnique3D"), {
  ssr: false,
  loading: () => <div className="guitar-technique-3d-loading" role="status">Loading 3D fretboard…</div>
});
const ChordLabPanel = dynamic(() => import("./ChordLabPanel"), { ssr: false, loading: () => <section className="chord-lab" aria-label="Loading chord lab">Loading focused chord tools...</section> });
const ChordSearchFallback = dynamic(() => import("./ChordSearchFallback"), { ssr: false, loading: () => <div role="status">Loading local voicing generator...</div> });
const ChordCatalogWorkbench = dynamic(() => import("./ChordCatalogWorkbench"), { ssr: false, loading: () => <section className="catalog-tool-card" aria-label="Loading catalog workbench">Loading local chord tools...</section> });
const ChordMicCheck = dynamic(() => import("./ChordMicCheck"), { ssr: false, loading: () => <p role="status">Loading microphone pitch check...</p> });
const ChordLibraryAudioPackImport = dynamic(() => import("./ChordLibraryAudioPackImport"), { ssr: false, loading: () => <p role="status">Loading local audio analysis...</p> });
const ChordProgressionArranger = dynamic(() => import("./ChordProgressionArranger"), { ssr: false, loading: () => <p role="status">Loading progression timeline...</p> });

const RECENTS_STORAGE_KEY = "chord-hero-library-recents";
const FAVORITES_STORAGE_KEY = "chord-hero-library-favorites";
const CUSTOM_PACKS_STORAGE_KEY = "chord-hero-library-custom-packs";
const PRACTICE_STATS_STORAGE_KEY = "chord-hero-library-practice-stats";
const USER_NOTES_STORAGE_KEY = "chord-hero-library-user-notes";
const STRING_MISTAKES_STORAGE_KEY = "chord-hero-library-string-mistakes";
const EAR_MISSES_STORAGE_KEY = "chord-hero-library-ear-misses";
const EAR_EVIDENCE_STORAGE_KEY = "chord-hero-library-ear-evidence-v1";
const CHORD_OVERRIDES_KEY = "chord-hero-library-local-overrides-v1";
const STUDENT_PROFILES_STORAGE_KEY = "chord-hero-library-student-profiles";
const TEACHER_ASSIGNMENTS_STORAGE_KEY = "chord-hero-library-teacher-assignments";
const DISPLAY_SETTINGS_STORAGE_KEY = "chord-hero-library-display-settings";
const LEARNING_PREFERENCES_STORAGE_KEY = "chord-hero-library-learning-preferences";
const LEARNING_GOALS_STORAGE_KEY = "chord-hero-library-learning-goals";
const LEARNING_COMPOSER_STORAGE_KEY = "chord-hero-library-learning-composer";
const LEARNING_STATE_STORAGE_KEY = "chord-hero-library-learning-state";
const STANDARD_OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const SEVEN_STRING_OPEN_MIDI = [35, 40, 45, 50, 55, 59, 64];
const SAVED_SEARCHES_KEY = "chord-hero-library-saved-searches-v1";
const CHART_FEEDBACK_STORAGE_KEY = "chord-hero-library-chart-feedback-v1";
const CHART_ISSUE_REPORTS_STORAGE_KEY = "chord-hero-library-chart-issue-reports-v1";
const PERSONAL_SHAPE_RATINGS_STORAGE_KEY = "chord-hero-library-personal-shape-ratings-v1";
const PARTIAL_CAPO_STORAGE_KEY = "chord-hero-library-partial-capo-v1";
const SAMPLE_BASE_PATH = "/samples/guitar";
const RECORDED_GUITAR_ROOTS = [37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 86];
const STANDARD_STRING_NOTES = ["E", "A", "D", "G", "B", "E"];
type TuningProfile = { id: string; label: string; strings: readonly string[]; semitoneOffsets: readonly number[]; openMidi?: readonly number[] };
const DEFAULT_LIBRARY_ITEM = CHORD_LIBRARY[0] ?? null;
const MAX_VISIBLE_VOICINGS = 80;
const CHORD_LIBRARY_ID_SET = new Set(CHORD_LIBRARY.map((entry) => entry.id));
const NOTES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const NOTE_INDEX = new Map(NOTES.map((note, index) => [note, index]));
const RIGHT_HAND_PATTERNS = [
  "Down, down-up, up-down-up",
  "Thumb bass, down-up brush",
  "Bass note, light strum, bass note, strum",
  "Short downstrokes with muted releases",
  "Arpeggio 6-4-3-2-1",
  "Alternating bass with pinch"
];
const SAMPLE_VOICES = ["steel", "nylon", "muted", "picked"] as const;
const TUNINGS: TuningProfile[] = [
  {
    id: "standard",
    label: "Standard",
    strings: ["E", "A", "D", "G", "B", "E"],
    semitoneOffsets: [0, 0, 0, 0, 0, 0]
  },
  {
    id: "drop-d",
    label: "Drop D",
    strings: ["D", "A", "D", "G", "B", "E"],
    semitoneOffsets: [-2, 0, 0, 0, 0, 0]
  },
  {
    id: "dadgad",
    label: "DADGAD",
    strings: ["D", "A", "D", "G", "A", "D"],
    semitoneOffsets: [-2, 0, 0, 0, -2, -2]
  },
  {
    id: "half-step-down",
    label: "Half-step down",
    strings: ["Eb", "Ab", "Db", "Gb", "Bb", "Eb"],
    semitoneOffsets: [-1, -1, -1, -1, -1, -1]
  },
  {
    id: "standard-7",
    label: "7-string Standard",
    strings: ["B", "E", "A", "D", "G", "B", "E"],
    semitoneOffsets: [0, 0, 0, 0, 0, 0, 0],
    openMidi: [35, 40, 45, 50, 55, 59, 64]
  }
];
const SONG_EXAMPLES = [
  {
    family: "open-position",
    match: (entry: ChordLibraryItem) => entry.position.toLowerCase().includes("open"),
    title: "Amazing Grace",
    context: "Slow I-IV-V movement for hearing open chord resolution."
  },
  {
    family: "slash chords",
    match: (entry: ChordLibraryItem) => entry.inversion === "inverted",
    title: "Walking bass hymn progression",
    context: "Use slash chords to make the bass line step instead of jump."
  },
  {
    family: "barre family",
    match: (entry: ChordLibraryItem) => entry.difficultyTags.includes("barre"),
    title: "12-bar blues transposition drill",
    context: "Move the same grip through I, IV, and V in a new key."
  },
  {
    family: "color voicings",
    match: (entry: ChordLibraryItem) => entry.difficultyTags.includes("color tone"),
    title: "Scarborough Fair-style folk color",
    context: "Let sevenths, sus notes, and add9 notes ring against open strings."
  }
];

type SampleVoice = (typeof SAMPLE_VOICES)[number];
type TuningId = (typeof TUNINGS)[number]["id"];
type InversionSelection = "all" | string;
type BassFilter = "all" | `${number}`;
type CustomPack = PortableProgressionPack;
type EarTarget = {
  entry: ChordLibraryItem;
  prompt: "chord" | "function" | "inversion";
  options: string[];
  function: HarmonicFunction | null;
  referenceRoles: string[];
};
type SyncStatus = "local" | "syncing" | "synced" | "offline" | "error";
type DisplaySettings = { handedness: "right" | "left"; highContrast: boolean; largeCharts: boolean; simplifiedCharts: boolean; chartScale: number; spelling: NoteSpelling };
type HeatmapNote = {
  key: string;
  stringIndex: number;
  fret: number;
  note: string;
  state: "primary" | "comparison" | "shared" | "idle";
};
type LibraryWorkspace = "browse" | "focus" | "practice" | "compare" | "tools" | "lab";
type PreviewRegister = -12 | 0 | 12;
type PreviewTone = "warm" | "neutral" | "bright" | "bass-light";

const noteAt = (index: number) => NOTES[((index % 12) + 12) % 12];
const BASS_FILTER_OPTIONS = ["all", ...Array.from({ length: 12 }, (_, pitch) => String(pitch))] as const;
const chartToneLabel = (role: string) => {
  if (role === "Root") return { label: "R", emphasis: "root" as const };
  if (role === "Minor 3rd") return { label: "b3", emphasis: "third" as const };
  if (role === "Major 3rd") return { label: "3", emphasis: "third" as const };
  if (role === "5th") return { label: "5", emphasis: "fifth" as const };
  if (role === "Minor 7th") return { label: "b7", emphasis: "seventh" as const };
  if (role === "Major 7th") return { label: "7", emphasis: "seventh" as const };
  if (role.startsWith("b5")) return { label: "b5", emphasis: "color" as const };
  if (role.startsWith("#5")) return { label: "#5", emphasis: "color" as const };
  if (role.startsWith("b2")) return { label: "b2", emphasis: "color" as const };
  if (role.startsWith("2")) return { label: "2", emphasis: "color" as const };
  if (role.startsWith("4")) return { label: "4", emphasis: "color" as const };
  if (role.startsWith("6")) return { label: "6", emphasis: "color" as const };
  return { label: "?", emphasis: "color" as const };
};

const getVoicingFrequencies = (chord: Chord, capoFret: number, tuning: TuningProfile) => {
  const count = chord.frets.length;
  const offsets = tuning.semitoneOffsets.slice(-count);
  const openMidi = tuning.openMidi?.slice(-count) ?? (count === 6 ? STANDARD_OPEN_MIDI : count === 7 ? SEVEN_STRING_OPEN_MIDI : STANDARD_OPEN_MIDI.slice(-count));
  return chord.frets.flatMap((fret, index) => {
    if (fret < 0 || index >= openMidi.length || index >= offsets.length) return [];
    return 440 * Math.pow(2, (openMidi[index] + offsets[index] + fret + capoFret - 69) / 12);
  });
};

const PITCH_CLASS_BY_NOTE: Record<string, number> = { C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11 };
const getChordPitchClasses = (chord: Chord, tuning: TuningProfile, capo = 0) => {
  const count = chord.frets.length;
  const offsets = tuning.semitoneOffsets.slice(-count);
  const openMidi = tuning.openMidi?.slice(-count) ?? (count === 7 ? SEVEN_STRING_OPEN_MIDI : STANDARD_OPEN_MIDI.slice(-count));
  return chord.frets.flatMap((fret, index) => {
    if (fret < 0) return [];
    return index < openMidi.length && Number.isFinite(offsets[index]) && Number.isFinite(fret) ? [((openMidi[index] + offsets[index] + fret + capo) % 12 + 12) % 12] : [];
  });
}
const getBassDegree = (entry: ChordLibraryItem, tuning: TuningProfile, capo: number, spelling: DisplaySettings["spelling"], keyContext?: KeySpellingContext) => {
  const count = entry.chord.frets.length;
  const openMidi = tuning.openMidi?.slice(-count) ?? (count === 7 ? SEVEN_STRING_OPEN_MIDI : STANDARD_OPEN_MIDI.slice(-count));
  const offsets = tuning.semitoneOffsets.slice(-count);
  const notes = entry.chord.frets.flatMap((fret,index)=>fret<0||index>=openMidi.length?[]:[{midi:openMidi[index]+(offsets[index]??0)+fret+capo,pc:((openMidi[index]+(offsets[index]??0)+fret+capo)%12+12)%12}]);
  if (!notes.length) return "no sounding bass";
  const bass = notes.sort((a,b)=>a.midi-b.midi)[0];
  const root = PITCH_CLASS_BY_NOTE[entry.root];
  const interval = root === undefined ? -1 : (bass.pc-root+12)%12;
  const degree = interval===0?"root":[3,4].includes(interval)?"3rd":[6,7,8].includes(interval)?"5th":[9,10,11].includes(interval)?"7th":"slash tone";
  const context = keyContext ? chordSpellingContext(entry.root, entry.quality, keyContext, capo, spelling) : undefined;
  return `${degree} in bass · ${spellPitchClass(bass.pc,spelling,context)}${Math.floor(bass.midi/12)-1}`;
};
const getChordNoteNames = (entry: ChordLibraryItem, tuning: (typeof TUNINGS)[number], spelling: DisplaySettings["spelling"] = "current", capo = 0, keyContext?: KeySpellingContext) => {
  const context = keyContext ? chordSpellingContext(entry.root, entry.quality, keyContext, capo, spelling) : undefined;
  return getChordPitchClasses(entry.chord, tuning, capo).map(pitch => spellPitchClass(pitch, spelling, context));
};

const makeHeatmap = (
  primary: ChordLibraryItem,
  comparison: ChordLibraryItem | null,
  tuning: (typeof TUNINGS)[number],
  spelling: DisplaySettings["spelling"] = "current",
  capo = 0,
  keyContext?: KeySpellingContext
): HeatmapNote[] => {
  const primaryNotes = new Set(getChordPitchClasses(primary.chord, tuning, capo));
  const comparisonNotes = new Set(comparison ? getChordPitchClasses(comparison.chord, tuning, capo) : []);
  return tuning.strings.flatMap((stringNote, stringIndex) => {
    const openPitch = PITCH_CLASS_BY_NOTE[stringNote] ?? 0;
    return Array.from({ length: 13 }, (_, fret) => {
      const pitch = (openPitch + fret + capo) % 12;
      const note = spellPitchClass(pitch, spelling, keyContext);
      const inPrimary = primaryNotes.has(pitch);
      const inComparison = comparisonNotes.has(pitch);
      return {
        key: `${stringIndex}-${fret}`,
        stringIndex,
        fret,
        note,
        state: inPrimary && inComparison ? "shared" : inPrimary ? "primary" : inComparison ? "comparison" : "idle"
      };
    });
  });
};

const getDifficultyScore = (entry: ChordLibraryItem) => {
  let score = 1;
  if (entry.difficultyTags.includes("barre")) score += 3;
  if (entry.difficultyTags.includes("stretch")) score += 2;
  if (entry.difficultyTags.includes("partial")) score += 1;
  if (entry.difficultyTags.includes("color tone")) score += 1;
  if (entry.difficultyTags.includes("fast-change friendly")) score -= 1;
  if (entry.difficultyTags.includes("beginner")) score -= 1;
  return Math.max(1, Math.min(8, score));
};

const getTheoryNotes = (entry: ChordLibraryItem) => {
  const degreesByQuality: Record<string, string> = {
    major: "1, 3, 5",
    minor: "1, b3, 5",
    dominant7: "1, 3, 5, b7",
    minor7: "1, b3, 5, b7",
    major7: "1, 3, 5, 7",
    sus2: "1, 2, 5",
    sus4: "1, 4, 5",
    add9: "1, 3, 5, 9"
  };
  const bass = entry.chord.name.includes("/") ? entry.chord.name.split("/")[1] : entry.root;
  const openStrings = entry.chord.frets
    .map((fret, index) => (fret === 0 ? ["E", "A", "D", "G", "B", "E"][index] : null))
    .filter(Boolean)
    .join(", ");

  return {
    degrees: degreesByQuality[entry.quality] ?? "Chord tones from the selected quality",
    bass,
    voiceLeading:
      entry.inversion === "inverted"
        ? `The ${bass} bass note changes the line underneath while the upper chord stays familiar.`
        : "Root-position bass gives the chord a settled center before moving to nearby functions.",
    openStrings: openStrings || "No open strings in this voicing."
  };
};

const getCommonMistakes = (entry: ChordLibraryItem) => {
  const mistakes: string[] = [];
  entry.chord.frets.forEach((fret, index) => {
    if (fret < 0) mistakes.push(`String ${index + 1}: mute it cleanly; accidental contact can add a muddy bass note.`);
  });
  if (entry.difficultyTags.includes("barre")) {
    mistakes.push("Barre: check each string one at a time and relax pressure between checks.");
  }
  if (entry.difficultyTags.includes("stretch")) {
    mistakes.push("Stretch: move the wrist forward instead of squeezing harder with the thumb.");
  }
  if (!mistakes.length) mistakes.push("Buzzing: lift and re-place each finger close behind its fret wire.");
  return mistakes.slice(0, 3);
};

const getVoiceLeadingNotes = (from: ChordLibraryItem, to: ChordLibraryItem) => {
  const changes = from.chord.frets
    .map((fret, index) => {
      const nextFret = to.chord.frets[index];
      if (fret === nextFret) return null;
      if (fret < 0 || nextFret < 0) return `String ${index + 1}: mute/open change`;
      return `String ${index + 1}: ${fret === 0 ? "open" : fret} to ${nextFret === 0 ? "open" : nextFret}`;
    })
    .filter((note): note is string => Boolean(note));
  return changes.length ? changes.slice(0, 4) : ["Keep the same shape and focus on a clean transition."];
};

const snapshotProfile = (
  id: string,
  name: string,
  values: Pick<StudentProfile, "favorites" | "recents" | "practiceStats" | "earEvidence" | "userNotes" | "stringMistakes" | "instrumentProfile"> & { learningState: LearningState }
): StudentProfile => ({
  ...values,
  id,
  name,
  learningState: values.learningState,
  learningPreferences: values.learningState.handPreference,
  learningGoals: values.learningState.goals,
  learningComposerRoles: values.learningState.composerRoles,
  updatedAt: new Date().toISOString()
});

const getPitchClasses = (chord: Chord, tuning: (typeof TUNINGS)[number], capo = 0) =>
  new Set(getChordPitchClasses(chord, tuning, capo));

const loadFirstRecordedSample = async (context: AudioContext, paths: string[]) => {
  for (const path of paths) {
    const buffer = await loadRecordedAudio(context, path);
    if (buffer) return { buffer, path };
  }
  return null;
};

export default function ChordLibraryExplorer() {
  const [workspace, setWorkspace] = useState<LibraryWorkspace>("browse");
  const [labSelectionNotice, setLabSelectionNotice] = useState("");
  const [blindTrialActive, setBlindTrialActive] = useState(false);
  const [filterUndo, setFilterUndo] = useState<{filters: LibraryFilters; selectedId: string} | null>(null);
  const [savedSearches, setSavedSearches] = useState<Array<{id:string;name:string;filters:LibraryFilters}>>([]);
  const [savedSearchesHydrated, setSavedSearchesHydrated] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [libraryRoot, setLibraryRoot] = useState("any");
  const [libraryQuality, setLibraryQuality] = useState("any");
  const [libraryInversion, setLibraryInversion] = useState<InversionSelection>("all");
  const [libraryTag, setLibraryTag] = useState<"all" | DifficultyTag>("all");
  const [libraryFunctionKey, setLibraryFunctionKey] = useState<"any" | string>("G");
  const [libraryMode, setLibraryMode] = useState<HarmonyMode>("major");
  const [libraryHarmonicEvent, setLibraryHarmonicEvent] = useState<HarmonicEvent | "all">("all");
  const [libraryFunctionRole, setLibraryFunctionRole] = useState<"any" | HarmonicRole>("any");
  const [librarySearch, setLibrarySearch] = useState("");
  const [progressionInput, setProgressionInput] = useState("");
  const [progressionAnalysis, setProgressionAnalysis] = useState<ReturnType<typeof analyzeProgression> | null>(null);
  const [earMisses, setEarMisses] = useState<Record<string, number>>({});
  const [earEvidence, setEarEvidence] = useState<EarEvidence>({});
  const [transitionEvidenceLog, setTransitionEvidenceLog] = useState<TransitionEvent[]>([]);
  const [activePackId, setActivePackId] = useState<"all" | string>("all");
  const [activeCollection, setActiveCollection] = useState<"all" | "favorites" | "recent">("all");
  const [selectedLibraryId, setSelectedLibraryId] = useState(DEFAULT_LIBRARY_ITEM?.id ?? "");
  const [voicingRanking, setVoicingRanking] = useState<VoicingRankingPreference>("default");
  const [groupEquivalentVoicings, setGroupEquivalentVoicings] = useState(false);
  const [compareChordId, setCompareChordId] = useState("");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [customPacks, setCustomPacks] = useState<CustomPack[]>([]);
  const [customPackName, setCustomPackName] = useState("My practice pack");
  const [customPackPattern, setCustomPackPattern] = useState(RIGHT_HAND_PATTERNS[0]);
  const [audioPackMounted, setAudioPackMounted] = useState(false);
  const [practiceStats, setPracticeStats] = useState<PracticeStats>({});
  const [activeTimerId, setActiveTimerId] = useState<string | null>(null);
  const [userNotes, setUserNotes] = useState<Record<string, string>>({});
  const [capoFret, setCapoFret] = useState(0);
  const [partialCapoOffsets, setPartialCapoOffsets] = useState<number[]>(Array(7).fill(0));
  const [sampleVoice, setSampleVoice] = useState<SampleVoice>("steel");
  const [sampleVelocity, setSampleVelocity] = useState(0.72);
  const [previewRegister, setPreviewRegister] = useState<PreviewRegister>(0);
  const [previewTone, setPreviewTone] = useState<PreviewTone>("neutral");
  const [tuningId, setTuningId] = useState<TuningId>("standard");
  const [teacherKey, setTeacherKey] = useState("G");
  const [teacherSkill, setTeacherSkill] = useState<"all" | DifficultyTag>("beginner");
  const [teacherPackId, setTeacherPackId] = useState<"all" | string>("all");
  const [sampleStatus, setSampleStatus] = useState("Recorded guitar ready");
  const [packImportStatus, setPackImportStatus] = useState("");
  const [earTarget, setEarTarget] = useState<EarTarget | null>(null);
  const [earAnswer, setEarAnswer] = useState("");
  const [earResult, setEarResult] = useState("");
  const [thirdCompareChordId, setThirdCompareChordId] = useState("");
  const [studentProfiles, setStudentProfiles] = useState<StudentProfile[]>([]);
  const [activeStudentId, setActiveStudentId] = useState("default-student");
  const [newStudentName, setNewStudentName] = useState("");
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([]);
  const [newAssignmentTitle, setNewAssignmentTitle] = useState("");
  const [newAssignmentDueAt, setNewAssignmentDueAt] = useState("");
  const [newAssignmentComment, setNewAssignmentComment] = useState("");
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [instrumentProfile, setInstrumentProfile] = useState<InstrumentProfile>({ ...DEFAULT_INSTRUMENT_PROFILE });
  const [learningState, setLearningState] = useState<LearningState>({ ...DEFAULT_LEARNING_STATE, handPreference: { ...DEFAULT_LEARNING_STATE.handPreference } });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [syncMessage, setSyncMessage] = useState("Local-only profile storage");
  const [profileSyncToken, setProfileSyncToken] = useState("");
  const [profileSyncTokenDraft, setProfileSyncTokenDraft] = useState("");
  const [profileSyncRole, setProfileSyncRole] = useState<"owner" | "editor" | "viewer" | "">("");
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>({ handedness: "right", highContrast: false, largeCharts: false, simplifiedCharts: false, chartScale: 1, spelling: "current" });
  const [chordOverrides, setChordOverrides] = useState<Record<string, ChordOverride>>({});
  const [sightReadingMode, setSightReadingMode] = useState(false);
  const [midiStatus, setMidiStatus] = useState("MIDI not connected");
  const [midiHeldNotes, setMidiHeldNotes] = useState<number[]>([]);
  const [fretFilter, setFretFilter] = useState<"all" | "4" | "7" | "8" | "12">("all");
  const [stringFilter, setStringFilter] = useState<"all" | "open" | "partial" | "full">("all");
  const [bassFilter, setBassFilter] = useState<BassFilter>("all");
  const [topNoteFilter, setTopNoteFilter] = useState<BassFilter>("all");
  const [excludeBarre, setExcludeBarre] = useState(false);
  const [maxFrettedSpan, setMaxFrettedSpan] = useState<"all" | "1" | "2" | "3" | "4" | "5" | "6" | "7">("all");
  const [coverageRoadmapOpen, setCoverageRoadmapOpen] = useState(false);
  const [coverageQuality, setCoverageQuality] = useState("major");
  const [pitchInspectorOpen, setPitchInspectorOpen] = useState(false);
  const [chartFeedback, setChartFeedback] = useState<ChartFeedback>({});
  const [chartIssueReports, setChartIssueReports] = useState<ChartIssueReport[]>([]);
  const [submittedIssueIds, setSubmittedIssueIds] = useState<string[]>([]);
  const [chartIssueCategory, setChartIssueCategory] = useState<ChartFeedbackCategory>("soundsWrong");
  const [chartIssueNote, setChartIssueNote] = useState("");
  const [chartIssueStatus, setChartIssueStatus] = useState("");
  const [personalShapeRatings, setPersonalShapeRatings] = useState<PersonalShapeRatings>({});
  const [voicingLimit, setVoicingLimit] = useState(MAX_VISIBLE_VOICINGS);
  const [customFrets, setCustomFrets] = useState<number[]>([-1, -1, -1, -1, -1, -1]);
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [selectedChartContact, setSelectedChartContact] = useState<ChordContact | null>(null);
  const [stringMistakes, setStringMistakes] = useState<Record<string, number[]>>({});
  const [shareSearchStatus, setShareSearchStatus] = useState("");
  const [showRecoveryAlternatives, setShowRecoveryAlternatives] = useState(false);
  const [micCheckOpen, setMicCheckOpen] = useState(false);
  const [catalogWorkbenchOpen, setCatalogWorkbenchOpen] = useState(false);
  const [catalogWorkbenchMounted, setCatalogWorkbenchMounted] = useState(false);

  const deferredLibrarySearch = useDeferredValue(librarySearch.trim().toLowerCase());
  const restorePendingRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourcesRef = useRef<Set<AudioScheduledSourceNode>>(new Set());
  const audioPlaybackGenerationRef = useRef(0);
  const sampleManifestRef = useRef<GuitarSampleManifest | null>(null);
  const profileSyncClientRef = useRef<ReturnType<typeof createStudentProfileSyncClient> | null>(null);
  const profileSyncRevisionRef = useRef(0);
  const profileSyncLastSignatureRef = useRef("");
  const profileSyncTimerRef = useRef<number | null>(null);
  const profileSyncReadyRef = useRef(false);
  const syncCloudStateRef = useRef<StudentCloudState | null>(null);
  const syncCloudSignatureRef = useRef("");
  const applyCloudStateRef = useRef<(state: StudentCloudState) => void>(() => undefined);
  const earTargetRef = useRef<EarTarget | null>(null);
  const midiRecognitionTargetRef = useRef("");
  const midiHeldNotesRef = useRef<Set<number>>(new Set());
  const midiCleanupRef = useRef<(() => void) | null>(null);
  const allProgressionPacks = useMemo(
    () => [...PROGRESSION_PACKS, ...customPacks],
    [customPacks]
  );
  const selectedPack = allProgressionPacks.find((pack) => pack.id === activePackId) ?? null;
  const baseSelectedTuning = TUNINGS.find((tuning) => tuning.id === tuningId) ?? TUNINGS[0];
  const displayPartialCapoOffsets = normalizePartialCapoOffsets(partialCapoOffsets, baseSelectedTuning.strings.length);
  const selectedTuning = useMemo(() => tuningWithPartialCapo(baseSelectedTuning, partialCapoOffsets), [baseSelectedTuning, partialCapoOffsets]);
  useEffect(() => {
    const stringCount = baseSelectedTuning.strings.length;
    setCustomFrets((current) => current.length === stringCount ? current : current.length < stringCount
      ? [...Array(stringCount - current.length).fill(-1), ...current]
      : current.slice(current.length - stringCount));
  }, [baseSelectedTuning]);
  const displaySpelling = normalizeNoteSpelling(displaySettings.spelling);
  const displayKeyContext = useMemo<KeySpellingContext>(() => ({
    tonic: libraryFunctionKey === "any" ? "G" : libraryFunctionKey,
    mode: libraryMode
  }), [libraryFunctionKey, libraryMode]);
  const librarySearchContext = useMemo(() => ({ capo: capoFret, tuning: selectedTuning }), [capoFret, selectedTuning]);
  const searchFeedback = useMemo(() => librarySearchFeedback(deferredLibrarySearch), [deferredLibrarySearch]);
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const profileSyncConfig = useMemo(() => ({
    baseURL: process.env.NEXT_PUBLIC_CHORD_HERO_SYNC_URL ?? "",
    libraryID: process.env.NEXT_PUBLIC_CHORD_HERO_SYNC_LIBRARY_ID ?? "",
    accountID: process.env.NEXT_PUBLIC_CHORD_HERO_SYNC_ACCOUNT_ID ?? ""
  }), []);
  const syncCloudState = useMemo<StudentCloudState>(() => {
    const activeName = studentProfiles.find((profile) => profile.id === activeStudentId)?.name ?? "Current device profile";
    const activeProfile = snapshotProfile(activeStudentId, activeName, { favorites: favoriteIds, recents: recentIds, practiceStats, earEvidence, userNotes, stringMistakes, instrumentProfile, learningState });
    return { profiles: [...studentProfiles.filter((profile) => profile.id !== activeStudentId), activeProfile], assignments: teacherAssignments };
  }, [activeStudentId, earEvidence, favoriteIds, instrumentProfile, learningState, practiceStats, recentIds, stringMistakes, studentProfiles, teacherAssignments, userNotes]);
  const syncCloudSignature = useMemo(() => JSON.stringify(syncCloudState), [syncCloudState]);
  syncCloudStateRef.current = syncCloudState;
  syncCloudSignatureRef.current = syncCloudSignature;

  const collectionEntries = useMemo(() => {
    if (activeCollection === "favorites") {
      return favoriteIds
        .map((id) => CHORD_ITEM_LOOKUP.get(id))
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    }
    if (activeCollection === "recent") {
      return recentIds
        .map((id) => CHORD_ITEM_LOOKUP.get(id))
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    }
    return CHORD_LIBRARY;
  }, [activeCollection, favoriteIds, recentIds]);

  const libraryPool = useMemo(() => {
    if (!selectedPack) return collectionEntries;
    const packIds = new Set(selectedPack.chordIds);
    return collectionEntries.filter((entry) => packIds.has(entry.id));
  }, [collectionEntries, selectedPack]);

  const availableRoots = useMemo(
    () =>
      ["any", ...Array.from(new Set(libraryPool.map((entry) => entry.root))).sort((left, right) =>
        left.localeCompare(right)
      )],
    [libraryPool]
  );
  const rootPool = useMemo(
    () => libraryRoot === "any" ? libraryPool : libraryPool.filter((entry) => entry.root === libraryRoot),
    [libraryPool, libraryRoot]
  );
  const availableLibraryQualities = useMemo(
    () =>
      [{ value: "any", label: "Any chord identity" }, ...CHORD_QUALITY_OPTIONS.filter((option) => option.value === libraryQuality || rootPool.some((entry) => entry.quality === option.value))],
    [libraryQuality, rootPool]
  );
  const availableInversionOptions = useMemo(() => {
    const entries = rootPool
      .filter((entry) => libraryQuality === "any" || entry.quality === libraryQuality)
      .sort((left, right) => left.id.localeCompare(right.id));
    return [
      { value: "all", label: "All positions" },
      ...entries.map((entry) => ({
        value: entry.id,
        label:
          entry.inversion === "standard"
            ? `Standard • ${entry.position} • ${getBassDegree(entry,selectedTuning,capoFret,displaySpelling,displayKeyContext)}`
            : `${entry.chord.name} • ${entry.position} • ${getBassDegree(entry,selectedTuning,capoFret,displaySpelling,displayKeyContext)}`
      }))
    ];
  }, [libraryQuality, rootPool,selectedTuning,capoFret,displayKeyContext,displaySpelling]);

  const filteredLibraryEntries = useMemo(
    () =>
      libraryPool.filter((entry) => {
        if (libraryRoot !== "any" && entry.root !== libraryRoot) return false;
        if (libraryQuality !== "any" && entry.quality !== libraryQuality) return false;
        if (libraryInversion !== "all" && entry.id !== libraryInversion) return false;
        if (libraryTag !== "all" && !entry.difficultyTags.includes(libraryTag)) return false;
        if (fretFilter !== "all" && entry.chord.frets.some((fret) => fret > Number(fretFilter))) return false;
        if (stringFilter === "open" && !entry.chord.frets.some((fret) => fret === 0)) return false;
        if (stringFilter === "partial" && !entry.difficultyTags.includes("partial")) return false;
        if (stringFilter === "full" && entry.chord.frets.filter((fret) => fret >= 0).length < 5) return false;
        if (bassFilter !== "all" && soundingShapeBassPitchClass(entry.chord.frets, selectedTuning.strings, capoFret) !== Number(bassFilter)) return false;
        if (topNoteFilter !== "all" && soundingShapeTopPitchClass(entry.chord.frets, selectedTuning.strings, capoFret) !== Number(topNoteFilter)) return false;
        if (!matchesShapeConstraints(entry, { noBarre: excludeBarre, maxFrettedSpan: maxFrettedSpan === "all" ? null : Number(maxFrettedSpan) })) return false;

        if (libraryFunctionRole !== "any" || libraryFunctionKey !== "any" || libraryHarmonicEvent !== "all") {
          const computedFunctions = (libraryFunctionKey === "any" ? CHORD_FUNCTION_KEYS : [libraryFunctionKey]).flatMap((key) => analyzeChordFunction({
              key,
              mode: libraryMode,
              root: entry.root,
              quality: entry.quality,
              requestedRole: libraryFunctionRole,
              event: libraryHarmonicEvent
            }));
          if (libraryFunctionKey !== "any" && !computedFunctions.length) return false;
          if (libraryFunctionRole !== "any" && !computedFunctions.some((fn) => fn.available)) return false;
        }

        if (deferredLibrarySearch.length > 0) {
          if (!matchesLibrarySearch(entry, deferredLibrarySearch, librarySearchContext)) return false;
        }

        return true;
      }),
    [
      bassFilter,
      capoFret,
      deferredLibrarySearch,
      excludeBarre,
      fretFilter,
      libraryHarmonicEvent,
      libraryFunctionKey,
      libraryFunctionRole,
      libraryInversion,
      libraryPool,
      libraryQuality,
      libraryRoot,
      libraryMode,
      libraryTag,
      librarySearchContext,
      maxFrettedSpan,
      stringFilter,
      topNoteFilter,
      selectedTuning
    ]
  );

  const searchMatches = useMemo(() => {
    if (!deferredLibrarySearch) return [];
    return searchLibraryEntries(CHORD_LIBRARY, deferredLibrarySearch, librarySearchContext).slice(0, 8);
  }, [deferredLibrarySearch, librarySearchContext]);
  const searchSuggestions = useMemo(
    () => chordSearchSuggestions(CHORD_LIBRARY, deferredLibrarySearch, 10),
    [deferredLibrarySearch]
  );

  const emptyLibraryFilterLabels = useMemo(() => [
    libraryFunctionKey !== "any" ? `key ${libraryFunctionKey}` : null,
    libraryFunctionRole !== "any" ? `function ${libraryFunctionRole}` : null,
    libraryHarmonicEvent !== "all" ? `event ${libraryHarmonicEvent}` : null,
    libraryRoot !== "any" ? `root ${libraryRoot}` : null,
    libraryQuality !== "any" ? `type ${libraryQuality}` : null,
    libraryInversion !== "all" ? "specific position" : null,
    libraryTag !== "all" ? `difficulty ${libraryTag}` : null,
    fretFilter !== "all" ? `fret range ${fretFilter}` : null,
    stringFilter !== "all" ? `string set ${stringFilter}` : null,
    bassFilter !== "all" ? `sounding bass ${noteAt(Number(bassFilter))}` : null,
    topNoteFilter !== "all" ? "highest note " + noteAt(Number(topNoteFilter)) : null,
    excludeBarre ? "no barre shapes" : null,
    maxFrettedSpan !== "all" ? `maximum fretted span ${maxFrettedSpan}` : null,
    deferredLibrarySearch ? `search \"${librarySearch.trim()}\"` : null,
    activePackId !== "all" ? "progression pack" : null,
    activeCollection !== "all" ? `${activeCollection} collection` : null
  ].filter((label): label is string => Boolean(label)), [
    activeCollection,
    activePackId,
    bassFilter,
    deferredLibrarySearch,
    excludeBarre,
    fretFilter,
    libraryFunctionKey,
    libraryFunctionRole,
    libraryHarmonicEvent,
    libraryInversion,
    libraryQuality,
    libraryRoot,
    librarySearch,
    libraryTag,
    maxFrettedSpan,
    stringFilter,
    topNoteFilter
  ]);

  const baseSelectedLibraryEntry = useMemo(() => resolveSelectedLibraryEntry(filteredLibraryEntries, selectedLibraryId), [filteredLibraryEntries, selectedLibraryId]);
  const selectedOverride = baseSelectedLibraryEntry ? chordOverrides[baseSelectedLibraryEntry.id] : undefined;
  const selectedLibraryEntry = useMemo(() => baseSelectedLibraryEntry && selectedOverride ? { ...baseSelectedLibraryEntry, root: selectedOverride.root, quality: selectedOverride.quality, qualityLabel: CHORD_QUALITY_OPTIONS.find(option => option.value === selectedOverride.quality)?.label ?? selectedOverride.quality, inversion: selectedOverride.inversion, chord: selectedOverride.chord, recommendedVariant: "Local chart and fingering override" } : baseSelectedLibraryEntry, [baseSelectedLibraryEntry, selectedOverride]);
  const selectedCoverage = useMemo(() => selectedLibraryEntry ? voicingCoverage(selectedLibraryEntry, selectedTuning, capoFret, displaySpelling, displayKeyContext) : null, [capoFret, displayKeyContext, displaySpelling, selectedLibraryEntry, selectedTuning]);
  const selectedIntent = useMemo(() => selectedLibraryEntry ? voicingIntent(selectedLibraryEntry, selectedTuning, capoFret, displaySpelling, displayKeyContext) : null, [capoFret, displayKeyContext, displaySpelling, selectedLibraryEntry, selectedTuning]);
  const selectedPracticality = useMemo(() => {
    if (!selectedLibraryEntry) return null;
    const stats = practiceStats[selectedLibraryEntry.id];
    const practice = stats?.trackedAttempts ? { reps: stats.trackedAttempts, clean: stats.cleanReps ?? 0, misses: Math.max(0, stats.trackedAttempts - (stats.cleanReps ?? 0)) } : undefined;
    return scoreVoicing(selectedLibraryEntry, learningState.handPreference.handSpanCm, instrumentProfile.scaleLengthInches, instrumentProfile.action, undefined, selectedTuning.semitoneOffsets.slice(-selectedLibraryEntry.chord.frets.length), capoFret, practice, instrumentProfile);
  }, [capoFret, instrumentProfile, learningState.handPreference.handSpanCm, practiceStats, selectedLibraryEntry, selectedTuning]);
  const selectedSourceSummary = useMemo(() => selectedLibraryEntry && selectedCoverage
    ? provenanceConfidence(selectedLibraryEntry, selectedOverride ? "local override" : "unknown", selectedCoverage.validation)
    : null, [selectedCoverage, selectedLibraryEntry, selectedOverride]);
  const selectedPitchRows = useMemo(() => selectedLibraryEntry && pitchInspectorOpen ? perStringPitchRows(selectedLibraryEntry, selectedTuning, capoFret, displaySpelling, displayKeyContext) : null, [capoFret, displayKeyContext, displaySpelling, pitchInspectorOpen, selectedLibraryEntry, selectedTuning]);
  const selectedChartPitchRows = useMemo(() => selectedLibraryEntry && workspace === "browse" && !sightReadingMode ? perStringPitchRows(selectedLibraryEntry, selectedTuning, capoFret, displaySpelling, displayKeyContext) : null, [capoFret, displayKeyContext, displaySpelling, selectedLibraryEntry, selectedTuning, sightReadingMode, workspace]);
  const selectedChartContacts = useMemo(() => selectedChartPitchRows?.supported && selectedLibraryEntry ? selectedChartPitchRows.rows.filter((row) => row.midi !== null).map((row) => ({ string: selectedLibraryEntry.chord.frets.length - row.string, fret: row.fret, ...chartToneLabel(row.role), ariaLabel: `${row.note}, ${row.role}` })) : [], [selectedChartPitchRows, selectedLibraryEntry]);
  const selectedChartNote = selectedChartContact && selectedChartPitchRows?.supported && selectedLibraryEntry ? selectedChartPitchRows.rows.find((row) => row.string === selectedLibraryEntry.chord.frets.length - selectedChartContact.string && row.fret === selectedChartContact.fret) ?? null : null;
  const coverageReport = useMemo(() => coverageRoadmapOpen ? chordLibraryCoverage(CHORD_LIBRARY, selectedTuning, capoFret, { favoriteIds, recentIds, practiceStats, chartFeedback }) : null, [capoFret, chartFeedback, coverageRoadmapOpen, favoriteIds, practiceStats, recentIds, selectedTuning]);
  const roadmapRows = useMemo(() => coverageReport ? coverageRoadmap(coverageReport.cells, CHORD_LIBRARY, favoriteIds, recentIds, 12) : [], [coverageReport, favoriteIds, recentIds]);
  const coverageQualityRows = useMemo(() => coverageReport ? coverageReport.cells.filter((cell) => cell.quality === coverageQuality) : [], [coverageQuality, coverageReport]);
  const uncoveredFamilyCount = coverageReport?.cells.filter((cell) => cell.count === 0).length ?? 0;
  const selectedFeedback = selectedLibraryEntry ? chartFeedback[selectedLibraryEntry.id] ?? { hardToFret: 0, unclearChart: 0, soundsWrong: 0 } : null;
  const selectedIssueReports = useMemo(() => selectedLibraryEntry ? chartIssueReports.filter((report) => report.chordId === selectedLibraryEntry.id).slice(-5).reverse() : [], [chartIssueReports, selectedLibraryEntry]);
  const compareEntry =
    (compareChordId ? CHORD_ITEM_LOOKUP.get(compareChordId) : null) ?? null;
  const thirdCompareEntry =
    (thirdCompareChordId ? CHORD_ITEM_LOOKUP.get(thirdCompareChordId) : null) ?? null;
  const fingerMovementRows = useMemo(() => selectedLibraryEntry && compareEntry
    ? classifyFingerMovements(selectedLibraryEntry.chord, compareEntry.chord)
    : [], [compareEntry, selectedLibraryEntry]);
  const fingerMetadataAvailable = Boolean(
    selectedLibraryEntry?.chord.fingers?.some((finger) => finger !== null) &&
    compareEntry?.chord.fingers?.some((finger) => finger !== null)
  );
  const selectedTheory = selectedLibraryEntry ? getTheoryNotes(selectedLibraryEntry) : null;
  const activeHarmonyKey = libraryFunctionKey === "any" ? "G" : libraryFunctionKey;
  const selectedFunctions = useMemo(
    () => selectedLibraryEntry ? analyzeChordFunction({
      key: activeHarmonyKey,
      mode: libraryMode,
      root: selectedLibraryEntry.root,
      quality: selectedLibraryEntry.quality,
      requestedRole: libraryFunctionRole,
      event: libraryHarmonicEvent
    }) : [],
    [activeHarmonyKey, libraryFunctionRole, libraryHarmonicEvent, libraryMode, selectedLibraryEntry]
  );
  const selectedFunction = selectedFunctions.find((fn) => fn.available) ?? selectedFunctions[0] ?? null;
  const availableFunctionOptions = useMemo(
    () => getFunctionOptions(libraryMode, libraryHarmonicEvent),
    [libraryHarmonicEvent, libraryMode]
  );
  const functionCoverageRows = useMemo(
    () => coverageRoadmapOpen ? chordFunctionCoverage(CHORD_LIBRARY, activeHarmonyKey, libraryMode, selectedTuning, capoFret) : [],
    [activeHarmonyKey, capoFret, coverageRoadmapOpen, libraryMode, selectedTuning]
  );
  const circlePoints = useMemo(
    () => getCircleOfFifths(activeHarmonyKey, libraryMode),
    [activeHarmonyKey, libraryMode]
  );
  const progressionRouteGroups = useMemo(() => {
    if (!progressionAnalysis || progressionAnalysis.items.length > 12 || progressionAnalysis.items.some((item) => item.quality === "unknown")) return [];
    return progressionAnalysis.items.map((item) => CHORD_LIBRARY.filter((entry) => entry.root === item.root && entry.quality === item.quality).slice(0, 12));
  }, [progressionAnalysis]);
  const progressionRoutes = useMemo(() => {
    if (!progressionAnalysis || progressionRouteGroups.length !== progressionAnalysis.items.length || progressionRouteGroups.some((group) => !group.length)) return [];
    return optimizeProgressionRoutes(progressionRouteGroups, selectedTuning, capoFret);
  }, [capoFret, progressionAnalysis, progressionRouteGroups, selectedTuning]);
  const recoveryCandidates = useMemo(() => {
    if (!showRecoveryAlternatives || filteredLibraryEntries.length > 0) return [];
    const needsFunctionMatch = libraryFunctionKey !== "any" || libraryFunctionRole !== "any" || libraryHarmonicEvent !== "all";
    const candidates = CHORD_LIBRARY.filter((entry) => {
      if (libraryRoot !== "any" && entry.root !== libraryRoot) return false;
      if (libraryQuality !== "any" && entry.quality !== libraryQuality) return false;
      if (!needsFunctionMatch) return true;
      const functions = analyzeChordFunction({
        key: libraryFunctionKey === "any" ? activeHarmonyKey : libraryFunctionKey,
        mode: libraryMode,
        root: entry.root,
        quality: entry.quality,
        requestedRole: libraryFunctionRole,
        event: libraryHarmonicEvent
      });
      return functions.some((fn) => fn.available);
    });
    return rankVoicings(candidates, "easier", {
      handSpanCm: learningState.handPreference.handSpanCm,
      scaleLengthInches: instrumentProfile.scaleLengthInches,
      action: instrumentProfile.action,
      tuningOffsets: selectedTuning.semitoneOffsets,
      capo: capoFret,
      stringGauge: instrumentProfile.stringGauge,
      courseLayout: instrumentProfile.courseLayout,
      selected: CHORD_ITEM_LOOKUP.get(selectedLibraryId) ?? undefined,
      personalRatings: personalShapeRatings
    }).slice(0, 3);
  }, [activeHarmonyKey, capoFret, filteredLibraryEntries.length, instrumentProfile, learningState.handPreference.handSpanCm, libraryFunctionKey, libraryFunctionRole, libraryHarmonicEvent, libraryMode, libraryQuality, libraryRoot, personalShapeRatings, selectedLibraryId, selectedTuning, showRecoveryAlternatives]);
  const functionalGroups = useMemo(() => {
    const groups = new Map<string, { identity: string; function: HarmonicFunction | null; entries: ChordLibraryItem[] }>();
    const orderedEntries = rankVoicings(filteredLibraryEntries, voicingRanking, {
      handSpanCm: learningState.handPreference.handSpanCm,
      scaleLengthInches: instrumentProfile.scaleLengthInches,
      action: instrumentProfile.action,
      tuningOffsets: selectedTuning.semitoneOffsets,
      capo: capoFret,
      stringGauge: instrumentProfile.stringGauge,
      courseLayout: instrumentProfile.courseLayout,
      selected: selectedLibraryEntry,
      personalRatings: personalShapeRatings
    });
    orderedEntries.forEach((entry) => {
      const fn = analyzeChordFunction({ key: activeHarmonyKey, mode: libraryMode, root: entry.root, quality: entry.quality, requestedRole: libraryFunctionRole, event: libraryHarmonicEvent }).find((candidate) => candidate.available) ?? null;
      const identity = `${entry.root}:${entry.quality}`;
      const group = groups.get(identity) ?? { identity, function: fn, entries: [] };
      group.entries.push(entry);
      if (!group.function && fn) group.function = fn;
      groups.set(identity, group);
    });
    return Array.from(groups.values()).map((group) => ({
      ...group,
      entries: voicingRanking === "default" ? group.entries.sort((left, right) => getDifficultyScore(left) - getDifficultyScore(right) || left.id.localeCompare(right.id)) : group.entries
    }));
  }, [activeHarmonyKey, capoFret, filteredLibraryEntries, instrumentProfile, learningState.handPreference.handSpanCm, libraryFunctionRole, libraryHarmonicEvent, libraryMode, personalShapeRatings, selectedLibraryEntry, selectedTuning, voicingRanking]);
  const transitionRecommendations = useMemo(() => {
    if (!selectedLibraryEntry) return [];
    return filteredLibraryEntries
      .filter((entry) => entry.id !== selectedLibraryEntry.id)
      .slice(0, 48)
      .map((entry) => ({ entry, cost: scoreTransition(selectedLibraryEntry.chord, entry.chord) }))
      .sort((left, right) => left.cost.score - right.cost.score)
      .slice(0, 4);
  }, [filteredLibraryEntries, selectedLibraryEntry]);
  const visibleVoicingEntries = useMemo(
    () => filteredLibraryEntries.slice(0, voicingLimit),
    [filteredLibraryEntries, voicingLimit]
  );
  const visibleFunctionalGroups = useMemo(() => {
    let remaining = voicingLimit;
    return functionalGroups.flatMap((group) => {
      if (remaining <= 0) return [];
      const entries = group.entries.slice(0, remaining);
      remaining -= entries.length;
      return entries.length ? [{ ...group, entries }] : [];
    });
  }, [functionalGroups, voicingLimit]);
  const soundEquivalentGroups = useMemo(() => {
    if (!groupEquivalentVoicings) return [];
    const visible = visibleFunctionalGroups.flatMap((group) => group.entries);
    const withSelection = selectedLibraryEntry && !visible.some((entry) => entry.id === selectedLibraryEntry.id)
      ? [...visible, selectedLibraryEntry]
      : visible;
    return groupSoundEquivalentVoicings(withSelection, selectedTuning, capoFret, voicingLimit + 1);
  }, [capoFret, groupEquivalentVoicings, selectedLibraryEntry, selectedTuning, visibleFunctionalGroups, voicingLimit]);
  const nearEquivalentVoicings = useMemo(() => selectedLibraryEntry
    ? findNearEquivalentVoicings(selectedLibraryEntry, visibleVoicingEntries, selectedTuning, capoFret, 6)
    : [], [capoFret, selectedLibraryEntry, selectedTuning, visibleVoicingEntries]);
  const selectedFeasibility = useMemo(() => selectedLibraryEntry
    ? analyzeFingeringFeasibility(selectedLibraryEntry.chord)
    : null, [selectedLibraryEntry]);
  const customChord: Chord = {
    name: "Custom voicing",
    frets: customFrets,
    fingers: customFrets.map((fret) => (fret > 0 ? 1 : null)) as Array<1 | 2 | 3 | 4 | null>
  };
  const customCatalogMatches = useMemo(() => {
    if (!customEditorOpen || workspace !== "tools") return [];
    const count = customFrets.length;
    const openMidi = selectedTuning.openMidi?.slice(-count) ?? (count === 7 ? SEVEN_STRING_OPEN_MIDI : STANDARD_OPEN_MIDI.slice(-count));
    const offsets = selectedTuning.semitoneOffsets.slice(-count);
    const pitches = customFrets.flatMap((fret, index) => fret < 0 ? [] : [((openMidi[index] + offsets[index] + capoFret + fret) % 12 + 12) % 12]);
    return findCatalogChordMatches(pitches, CHORD_LIBRARY, selectedTuning, capoFret, 5);
  }, [capoFret, customEditorOpen, customFrets, selectedTuning, workspace]);
  const selectedPracticeStats = selectedLibraryEntry
    ? practiceStats[selectedLibraryEntry.id] ?? { seconds: 0, reps: 0 }
    : { seconds: 0, reps: 0 };
  const selectedSkillEvidence = useMemo(() => selectedLibraryEntry
    ? skillEvidenceForChord(selectedLibraryEntry.id, practiceStats[selectedLibraryEntry.id], earEvidence[selectedLibraryEntry.id], transitionEvidenceLog)
    : null, [earEvidence, practiceStats, selectedLibraryEntry, transitionEvidenceLog]);
  const selectedUserNote = selectedLibraryEntry ? userNotes[selectedLibraryEntry.id] ?? "" : "";
  const selectedCapoName = selectedLibraryEntry
    ? actualChordName(selectedLibraryEntry, selectedTuning, capoFret, displaySpelling, displayKeyContext)
    : "";
  const selectedDifficultyScore = selectedLibraryEntry ? getDifficultyScore(selectedLibraryEntry) : 1;
  const selectedSongExamples = useMemo(
    () => (selectedLibraryEntry ? SONG_EXAMPLES.filter((example) => example.match(selectedLibraryEntry)) : []),
    [selectedLibraryEntry]
  );

  const comparisonCandidates = useMemo(
    () => filteredLibraryEntries.filter((entry) => entry.id !== selectedLibraryEntry?.id),
    [filteredLibraryEntries, selectedLibraryEntry?.id]
  );
  const heatmapNotes = useMemo(
    () => (selectedLibraryEntry ? makeHeatmap(selectedLibraryEntry, compareEntry, selectedTuning, displaySpelling, capoFret, displayKeyContext) : []),
    [compareEntry, selectedLibraryEntry, selectedTuning, displaySpelling, capoFret, displayKeyContext]
  );
  const dueReviewEntries = useMemo(() => {
    const now = Date.now();
    return Object.entries(practiceStats)
      .filter(([, stats]) => stats.nextReviewAt && Date.parse(stats.nextReviewAt) <= now)
      .map(([id]) => CHORD_ITEM_LOOKUP.get(id))
      .filter((entry): entry is ChordLibraryItem => Boolean(entry))
      .slice(0, 6);
  }, [practiceStats]);
  const teacherSheetEntries = useMemo(() => {
    const pack = allProgressionPacks.find((item) => item.id === teacherPackId);
    const source = pack
      ? pack.chordIds
          .map((id) => CHORD_ITEM_LOOKUP.get(id))
          .filter((entry): entry is ChordLibraryItem => Boolean(entry))
      : CHORD_LIBRARY.filter((entry) =>
          entry.functionContexts.some((context) => context.key === teacherKey)
        );
    return source
      .filter((entry) => teacherSkill === "all" || entry.difficultyTags.includes(teacherSkill))
      .slice(0, 9);
  }, [allProgressionPacks, teacherKey, teacherPackId, teacherSkill]);
  const teacherSheetValidation = useMemo(() => {
    const checks = teacherSheetEntries.map((entry) => ({ entry, validation: validateSoundingHarmony(entry, selectedTuning, capoFret) }));
    return {
      checks,
      pass: checks.filter(({ validation }) => validation.status === "pass").length,
      invalid: checks.filter(({ validation }) => validation.status === "invalid").length,
      unverified: checks.filter(({ validation }) => validation.status === "unverified").length
    };
  }, [capoFret, selectedTuning, teacherSheetEntries]);

  const recommendation = useMemo(() => {
    const practicedIds = new Set(
      Object.entries(practiceStats)
        .filter(([, stats]) => stats.seconds >= 120 || stats.reps >= 8)
        .map(([id]) => id)
    );
    const currentScore = selectedLibraryEntry ? getDifficultyScore(selectedLibraryEntry) : 1;
    return (
      dueReviewEntries[0] ??
      CHORD_LIBRARY.find(
        (entry) =>
          entry.id !== selectedLibraryEntry?.id &&
          !practicedIds.has(entry.id) &&
          getDifficultyScore(entry) <= currentScore + 1
      ) ??
      CHORD_LIBRARY.find(
        (entry) => entry.id !== selectedLibraryEntry?.id && !practicedIds.has(entry.id)
      ) ??
      null
    );
  }, [dueReviewEntries, practiceStats, selectedLibraryEntry]);

  const recentEntries = useMemo(
    () =>
      recentIds
        .map((id) => CHORD_ITEM_LOOKUP.get(id))
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)),
    [recentIds]
  );
  const favoriteEntries = useMemo(
    () =>
      favoriteIds
        .map((id) => CHORD_ITEM_LOOKUP.get(id))
        .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)),
    [favoriteIds]
  );

  const ensureAudioContext = async (): Promise<AudioContext> => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    if (audioContextRef.current.state === "suspended") {
      await audioContextRef.current.resume();
    }
    return audioContextRef.current;
  };

  const trackAudioSource = (source: AudioScheduledSourceNode, onEnded?: () => void) => {
    audioSourcesRef.current.add(source);
    source.addEventListener("ended", () => {
      audioSourcesRef.current.delete(source);
      source.disconnect();
      onEnded?.();
    }, { once: true });
  };

  const stopChordPlayback = () => {
    audioPlaybackGenerationRef.current += 1;
    for (const source of audioSourcesRef.current) {
      try { source.stop(); } catch { /* A source may have ended between the set snapshot and stop call. */ }
    }
    audioSourcesRef.current.clear();
  };

  const playChordTone = async (midi: number) => {
    const ctx = await ensureAudioContext();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
    oscillator.connect(gain); gain.connect(ctx.destination);
    oscillator.start(); oscillator.stop(ctx.currentTime + 0.72);
    trackAudioSource(oscillator, () => gain.disconnect());
  };

  const playChordPreview = async (chord: Chord, mode: "strum" | "arpeggio", voicingId = selectedLibraryId, targetPerformanceTime?: number) => {
    const generation = audioPlaybackGenerationRef.current;
    const ctx = await ensureAudioContext();
    if (generation !== audioPlaybackGenerationRef.current || (ctx.state as string) === "closed") return;
    const registerRatio = Math.pow(2, previewRegister / 12);
    const frequencies = getVoicingFrequencies(chord, capoFret, selectedTuning).map(frequency => frequency * registerRatio);
    if (!frequencies.length) return;

    if (!sampleManifestRef.current) sampleManifestRef.current = await loadGuitarSampleManifest();
    if (generation !== audioPlaybackGenerationRef.current || (ctx.state as string) === "closed") return;

    const midiNotes = frequencies.map((frequency) => Math.round(69 + 12 * Math.log2(frequency / 440)));
    const recordedRoots = midiNotes.map((midiNote) =>
      RECORDED_GUITAR_ROOTS.reduce((closest, candidate) =>
        Math.abs(candidate - midiNote) < Math.abs(closest - midiNote) ? candidate : closest
      )
    );
    const sampleResults = await Promise.all(midiNotes.map((midiNote, index) => {
      const paths = sampleManifestRef.current
        ? selectGuitarSamplePaths(sampleManifestRef.current, {
            voicingId,
            voice: sampleVoice,
            articulation: mode,
            velocity: Math.min(1, sampleVelocity + index * 0.02),
            midi: recordedRoots[index]
          })
        : [sampleVoice === "muted" ? `${SAMPLE_BASE_PATH}/muted.mp3` : `${SAMPLE_BASE_PATH}/clean/${recordedRoots[index]}.mp3`];
      return loadFirstRecordedSample(ctx, paths);
    }));
    if (generation !== audioPlaybackGenerationRef.current || (ctx.state as string) === "closed") return;
    const sampleBuffers = sampleResults.map((result) => result?.buffer ?? null);

    if (sampleBuffers.every((buffer): buffer is AudioBuffer => Boolean(buffer))) {
      const sampleCompensation = audioSampleCompensationGains(sampleBuffers);
      const output = ctx.createBiquadFilter();
      output.type = previewTone === "bass-light" ? "highpass" : "lowpass";
      output.frequency.value = previewTone === "bass-light" ? 180 : previewTone === "warm" ? 1800 : previewTone === "bright" ? 7600 : sampleVoice === "nylon" ? 2600 : sampleVoice === "muted" ? 3200 : 5600;
      output.Q.value = sampleVoice === "nylon" ? 0.65 : 0.35;
      const level = ctx.createGain();
      level.gain.value = Math.max(0.42, Math.min(0.82, 1.35 / Math.sqrt(sampleBuffers.length)));
      output.connect(level); level.connect(ctx.destination);

      const now = targetPerformanceTime === undefined ? ctx.currentTime : Math.max(ctx.currentTime + 0.02, ctx.currentTime + (targetPerformanceTime - performance.now()) / 1000);
      const step = mode === "strum" ? 0.034 : sampleVoice === "picked" ? 0.19 : 0.145;
      const sustain = sampleVoice === "muted" ? 0.28 : mode === "strum" ? 1.35 : 1.8;
      let remaining = sampleBuffers.length;

      sampleBuffers.forEach((buffer, index) => {
        const source = ctx.createBufferSource();
        const noteGain = ctx.createGain();
        const startAt = now + index * step;
        source.buffer = buffer;
        source.playbackRate.value = sampleVoice === "muted"
          ? 0.9 + index * 0.025
          : Math.pow(2, (midiNotes[index] - recordedRoots[index]) / 12);
        noteGain.gain.setValueAtTime(0.0001, startAt);
        const recordedPeak = (sampleVoice === "muted" ? 0.2 : 0.17) * sampleCompensation[index];
        noteGain.gain.exponentialRampToValueAtTime(recordedPeak, startAt + 0.008);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, startAt + sustain);
        source.connect(noteGain);
        noteGain.connect(output);
        trackAudioSource(source, () => {
          noteGain.disconnect();
          remaining -= 1;
          if (remaining === 0) { output.disconnect(); level.disconnect(); }
        });
        source.start(startAt);
        source.stop(startAt + sustain + 0.05);
      });
      const usedFallback = sampleResults.some((result) => result?.path.includes("/clean/") || result?.path.endsWith("/muted.mp3"));
      setSampleStatus(`Recorded ${sampleVoice} ${mode} loaded${usedFallback ? " with bundled fallback" : " from mapped layer"} · ${previewRegister > 0 ? "+12" : previewRegister < 0 ? "-12" : "concert"} · ${previewTone}`);
      return;
    }

    setSampleStatus("Recorded guitar unavailable; using generated fallback");

    const masterGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = previewTone === "bass-light" ? "highpass" : "lowpass";
    filter.frequency.value = previewTone === "bass-light" ? 190 : previewTone === "warm" ? 1250 : previewTone === "bright" ? 5200 : sampleVoice === "nylon" ? 1800 : sampleVoice === "muted" ? 1100 : 3000;
    filter.Q.value = sampleVoice === "nylon" ? 0.7 : 1.15;
    filter.connect(ctx.destination);
    masterGain.connect(filter);
    masterGain.gain.value = 0.0001;

    const now = targetPerformanceTime === undefined ? ctx.currentTime : Math.max(ctx.currentTime + 0.02, ctx.currentTime + (targetPerformanceTime - performance.now()) / 1000);
    const step = mode === "strum" ? 0.035 : sampleVoice === "picked" ? 0.18 : 0.14;
    const sustain = sampleVoice === "muted" ? 0.38 : mode === "strum" ? 1.15 : 1.75;

    const levelMatchedPeak = Math.max(0.12, Math.min(0.26, (sampleVoice === "muted" ? 0.36 : 0.48) / Math.sqrt(frequencies.length)));
    masterGain.gain.exponentialRampToValueAtTime(levelMatchedPeak, now + 0.04);
    masterGain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + sustain + step * frequencies.length
    );

    let remaining = frequencies.length;
    frequencies.forEach((frequency, index) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const startAt = now + index * step;
      osc.type = sampleVoice === "nylon" ? "sine" : mode === "strum" ? "triangle" : "sawtooth";
      osc.frequency.value = frequency;
      noteGain.gain.value = 0.0001;
      osc.connect(noteGain);
      noteGain.connect(masterGain);
      noteGain.gain.exponentialRampToValueAtTime(0.9, startAt + 0.03);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, startAt + sustain);
      trackAudioSource(osc, () => {
        noteGain.disconnect();
        remaining -= 1;
        if (remaining === 0) { masterGain.disconnect(); filter.disconnect(); }
      });
      osc.start(startAt);
      osc.stop(startAt + sustain + 0.05);
    });
  };

  const jumpToChord = (id: string) => {
    const nextEntry = CHORD_ITEM_LOOKUP.get(id);
    if (!nextEntry) return;
    setFilterUndo({ filters: { root: libraryRoot, quality: libraryQuality, inversion: libraryInversion, tag: libraryTag, functionKey: libraryFunctionKey, mode: libraryMode, event: libraryHarmonicEvent, role: libraryFunctionRole, search: librarySearch, fret: fretFilter, strings: stringFilter, bass: bassFilter, topNote: topNoteFilter, noBarre: excludeBarre ? "exclude" : "allow", maxSpan: maxFrettedSpan, collection: activeCollection, packId: activePackId }, selectedId: selectedLibraryId });
    const keyCompatible = analyzeChordFunction({ key: activeHarmonyKey, mode: libraryMode, root: nextEntry.root, quality: nextEntry.quality }).some(fn => fn.available);
    setActiveCollection("all");
    setActivePackId("all");
    setLibraryRoot("any");
    setLibraryQuality("any");
    setLibraryInversion("all");
    setLibraryTag("all");
    setFretFilter("all");
    setStringFilter("all");
    setBassFilter("all");
    setTopNoteFilter("all");
    setExcludeBarre(false);
    setMaxFrettedSpan("all");
    setLibrarySearch("");
    setLibraryHarmonicEvent("all");
    setLibraryFunctionRole("any");
    if (libraryFunctionKey !== "any" && !keyCompatible) setLibraryFunctionKey("any");
    setSelectedLibraryId(nextEntry.id);
  };

  const restoreFilters = (f: LibraryFilters, selectedId: string) => {
    restorePendingRef.current = true;
    setLibraryRoot(f.root); setLibraryQuality(f.quality); setLibraryInversion(f.inversion); setLibraryTag(f.tag as "all" | DifficultyTag);
    setLibraryFunctionKey(f.functionKey as "any" | string); setLibraryMode(f.mode as HarmonyMode); setLibraryHarmonicEvent(f.event as HarmonicEvent | "all"); setLibraryFunctionRole(f.role as "any" | HarmonicRole);
    setLibrarySearch(f.search); setFretFilter(f.fret as typeof fretFilter); setStringFilter(f.strings as typeof stringFilter); setBassFilter((f.bass ?? "all") as BassFilter); setTopNoteFilter((f.topNote ?? "all") as BassFilter); setExcludeBarre(f.noBarre === "exclude"); setMaxFrettedSpan(f.maxSpan as typeof maxFrettedSpan); setActiveCollection(f.collection as typeof activeCollection);
    setActivePackId(allProgressionPacks.some(p => p.id === f.packId) ? f.packId : "all");
    setSelectedLibraryId(CHORD_ITEM_LOOKUP.has(selectedId) ? selectedId : DEFAULT_LIBRARY_ITEM?.id ?? "");
  };
  const saveCurrentSearch = (name: string, filters: LibraryFilters) => {
    const cleanName = name.trim().slice(0, 48); if (!cleanName) return;
    setSavedSearches(previous => [{ id: `user-${Date.now()}`, name: cleanName, filters }, ...previous].slice(0, 20));
  };

  const shareCurrentSearch = async () => {
    const token = createLibraryShareState({
      root: libraryRoot, quality: libraryQuality, inversion: libraryInversion, tag: libraryTag,
      functionKey: libraryFunctionKey, mode: libraryMode, event: libraryHarmonicEvent, role: libraryFunctionRole,
      search: librarySearch, fret: fretFilter, strings: stringFilter, bass: bassFilter, topNote: topNoteFilter,
      noBarre: excludeBarre ? "exclude" : "allow", maxSpan: maxFrettedSpan,
      collection: "all", packId: "all"
    }, selectedLibraryId, tuningId, capoFret, TUNINGS.map((tuning) => tuning.id), PROGRESSION_PACKS.map((pack) => pack.id));
    if (!token) { setShareSearchStatus("This search is too large or contains an unavailable chart; shorten it before sharing."); return; }
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set("workspace", "browse");
    url.searchParams.set("library", token);
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareSearchStatus("Share link copied. It contains search filters, chart, tuning, and capo, but not profile or collection data.");
    } catch {
      setShareSearchStatus(`Copy unavailable; share this link manually: ${url.toString()}`);
    }
  };

  const selectLabChord = (entry: ChordLibraryItem) => {
    const keyCompatible = analyzeChordFunction({ key: activeHarmonyKey, mode: libraryMode, root: entry.root, quality: entry.quality }).some(fn => fn.available);
    jumpToChord(entry.id);
    setWorkspace("lab");
    setLabSelectionNotice(keyCompatible
      ? `Showing ${entry.chord.name}; cleared search, collection, and shape filters. Harmonic key ${activeHarmonyKey} ${libraryMode} is retained.`
      : `Showing ${entry.chord.name}; cleared conflicting filters and key constraint because it has no available function in ${activeHarmonyKey} ${libraryMode}.`);
  };

  const toggleFavorite = (id: string) => {
    setFavoriteIds((previous) =>
      previous.includes(id) ? previous.filter((currentId) => currentId !== id) : [id, ...previous]
    );
  };

  const saveCurrentCustomPack = () => {
    if (!selectedLibraryEntry) return;
    const sourceIds = selectedPack?.chordIds ?? filteredLibraryEntries.map((entry) => entry.id);
    const chordIds = Array.from(new Set([selectedLibraryEntry.id, ...sourceIds])).slice(0, 10);
    const packName = customPackName.trim() || "Custom practice pack";
    const id = `custom-${Date.now()}`;
    setCustomPacks((previous) => [
      {
        id,
        title: packName,
        description: "A saved practice set made from the current Chord Library view.",
        keyCenter: libraryRoot,
        focus: `Custom work on ${libraryRoot} ${libraryQuality} voicings.`,
        chordIds,
        progression: chordIds
          .map((chordId) => CHORD_ITEM_LOOKUP.get(chordId)?.chord.name)
          .filter((name): name is string => Boolean(name)),
        rightHandPattern: customPackPattern,
        custom: true
      },
      ...previous
    ]);
  };

  const saveArrangedTimeline = (pack: ProgressionPack, timeline: ProgressionTimeline) => {
    const alreadyCustom = customPacks.some((item) => item.id === pack.id);
    const id = alreadyCustom ? pack.id : `custom-${Date.now()}`;
    const arrangedPack: CustomPack = { ...pack, id, custom: true, timeline };
    setCustomPacks((previous) => {
      const next = alreadyCustom ? previous.map((item) => item.id === id ? arrangedPack : item) : [arrangedPack, ...previous];
      return next.slice(0, 50);
    });
    setActivePackId(id);
    setPackImportStatus(`Saved timeline for "${pack.title}" to your practice packs.`);
  };

  const saveAudioDraftPack = (title: string, estimates: ChordAudioEstimate[]) => {
    const qualityIds: Record<string, string> = { major: "major", minor: "minor", diminished: "diminished", "dominant 7": "dominant7", "major 7": "major7", "minor 7": "minor7", "sus 2": "sus2", "sus 4": "sus4" };
    const entries = estimates.map((estimate) => CHORD_LIBRARY.find((entry) => entry.root === estimate.root && entry.quality === qualityIds[estimate.quality]));
    const id = `audio-pack-${Date.now()}`;
    const pack: CustomPack = {
      id,
      title: title.slice(0, 80),
      description: "Created from local spectrum estimates; the source recording was not stored.",
      keyCenter: libraryFunctionKey === "any" ? "Unspecified" : libraryFunctionKey,
      focus: "Review each tentative chord by ear before relying on the progression.",
      chordIds: entries.map((entry) => entry?.id ?? "").slice(0, 40),
      progression: estimates.map((estimate) => estimate.symbol).slice(0, 40),
      rightHandPattern: customPackPattern,
      custom: true
    };
    setCustomPacks((current) => [pack, ...current].slice(0, 50));
    setActivePackId(id);
    setWorkspace("browse");
    setPackImportStatus(`Saved "${pack.title}" with ${pack.progression.length} tentative chord steps. Unmatched steps remain in the pack for review.`);
  };

  const snapshotStudent = (id: string, name: string): StudentProfile => snapshotProfile(id, name, {
    favorites: favoriteIds,
    recents: recentIds,
    practiceStats,
    earEvidence,
    userNotes,
    stringMistakes,
    instrumentProfile,
    learningState
  });

  const saveStudentProfile = () => {
    const name = newStudentName.trim() || `Student ${studentProfiles.length + 1}`;
    const id = `student-${Date.now()}`;
    const profile = snapshotStudent(id, name);
    setStudentProfiles((previous) => [profile, ...previous]);
    setActiveStudentId(id);
    setNewStudentName("");
  };

  const loadStudentProfile = (id: string) => {
    const current = studentProfiles.find((profile) => profile.id === activeStudentId);
    if (current) {
      setStudentProfiles((previous) => previous.map((profile) => profile.id === activeStudentId ? snapshotStudent(activeStudentId, profile.name) : profile));
    }
    const next = studentProfiles.find((profile) => profile.id === id);
    if (!next) return;
    setActiveStudentId(id);
    setFavoriteIds(next.favorites);
    setRecentIds(next.recents);
    setPracticeStats(next.practiceStats);
    setEarEvidence(normalizeEarEvidence(next.earEvidence));
    setUserNotes(next.userNotes);
    setStringMistakes(next.stringMistakes ?? {});
    setInstrumentProfile({ ...DEFAULT_INSTRUMENT_PROFILE, ...next.instrumentProfile });
    setTuningId((next.instrumentProfile?.tuningId ?? "standard") as TuningId);
    setLearningState(normalizeLearningState(next.learningState ?? {
      handPreference: next.learningPreferences,
      goals: next.learningGoals,
      composerRoles: next.learningComposerRoles
    }));
  };

  const updateInstrumentProfile = (patch: Partial<InstrumentProfile>) => {
    setInstrumentProfile((previous) => ({ ...previous, ...patch, updatedAt: new Date().toISOString() }));
    if (patch.tuningId) setTuningId(patch.tuningId as TuningId);
  };

  const createAssignment = () => {
    const title = newAssignmentTitle.trim();
    if (!title) return;
    const chordIds = selectedPack?.chordIds ?? teacherSheetEntries.map((entry) => entry.id);
    const now = new Date().toISOString();
    setTeacherAssignments((previous) => [{ id: `assignment-${Date.now()}`, studentId: activeStudentId, title, description: `${chordIds.length} chord voicings from the current library filter.`, chordIds, dueAt: newAssignmentDueAt ? new Date(`${newAssignmentDueAt}T23:59:59`).toISOString() : undefined, teacherComments: newAssignmentComment.trim() || undefined, feedbackHistory: [], updatedAt: now }, ...previous]);
    setNewAssignmentTitle("");
    setNewAssignmentDueAt("");
    setNewAssignmentComment("");
  };

  const toggleAssignment = (assignment: TeacherAssignment) => {
    const now = new Date().toISOString();
    setTeacherAssignments((previous) => previous.map((item) => item.id === assignment.id ? { ...item, completedAt: item.completedAt ? undefined : now, updatedAt: now } : item));
  };

  const deleteAssignment = (id: string) => {
    setTeacherAssignments((previous) => previous.filter((assignment) => assignment.id !== id));
  };

  const updateAssignmentComment = (assignment: TeacherAssignment, teacherComments: string) => {
    const now = new Date().toISOString();
    setTeacherAssignments((previous) => previous.map((item) => item.id === assignment.id ? { ...item, teacherComments: teacherComments.slice(0, 1000), updatedAt: now } : item));
  };

  const addAssignmentFeedback = (assignment: TeacherAssignment) => {
    const body = feedbackDrafts[assignment.id]?.trim();
    if (!body) return;
    const now = new Date().toISOString();
    setTeacherAssignments((previous) => previous.map((item) => item.id === assignment.id ? { ...item, feedbackHistory: [...(item.feedbackHistory ?? []), { id: `feedback-${Date.now()}`, body: body.slice(0, 500), author: "Current teacher", createdAt: now }].slice(-20), updatedAt: now } : item));
    setFeedbackDrafts((previous) => ({ ...previous, [assignment.id]: "" }));
  };

  const exportTeacherPacks = () => {
    const payload = createProgressionPackExport(customPacks, CHORD_LIBRARY);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "chord-hero-teacher-packs.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const importTeacherPacks = (file: File) => {
    if (file.size > 256_000) {
      setPackImportStatus("Import rejected: progression-pack files are limited to 256 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = importProgressionPacks(JSON.parse(String(reader.result)), CHORD_LIBRARY);
        if (imported.error) throw new Error(imported.error);
        setCustomPacks((previous) => [...imported.packs, ...previous].slice(0, 50));
        setPackImportStatus(`${imported.packs.length} pack${imported.packs.length === 1 ? "" : "s"} imported${imported.migratedLegacy ? " from the legacy array format" : ""}. ${imported.unresolvedCount ? `${imported.unresolvedCount} chord reference${imported.unresolvedCount === 1 ? " needs" : "s need"} review and were preserved.` : "All chord references mapped."}`);
      } catch {
        setPackImportStatus("Teacher pack import failed: choose a supported Chord Hero JSON export.");
      }
    };
    reader.readAsText(file);
  };

  const evaluateMidiNotes = (notes: Set<number>) => {
    const target = earTargetRef.current;
    if (!target) return;
    if (midiRecognitionTargetRef.current === `${target.entry.id}:${target.prompt}`) return;
    if (notes.size === 1) {
      const note = noteAt([...notes][0] % 12);
      const correctRoot = note === target.entry.root;
      setEarAnswer(note);
      setEarResult(correctRoot
        ? target.prompt === "chord" ? "Root identified; play the full chord to complete recognition." : target.prompt === "inversion" ? "Root identified; add the full voicing so MIDI can hear the bass position." : "Root identified; use the answer choices to identify its function."
        : `Root-note fallback: try ${target.entry.root}`);
      return;
    }
    const expected = getPitchClasses(target.entry.chord, selectedTuning, capoFret);
    const pitches = new Set([...notes].map((note) => note % 12));
    const matches = expected.size === pitches.size && [...expected].every((note) => pitches.has(note));
    if (matches && target.prompt === "chord") {
      const attemptKey = `${target.entry.id}:chord`;
      if (midiRecognitionTargetRef.current !== attemptKey) {
        midiRecognitionTargetRef.current = attemptKey;
        setEarEvidence(previous => recordEarEvidence(previous, target.entry.id, "chord", true));
      }
      setEarAnswer(target.entry.chord.name);
      setEarResult("Correct polyphonic chord");
    } else if (matches && target.prompt === "inversion") {
      const heardBass = inversionLabelForBass(target.entry, Math.min(...notes) % 12, capoFret);
      const expectedBass = chordInversionLabel(target.entry, selectedTuning, capoFret);
      if (heardBass === expectedBass) answerEarTraining(expectedBass);
      else setEarResult(`MIDI bass suggests ${heardBass}; listen for ${expectedBass}.`);
    } else if (matches) {
      setEarResult("Chord tones match; choose an answer above to record function recognition.");
    } else {
      setEarResult(`MIDI heard ${pitches.size} pitch classes; add or release notes to match the voicing.`);
    }
  };

  const connectMidi = async () => {
    const midiNavigator = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
    if (!midiNavigator.requestMIDIAccess) {
      setMidiStatus("Web MIDI is not supported in this browser");
      return;
    }
    try {
      midiCleanupRef.current?.();
      const access = await midiNavigator.requestMIDIAccess();
      const handleMessage = (event: MIDIMessageEvent) => {
        if (!event.data) return;
        const [status, note, velocity] = event.data;
        const isNoteOn = (status & 0xf0) === 0x90 && velocity > 0;
        const isNoteOff = (status & 0xf0) === 0x80 || ((status & 0xf0) === 0x90 && velocity === 0);
        if (!Number.isFinite(note) || (!isNoteOn && !isNoteOff)) return;
        if (isNoteOn) midiHeldNotesRef.current.add(note);
        if (isNoteOff) midiHeldNotesRef.current.delete(note);
        const held = [...midiHeldNotesRef.current].sort((left, right) => left - right);
        setMidiHeldNotes(held);
        setMidiStatus(`Held MIDI notes: ${held.length ? held.map((item) => `${noteAt(item % 12)}${Math.floor(item / 12) - 1}`).join(", ") : "none"}`);
        if (isNoteOn) evaluateMidiNotes(midiHeldNotesRef.current);
      };
      access.inputs.forEach((input) => { input.onmidimessage = handleMessage; });
      midiCleanupRef.current = () => access.inputs.forEach((input) => { input.onmidimessage = null; });
      setMidiStatus(`${access.inputs.size} MIDI input${access.inputs.size === 1 ? "" : "s"} connected`);
    } catch {
      setMidiStatus("MIDI permission was not granted");
    }
  };

  const clearMidiNotes = () => {
    midiHeldNotesRef.current.clear();
    setMidiHeldNotes([]);
    setMidiStatus("MIDI notes cleared");
  };

  const playEarContext = async (entry: ChordLibraryItem, fn: HarmonicFunction | null) => {
    const tonicEntry = CHORD_LIBRARY.find((candidate) => analyzeChordFunction({ key: activeHarmonyKey, mode: libraryMode, root: candidate.root, quality: candidate.quality, requestedRole: libraryMode === "major" ? "I" : "i" }).some((candidateFunction) => candidateFunction.available));
    if (tonicEntry) await playChordPreview(tonicEntry.chord, "strum", tonicEntry.id);
    window.setTimeout(() => { void playChordPreview(entry.chord, "arpeggio", entry.id); }, fn ? 520 : 180);
  };

  const addPracticeRep = (id: string) => {
    setPracticeStats((previous) => ({
      ...previous,
      [id]: {
        ...previous[id],
        seconds: previous[id]?.seconds ?? 0,
        reps: (previous[id]?.reps ?? 0) + 1,
        trackedAttempts: (previous[id]?.trackedAttempts ?? 0) + 1,
        cleanReps: (previous[id]?.cleanReps ?? 0) + 1,
        misses: previous[id]?.misses ?? 0,
        nextReviewAt: previous[id]?.nextReviewAt,
        strength: previous[id]?.strength ?? 1
      }
    }));
  };

  const scheduleReview = (id: string, rating: "again" | "good" | "easy") => {
    const hours = rating === "again" ? 4 : rating === "good" ? 24 : 72;
    setPracticeStats((previous) => {
      const current = previous[id] ?? { seconds: 0, reps: 0, misses: 0, strength: 1 };
      return {
        ...previous,
        [id]: {
          ...current,
          seconds: current.seconds,
          reps: current.reps + 1,
          trackedAttempts: (current.trackedAttempts ?? 0) + 1,
          cleanReps: (current.cleanReps ?? 0) + (rating === "again" ? 0 : 1),
          misses: (current.misses ?? 0) + (rating === "again" ? 1 : 0),
          strength: Math.max(1, (current.strength ?? 1) + (rating === "easy" ? 2 : rating === "good" ? 1 : -1)),
          nextReviewAt: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
        }
      };
    });
  };

  const updateUserNote = (id: string, note: string) => {
    setUserNotes((previous) => ({ ...previous, [id]: note }));
  };

  const recordChartFeedback = (category: ChartFeedbackCategory) => {
    if (!selectedLibraryEntry) return;
    setChartFeedback((previous) => addChartFeedback(previous, selectedLibraryEntry.id, category, CHORD_LIBRARY_ID_SET));
  };

  const submitChartIssueReport = () => {
    if (!selectedLibraryEntry) return;
    const note = chartIssueNote.trim();
    if (note.length < 8) { setChartIssueStatus("Add at least eight characters describing the issue."); return; }
    const report: ChartIssueReport = {
      id: `issue-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      chordId: selectedLibraryEntry.id,
      category: chartIssueCategory,
      note,
      tuning: selectedTuning.label,
      capo: capoFret,
      createdAt: new Date().toISOString()
    };
    setChartIssueReports((previous) => addChartIssueReport(previous, report, CHORD_LIBRARY_ID_SET));
    recordChartFeedback(chartIssueCategory);
    setChartIssueNote("");
    setChartIssueStatus("Added locally. Use Send to reviewers if you want to submit this note to the authenticated shared review queue.");
  };

  const sendChartIssueReport = async (report: ChartIssueReport) => {
    if (!profileSyncConfig.baseURL || !profileSyncConfig.accountID || !profileSyncToken) { setChartIssueStatus("Connect the configured sync account before sending. The report remains local."); return; }
    try {
      const response = await fetch(`${profileSyncConfig.baseURL.replace(/\/+$/, "")}/community/chords/reports`, {
        method: "POST",
        headers: { "x-account-id": profileSyncConfig.accountID, authorization: `Bearer ${profileSyncToken}`, "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ chordId: report.chordId, category: report.category, note: report.note, tuning: report.tuning, capo: report.capo, partialCapo: partialCapoOffsets })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `Review service returned ${response.status}.`);
      setSubmittedIssueIds((current) => [...new Set([...current, report.id])].slice(-250));
      setChartIssueStatus("Report sent to the authenticated reviewer queue. The shared chart itself was not modified.");
    } catch (error) { setChartIssueStatus(error instanceof Error ? error.message : "Could not send the report. It remains stored locally."); }
  };

  const downloadChartIssueReports = () => {
    const reports = normalizeChartIssueReports(chartIssueReports, CHORD_LIBRARY_ID_SET);
    if (!reports.length) { setChartIssueStatus("There are no chart reports to export yet."); return; }
    const packet = { schemaVersion: 1, kind: "chord-hero-chart-issue-reports", exportedAt: new Date().toISOString(), reports };
    const blobUrl = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = "chord-hero-chart-issue-reports.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    setChartIssueStatus(`${reports.length} local report${reports.length === 1 ? "" : "s"} exported.`);
  };

  const openCoverageFamily = (root: string, quality: string) => {
    setActiveCollection("all");
    setActivePackId("all");
    setLibraryRoot(root);
    setLibraryQuality(quality);
    setLibraryInversion("all");
    setLibrarySearch("");
  };

  const logStringMistake = (id: string, stringIndex: number) => {
    setStringMistakes((previous) => ({
      ...previous,
      [id]: [...(previous[id] ?? []), stringIndex]
    }));
  };

  const startEarTraining = (prompt: "chord" | "function" | "inversion") => {
    midiRecognitionTargetRef.current = "";
    const basePool = filteredLibraryEntries.length ? filteredLibraryEntries : CHORD_LIBRARY;
    const inversionPool = prompt === "inversion" ? basePool.filter((candidate) => chordInversionLabel(candidate, selectedTuning, capoFret) !== "Root position") : basePool;
    const pool = inversionPool.length ? inversionPool : basePool;
    const entry = pool[Math.floor(Math.random() * pool.length)];
    const fn = analyzeChordFunction({ key: activeHarmonyKey, mode: libraryMode, root: entry.root, quality: entry.quality }).find((candidate) => candidate.available) ?? null;
    const correct = prompt === "chord" ? entry.chord.name : prompt === "inversion" ? chordInversionLabel(entry, selectedTuning, capoFret) : fn?.role ?? entry.functionContexts[0]?.roles[0] ?? "I";
    const distractors =
      prompt === "chord"
        ? CHORD_LIBRARY.map((candidate) => candidate.chord.name)
        : prompt === "inversion"
          ? chordInversionOptions(entry.quality)
          : getConfusableRoles(fn?.role ?? "I", libraryMode, earMisses);
    const options = Array.from(new Set(distractors))
      .filter((option) => option !== correct)
      .slice(0, 3);
    const shuffled = [correct, ...options].sort(() => Math.random() - 0.5);
    const nextTarget = { entry, prompt, options: shuffled, function: fn, referenceRoles: fn ? [libraryMode === "major" ? "I" : "i", fn.role] : [] };
    earTargetRef.current = nextTarget;
    setEarTarget(nextTarget);
    setEarAnswer("");
    setEarResult("");
    void playEarContext(entry, fn);
  };

  const answerEarTraining = (answer: string) => {
    if (!earTarget) return;
    const attemptKey = `${earTarget.entry.id}:${earTarget.prompt}`;
    if (midiRecognitionTargetRef.current === attemptKey) return;
    const correct = earTarget.prompt === "chord" ? earTarget.entry.chord.name : earTarget.prompt === "inversion" ? chordInversionLabel(earTarget.entry, selectedTuning, capoFret) : earTarget.function?.role ?? "I";
    const isCorrect = answer === correct;
    setEarAnswer(answer);
    midiRecognitionTargetRef.current = attemptKey;
    setEarEvidence(previous => recordEarEvidence(previous, earTarget.entry.id, earTarget.prompt, isCorrect));
    if (isCorrect) setEarResult("Correct");
    else {
      setEarMisses((previous) => ({ ...previous, [correct]: (previous[correct] ?? 0) + 1 }));
      setEarResult(`Listen again: ${correct}`);
    }
  };

  const runProgressionAnalysis = () => {
    setProgressionAnalysis(analyzeProgression(progressionInput, activeHarmonyKey, libraryMode));
  };

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sharedSearch = parseLibraryShareState(params.get("library"), TUNINGS.map((tuning) => tuning.id), PROGRESSION_PACKS.map((pack) => pack.id));
      if (sharedSearch) {
        const f = sharedSearch.filters;
        setLibraryRoot(f.root); setLibraryQuality(f.quality); setLibraryInversion(f.inversion); setLibraryTag(f.tag as "all" | DifficultyTag);
        setLibraryFunctionKey(f.functionKey); setLibraryMode(f.mode as HarmonyMode); setLibraryHarmonicEvent(f.event as HarmonicEvent | "all"); setLibraryFunctionRole(f.role as "any" | HarmonicRole);
        setLibrarySearch(f.search); setFretFilter(f.fret as typeof fretFilter); setStringFilter(f.strings as typeof stringFilter); setBassFilter(f.bass as BassFilter); setTopNoteFilter(f.topNote as BassFilter);
        setExcludeBarre(f.noBarre === "exclude"); setMaxFrettedSpan(f.maxSpan as typeof maxFrettedSpan); setActiveCollection("all"); setActivePackId("all");
        setSelectedLibraryId(sharedSearch.selectedId); setTuningId(sharedSearch.tuningId as TuningId); setCapoFret(sharedSearch.capo);
        setWorkspace("browse");
      }
      const requestedWorkspace = params.get("workspace");
      if (requestedWorkspace && ["browse", "focus", "practice", "compare", "tools", "lab"].includes(requestedWorkspace)) {
        setWorkspace(requestedWorkspace as LibraryWorkspace);
      }
      const storedFavorites = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      const storedRecents = window.localStorage.getItem(RECENTS_STORAGE_KEY);
      const storedCustomPacks = window.localStorage.getItem(CUSTOM_PACKS_STORAGE_KEY);
      const storedPracticeStats = window.localStorage.getItem(PRACTICE_STATS_STORAGE_KEY);
      const storedUserNotes = window.localStorage.getItem(USER_NOTES_STORAGE_KEY);
      const storedStringMistakes = window.localStorage.getItem(STRING_MISTAKES_STORAGE_KEY);
      const storedEarMisses = window.localStorage.getItem(EAR_MISSES_STORAGE_KEY);
      const storedEarEvidence = window.localStorage.getItem(EAR_EVIDENCE_STORAGE_KEY);
      const storedTransitionLog = window.localStorage.getItem(TRANSITION_LOG_KEY);
      const storedProfiles = window.localStorage.getItem(STUDENT_PROFILES_STORAGE_KEY);
      const storedAssignments = window.localStorage.getItem(TEACHER_ASSIGNMENTS_STORAGE_KEY);
      const storedDisplaySettings = window.localStorage.getItem(DISPLAY_SETTINGS_STORAGE_KEY);
      const storedChordOverrides = window.localStorage.getItem(CHORD_OVERRIDES_KEY);
      const storedLearningState = window.localStorage.getItem(LEARNING_STATE_STORAGE_KEY);
      const storedChartFeedback = window.localStorage.getItem(CHART_FEEDBACK_STORAGE_KEY);
      const storedChartIssueReports = window.localStorage.getItem(CHART_ISSUE_REPORTS_STORAGE_KEY);
      const storedPersonalShapeRatings = window.localStorage.getItem(PERSONAL_SHAPE_RATINGS_STORAGE_KEY);
      const storedPartialCapo = window.localStorage.getItem(PARTIAL_CAPO_STORAGE_KEY);
      if (storedFavorites) {
        setFavoriteIds(JSON.parse(storedFavorites));
      }
      if (storedRecents) {
        setRecentIds(JSON.parse(storedRecents));
      }
      if (storedCustomPacks) {
        const migrated = importProgressionPacks(JSON.parse(storedCustomPacks), CHORD_LIBRARY, "stored");
        setCustomPacks(migrated.packs);
      }
      if (storedPracticeStats) {
        setPracticeStats(normalizePracticeStats(JSON.parse(storedPracticeStats)));
      }
      if (storedUserNotes) {
        setUserNotes(JSON.parse(storedUserNotes));
      }
      if (storedStringMistakes) {
        setStringMistakes(JSON.parse(storedStringMistakes));
      }
      if (storedEarMisses) setEarMisses(JSON.parse(storedEarMisses));
      if (storedEarEvidence) setEarEvidence(normalizeEarEvidence(JSON.parse(storedEarEvidence)));
      if (storedTransitionLog) setTransitionEvidenceLog(validateTransitionLog(JSON.parse(storedTransitionLog)));
      if (storedProfiles) {
        const parsed = JSON.parse(storedProfiles) as Partial<StudentProfile>[];
        setStudentProfiles(parsed.filter((profile): profile is Partial<StudentProfile> & Pick<StudentProfile, "id"> => Boolean(profile?.id)).map((profile) => normalizeStudentProfile(profile)));
      }
      if (storedAssignments) {
        const parsed = JSON.parse(storedAssignments) as unknown;
        setTeacherAssignments(Array.isArray(parsed) ? parsed.map(normalizeTeacherAssignment).filter((assignment): assignment is TeacherAssignment => Boolean(assignment)) : []);
      }
      if (storedDisplaySettings) {
        const parsed = JSON.parse(storedDisplaySettings);
        const value = parsed && typeof parsed === "object" ? parsed : {};
        setDisplaySettings({ ...value, handedness: value.handedness === "left" ? "left" : "right", highContrast: value.highContrast === true, largeCharts: value.largeCharts === true, simplifiedCharts: value.simplifiedCharts === true, chartScale: [0.85, 1, 1.15, 1.3].includes(value.chartScale) ? value.chartScale : 1, spelling: normalizeNoteSpelling(value.spelling) });
      }
      if (storedChordOverrides) setChordOverrides(validateChordOverrides(JSON.parse(storedChordOverrides)));
      if (storedLearningState) setLearningState(normalizeLearningState(JSON.parse(storedLearningState)));
      if (storedChartFeedback) setChartFeedback(normalizeChartFeedback(JSON.parse(storedChartFeedback), CHORD_LIBRARY_ID_SET));
      if (storedChartIssueReports) setChartIssueReports(normalizeChartIssueReports(JSON.parse(storedChartIssueReports), CHORD_LIBRARY_ID_SET));
      if (storedPersonalShapeRatings) setPersonalShapeRatings(normalizePersonalShapeRatings(JSON.parse(storedPersonalShapeRatings), CHORD_LIBRARY_ID_SET));
      if (storedPartialCapo) setPartialCapoOffsets(normalizePartialCapoOffsets(JSON.parse(storedPartialCapo), 7));
    } catch {
      // Ignore storage failures and keep the UI usable.
    } finally {
      setStorageHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (workspace !== "tools" || window.location.hash !== "#library-tool-workspace") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("library-tool-workspace")?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [workspace]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(CHORD_OVERRIDES_KEY, JSON.stringify(chordOverrides)); } catch { /* Keep edits available for this session when storage is full. */ }
  }, [chordOverrides, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(CHART_FEEDBACK_STORAGE_KEY, JSON.stringify(normalizeChartFeedback(chartFeedback, CHORD_LIBRARY_ID_SET))); } catch { /* Keep feedback available for this session when storage is full. */ }
  }, [chartFeedback, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(CHART_ISSUE_REPORTS_STORAGE_KEY, JSON.stringify(normalizeChartIssueReports(chartIssueReports, CHORD_LIBRARY_ID_SET))); } catch { /* Keep reports in memory if local storage is full. */ }
  }, [chartIssueReports, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(PERSONAL_SHAPE_RATINGS_STORAGE_KEY, JSON.stringify(normalizePersonalShapeRatings(personalShapeRatings, CHORD_LIBRARY_ID_SET))); } catch { /* Keep personal fit ratings available for this session when storage is full. */ }
  }, [personalShapeRatings, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(PARTIAL_CAPO_STORAGE_KEY, JSON.stringify(normalizePartialCapoOffsets(partialCapoOffsets, 7))); } catch { /* Keep capo offsets available for this session. */ }
  }, [baseSelectedTuning.strings.length, partialCapoOffsets, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [favoriteIds, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(RECENTS_STORAGE_KEY, JSON.stringify(recentIds));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [recentIds, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(CUSTOM_PACKS_STORAGE_KEY, JSON.stringify(createProgressionPackExport(customPacks, CHORD_LIBRARY)));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [customPacks, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(PRACTICE_STATS_STORAGE_KEY, JSON.stringify(practiceStats));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [practiceStats, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(USER_NOTES_STORAGE_KEY, JSON.stringify(userNotes));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [storageHydrated, userNotes]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(STUDENT_PROFILES_STORAGE_KEY, JSON.stringify(studentProfiles));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [storageHydrated, studentProfiles]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(STRING_MISTAKES_STORAGE_KEY, JSON.stringify(stringMistakes));
    } catch {
      // Ignore storage failures and keep the UI usable.
    }
  }, [storageHydrated, stringMistakes]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(LEARNING_STATE_STORAGE_KEY, JSON.stringify(learningState)); } catch { /* Keep guided practice usable when storage is unavailable. */ }
  }, [learningState, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(EAR_MISSES_STORAGE_KEY, JSON.stringify(earMisses)); } catch { /* Keep ear training usable when storage is unavailable. */ }
  }, [earMisses, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(EAR_EVIDENCE_STORAGE_KEY, JSON.stringify(normalizeEarEvidence(earEvidence))); } catch { /* Keep ear evidence available in this session if storage is unavailable. */ }
  }, [earEvidence, storageHydrated]);

  useEffect(() => {
    const refreshTransitionEvidence = (event?: Event) => {
      if (event instanceof CustomEvent) setTransitionEvidenceLog(validateTransitionLog(event.detail));
      else {
        try { setTransitionEvidenceLog(validateTransitionLog(JSON.parse(window.localStorage.getItem(TRANSITION_LOG_KEY) ?? "[]"))); } catch { setTransitionEvidenceLog([]); }
      }
    };
    window.addEventListener("chord-hero-transition-log-change", refreshTransitionEvidence);
    return () => window.removeEventListener("chord-hero-transition-log-change", refreshTransitionEvidence);
  }, []);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      window.localStorage.setItem(TEACHER_ASSIGNMENTS_STORAGE_KEY, JSON.stringify(teacherAssignments));
      window.localStorage.setItem(DISPLAY_SETTINGS_STORAGE_KEY, JSON.stringify(displaySettings));
    } catch {
      // Keep the library usable when storage is unavailable.
    }
  }, [displaySettings, storageHydrated, teacherAssignments]);

  useEffect(() => {
    earTargetRef.current = earTarget;
  }, [earTarget]);

  useEffect(() => () => {
    midiCleanupRef.current?.();
    stopChordPlayback();
    if (audioContextRef.current && audioContextRef.current.state !== "closed") void audioContextRef.current.close();
  }, []);

  const applyCloudState = (state: StudentCloudState) => {
    const profiles = state.profiles.map((profile) => normalizeStudentProfile(profile));
    setStudentProfiles(profiles);
    setTeacherAssignments(state.assignments);
    const active = profiles.find((profile) => profile.id === activeStudentId);
    if (!active) return;
    setFavoriteIds(active.favorites);
    setRecentIds(active.recents);
    setPracticeStats(active.practiceStats);
    setEarEvidence(normalizeEarEvidence(active.earEvidence));
    setUserNotes(active.userNotes);
    setStringMistakes(active.stringMistakes);
    setInstrumentProfile(active.instrumentProfile);
    setTuningId(active.instrumentProfile.tuningId as TuningId);
    setLearningState(normalizeLearningState(active.learningState ?? {
      handPreference: active.learningPreferences,
      goals: active.learningGoals,
      composerRoles: active.learningComposerRoles
    }));
  };
  applyCloudStateRef.current = applyCloudState;

  useEffect(() => {
    if (!storageHydrated) return;
    const { baseURL, libraryID, accountID } = profileSyncConfig;
    if (!baseURL || !libraryID || !accountID || !profileSyncToken) {
      profileSyncClientRef.current = null;
      setProfileSyncRole("");
      setSyncStatus("local");
      setSyncMessage("Profiles stay local until you enter the configured account token.");
      profileSyncReadyRef.current = true;
      return;
    }
    const client = createStudentProfileSyncClient(baseURL, libraryID, accountID, profileSyncToken);
    profileSyncClientRef.current = client;
    setSyncStatus("syncing");
    setSyncMessage("Pulling the latest student profile and assignments...");
    void client.pull().then((envelope) => {
      const remote = normalizeStudentCloudState(envelope.state);
      const merged = envelope.accessRole === "viewer" ? remote : mergeStudentCloudStates(syncCloudStateRef.current ?? remote, remote);
      setProfileSyncRole(envelope.accessRole ?? "");
      profileSyncRevisionRef.current = envelope.revision;
      profileSyncLastSignatureRef.current = JSON.stringify(merged);
      applyCloudStateRef.current(merged);
      setSyncStatus("synced");
      setSyncMessage(envelope.accessRole === "viewer" ? `View-only profile · synced ${new Date(envelope.updatedAt).toLocaleTimeString()}` : `Synced ${new Date(envelope.updatedAt).toLocaleTimeString()}`);
    }).catch(() => {
      profileSyncLastSignatureRef.current = syncCloudSignatureRef.current;
      setSyncStatus(navigator.onLine ? "error" : "offline");
      setSyncMessage("Cloud sync unavailable; changes remain safely local.");
    }).finally(() => {
      profileSyncReadyRef.current = true;
    });
  }, [profileSyncConfig, profileSyncToken, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated || !profileSyncReadyRef.current || !profileSyncClientRef.current || profileSyncRole === "viewer") return;
    if (!navigator.onLine) {
      setSyncStatus("offline");
      setSyncMessage("Offline; changes will sync when the connection returns.");
      return;
    }
    if (profileSyncLastSignatureRef.current === syncCloudSignature) return;
    if (profileSyncTimerRef.current) window.clearTimeout(profileSyncTimerRef.current);
    profileSyncTimerRef.current = window.setTimeout(() => {
      const client = profileSyncClientRef.current;
      if (!client) return;
      setSyncStatus("syncing");
      setSyncMessage("Saving profile changes...");
      const state = syncCloudStateRef.current;
      if (!state) return;
      void client.push(state, profileSyncRevisionRef.current).then((envelope) => {
        profileSyncRevisionRef.current = envelope.revision;
        setProfileSyncRole(envelope.accessRole ?? "");
        profileSyncLastSignatureRef.current = syncCloudSignatureRef.current;
        setSyncStatus("synced");
        setSyncMessage(`Synced ${new Date(envelope.updatedAt).toLocaleTimeString()}`);
      }).catch((error: Error & { conflict?: { revision: number; state: StudentCloudState } }) => {
        if (error.conflict) {
          const merged = mergeStudentCloudStates(syncCloudStateRef.current ?? normalizeStudentCloudState(error.conflict.state), normalizeStudentCloudState(error.conflict.state));
          profileSyncRevisionRef.current = error.conflict.revision;
          profileSyncLastSignatureRef.current = JSON.stringify(merged);
          applyCloudStateRef.current(merged);
        }
        setSyncStatus("error");
        setSyncMessage("Sync conflict or network error; local changes were retained.");
      });
    }, 900);
    return () => {
      if (profileSyncTimerRef.current) window.clearTimeout(profileSyncTimerRef.current);
    };
  }, [profileSyncRole, storageHydrated, syncCloudSignature, syncCloudState]);

  useEffect(() => {
    const handleOnline = () => {
      profileSyncLastSignatureRef.current = "";
      setSyncStatus(profileSyncClientRef.current ? "syncing" : "local");
      setSyncMessage("Connection restored; preparing profile sync...");
    };
    const handleOffline = () => {
      setSyncStatus("offline");
      setSyncMessage("Offline; changes will remain local.");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!selectedLibraryEntry) return;
    setRecentIds((previous) => [
      selectedLibraryEntry.id,
      ...previous.filter((id) => id !== selectedLibraryEntry.id)
    ].slice(0, 8));
  }, [selectedLibraryEntry]);

  useEffect(() => {
    if (!availableRoots.length) return;
    if (!availableRoots.includes(libraryRoot)) {
      setLibraryRoot("any");
    }
  }, [availableRoots, libraryRoot]);

  useEffect(() => {
    if (!availableLibraryQualities.length) return;
    if (!availableLibraryQualities.some((option) => option.value === libraryQuality)) {
      setLibraryQuality(availableLibraryQualities[0]?.value ?? "");
    }
  }, [availableLibraryQualities, libraryQuality]);

  useEffect(() => {
    if (!availableInversionOptions.some((option) => option.value === libraryInversion)) {
      setLibraryInversion("all");
    }
  }, [availableInversionOptions, libraryInversion]);

  useEffect(() => {
    if (!storageHydrated || savedSearchesHydrated) return;
    try { setSavedSearches(validateSavedSearches(JSON.parse(localStorage.getItem(SAVED_SEARCHES_KEY) ?? "[]"), allProgressionPacks.map(p => p.id))); } catch { setSavedSearches([]); }
    setSavedSearchesHydrated(true);
  }, [allProgressionPacks, savedSearchesHydrated, storageHydrated]);
  useEffect(() => { if (!savedSearchesHydrated) return; try { localStorage.setItem(SAVED_SEARCHES_KEY,JSON.stringify(savedSearches.slice(0,20))); } catch { /* Keep the local in-memory preset list usable. */ } }, [savedSearches, savedSearchesHydrated]);

  useEffect(() => {
    if (deferredLibrarySearch !== librarySearch.trim().toLowerCase()) return;
    if (restorePendingRef.current) { restorePendingRef.current = false; return; }
    if (!filteredLibraryEntries.length) {
      if (selectedLibraryId) setSelectedLibraryId("");
      return;
    }
    if (!filteredLibraryEntries.some((entry) => entry.id === selectedLibraryId)) {
      setSelectedLibraryId(filteredLibraryEntries[0]?.id ?? "");
    }
  }, [deferredLibrarySearch, filteredLibraryEntries, librarySearch, selectedLibraryId]);

  useEffect(() => {
    setVoicingLimit(MAX_VISIBLE_VOICINGS);
  }, [bassFilter, deferredLibrarySearch, excludeBarre, fretFilter, libraryFunctionKey, libraryFunctionRole, libraryInversion, libraryQuality, libraryRoot, libraryTag, maxFrettedSpan, stringFilter, topNoteFilter]);

  useEffect(() => {
    if (!comparisonCandidates.some((entry) => entry.id === compareChordId)) {
      setCompareChordId(comparisonCandidates[0]?.id ?? "");
    }
  }, [compareChordId, comparisonCandidates]);

  useEffect(() => {
    if (!comparisonCandidates.some((entry) => entry.id === thirdCompareChordId)) {
      setThirdCompareChordId(comparisonCandidates[1]?.id ?? comparisonCandidates[0]?.id ?? "");
    }
  }, [comparisonCandidates, thirdCompareChordId]);

  useEffect(() => {
    if (!activeTimerId) return;
    const interval = window.setInterval(() => {
      setPracticeStats((previous) => ({
        ...previous,
        [activeTimerId]: {
          ...previous[activeTimerId],
          seconds: (previous[activeTimerId]?.seconds ?? 0) + 1,
          reps: previous[activeTimerId]?.reps ?? 0
        }
      }));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTimerId]);

  useEffect(() => {
    setActiveTimerId(null);
  }, [selectedLibraryEntry?.id]);

  useEffect(() => {
    setSelectedChartContact(null);
  }, [selectedLibraryEntry?.id, tuningId, capoFret, workspace, sightReadingMode]);

  useEffect(() => {
    setChartIssueNote("");
    setChartIssueStatus("");
  }, [selectedLibraryEntry?.id]);

  const clearShapeSearchConstraints = () => {
    setLibraryInversion("all");
    setLibraryTag("all");
    setFretFilter("all");
    setStringFilter("all");
    setBassFilter("all");
    setTopNoteFilter("all");
    setExcludeBarre(false);
    setMaxFrettedSpan("all");
    setLibrarySearch("");
  };
  const lowMatchRecovery = filteredLibraryEntries.length <= 2 && emptyLibraryFilterLabels.length > 0;

  return (
    <section className={`library library-redesign ${displaySettings.highContrast ? "library-high-contrast" : ""} ${displaySettings.largeCharts ? "library-large-charts" : ""}`} data-library-workspace={workspace} style={{ "--library-chart-scale": displaySettings.chartScale } as CSSProperties}>
      <header className="library-heading studio-heading">
        <div>
          <span className="tag">Interactive reference</span>
          <h2><LocalizedCopy id="chordLibraryTitle" /></h2>
          <p><LocalizedCopy id="chordLibraryIntro" /></p>
        </div>
        <div className="studio-session-note library-collection-note">
          <span className="label">Your collection</span>
          <strong>{CHORD_LIBRARY.length} playable shapes</strong>
          <span>Filter the list, then keep one voicing in focus.</span>
        </div>
      </header>

      <div className="library-collection-switch" aria-label="Chord collection">
          {[
            { id: "all", label: "All" },
            { id: "favorites", label: `Favorites ${favoriteIds.length}` },
            { id: "recent", label: `Recent ${recentIds.length}` }
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              className={`chip ${activeCollection === option.id ? "active" : ""}`}
              onClick={() => setActiveCollection(option.id as "all" | "favorites" | "recent")}
            >
              {option.label}
            </button>
          ))}
      </div>

      <nav className="library-workspace-tabs" aria-label="Library tools">
        {([
          ["browse", "Browse"],
          ["focus", "One chord"],
          ["practice", "Practice"],
          ["compare", "Compare"],
          ["lab", "Chord lab"],
          ["tools", "Packs & export"]
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className={workspace === id ? "active" : ""} aria-current={workspace === id ? "page" : undefined} onClick={() => { setWorkspace(id); if (id !== "lab") setBlindTrialActive(false); }}>
            {label}
          </button>
        ))}
      </nav>

      <div className="library-card library-shell">
        <section className="library-harmonic-finder" data-library-view="browse compare" aria-labelledby="harmonic-finder-title">
          <div className="library-section-heading">
            <div><span className="label">Primary search</span><h3 id="harmonic-finder-title">Harmonic Finder</h3></div>
            <span className="muted">Choose the role first, then compare guitar shapes.</span>
          </div>
          <div className="library-harmony-controls">
            <label>Key
              <select value={libraryFunctionKey} onChange={(event) => setLibraryFunctionKey(event.target.value)}>
                <option value="any">Any key</option>
                {CHORD_FUNCTION_KEYS.map((key) => <option key={key} value={key}>{key}</option>)}
              </select>
            </label>
            <label>Mode
              <select value={libraryMode} onChange={(event) => { setLibraryMode(event.target.value as HarmonyMode); setLibraryFunctionRole("any"); }}>
                <option value="major">Major</option><option value="minor">Minor</option>
              </select>
            </label>
            <label>Function / role
              <select value={libraryFunctionRole} onChange={(event) => setLibraryFunctionRole(event.target.value as "any" | HarmonicRole)}>
                <option value="any">All functions</option>
                {availableFunctionOptions.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
            </label>
            <label>Harmonic event
              <select value={libraryHarmonicEvent} onChange={(event) => { setLibraryHarmonicEvent(event.target.value as HarmonicEvent | "all"); setLibraryFunctionRole("any"); }}>
                <option value="all">Diatonic and chromatic</option>
                <option value="diatonic">Diatonic</option><option value="borrowed">Borrowed / modal interchange</option>
                <option value="secondary-dominant">Secondary dominants</option><option value="tonicization">Tonicization</option><option value="cadence">Cadences</option>
              </select>
            </label>
          </div>
          {selectedFunction ? <p className="library-harmony-explanation"><strong>{selectedFunction.role}</strong> {selectedFunction.explanation} {selectedFunction.tendencyTones.length ? `Tendency tones: ${selectedFunction.tendencyTones.join(", ")}.` : ""} {selectedFunction.suggestedResolution}</p> : <p className="library-harmony-explanation muted">No playable shape is currently tagged for this role. The theory role remains available for analysis and can be added when a matching quality is present.</p>}
          <details className="library-disclosure">
            <summary>Explore the circle of fifths</summary>
            <div className="library-circle" aria-label={`Circle of fifths for ${activeHarmonyKey} ${libraryMode}`}>
              {circlePoints.slice(0, 8).map((point) => <button key={`${point.note}-${point.role}`} type="button" className={point.note === activeHarmonyKey ? "active" : ""} onClick={() => setLibraryFunctionKey(point.note)} aria-label={`${point.note}, ${point.role}, resolves toward ${point.likelyResolution}`}><strong>{point.note}</strong><small>{point.degree} · {point.role}</small></button>)}
            </div>
          </details>
        </section>

        <section className="library-secondary-search" data-library-view="browse compare" aria-labelledby="library-shape-search-title">
          <div className="library-subsection-heading">
            <div><span className="label">Shape search</span><h3 id="library-shape-search-title">Find a voicing by name</h3></div>
            <span className="muted">Optional shortcut when you already know the chord or shape.</span>
          </div>
          <div className="library-findbar library-secondary-filters">
            <div className="library-search">
              <label className="label" htmlFor="library-search">Chord name or voicing</label>
              <input id="library-search" type="search" list="library-search-suggestions" value={librarySearch} onChange={(event) => setLibrarySearch(event.target.value)} placeholder='Try Dm7, G/B, or root:C quality:maj7 bass:E' aria-describedby="library-search-help library-search-error" aria-autocomplete="list" />
              <datalist id="library-search-suggestions">
                {searchSuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}
              </datalist>
              <small id="library-search-help">{searchFeedback.hint}</small>
              <span id="library-search-error" role="alert">{searchFeedback.errors.join(" ")}</span>
            </div>
            <details className="library-more-filters">
              <summary>Shape filters</summary>
              <div className="library-filter-popover">
                <label htmlFor="library-root">Root identity</label>
                <select id="library-root" value={libraryRoot} onChange={(event) => setLibraryRoot(event.target.value)}>{(availableRoots.length ? availableRoots : CHORD_LIBRARY_ROOTS).map((root) => <option key={root} value={root}>{root === "any" ? "Any root" : root}</option>)}</select>
                <label htmlFor="library-quality">Chord type</label>
                <select id="library-quality" value={libraryQuality} onChange={(event) => setLibraryQuality(event.target.value)}>{availableLibraryQualities.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                <label htmlFor="library-inversion">Position / shape</label>
                <select id="library-inversion" value={libraryInversion} onChange={(event) => setLibraryInversion(event.target.value)}>{availableInversionOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                <label htmlFor="library-tag"><LocalizedCopy id="difficulty" /></label>
                <select id="library-tag" value={libraryTag} onChange={(event) => setLibraryTag(event.target.value as "all" | DifficultyTag)}><option value="all">All difficulties</option>{CHORD_DIFFICULTY_TAGS.map((tag) => <option key={tag} value={tag}>{tag}</option>)}</select>
                <label htmlFor="library-fret-range">Fret range</label>
                <select id="library-fret-range" value={fretFilter} onChange={(event) => setFretFilter(event.target.value as typeof fretFilter)}><option value="all">Any fret</option><option value="4">Open to fret 4</option><option value="7">Open to fret 7</option><option value="8">Open to fret 8</option><option value="12">Open to fret 12</option></select>
                <label htmlFor="library-string-set">String set</label>
                <select id="library-string-set" value={stringFilter} onChange={(event) => setStringFilter(event.target.value as typeof stringFilter)}><option value="all">Any string set</option><option value="open">Includes open strings</option><option value="partial">Partial chords</option><option value="full">Five or more ringing strings</option></select>
                <label htmlFor="library-bass-note">Lowest sounding bass</label>
                <select id="library-bass-note" value={bassFilter} onChange={(event) => setBassFilter(event.target.value as BassFilter)}>{BASS_FILTER_OPTIONS.map((pitch) => <option key={pitch} value={pitch}>{pitch === "all" ? "Any bass note" : noteAt(Number(pitch))}</option>)}</select>
                <label htmlFor="library-top-note">Highest sounding note</label>
                <select id="library-top-note" value={topNoteFilter} onChange={(event) => setTopNoteFilter(event.target.value as BassFilter)}>{BASS_FILTER_OPTIONS.map((pitch) => <option key={pitch} value={pitch}>{pitch === "all" ? "Any top note" : noteAt(Number(pitch))}</option>)}</select>
                <label htmlFor="library-fret-span">Maximum fretted span</label>
                <select id="library-fret-span" value={maxFrettedSpan} onChange={(event) => setMaxFrettedSpan(event.target.value as typeof maxFrettedSpan)}><option value="all">Any hand span</option>{[1,2,3,4,5,6,7].map((span) => <option key={span} value={span}>{span} fret{span === 1 ? "" : "s"}</option>)}</select>
                <label className="library-checkbox" htmlFor="library-no-barre"><input id="library-no-barre" type="checkbox" checked={excludeBarre} onChange={(event) => setExcludeBarre(event.target.checked)} /> No barre shapes</label>
                <button className="btn ghost" type="button" onClick={() => { setLibraryRoot("any"); setLibraryQuality("any"); setLibraryInversion("all"); setLibraryTag("all"); setFretFilter("all"); setStringFilter("all"); setBassFilter("all"); setTopNoteFilter("all"); setExcludeBarre(false); setMaxFrettedSpan("all"); }}>Reset shape filters</button>
              </div>
            </details>
          </div>
          <details className="library-disclosure">
            <summary>Saved searches and presets</summary>
            <div className="library-search-presets" aria-label="Saved search presets">
              <label>Preset name <input value={presetName} maxLength={48} onChange={e => setPresetName(e.target.value)} /></label>
              <button type="button" className="btn" disabled={!presetName.trim()} onClick={() => saveCurrentSearch(presetName, { root:libraryRoot, quality:libraryQuality, inversion:libraryInversion, tag:libraryTag, functionKey:libraryFunctionKey, mode:libraryMode, event:libraryHarmonicEvent, role:libraryFunctionRole, search:librarySearch, fret:fretFilter, strings:stringFilter, bass:bassFilter, topNote:topNoteFilter, noBarre:excludeBarre ? "exclude" : "allow", maxSpan:maxFrettedSpan, collection:activeCollection, packId:activePackId })}>Save search</button>
              <button type="button" className="btn ghost" onClick={() => void shareCurrentSearch()}>Copy share link</button>
              {shareSearchStatus ? <p className="library-share-status" role="status" aria-live="polite">{shareSearchStatus}</p> : null}
              <button type="button" className="btn ghost" onClick={() => restoreFilters({ root:"any",quality:"dominant7",inversion:"all",tag:"fast-change friendly",functionKey:"any",mode:"major",event:"all",role:"any",search:"",fret:"7",strings:"all",bass:"all",topNote:"all",noBarre:"exclude",maxSpan:"4",collection:"all",packId:"all" }, selectedLibraryId)}>Easy dominant7 shapes up to fret 7</button>
              {filterUndo && <button type="button" className="btn ghost" onClick={() => { restoreFilters(filterUndo.filters, filterUndo.selectedId); setFilterUndo(null); }}>Restore previous filters</button>}
              {savedSearches.map(p => <span key={p.id}><button type="button" className="inline-link" onClick={() => restoreFilters(p.filters, selectedLibraryId)}>{p.name}</button><button type="button" aria-label={`Delete ${p.name}`} onClick={() => setSavedSearches(old => old.filter(x=>x.id!==p.id))}>×</button></span>)}
            </div>
          </details>

          {searchMatches.length > 0 ? (
            <div className="library-jump-results">
              <span className="label">Quick results</span>
              <div className="variant-list">
                {searchMatches.map((entry) => (
                  <button key={entry.id} type="button" className="chip" onClick={() => jumpToChord(entry.id)}>
                    {entry.chord.name} · {entry.position}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {deferredLibrarySearch && !searchFeedback.errors.length && searchMatches.length === 0 ? (
            <ChordSearchFallback query={librarySearch} tuning={selectedTuning} capo={capoFret}/>
          ) : null}
        </section>

        {lowMatchRecovery ? <aside className="library-no-results library-low-match-recovery" role="status" aria-label="Low match recovery">
          <strong>{filteredLibraryEntries.length === 0 ? "No voicings match these constraints" : `Only ${filteredLibraryEntries.length} voicing${filteredLibraryEntries.length === 1 ? "" : "s"} match`}</strong>
          <p className="muted">Active constraints: {emptyLibraryFilterLabels.join(" · ")}. Clear shape and search constraints while keeping your key, mode, function, root, and chord type.</p>
          <button className="btn ghost" type="button" onClick={clearShapeSearchConstraints}>Clear shape and search constraints</button>
          {filteredLibraryEntries.length === 0 ? <div className="library-recovery-nearby">
            <button className="btn" type="button" onClick={() => setShowRecoveryAlternatives((open) => !open)}>{showRecoveryAlternatives ? "Hide nearby alternatives" : "Find nearby alternatives"}</button>
            {showRecoveryAlternatives ? recoveryCandidates.length ? <div className="library-roadmap-list" aria-label="Nearby voicings preserving key and function">
              {recoveryCandidates.map((entry) => <button key={entry.id} type="button" onClick={() => { jumpToChord(entry.id); setShowRecoveryAlternatives(false); }}><span><strong>{entry.chord.name} · {entry.position}</strong><small>{entry.difficultyTags.join(" · ") || "Difficulty untagged"}</small></span><small>Keep key/function · relax shape/search filters</small></button>)}
            </div> : <p className="muted">No catalog voicing matches the selected key/function and chord identity. Clear the root or quality constraint, or generate a local candidate from the chord-name search.</p> : null}
          </div> : null}
        </aside> : null}

        <details className="library-coverage-roadmap library-disclosure" data-library-view="browse" onToggle={(event) => setCoverageRoadmapOpen(event.currentTarget.open)}>
          <summary>Library coverage roadmap</summary>
          {coverageReport ? <div className="library-roadmap-content">
            <p><strong>{uncoveredFamilyCount} root / quality families have no stored chart.</strong> The shortlist is capped at 12 and ranked using only this device&apos;s favorites and recents, not broad popularity.</p>
            <div className="library-roadmap-list" aria-label="Uncovered chord families">
              {roadmapRows.map((row) => <button key={`${row.root}-${row.quality}`} type="button" onClick={() => openCoverageFamily(row.root, row.quality)}><span><strong>{row.root} {CHORD_QUALITY_OPTIONS.find((option) => option.value === row.quality)?.label ?? row.quality}</strong><small>{row.localInterest > 0 ? `Local interest ${row.localInterest}` : "No local interest signal"}</small></span><small>{row.count} stored shapes</small></button>)}
            </div>
            <label className="library-coverage-quality" htmlFor="library-coverage-quality">Inspect chord quality
              <select id="library-coverage-quality" value={coverageQuality} onChange={(event) => setCoverageQuality(event.target.value)}>
                {coverageReport.qualities.map((quality) => <option key={quality} value={quality}>{coverageReport.qualityLabels[quality] ?? quality}</option>)}
              </select>
            </label>
            <div className="library-coverage-table-wrap">
              <table className="library-coverage-table" aria-label={`${coverageReport.qualityLabels[coverageQuality] ?? coverageQuality} coverage by root`}>
                <thead><tr><th scope="col">Root</th><th scope="col">Stored</th><th scope="col">Passing</th><th scope="col">Invalid / unverified</th><th scope="col">Root bass</th><th scope="col">3rd bass</th><th scope="col">5th bass</th><th scope="col">7th bass</th><th scope="col">Other bass</th><th scope="col">Browse</th></tr></thead>
                <tbody>{coverageQualityRows.map((cell) => <tr key={`${cell.root}-${cell.quality}`}>
                  <th scope="row">{cell.root}</th>
                  <td>{cell.count}</td>
                  <td>{cell.validation.pass}</td>
                  <td>{cell.validation.invalid} / {cell.validation.unverified}</td>
                  {(["root position", "3rd in bass", "5th in bass", "7th in bass", "other / slash bass"] as const).map((degree) => <td key={degree} title={`${cell.byDegreeValidation[degree].validated} passing of ${cell.byDegreeValidation[degree].total} total`}>{cell.byDegreeValidation[degree].validated}/{cell.byDegreeValidation[degree].total}</td>)}
                  <td><button className="inline-link" type="button" onClick={() => openCoverageFamily(cell.root, cell.quality)}>View</button></td>
                </tr>)}</tbody>
              </table>
            </div>
            <small>Bass-position cells show passing charts / total stored shapes for that position. Validation uses the selected tuning and capo.</small>
            <small>Choosing a family applies root and chord-type filters while leaving key, mode, function, and harmonic-event choices unchanged.</small>
            <details className="library-function-coverage">
              <summary>Harmonic-function coverage in {activeHarmonyKey} {libraryMode}</summary>
              <p className="muted">Computed functions are grouped by chord identity; passing counts validate each stored chart in {selectedTuning.label}, capo {capoFret}. This separates missing function families from charts that need review.</p>
              <div className="library-coverage-table-wrap">
                <table className="library-coverage-table" aria-label={`Harmonic-function coverage in ${activeHarmonyKey} ${libraryMode}`}>
                  <thead><tr><th scope="col">Function</th><th scope="col">Identities</th><th scope="col">Shapes</th><th scope="col">Passing</th><th scope="col">Invalid</th><th scope="col">Unverified</th><th scope="col">Browse</th></tr></thead>
                  <tbody>{functionCoverageRows.map((row) => <tr key={row.role}><th scope="row">{row.role}</th><td>{row.identityCount}</td><td>{row.shapeCount}</td><td>{row.passingShapes}</td><td>{row.invalidShapes}</td><td>{row.unverifiedShapes}</td><td><button className="inline-link" type="button" disabled={!row.shapeCount} onClick={() => { setLibraryFunctionKey(activeHarmonyKey); setLibraryFunctionRole(row.role); setLibraryHarmonicEvent("all"); }}>View</button></td></tr>)}</tbody>
                </table>
              </div>
              <small>A zero means no playable catalog shape was found for this computed role; generated/user-created shapes remain separate from curated catalog coverage.</small>
            </details>
            <h3>Review chart candidates</h3>
            {coverageReport.reviewCandidates.length ? <div className="library-roadmap-list" aria-label="Charts needing validation review">
              {coverageReport.reviewCandidates.map((candidate) => <button key={candidate.id} type="button" onClick={() => { jumpToChord(candidate.id); setWorkspace("browse"); }}><span><strong>{candidate.name}</strong><small>{candidate.status === "invalid" ? `Invalid: ${candidate.reason}` : `Unverified: ${candidate.reason}`}</small></span><small>Browse chart</small></button>)}
            </div> : <p className="muted">No invalid or unverified charts were found in this bounded report.</p>}
            <small>The list is capped at 20, ranked by favorites, recency, practice misses, and chart feedback, and reuses this report&apos;s validation results. Unverified means the selected theory validator cannot make a correctness claim.</small>
          </div> : <p className="muted">Open this section to calculate a bounded coverage shortlist.</p>}
        </details>

        <details className="library-optional-section library-learning-section" data-library-view="practice">
          <summary className="library-stage-kicker"><span className="label">Guided learning studio</span><strong id="library-learning-stage-title">Build a path from the selected function</strong><span className="muted">Ear training, theory, and focused drills</span></summary>
          <ChordLearningStudio
            activeKey={activeHarmonyKey}
            mode={libraryMode}
            state={learningState}
            onStateChange={setLearningState}
            selectedEntry={selectedLibraryEntry}
            selectedFunction={selectedFunction}
            filteredEntries={filteredLibraryEntries}
            practiceStats={practiceStats}
            displaySettings={displaySettings}
            onRoleChange={(role) => setLibraryFunctionRole(role)}
            onKeyChange={(key) => setLibraryFunctionKey(key)}
            onSelectEntry={(id) => setSelectedLibraryId(id)}
            onLogPractice={addPracticeRep}
            onPlayChord={(chord, mode = "strum", voicingId) => playChordPreview(chord, mode, voicingId)}
          />
        </details>

        <details className="library-optional-section library-planner-section" data-library-view="practice">
          <summary className="library-stage-kicker"><span className="label">Practice planner</span><strong id="library-planner-stage-title">Build a focused session</strong><span className="muted">Assignments, reviews, and sight reading</span></summary>
          <ChordPracticePlanner
            entries={filteredLibraryEntries}
            selectedEntry={selectedLibraryEntry}
            practiceStats={practiceStats}
            assignments={teacherAssignments}
            stringMistakes={stringMistakes}
            activeStudentId={activeStudentId}
            onSelectEntry={(id) => jumpToChord(id)}
            onPlayChord={(chord, mode = "strum") => playChordPreview(chord, mode)}
            sightReadingMode={sightReadingMode}
            onSightReadingModeChange={setSightReadingMode}
          />
        </details>

        <section className="library-progression-analyzer" data-library-view="browse">
          <details className="library-disclosure">
            <summary>Analyze a chord progression</summary>
            <div className="library-progression-input"><input aria-label="Progression input" value={progressionInput} onChange={(event) => setProgressionInput(event.target.value)} placeholder="G · Em · Am · D7" /><button className="btn" type="button" onClick={runProgressionAnalysis}>Analyze in {activeHarmonyKey} {libraryMode}</button></div>
            {progressionAnalysis ? <>
              <div className="library-progression-results">
                <p><strong>{progressionAnalysis.summary}</strong> {progressionAnalysis.items.length ? "Choose a role below to return to functional shapes." : ""}</p>
                {progressionAnalysis.items.map((item, index) => <article key={`${item.symbol}-${index}`}><strong>{item.symbol}</strong><span>{item.function?.role ?? "Unmapped"}</span><p>{item.notes}</p><small>Substitutions: {item.substitutions.join(", ") || "none"} · Simpler: {item.simplerAlternatives.join(", ") || "none"}</small>{item.function ? <button className="inline-link" type="button" onClick={() => { setLibraryFunctionRole(item.function?.role ?? "any"); setLibraryFunctionKey(progressionAnalysis.key); }}>Show {item.function.role} shapes</button> : null}</article>)}
              </div>
              <section className="library-progression-voicing-routes" aria-label="Playable voice-leading routes">
                <div className="library-section-heading"><div><span className="label">Playable voice leading</span><h4>Voicing routes</h4></div><small>Same tuning and capo · up to 12 steps</small></div>
                {progressionRoutes.length ? progressionRoutes.map((route, index) => <article className="library-transition-card" key={`${route.path.map((entry) => entry.id).join("-")}`}>
                  <strong>Route {index === 0 ? "A" : "B"} · movement cost {route.total.toFixed(1)}</strong>
                  <div className="library-route-chips">{route.path.map((entry, step) => <button type="button" key={`${step}-${entry.id}`} className="library-transition-row" onClick={() => jumpToChord(entry.id)}><span><strong>{step + 1}. {entry.chord.name}</strong><small>{entry.position} · {entry.difficultyTags.join(" · ") || "difficulty untagged"}</small></span><small>Open voicing</small></button>)}</div>
                  <small>Movement cost combines per-string fret travel with shared-finger and barre estimates. It ranks routes; it is not a measure of physical effort.</small>
                </article>) : <p className="muted">No playable route was found for every progression step in the current six-string catalog. Try a shorter progression or generate a missing chord shape locally.</p>}
              </section>
            </> : null}
          </details>
        </section>

        {selectedLibraryEntry ? (
          <div className={`library-workspace ${blindTrialActive ? "blind-trial-active" : ""}`}>
            <aside className="library-voicing-list" data-library-view="browse practice compare" aria-label="Matching chord voicings">
              <div className="library-list-heading">
                <span className="label">Voicings</span>
                <strong>{filteredLibraryEntries.length}</strong>
              </div>
              <label className="library-ranking-control" htmlFor="library-ranking">Order matches
                <select id="library-ranking" value={voicingRanking} onChange={(event) => setVoicingRanking(event.target.value as VoicingRankingPreference)}>
                  <option value="default">Default</option>
                  <option value="easier">Easier grip estimate</option>
                  <option value="coverage">More chord tones</option>
                  <option value="lower">Lower fret position</option>
                  <option value="transition">Smoother from selected shape</option>
                  <option value="personal">Personal fit</option>
                </select>
              </label>
              <label className="library-checkbox" htmlFor="library-equivalent-groups"><input id="library-equivalent-groups" type="checkbox" checked={groupEquivalentVoicings} onChange={(event) => setGroupEquivalentVoicings(event.target.checked)} /> Group identical sounding MIDI-note multisets</label>
              {voicingRanking !== "default" ? <p className="library-ranking-note">Ranking is session only and affects this matched voicing list.</p> : null}
              {groupEquivalentVoicings ? soundEquivalentGroups.map((group, index) => (
                <div key={group.key} className="library-identity-group">
                  <div className="library-identity-heading"><strong>Sounding MIDI-note multiset {index + 1}</strong><small>{group.entries.length === 1 ? "One visible shape" : `${group.entries.length} visible alternates`} · MIDI {group.midi.join(", ") || "none"}</small></div>
                  {group.entries.map((entry) => (
                    <button key={entry.id} type="button" className={`library-voicing-row ${entry.id === selectedLibraryEntry.id ? "active" : ""}`} onClick={() => setSelectedLibraryId(entry.id)}>
                      <span><strong>{entry.chord.name}</strong><small>{entry.position} · {entry.root} {entry.qualityLabel}</small></span>
                      <small>{getDifficultyScore(entry)}/8</small>
                    </button>
                  ))}
                </div>
              )) : visibleFunctionalGroups.map((group) => (
                <div key={group.identity} className="library-identity-group">
                  <div className="library-identity-heading"><strong>{group.identity.replace(":", " ")}</strong><small>{group.function?.role ?? "Shape identity"}</small></div>
                  {group.entries.map((entry) => (
                    <button key={entry.id} type="button" className={`library-voicing-row ${entry.id === selectedLibraryEntry.id ? "active" : ""}`} onClick={() => setSelectedLibraryId(entry.id)}>
                      <span><strong>{entry.chord.name}</strong><small>{entry.position}</small></span>
                      <small>{getDifficultyScore(entry)}/8</small>
                    </button>
                  ))}
                </div>
              ))}
              {nearEquivalentVoicings.length ? <details className="library-disclosure library-near-equivalent">
                <summary>Related sounds ({nearEquivalentVoicings.length})</summary>
                <p className="muted">These visible shapes share the same harmonic identity and most pitch classes, but are not exact duplicates. Every voicing remains selectable.</p>
                {nearEquivalentVoicings.map(({ entry, sharedPitchClasses, differences }) => <button key={entry.id} type="button" className="library-voicing-row" onClick={() => setSelectedLibraryId(entry.id)}><span><strong>{entry.chord.name} · {entry.position}</strong><small>{differences.join(" · ") || "Different string layout"}</small></span><small>{sharedPitchClasses} shared tones</small></button>)}
              </details> : null}
              {visibleVoicingEntries.length < filteredLibraryEntries.length ? (
                <button className="btn ghost library-load-more" type="button" onClick={() => setVoicingLimit((limit) => limit + MAX_VISIBLE_VOICINGS)}>
                  Show {Math.min(MAX_VISIBLE_VOICINGS, filteredLibraryEntries.length - visibleVoicingEntries.length)} more voicings
                </button>
              ) : null}
            </aside>

            <div className={`library-stage workspace-${workspace}`}>
              <header className="library-stage-header">
                <div>
                  <span className="label">{selectedLibraryEntry.qualityLabel} · {selectedLibraryEntry.position}</span>
                  <h3>{actualChordName(selectedLibraryEntry, selectedTuning, capoFret, displaySpelling, displayKeyContext)} <small>(shape: {selectedLibraryEntry.chord.name})</small></h3>
                  <p>{selectedLibraryEntry.summary}</p>
                </div>
                <div className="library-preview-buttons">
                  <button className="btn primary" type="button" onClick={() => playChordPreview(selectedLibraryEntry.chord, "strum")}>Play</button>
                  <button className="btn" type="button" onClick={() => playChordPreview(selectedLibraryEntry.chord, "arpeggio")}>Arpeggio</button>
                  <button
                    className={`btn ${favoriteSet.has(selectedLibraryEntry.id) ? "primary" : "ghost"}`}
                    type="button"
                    onClick={() => toggleFavorite(selectedLibraryEntry.id)}
                  >
                    {favoriteSet.has(selectedLibraryEntry.id) ? "Favorited" : "Favorite"}
                  </button>
                  <label>Register<select value={previewRegister} onChange={(event) => setPreviewRegister(Number(event.target.value) as PreviewRegister)}><option value={-12}>-12</option><option value={0}>0</option><option value={12}>+12</option></select></label>
                  <label>Tone<select value={previewTone} onChange={(event) => setPreviewTone(event.target.value as PreviewTone)}><option value="warm">Warm</option><option value="neutral">Neutral</option><option value="bright">Bright</option><option value="bass-light">Bass-light</option></select></label>
                </div>
              </header>

              {workspace === "lab" ? <ChordLabPanel
                selected={selectedLibraryEntry}
                entries={CHORD_LIBRARY}
                comparison={compareEntry}
                tuning={selectedTuning}
                capo={capoFret}
                stats={practiceStats}
                harmonyKey={activeHarmonyKey}
                mode={libraryMode}
                selectionNotice={labSelectionNotice}
                blindActive={blindTrialActive}
                onBlindActiveChange={setBlindTrialActive}
                onSelect={selectLabChord}
                onPlay={(midi) => playChordTone(midi)}
                onPlayChord={(entry) => playChordPreview(entry.chord, "strum", entry.id)}
                override={selectedOverride}
                overrides={chordOverrides}
                onImportOverrides={(value) => setChordOverrides(validateChordOverrides(value))}
                onSaveOverride={(override) => setChordOverrides(previous => validateChordOverrides({ ...previous, [selectedLibraryEntry.id]: override }))}
                onClearOverride={() => setChordOverrides(previous => { const next = { ...previous }; delete next[selectedLibraryEntry.id]; return next; })}
                handSpanCm={learningState.handPreference.handSpanCm}
                scaleLengthInches={instrumentProfile.scaleLengthInches}
                action={instrumentProfile.action}
                spelling={displaySpelling}
              /> : null}

              {workspace === "browse" ? (
                <div className="library-browse-view">
                  <div className="library-primary-diagram">
                    {sightReadingMode ? <div className="library-chart-hidden" role="status">Chart hidden until you answer in sight-reading mode.</div> : <ChordDiagram chord={selectedLibraryEntry.chord} orientation={displaySettings.handedness} highContrast={displaySettings.highContrast} largeChart={displaySettings.largeCharts} simplifiedChart={displaySettings.simplifiedCharts} selectedContact={selectedChartContact} contactLabels={selectedChartContacts} onContactSelect={(contact) => { setSelectedChartContact(contact); const row = selectedChartPitchRows?.supported ? selectedChartPitchRows.rows.find((item) => item.string === selectedLibraryEntry.chord.frets.length - contact.string && item.fret === contact.fret) : null; if (row?.midi !== null && row?.midi !== undefined) void playChordTone(row.midi); }} />}
                    {displayPartialCapoOffsets.some(Boolean) ? <p className="library-chart-note-feedback">Partial capo active: {displayPartialCapoOffsets.map((fret, index) => fret ? `string ${selectedTuning.strings.length - index} +${fret}` : "").filter(Boolean).join(", ")}. Sounding-note calculations include these offsets.</p> : null}
                    {!sightReadingMode ? <p className="library-chart-note-feedback" role="status" aria-live="polite">{selectedChartNote ? `String ${selectedChartNote.string} · ${selectedChartNote.note} · ${selectedChartNote.role}. Playing isolated note.` : "Tap or focus a fretboard note to hear it and inspect its chord role."}</p> : null}
                    {!sightReadingMode ? <details className="chord-text-description"><summary>Read chart as text</summary><p>{chordChartTextDescription(selectedLibraryEntry.chord, selectedTuning.strings.slice(-selectedLibraryEntry.chord.frets.length), capoFret, selectedTuning.semitoneOffsets.slice(-selectedLibraryEntry.chord.frets.length))}</p>{displayPartialCapoOffsets.some(Boolean) ? <small>Partial capo offsets: {displayPartialCapoOffsets.map((fret, index) => fret ? `string ${selectedTuning.strings.length - index} +${fret}` : "").filter(Boolean).join(", ")}.</small> : null}</details> : null}
                  </div>
                  <div className="library-primary-copy">
                    <div className="library-tag-row">
                      {selectedLibraryEntry.difficultyTags.map((tag) => <span key={tag} className="meta-chip">{tag}</span>)}
                      {selectedLibraryEntry.functionContexts.slice(0, 2).map((context) => (
                        <span key={`${context.key}-${context.roles.join("-")}`} className="meta-chip">
                          {context.key}: {context.roles.join("/")}
                        </span>
                      ))}
                    </div>
                    <div className="library-key-facts">
                      <div><span className="label">Fingering</span><p>{selectedLibraryEntry.recommendedVariant}</p></div>
                      <div><span className="label">Practice focus</span><p>{selectedLibraryEntry.practiceFocus}</p></div>
                      <div><span className="label">Frets</span><p>{selectedLibraryEntry.chord.frets.map((fret) => fret < 0 ? "X" : fret === 0 ? "O" : fret).join(" ")}</p></div>
                    </div>
                    {!sightReadingMode ? <details className="chord-acoustic-disclosure" onToggle={(event) => setMicCheckOpen(event.currentTarget.open)}><summary>Check this chord with your microphone</summary>{micCheckOpen ? <ChordMicCheck key={`${selectedLibraryEntry.id}-${tuningId}-${capoFret}-${displayPartialCapoOffsets.join("-")}`} entry={selectedLibraryEntry} tuning={selectedTuning.strings.slice(-selectedLibraryEntry.chord.frets.length)} tuningOffsets={selectedTuning.semitoneOffsets.slice(-selectedLibraryEntry.chord.frets.length)} capo={capoFret}/> : <p>Microphone access is requested only when you start the check.</p>}</details> : null}
                    {selectedFeasibility ? <section className={`library-feasibility feasibility-${selectedFeasibility.status}`} aria-label="Conservative fingering feasibility review">
                      <span className="label">Chart feasibility · {selectedFeasibility.status}</span>
                      <p>{selectedFeasibility.status === "clear" ? "No definite chart-data conflict or broad reach flag was found." : "This is a conservative chart-data review, not a claim about exact hand biomechanics."}</p>
                      {selectedFeasibility.issues.length ? <ul>{selectedFeasibility.issues.map((issue, index) => <li key={`${issue.severity}-${index}`}><strong>{issue.severity}:</strong> {issue.message}</li>)}</ul> : null}
                    </section> : null}
                    {selectedSkillEvidence ? <section className="library-skill-evidence" aria-label="Skill evidence for selected chord">
                      <span className="label">Separate skill evidence</span>
                      <div><article><strong>{selectedSkillEvidence.practice.cleanReps}</strong><span>self-reported clean reps</span><small>{selectedSkillEvidence.practice.legacyReps ? `${selectedSkillEvidence.practice.legacyReps} legacy rep${selectedSkillEvidence.practice.legacyReps === 1 ? "" : "s"} kept unclassified` : selectedSkillEvidence.practice.trackedAttempts ? `${selectedSkillEvidence.practice.trackedAttempts} tracked attempts` : "No clean-play evidence yet"}</small></article><article><strong>{selectedSkillEvidence.ear.chordAttempts + selectedSkillEvidence.ear.functionAttempts + selectedSkillEvidence.ear.inversionAttempts ? `${selectedSkillEvidence.ear.chordCorrect + selectedSkillEvidence.ear.functionCorrect + selectedSkillEvidence.ear.inversionCorrect}/${selectedSkillEvidence.ear.chordAttempts + selectedSkillEvidence.ear.functionAttempts + selectedSkillEvidence.ear.inversionAttempts}` : "—"}</strong><span>ear recognition</span><small>{selectedSkillEvidence.ear.chordAttempts + selectedSkillEvidence.ear.functionAttempts + selectedSkillEvidence.ear.inversionAttempts ? "Submitted chord, function, and bass-inversion outcomes" : "No ear attempts yet"}</small></article><article><strong>{selectedSkillEvidence.transitions.clean}/{selectedSkillEvidence.transitions.clean + selectedSkillEvidence.transitions.missed || 0}</strong><span>clean transitions</span><small>{selectedSkillEvidence.transitions.clean + selectedSkillEvidence.transitions.missed ? `${selectedSkillEvidence.transitions.missed} missed changes` : "No transition attempts yet"}</small></article></div>
                      <p className="muted">Playing, listening, and changing evidence are reported independently; one skill never proves another.</p>
                    </section> : null}
                    <label className="library-personal-rating" htmlFor="library-personal-rating">Personal fit for this voicing
                      <select id="library-personal-rating" value={personalShapeRatings[selectedLibraryEntry.id] ?? ""} onChange={(event) => {
                        const rating = event.target.value as PersonalShapeRatings[string] | "";
                        setPersonalShapeRatings((previous) => {
                          const next = { ...previous };
                          if (rating) next[selectedLibraryEntry.id] = rating;
                          else delete next[selectedLibraryEntry.id];
                          return normalizePersonalShapeRatings(next, CHORD_LIBRARY_ID_SET);
                        });
                      }}>
                        <option value="">Not rated</option>
                        <option value="comfortable">Comfortable</option>
                        <option value="instrument-specific">Instrument-specific</option>
                        <option value="awkward">Awkward</option>
                      </select>
                      <small>Saved only on this device. This is your preference note, not an ergonomic safety assessment.</small>
                    </label>
                    {selectedCoverage && selectedPracticality ? (() => {
                      const state = selectedCoverage.validation.status === "unverified" ? "unverified"
                        : selectedCoverage.validation.status === "invalid" ? "review-needed"
                          : selectedCoverage.state === "partial" || selectedCoverage.state === "incomplete" ? "partial" : "pass";
                      const stateLabel = state === "pass" ? "Automated checks pass" : state === "partial" ? "Partial voicing" : state === "review-needed" ? "Review needed" : "Unverified";
                      return <section className={`library-confidence-card confidence-${state}`} aria-label="Automated voicing confidence and practicality">
                        <div><span className="label">Voicing check</span><strong>{stateLabel}</strong><p>{state === "pass" ? "Essential chord tones and the declared bass agree with the supported formula." : state === "partial" ? "This chart omits optional tones or is tagged as a partial shape." : state === "review-needed" ? selectedCoverage.validation.message : "The current chord quality or pitch data cannot be checked by the supported theory rules."}</p></div>
                        <div><span className="label">Practicality estimate</span><strong>{selectedPracticality.score}/100 · difficulty {selectedDifficultyScore}/8</strong><p>{selectedLibraryEntry.difficultyTags.join(" · ") || "No difficulty tags"}. Based on chart geometry, tone coverage, and available instrument preferences.</p></div>
                        <small>{selectedSourceSummary?.label}: {selectedSourceSummary?.explanation} Automated estimates do not confirm human play-testing.</small>
                        <details className="library-confidence-details"><summary>How this estimate is calculated</summary><ul>{selectedPracticality.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></details>
                      </section>;
                    })() : null}
                    {selectedCoverage && selectedIntent ? <section className={`library-voicing-evidence evidence-${selectedCoverage.state}`} aria-label="Voicing coverage and pitch validation">
                      <div><span className="label">Voicing intent</span><strong>{selectedIntent.name}</strong><p>{selectedIntent.reason}</p></div>
                      <div><span className="label">Tone coverage</span><strong>{selectedCoverage.label}</strong><p>Missing essential: {selectedCoverage.missing.join(", ") || "none"}. Optional colors omitted: {selectedCoverage.optionalMissing.join(", ") || "none"}. Extra tones: {selectedCoverage.extra.join(", ") || "none"}.</p></div>
                      <div><span className="label">Pitch validation</span><strong>{selectedCoverage.validation.status === "pass" ? "Pass" : selectedCoverage.validation.status === "invalid" ? "Review needed" : "Unverified"} · {selectedTuning.label} · capo {capoFret}</strong><p>{selectedCoverage.validation.message}</p></div>
                    </section> : null}
                    <details className="library-disclosure library-pitch-inspector" onToggle={(event) => setPitchInspectorOpen(event.currentTarget.open)}>
                      <summary>Inspect each string&apos;s sounding pitch</summary>
                      {selectedPitchRows ? selectedPitchRows.supported ? <div className="library-pitch-table-wrap">
                        <table className="library-pitch-table" aria-label="Per-string sounding pitches">
                          <thead><tr className="library-pitch-heading"><th scope="col">String</th><th scope="col">State</th><th scope="col">Pitch</th><th scope="col">Chord role</th><th scope="col">Hear</th></tr></thead>
                          <tbody>{selectedPitchRows.rows.map((row) => <tr key={row.string}><th scope="row">{row.string}</th><td>{row.state}{row.fret > 0 ? ` · fret ${row.fret}` : ""}</td><td>{row.note ?? "-"}</td><td>{row.role}</td><td>{row.midi === null ? "-" : <button className="inline-link" type="button" onClick={() => void playChordTone(row.midi!)} aria-label={`Play string ${row.string}, ${row.note}`}>Play</button>}</td></tr>)}</tbody>
                        </table>
                      </div> : <p role="status">{selectedPitchRows.reason}</p> : <p className="muted">Open this inspector to calculate six per-string pitch rows.</p>}
                    </details>
                    {selectedFeedback ? <section className="library-chart-feedback" aria-label="Local chart feedback">
                      <div><span className="label">Quick chart feedback</span><p>Counts stay on this device and do not change the canonical chart.</p></div>
                      <div className="chip-row">
                        <button className="chip" type="button" onClick={() => recordChartFeedback("hardToFret")}>Hard to fret · {selectedFeedback.hardToFret}</button>
                        <button className="chip" type="button" onClick={() => recordChartFeedback("unclearChart")}>Unclear chart · {selectedFeedback.unclearChart}</button>
                        <button className="chip" type="button" onClick={() => recordChartFeedback("soundsWrong")}>Sounds wrong · {selectedFeedback.soundsWrong}</button>
                      </div>
                      <details className="library-chart-issue-report">
                        <summary>Describe a chart issue · {chartIssueReports.length} queued</summary>
                        <p className="muted">Reports stay on this device unless you explicitly send one to the authenticated reviewer queue. Sending includes this chart, tuning, global and partial capo, issue type, and note; it never edits the chart.</p>
                        <label htmlFor="library-chart-issue-category">Issue type</label>
                        <select id="library-chart-issue-category" value={chartIssueCategory} onChange={(event) => setChartIssueCategory(event.target.value as ChartFeedbackCategory)}><option value="soundsWrong">Sounds wrong</option><option value="unclearChart">Chart is unclear</option><option value="hardToFret">Hard to fret</option></select>
                        <label htmlFor="library-chart-issue-note">What should be reviewed?</label>
                        <textarea id="library-chart-issue-note" value={chartIssueNote} maxLength={500} onChange={(event) => setChartIssueNote(event.target.value)} placeholder="For example: the second string buzzes at this fret; check the suggested finger placement." />
                        <div className="chip-row"><button className="btn" type="button" onClick={submitChartIssueReport}>Add report</button><button className="btn ghost" type="button" onClick={downloadChartIssueReports}>Download review packet</button></div>
                        <p role="status" aria-live="polite">{chartIssueStatus}</p>
                        {selectedIssueReports.length ? <ul aria-label="Recent reports for this chart">{selectedIssueReports.map((report) => <li key={report.id}><strong>{report.category}</strong> · {report.note} <small>({report.tuning}, capo {report.capo})</small>{submittedIssueIds.includes(report.id) ? <small> · sent to reviewers</small> : <button className="btn ghost" type="button" onClick={() => void sendChartIssueReport(report)}>Send to reviewers</button>}</li>)}</ul> : null}
                      </details>
                    </section> : null}
                    <div className="library-function-card">
                      <span className="label">Computed function</span>
                      {selectedFunction ? <><strong>{selectedFunction.role} · {selectedFunction.event}</strong><p>{selectedFunction.explanation}</p><small>{selectedFunction.tendencyTones.length ? `Tendency tones: ${selectedFunction.tendencyTones.join(", ")}. ` : ""}{selectedFunction.suggestedResolution}</small><div className="chip-row"><span className="muted">Next:</span>{selectedFunction.nextRoles.map((role) => <button key={role} type="button" className="chip" onClick={() => setLibraryFunctionRole(role)}>{role}</button>)}</div></> : <p className="muted">This identity is not a playable match for the selected computed role.</p>}
                    </div>
                    {transitionRecommendations.length ? <div className="library-transition-card"><span className="label">Low-cost next shapes</span>{transitionRecommendations.map(({ entry, cost }) => <button key={entry.id} type="button" className="library-transition-row" onClick={() => setSelectedLibraryId(entry.id)}><span><strong>{entry.chord.name}</strong><small>{entry.position}</small></span><small>{cost.score}/100 · {cost.explanation}</small></button>)}</div> : null}
                    <details className="library-disclosure">
                      <summary>Technique notes</summary>
                      <div className="library-disclosure-content">
                        <div><h4>Alternate fingerings</h4><ul>{selectedLibraryEntry.alternateFingerings.map((item) => <li key={item}>{item}</li>)}</ul></div>
                        <div><h4>Muting and strings</h4><ul>{[...selectedLibraryEntry.mutingNotes, ...selectedLibraryEntry.avoidStrings].map((item) => <li key={item}>{item}</li>)}</ul></div>
                        <div><h4>Common mistakes</h4><ul>{getCommonMistakes(selectedLibraryEntry).map((item) => <li key={item}>{item}</li>)}</ul></div>
                      </div>
                    </details>
                    <details className="library-disclosure">
                      <summary>Theory and song context</summary>
                      <div className="library-disclosure-content">
                        {selectedTheory ? <div><h4>Why it works</h4><p>Degrees: {selectedTheory.degrees}. Bass: {selectedTheory.bass}.</p><p>{selectedTheory.voiceLeading}</p></div> : null}
                        <div><h4>Where to use it</h4>{selectedSongExamples.length ? <ul>{selectedSongExamples.map((item) => <li key={item.family}>{item.title}: {item.context}</li>)}</ul> : <p>Use it where the function tags match the song key.</p>}</div>
                      </div>
                    </details>
                    <details className="library-disclosure">
                      <summary>My notes</summary>
                      <textarea
                        aria-label="Notes for selected voicing"
                        value={selectedUserNote}
                        onChange={(event) => updateUserNote(selectedLibraryEntry.id, event.target.value)}
                        placeholder="What feels best on your instrument?"
                      />
                    </details>
                    {selectedLibraryEntry.nearbyAlternatives.length > 0 ? (
                      <div className="library-nearby-inline">
                        <span className="label">Try next</span>
                        {selectedLibraryEntry.nearbyAlternatives.map((alternative) => (
                          alternative.targetId ? (
                            <button key={alternative.label} className="inline-link" type="button" onClick={() => jumpToChord(alternative.targetId!)}>
                              {alternative.label}
                            </button>
                          ) : null
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {workspace === "focus" ? (
                <div className="library-focus-view" aria-labelledby="one-chord-title">
                  <header className="library-focus-header">
                    <div><span className="label">Distraction-free practice</span><h3 id="one-chord-title">One chord at a time</h3><p>Keep the chart, hand position, sound, and one prompt in view.</p></div>
                    <button className="btn" type="button" onClick={() => setWorkspace("browse")}>Exit focus view</button>
                  </header>
                  <div className="library-focus-grid">
                    <section className="library-focus-chart" aria-label={`${selectedLibraryEntry.chord.name} chord chart`}>
                      {sightReadingMode ? <div className="library-chart-hidden" role="status">Chart hidden until you answer in sight-reading mode.</div> : <ChordDiagram chord={selectedLibraryEntry.chord} orientation={displaySettings.handedness} highContrast={displaySettings.highContrast} largeChart={displaySettings.largeCharts} simplifiedChart={displaySettings.simplifiedCharts} />}
                      <div className="library-focus-audio"><button className="btn primary" type="button" onClick={() => playChordPreview(selectedLibraryEntry.chord, "strum")}>Strum</button><button className="btn" type="button" onClick={() => playChordPreview(selectedLibraryEntry.chord, "arpeggio")}>Arpeggiate</button></div>
                    </section>
                    <section className="library-focus-hand" aria-label="Left hand position">
                      <GuitarTechnique3D chord={selectedLibraryEntry.chord} handedness={displaySettings.handedness} mode="left-hand" labels />
                    </section>
                    <section className="library-focus-prompt">
                      <span className="label">Practice prompt</span><h4>Make one clean attack</h4><p>{selectedLibraryEntry.practiceFocus}</p><p className="muted">Fingering: {selectedLibraryEntry.recommendedVariant}</p><div className="library-focus-actions"><button className="btn primary" type="button" onClick={() => addPracticeRep(selectedLibraryEntry.id)}>Log clean rep</button><button className="btn" type="button" onClick={() => setWorkspace("practice")}>Open full practice tools</button></div>
                    </section>
                  </div>
                </div>
              ) : null}

              {workspace === "practice" ? (
                <div className="library-task-layout">
                  <section className="library-task-primary">
                    <GuitarTechnique3D chord={selectedLibraryEntry.chord} handedness={displaySettings.handedness} mode="left-hand" labels />
                    <div className="practice-metric">
                      <span className="label">Focused practice</span>
                      <strong>{Math.floor(selectedPracticeStats.seconds / 60)}:{String(selectedPracticeStats.seconds % 60).padStart(2, "0")}</strong>
                      <p>{selectedPracticeStats.reps} repetitions · difficulty {selectedDifficultyScore}/8</p>
                    </div>
                    <div className="chip-row">
                      <button className={`btn ${activeTimerId === selectedLibraryEntry.id ? "primary" : ""}`} type="button" onClick={() => setActiveTimerId((current) => current === selectedLibraryEntry.id ? null : selectedLibraryEntry.id)}>
                        {activeTimerId === selectedLibraryEntry.id ? "Pause timer" : "Start timer"}
                      </button>
                      <button className="btn" type="button" onClick={() => addPracticeRep(selectedLibraryEntry.id)}>Log rep</button>
                    </div>
                    <div className="practice-rating">
                      <span className="label"><LocalizedCopy id="howFeel" /></span>
                      <div className="chip-row">
                        <button className="chip" type="button" onClick={() => scheduleReview(selectedLibraryEntry.id, "again")}>Again</button>
                        <button className="chip" type="button" onClick={() => scheduleReview(selectedLibraryEntry.id, "good")}>Good</button>
                        <button className="chip" type="button" onClick={() => scheduleReview(selectedLibraryEntry.id, "easy")}>Easy</button>
                      </div>
                      <p className="muted">Next review: {selectedPracticeStats.nextReviewAt ? new Date(selectedPracticeStats.nextReviewAt).toLocaleString() : "Not scheduled"}</p>
                    </div>
                    <div className="practice-mistake-log">
                      <span className="label">Log a problem string</span>
                      <div className="chip-row">
                        {STANDARD_STRING_NOTES.map((note, index) => (
                          <button key={`${note}-${index}`} className="chip" type="button" onClick={() => logStringMistake(selectedLibraryEntry.id, index)}>
                            {index + 1}: {note}
                          </button>
                        ))}
                      </div>
                      <p className="muted">
                        {stringMistakes[selectedLibraryEntry.id]?.length
                          ? `Most logged: string ${[0, 1, 2, 3, 4, 5].sort((a, b) => (stringMistakes[selectedLibraryEntry.id]?.filter((item) => item === b).length ?? 0) - (stringMistakes[selectedLibraryEntry.id]?.filter((item) => item === a).length ?? 0))[0] + 1}`
                          : "No string-specific mistakes logged yet."}
                      </p>
                    </div>
                    {recommendation ? <p>Suggested next: <button className="inline-link" type="button" onClick={() => jumpToChord(recommendation.id)}>{recommendation.chord.name} · {recommendation.position}</button></p> : null}
                  </section>
                  <aside className="library-task-secondary">
                    <div>
                      <span className="label">Due reviews</span>
                      <div className="variant-list">
                        {dueReviewEntries.length ? dueReviewEntries.map((entry) => <button key={entry.id} className="chip" type="button" onClick={() => jumpToChord(entry.id)}>{entry.chord.name}</button>) : <p className="muted">Nothing due yet.</p>}
                      </div>
                    </div>
                    <div>
                      <span className="label">Ear training</span>
                      <div className="chip-row">
                        <button className="btn" type="button" onClick={() => startEarTraining("chord")}>Identify chord</button>
                        <button className="btn" type="button" onClick={() => startEarTraining("function")}>Identify function</button>
                        <button className="btn" type="button" onClick={() => startEarTraining("inversion")}>Identify bass inversion</button>
                      </div>
                      {earTarget ? (
                        <div className="ear-training-box">
                          <p>{earTarget.prompt === "chord" ? "Which chord did you hear?" : earTarget.prompt === "inversion" ? "Which chord tone is in the bass? Listen to the lowest note." : "Which function did you hear?"}</p>
                          <div className="chip-row">{earTarget.options.map((option) => <button key={option} type="button" className={`chip ${earAnswer === option ? "active" : ""}`} onClick={() => answerEarTraining(option)}>{option}</button>)}</div>
                          <div className="chip-row"><button className="btn ghost" type="button" onClick={() => playChordPreview(earTarget.entry.chord, "arpeggio", earTarget.entry.id)}>Replay</button><button className="btn ghost" type="button" onClick={connectMidi}>Connect MIDI</button><button className="btn ghost" type="button" onClick={clearMidiNotes}>Clear MIDI</button></div>
                          {earResult ? <strong>{earResult}</strong> : null}<p className="muted">{midiStatus}{midiHeldNotes.length > 1 ? " · polyphonic pitch and bass recognition active" : " · one held note uses root fallback"}</p>
                        </div>
                      ) : null}
                    </div>
                  </aside>
                </div>
              ) : null}

              {workspace === "compare" ? (
                <div className="library-compare-view">
                  <div className="compare-picker">
                    <label className="label" htmlFor="compare-second">Second voicing</label>
                    <select id="compare-second" value={compareChordId} onChange={(event) => setCompareChordId(event.target.value)}>
                      {comparisonCandidates.length ? comparisonCandidates.map((entry) => <option key={entry.id} value={entry.id}>{entry.chord.name} · {entry.position}</option>) : <option value="">No matching voicings</option>}
                    </select>
                    <label className="label" htmlFor="compare-third">Third voicing</label>
                    <select id="compare-third" value={thirdCompareChordId} onChange={(event) => setThirdCompareChordId(event.target.value)}>
                      {comparisonCandidates.length ? comparisonCandidates.map((entry) => <option key={entry.id} value={entry.id}>{entry.chord.name} · {entry.position}</option>) : <option value="">No matching voicings</option>}
                    </select>
                  </div>
                  <div className="library-comparison-cards">
                    {[selectedLibraryEntry, compareEntry, thirdCompareEntry].filter((entry): entry is ChordLibraryItem => Boolean(entry)).map((entry, index) => (
                      <article key={entry.id} className={index === 0 ? "active" : ""}>
                        <span className="label">{index === 0 ? "Primary" : `Option ${index + 1}`}</span>
                        <h4>{entry.chord.name}</h4>
                        <p>{getBassDegree(entry,selectedTuning,capoFret,displaySpelling,displayKeyContext)}</p>
                        <ChordDiagram chord={entry.chord} orientation={displaySettings.handedness} highContrast={displaySettings.highContrast} largeChart={displaySettings.largeCharts} simplifiedChart={displaySettings.simplifiedCharts} />
                        <p>{entry.summary}</p>
                        <div className="chip-row"><button className="btn" type="button" onClick={() => playChordPreview(entry.chord, "strum")}>Play</button>{index > 0 ? <button className="btn ghost" type="button" onClick={() => jumpToChord(entry.id)}>Make primary</button> : null}</div>
                      </article>
                    ))}
                  </div>
                  {compareEntry ? (
                    <div className="library-disclosure-content voice-leading-notes">
                      <span className="label">Voice-leading guide</span>
                      <p>Smallest visible changes from {selectedLibraryEntry.chord.name} to {compareEntry.chord.name}:</p>
                      <ul>{getVoiceLeadingNotes(selectedLibraryEntry, compareEntry).map((note) => <li key={note}>{note}</li>)}</ul>
                      <section className="library-finger-movements" aria-label="Finger assignment changes">
                        <span className="label">Finger-by-finger chart comparison</span>
                        <p>{fingerMetadataAvailable ? "Finger numbers come from the two chart records. They describe assigned notes, not an exact hand trajectory or a required fingering." : "One or both charts lack finger-number metadata. The string changes below compare chart positions only and cannot identify exact fingers."}</p>
                        <ul>{fingerMovementRows.map((movement, index) => {
                          const fromFinger = movement.fromFinger;
                          const toFinger = movement.toFinger;
                          const stringName = selectedTuning.strings[selectedTuning.strings.length - movement.string] ?? "";
                          const fromPosition = movement.fromFret < 0 ? "muted" : movement.fromFret === 0 ? "open" : `fret ${movement.fromFret}`;
                          const toPosition = movement.toFret < 0 ? "muted" : movement.toFret === 0 ? "open" : `fret ${movement.toFret}`;
                          let action: string;
                          if (movement.state === "muted both") action = "stays muted";
                          else if (movement.state === "held" && fromFinger !== null) action = `finger ${fromFinger} stays at fret ${movement.toFret}`;
                          else if (movement.toFret < 0) action = fromFinger === null ? `release the ${fromPosition} note; finger number unavailable` : `lift finger ${fromFinger}`;
                          else if (movement.fromFret < 0) action = toFinger === null ? `place a finger at ${toPosition}; number unavailable` : `place finger ${toFinger} at fret ${movement.toFret}`;
                          else if (fromFinger !== null && toFinger !== null && fromFinger !== toFinger) action = `lift finger ${fromFinger}; place finger ${toFinger} at fret ${movement.toFret}`;
                          else if (fromFinger !== null && toFinger !== null) action = `move finger ${fromFinger} from fret ${movement.fromFret} to fret ${movement.toFret}`;
                          else action = `chart changes from ${fromPosition} to ${toPosition}; finger number unavailable`;
                          return <li key={`${movement.string}-${index}`}><strong>String {movement.string}{stringName ? ` (${stringName})` : ""}:</strong> {action}</li>;
                        })}</ul>
                      </section>
                    </div>
                  ) : null}
                  {nearEquivalentVoicings.length ? <details className="library-disclosure"><summary>Compare related, non-identical voicings</summary><p className="muted">These retain the selected chord identity while changing bass, register, or shape.</p>{nearEquivalentVoicings.map(({ entry, differences }) => <button className="library-transition-row" key={`compare-near-${entry.id}`} type="button" onClick={() => setCompareChordId(entry.id)}><strong>{entry.chord.name} · {entry.position}</strong><small>{differences.join(" · ") || "Different string layout"}</small></button>)}</details> : null}
                  <details className="library-disclosure">
                    <summary>Show shared-note fretboard</summary>
                    <div className="heatmap-grid" aria-label="Fretboard shared-note heatmap">
                      {heatmapNotes.map((cell) => <span key={cell.key} className={`heatmap-cell ${cell.state}`} title={`${selectedTuning.strings[cell.stringIndex]} string fret ${cell.fret}: ${cell.note}`}>{cell.fret === 0 ? selectedTuning.strings[cell.stringIndex] : cell.note}</span>)}
                    </div>
                  </details>
                  <button className="btn primary library-print-button" type="button" onClick={() => window.print()}>Print comparison</button>
                </div>
              ) : null}

              {workspace === "tools" ? (
                <div className="library-tools-view" id="library-tool-workspace">
                  <details className="library-tool-disclosure" onToggle={(event) => setCustomEditorOpen(event.currentTarget.open)}>
                    <summary><span className="label">Instrument setup</span><strong>Sound, tuning, and custom shape</strong></summary>
                    <div className="library-compact-controls">
                      <div><label htmlFor="library-capo">Capo {capoFret}</label><input id="library-capo" type="range" min="0" max="7" value={capoFret} onChange={(event) => setCapoFret(Number(event.target.value))}/><p>{selectedLibraryEntry.chord.name} sounds as {selectedCapoName}.</p></div>
                      <div><label htmlFor="library-tuning">Tuning</label><select id="library-tuning" value={tuningId} onChange={(event) => setTuningId(event.target.value as TuningId)}>{TUNINGS.map((tuning) => <option key={tuning.id} value={tuning.id}>{tuning.label}</option>)}</select><p>{getChordNoteNames(selectedLibraryEntry, selectedTuning, displaySpelling, capoFret, displayKeyContext).join(" ")}</p></div>
                      <div><span>Sample voice</span><div className="chip-row">{SAMPLE_VOICES.map((voice) => <button key={voice} type="button" className={`chip ${sampleVoice === voice ? "active" : ""}`} onClick={() => setSampleVoice(voice)}>{voice}</button>)}</div><label htmlFor="sample-velocity">Velocity {Math.round(sampleVelocity * 100)}%</label><input id="sample-velocity" type="range" min="0" max="1" step="0.01" value={sampleVelocity} onChange={(event) => setSampleVelocity(Number(event.target.value))} /><p>{sampleStatus}</p><small>Register and tone controls apply equally to recorded layers and the generated fallback. Output gain is bounded and normalized by sounding-string count for fairer A/B checks.</small></div>
                    </div>
                    <fieldset className="library-partial-capo"><legend>Partial capo · extra fret per string</legend><p className="muted">Offsets combine with the selected tuning and global capo for pitch checks, audio, and voicing ranking. 0 leaves a string uncovered.</p><div className="library-compact-controls">{displayPartialCapoOffsets.map((fret, index) => <label key={index}>String {selectedTuning.strings.length - index} · {selectedTuning.strings[index]}<input type="number" min={0} max={12} value={fret} onChange={(event) => setPartialCapoOffsets((current) => { const next = normalizePartialCapoOffsets(current, 7); const physicalIndex = 7 - selectedTuning.strings.length + index; next[physicalIndex] = Math.max(0, Math.min(12, Number(event.target.value) || 0)); return next; })}/></label>)}</div></fieldset>
                    <div className="custom-fretboard-editor">
                      <div className="library-section-heading"><div><span className="label">Voicing builder</span><h4>Make a custom shape</h4></div><button className="btn ghost" type="button" onClick={() => setCustomFrets(Array(selectedTuning.strings.length).fill(-1))}><LocalizedCopy id="clear" /></button></div>
                      <p className="muted">Click a string to cycle mute, open, and frets 1–5. The chart updates immediately.</p>
                      <div className="custom-fretboard-grid" aria-label="Custom fretboard editor">
                        {customFrets.map((fret, index) => (
                          <button key={index} type="button" className="custom-fret-cell" aria-label={`String ${customFrets.length - index}, fret ${fret < 0 ? "muted" : fret}`} onClick={() => setCustomFrets((previous) => previous.map((current, currentIndex) => currentIndex === index ? (current >= 5 ? -1 : current + 1) : current))}>
                            <strong>{selectedTuning.strings.slice(-customFrets.length)[index]}</strong><span>{fret < 0 ? "X" : fret === 0 ? "O" : fret}</span>
                          </button>
                        ))}
                      </div>
                      <div className="custom-fretboard-preview"><ChordDiagram chord={customChord} orientation={displaySettings.handedness} highContrast={displaySettings.highContrast} largeChart={displaySettings.largeCharts} simplifiedChart={displaySettings.simplifiedCharts} /><button className="btn" type="button" onClick={() => playChordPreview(customChord, "strum", "custom")}>Play custom shape</button></div>
                      <section className="custom-catalog-matches" aria-live="polite" aria-label="Similar chords in the library">
                        <div><span className="label">Possible catalog matches</span><p>Compared sounding pitch classes under {selectedTuning.label}, capo {capoFret}. This is a note-set match, not proof the shapes are interchangeable.</p></div>
                        {customFrets.every((fret) => fret < 0) ? <p className="muted">Add at least two sounding notes to check the catalog.</p> : customCatalogMatches.length ? <ul>{customCatalogMatches.map(({ entry, match, sharedTones, missingTones, extraTones }) => <li key={entry.id}><span><strong>{entry.chord.name}</strong><small>{match === "exact" ? "Same sounding pitch set" : `Similar note set · ${sharedTones} shared, ${missingTones} missing, ${extraTones} extra`}</small></span><button className="btn ghost" type="button" onClick={() => { setSelectedLibraryId(entry.id); setWorkspace("browse"); }}>Open chart</button></li>)}</ul> : <p className="muted">No close catalog match found in the bounded search. Keep editing or use the note inspector for the custom shape.</p>}
                      </section>
                    </div>
                  </details>
                  <details className="library-tool-disclosure" onToggle={(event) => { const isOpen = event.currentTarget.open; setCatalogWorkbenchOpen(isOpen); if (isOpen) setCatalogWorkbenchMounted(true); }}>
                    <summary><span className="label">Catalog and instruments</span><strong>Formula lab, chart intake, and portable packs</strong></summary>
                    {catalogWorkbenchMounted ? <ChordCatalogWorkbench selected={selectedLibraryEntry} tuning={selectedTuning} capo={capoFret} open={catalogWorkbenchOpen} syncBaseURL={profileSyncConfig.baseURL} accountID={profileSyncConfig.accountID} accessToken={profileSyncToken}/> : <p className="muted">Open this section to load optional chart intake, instrument, and sharing tools.</p>}
                  </details>
                  <section>
                    <div className="library-section-heading">
                      <div><span className="label">Progression packs</span><h4>Practice in context</h4></div>
                      <button className="btn ghost" type="button" onClick={() => setActivePackId("all")}>Clear pack</button>
                    </div>
                    <details className="library-disclosure" onToggle={(event) => { if (event.currentTarget.open) setAudioPackMounted(true); }}>
                      <summary>Draft a progression pack from local audio</summary>
                      {audioPackMounted ? <ChordLibraryAudioPackImport onSave={saveAudioDraftPack} /> : <p className="muted">Open to analyze a short recording locally. No audio is uploaded or retained.</p>}
                    </details>
                    {packImportStatus ? <p role="status" aria-live="polite">{packImportStatus}</p> : null}
                    <div className="library-pack-list">
                      {allProgressionPacks.map((pack) => {
                        const unresolvedReferences = Array.isArray((pack as { unresolvedChordReferences?: unknown }).unresolvedChordReferences)
                          ? ((pack as { unresolvedChordReferences?: UnresolvedChordReference[] }).unresolvedChordReferences ?? [])
                          : [];
                        return <div key={pack.id} className={`library-pack-record ${activePackId === pack.id ? "active" : ""}`}><button type="button" onClick={() => { if (pack.chordIds[0]) jumpToChord(pack.chordIds[0]); setActivePackId(pack.id); }}>
                          <span><strong>{pack.title}</strong><small>{pack.keyCenter} · {pack.progression.join(" · ")}</small></span><small>{pack.rightHandPattern}</small>
                        </button>{unresolvedReferences.length ? <details><summary>{unresolvedReferences.length} preserved reference{unresolvedReferences.length === 1 ? " needs" : "s need"} review</summary><ul>{unresolvedReferences.map((reference, index) => <li key={`${reference.id}-${index}`}><strong>{reference.name || reference.id || "Unnamed chord"}</strong>: {reference.reason}</li>)}</ul></details> : null}</div>;
                      })}
                    </div>
                    {selectedPack ? <ChordProgressionArranger
                      pack={selectedPack}
                      entries={CHORD_LIBRARY}
                      onSave={(timeline) => saveArrangedTimeline(selectedPack, timeline)}
                      onPlayChord={(chord, targetTime, voicingId) => { void playChordPreview(chord, "strum", voicingId, targetTime); }}
                      onStop={stopChordPlayback}
                    /> : <p className="muted">Choose a progression pack above to arrange its sections, set chord durations, and practice with a count-in.</p>}
                    <details className="library-disclosure"><summary>Create a custom pack</summary><div className="custom-pack-builder"><div><label htmlFor="custom-pack-name">Name</label><input id="custom-pack-name" value={customPackName} onChange={(event) => setCustomPackName(event.target.value)}/></div><div><label htmlFor="custom-pack-pattern">Right-hand pattern</label><select id="custom-pack-pattern" value={customPackPattern} onChange={(event) => setCustomPackPattern(event.target.value)}>{RIGHT_HAND_PATTERNS.map((pattern) => <option key={pattern} value={pattern}>{pattern}</option>)}</select></div><button className="btn primary" type="button" onClick={saveCurrentCustomPack}>Save current set</button></div></details>
                  </section>
                  <details className="library-tool-disclosure">
                    <summary><span className="label">Profiles</span><strong>Student progress and chart preferences</strong></summary>
                    <div className="library-profile-row">
                      <select value={activeStudentId} onChange={(event) => loadStudentProfile(event.target.value)}><option value="default-student">Current device profile</option>{studentProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select>
                      <input value={newStudentName} onChange={(event) => setNewStudentName(event.target.value)} placeholder="Student name" aria-label="New student name"/>
                      <button className="btn" type="button" onClick={saveStudentProfile}>Save profile</button>
                    </div>
                    <p className={`sync-status sync-${syncStatus}`} role="status"><strong>{syncStatus === "synced" ? "Cloud synced" : syncStatus === "syncing" ? "Syncing" : syncStatus === "offline" ? "Offline" : syncStatus === "error" ? "Sync issue" : "Local profile"}</strong> · {syncMessage}</p>
                    <div className="student-profile-sync-token"><label>Optional profile sync token<input type="password" value={profileSyncTokenDraft} maxLength={500} autoComplete="off" onChange={(event) => setProfileSyncTokenDraft(event.target.value)} /></label><button className="btn" type="button" disabled={!profileSyncTokenDraft || profileSyncTokenDraft === profileSyncToken} onClick={() => { profileSyncReadyRef.current = false; setProfileSyncToken(profileSyncTokenDraft); }}>Connect profile sync</button>{profileSyncToken ? <button className="text-button" type="button" onClick={() => { setProfileSyncToken(""); setProfileSyncTokenDraft(""); profileSyncClientRef.current = null; profileSyncReadyRef.current = false; }}>Disconnect</button> : null}<small>Token stays in this page’s memory and must match the server account ID configuration.</small></div>
                    <div className="instrument-profile-grid">
                      <label>Scale length (in)<input type="number" min="20" max="30" step="0.1" value={instrumentProfile.scaleLengthInches} onChange={(event) => updateInstrumentProfile({ scaleLengthInches: Math.max(20, Math.min(30, Number(event.target.value) || 25.5)) })} /></label>
                      <label>Action<select value={instrumentProfile.action} onChange={(event) => updateInstrumentProfile({ action: event.target.value as InstrumentProfile["action"] })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
                      <label>String gauge<select value={instrumentProfile.stringGauge} onChange={(event) => updateInstrumentProfile({ stringGauge: event.target.value as InstrumentProfile["stringGauge"] })}><option value="extra-light">Extra light</option><option value="light">Light</option><option value="medium">Medium</option><option value="heavy">Heavy</option></select></label>
                      <label>Course layout<select value={instrumentProfile.courseLayout} onChange={(event) => updateInstrumentProfile({ courseLayout: event.target.value as InstrumentProfile["courseLayout"] })}><option value="single">Single strings</option><option value="paired-unison">Paired courses · unison</option><option value="paired-octave">Paired courses · octave</option></select></label>
                      <label>Preferred tuning<select value={instrumentProfile.tuningId} onChange={(event) => updateInstrumentProfile({ tuningId: event.target.value })}>{TUNINGS.map((tuning) => <option key={tuning.id} value={tuning.id}>{tuning.label}</option>)}</select></label>
                      <label>Hand span<select value={learningState.handPreference.handSpanCm} onChange={(event) => setLearningState(state => ({ ...state, handPreference: { ...state.handPreference, handSpanCm: Number(event.target.value) } }))}><option value={15}>Small · 15 cm</option><option value={19}>Medium · 19 cm</option><option value={23}>Large · 23 cm</option></select></label>
                    </div>
                    <div className="display-mode-controls">
                      <span className="label">Display</span>
                      <label><input type="checkbox" checked={displaySettings.handedness === "left"} onChange={(event) => setDisplaySettings((previous) => ({ ...previous, handedness: event.target.checked ? "left" : "right" }))} /> Left-handed</label>
                      <label><input type="checkbox" checked={displaySettings.highContrast} onChange={(event) => setDisplaySettings((previous) => ({ ...previous, highContrast: event.target.checked }))} /> High contrast</label>
                      <label><input type="checkbox" checked={displaySettings.largeCharts} onChange={(event) => setDisplaySettings((previous) => ({ ...previous, largeCharts: event.target.checked }))} /> Larger charts</label>
                      <label><input type="checkbox" checked={displaySettings.simplifiedCharts} onChange={(event) => setDisplaySettings((previous) => ({ ...previous, simplifiedCharts: event.target.checked }))} /> Simplified charts</label>
                      <label>Chart text size<select value={displaySettings.chartScale} onChange={(event) => setDisplaySettings(previous => ({ ...previous, chartScale: Number(event.target.value) }))}><option value={0.85}>Compact</option><option value={1}>Default</option><option value={1.15}>Large</option><option value={1.3}>Extra large</option></select></label>
                      <label>Note spelling<select value={displaySettings.spelling} onChange={(event) => setDisplaySettings(previous => ({ ...previous, spelling: normalizeNoteSpelling(event.target.value) }))}><option value="current">Current (key-aware)</option><option value="sharps">Sharps</option><option value="flats">Flats</option><option value="german">German (H / B♭)</option><option value="fixed-do">Fixed Do (C = Do)</option></select></label>
                    </div>
                  </details>
                  <details className="library-tool-disclosure">
                    <summary><span className="label">Teacher assignments</span><strong>Practice tasks</strong></summary>
                    <div className="assignment-builder">
                      <input aria-label="Assignment title" value={newAssignmentTitle} onChange={(event) => setNewAssignmentTitle(event.target.value)} placeholder="Assignment title" />
                      <input aria-label="Assignment due date" type="date" value={newAssignmentDueAt} onChange={(event) => setNewAssignmentDueAt(event.target.value)} />
                      <button className="btn" type="button" onClick={createAssignment}>Assign current set</button>
                    </div>
                    <div className="assignment-list">
                      {teacherAssignments.filter((assignment) => assignment.studentId === activeStudentId).length ? teacherAssignments.filter((assignment) => assignment.studentId === activeStudentId).map((assignment) => (
                        <article key={assignment.id} className={`assignment-card ${assignment.completedAt ? "complete" : ""}`}>
                          <label><input type="checkbox" checked={Boolean(assignment.completedAt)} onChange={() => toggleAssignment(assignment)} /><strong>{assignment.title}</strong></label>
                          <small>{assignment.description}{assignment.dueAt ? ` · Due ${new Date(assignment.dueAt).toLocaleDateString()}` : ""}</small>
                          <label>Teacher comment<textarea value={assignment.teacherComments ?? ""} onChange={(event) => updateAssignmentComment(assignment, event.target.value)} placeholder="Helpful practice direction" /></label>
                          <div className="assignment-feedback"><label>Feedback<input value={feedbackDrafts[assignment.id] ?? ""} onChange={(event) => setFeedbackDrafts((previous) => ({ ...previous, [assignment.id]: event.target.value }))} placeholder="Add feedback" /></label><button className="btn ghost" type="button" onClick={() => addAssignmentFeedback(assignment)}>Post feedback</button></div>
                          {assignment.feedbackHistory?.length ? <ul className="assignment-feedback-history">{assignment.feedbackHistory.map((feedback) => <li key={feedback.id}><strong>{feedback.author}</strong> <time dateTime={feedback.createdAt}>{new Date(feedback.createdAt).toLocaleDateString()}</time><p>{feedback.body}</p></li>)}</ul> : null}
                          <button className="text-button" type="button" onClick={() => deleteAssignment(assignment.id)}>Remove</button>
                        </article>
                      )) : <p className="muted">No assignments for this student yet.</p>}
                    </div>
                  </details>
                  <section className="teacher-export">
                    <div className="library-section-heading"><div><span className="label">Teacher export</span><h4>Printable practice sheet</h4></div><button className="btn primary" type="button" onClick={() => window.print()}>Print or save PDF</button></div>
                    <div className="library-profile-row">
                      <select aria-label="Teacher key" value={teacherKey} onChange={(event) => setTeacherKey(event.target.value)}>{CHORD_FUNCTION_KEYS.map((key) => <option key={key} value={key}>{key}</option>)}</select>
                      <select aria-label="Teacher skill" value={teacherSkill} onChange={(event) => setTeacherSkill(event.target.value as "all" | DifficultyTag)}><option value="all">All skills</option>{CHORD_DIFFICULTY_TAGS.map((tag) => <option key={tag} value={tag}>{tag}</option>)}</select>
                      <select aria-label="Teacher pack" value={teacherPackId} onChange={(event) => setTeacherPackId(event.target.value)}><option value="all">No pack filter</option>{allProgressionPacks.map((pack) => <option key={pack.id} value={pack.id}>{pack.title}</option>)}</select>
                    </div>
                    <div className="chip-row"><button className="btn" type="button" onClick={exportTeacherPacks}>Export packs</button><label className="btn ghost" htmlFor="teacher-pack-import">Import packs</label><input id="teacher-pack-import" type="file" accept="application/json,.json" className="visually-hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) importTeacherPacks(file); event.currentTarget.value = ""; }}/></div>
                    {packImportStatus ? <p role="status" className="muted">{packImportStatus}</p> : null}
                    <p className="muted">{teacherSheetEntries.length} chords will be included in the printable sheet.</p>
                    <div className="library-validation-summary" role="status" aria-label="Printable sheet validation summary">
                      <strong>Pre-print check · {teacherSheetValidation.pass} pass · {teacherSheetValidation.invalid} invalid · {teacherSheetValidation.unverified} unverified</strong>
                      <small>Checks the exact {teacherSheetEntries.length}-chord sheet using {selectedTuning.label} tuning and capo {capoFret}. Warnings are advisory; printing remains available.</small>
                      {teacherSheetValidation.checks.some(({ validation }) => validation.status !== "pass") ? <ul>
                        {teacherSheetValidation.checks.filter(({ validation }) => validation.status !== "pass").map(({ entry, validation }) => <li key={`teacher-check-${entry.id}`}><button className="inline-link" type="button" onClick={() => { jumpToChord(entry.id); setWorkspace("browse"); }}>{entry.chord.name}</button> · {validation.status === "invalid" ? "invalid" : "unverified"} · <span>{validation.message}</span></li>)}
                      </ul> : <small>All printed entries pass the supported chord-tone and bass checks.</small>}
                    </div>
                    <details className="library-disclosure">
                      <summary>Preview printable sheet</summary>
                      <div className="teacher-sheet-grid">
                        {teacherSheetEntries.map((entry) => (
                          <article key={`teacher-${entry.id}`} className="teacher-sheet-card">
                            <h3>{actualChordName(entry, selectedTuning, capoFret, displaySpelling, displayKeyContext)}</h3>
                            <ChordDiagram chord={entry.chord} orientation={displaySettings.handedness} highContrast={displaySettings.highContrast} largeChart={displaySettings.largeCharts} simplifiedChart={displaySettings.simplifiedCharts} />
                            <p>{entry.position}</p>
                            <p className="muted">{entry.practiceFocus}</p>
                          </article>
                        ))}
                      </div>
                    </details>
                  </section>
                </div>
              ) : null}

              <div className="print-compare-sheet">
                {[selectedLibraryEntry, compareEntry, thirdCompareEntry].filter((entry): entry is ChordLibraryItem => Boolean(entry)).map((entry) => (
                  <article key={`print-${entry.id}`} className="print-compare-card"><h3>{actualChordName(entry, selectedTuning, capoFret, displaySpelling, displayKeyContext)}</h3><p>{entry.position}</p><ChordDiagram chord={entry.chord} orientation={displaySettings.handedness} highContrast={displaySettings.highContrast} largeChart={displaySettings.largeCharts} simplifiedChart={displaySettings.simplifiedCharts}/><p>{entry.recommendedVariant}</p></article>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="history-empty library-no-results" role="status">
            <p>No voicings match the current library selection.</p>
            <p className="muted">{emptyLibraryFilterLabels.length ? `Active filters: ${emptyLibraryFilterLabels.join(", ")}.` : "The current primary function has no stored playable shapes."} Primary key, mode, function, and harmonic-event choices are preserved.</p>
            <button className="btn ghost" type="button" onClick={() => { clearShapeSearchConstraints(); setLibraryRoot("any"); setLibraryQuality("any"); setActivePackId("all"); setActiveCollection("all"); }}>Reset shape, search, and collection filters</button>
          </div>
        )}
      </div>
    </section>
  );
}
