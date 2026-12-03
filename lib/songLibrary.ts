import { normalizeLibraryCare, type LibraryCare } from "./songLibraryCare";
export type SongTechnique = "strumming" | "fingerpicking" | "plectrum";

export type SongBlock = {
  type: "lyrics" | "chords" | "tab" | "annotation";
  text?: string;
  chords?: string[];
  lines?: string[];
};

export type SongSectionKind = "intro" | "verse" | "pre-chorus" | "chorus" | "bridge" | "solo" | "coda" | "ending" | "other";
export type SongSectionProvenance = { status: "source" | "user-edited" | "verified"; sourceLabel?: string; lastEditedAt?: string; lastVerifiedAt?: string };
export type SongSection = { id: string; title: string; blocks: SongBlock[]; kind?: SongSectionKind; provenance?: SongSectionProvenance };

export type SongMapNode = { sectionId: string; label: string; kind: SongSectionKind; order: number };
export type SongLyricSheet = { id: string; name: string; kind: "original" | "vocal-range" | "sing-along"; rangeLabel?: string; languageCode?: string; transliteration?: boolean; sections: SongSection[] };
export type SongTagGroups = { gig: string[]; genre: string[]; mood: string[]; season: string[]; audience: string[] };

export type SongInstrument = "guitar" | "ukulele" | "bass" | "piano" | "vocals" | "percussion" | "violin" | "cello" | "flute" | "clarinet" | "trumpet" | "alto-sax";
export const SONG_INSTRUMENTS: SongInstrument[] = ["guitar", "ukulele", "bass", "piano", "vocals", "percussion", "violin", "cello", "flute", "clarinet", "trumpet", "alto-sax"];
export type SongLyricPronunciation = { word: string; syllables: number; stress?: "light" | "stressed"; rhymeKey?: string };
export type SongArrangementPartKind = "lead-vocal" | "harmony-vocal" | "rhythm" | "lead" | "bass" | "other";
export type SongArrangementPartSection = { sectionId: string; content: string };
export type SongArrangementPart = { id: string; name: string; kind: SongArrangementPartKind; instrument: SongInstrument; performer?: string; notes?: string; sections: SongArrangementPartSection[] };

export type SongCompositionEvent = {
  id: string;
  kind: "chord" | "note" | "rest";
  technique?: "hammer-on" | "pull-off" | "slide" | "bend" | "vibrato" | "palm-mute" | "strum-up" | "strum-down";
  tie?: boolean;
  bendSemitones?: number;
  slideToFret?: number;
  connectedTo?: string;
  strumSeconds?: number;
  velocity?: number;
  articulation?: "staccato" | "tenuto" | "marcato";
  dynamic?: "pp" | "p" | "mp" | "mf" | "f" | "ff";
  grace?: boolean;
  splitGroup?: string;
  tuplet?: number;
  midiPitches?: number[];
  /** A lyric syllable or word aligned to the onset of this note. */
  lyric?: string;
  startBeat: number;
  durationBeats: number;
  accent?: boolean;
  chord?: string;
  /** Fret values in physical string order, from the lowest-numbered bass string upward. */
  voicing?: Array<number | null>;
  string?: number;
  fret?: number;
};

export type SongMeasureTempoRamp = { id: string; startBeat: number; endBeat: number; startBpm: number; endBpm: number };
export type SongCompositionMeasure = { id: string; events: SongCompositionEvent[]; beats?: number; /** Additive meter grouping in denominator-note units, e.g. [2, 2, 3] for 7/8. */ beatGrouping?: number[]; tempoChanges?: Array<{ beat: number; bpm: number }>; tempoRamps?: SongMeasureTempoRamp[]; /** Start a new engraved system before this bar. */ systemBreakBefore?: boolean; /** Repeat pass numbers on which this alternate-ending bar is played. */ endingPasses?: number[]; repeatStart?: boolean; repeatEnd?: boolean; repeatTimes?: number };
export type SongArrangementCue = { id: string; label: string; measure: number; beat: number };
export type SongMixAutomationPoint = { id: string; trackId: string; measure: number; beat: number; volume?: number; pan?: number; reverb?: number; /** Interpolate from the previous keyframe into this one. Omitted values keep the prior hold behavior. */ transition?: "hold" | "linear" };
export type SongMidiAutomationPoint = { id: string; trackId: string; measure: number; beat: number; kind: "program" | "volume" | "pan" | "expression" | "modulation" | "sustain" | "reverb"; value: number };
export type SongBuilderReviewReply = { id: string; author: string; text: string; createdAt: string };
export type SongBuilderReviewThread = { id: string; author: string; text: string; createdAt: string; trackId: string; measureIndex: number; eventId?: string; resolvedAt?: string; replies?: SongBuilderReviewReply[] };
export type SongCompositionTrack = {
  id: string;
  name: string;
  instrument: SongInstrument;
  /** Open-string pitches in MIDI note numbers, stored low-to-high string order. */
  tuning: number[];
  tuningLabel: string;
  capo: number;
  muted?: boolean;
  volume?: number;
  pan?: number;
  solo?: boolean;
  sound?: "clean" | "warm" | "bright" | "acoustic" | "electric" | "organ" | "bell" | "synth" | "muted" | "picked" | "round-bass" | "upright-bass" | "soft-piano" | "nylon" | "steel" | "overdrive" | "chorus" | "marimba" | "synth-bass";
  reverb?: number;
  /** Track-specific swing override, 0–0.5. */
  swing?: number;
  /** Track-specific timing and velocity variation override, 0–100. */
  humanize?: number;
  /** Standard General MIDI preset number used by an optional local SoundFont bank. */
  soundfontProgram?: number;
  /** MIDI output channel, 0–15; omitted channels are assigned automatically. */
  midiChannel?: number;
};
export type SongCompositionMaster = { lowCutHz: number; lowDb: number; midDb: number; highDb: number; compression: number; limiter: boolean; outputDb: number };
export type SongCompositionSection = {
  id: string;
  title: string;
  kind: SongSectionKind;
  repeats: number;
  bpm?: number;
  /** Section key signature. Omitted sections use the composition key. */
  key?: string;
  navigationMark?: "segno" | "coda";
  navigationJump?: "da-capo" | "dal-segno" | "to-coda" | "fine";
  timeSignature?: string;
  lyrics?: string;
  notes?: string;
  linkedTo?: string;
  pageBreak?: boolean;
  mixByTrack?: Record<string, { volume?: number; pan?: number; reverb?: number }>;
  /** Saved automation points, anchored to a bar and quarter-beat within this section. */
  mixAutomation?: SongMixAutomationPoint[];
  /** MIDI program and controller changes exported at bar/beat positions. */
  midiAutomation?: SongMidiAutomationPoint[];
  /** Named rehearsal/arrangement cues anchored to a bar and beat. */
  cues?: SongArrangementCue[];
  /** Review notes anchored to this section and a measure/event. */
  reviewThreads?: SongBuilderReviewThread[];
  measuresByTrack: Record<string, SongCompositionMeasure[]>;
};
export type SongComposition = {
  version: 1;
  key: string;
  bpm: number;
  timeSignature: string;
  subdivision: 4 | 8 | 12 | 16;
  swing?: number;
  humanize?: number;
  humanizeSeed?: number;
  master?: SongCompositionMaster;
  /** User corrections for English lyric syllable, stress, and rhyme analysis. */
  lyricPronunciations?: SongLyricPronunciation[];
  tracks: SongCompositionTrack[];
  sections: SongCompositionSection[];
};

export type SongVariation = {
  id: string;
  name: string;
  technique: SongTechnique;
  key: string;
  timeSignature: string;
  bpm: number;
  tuningId: string;
  capo: number;
  pattern: string;
  feel: string;
  instrument?: SongInstrument;
  tuningLabel?: string;
  arrangementKind?: "original" | "simplified" | "fingerstyle" | "concert";
  provenance?: { status: "source" | "user-edited" | "verified"; sourceLabel?: string; lastEditedAt?: string; lastVerifiedAt?: string };
};

export type SongRightsStatus = "public-domain" | "licensed" | "authorized" | "user-provided" | "unknown";
export type SongRightsMetadata = { status: SongRightsStatus; evidence?: string; provider?: string; verifiedAt?: string };

export type LibrarySong = {
  id: string;
  title: string;
  artist: string;
  source: string;
  license: string;
  rights?: SongRightsMetadata;
  difficulty: string;
  bpm: number;
  key: string;
  timeSignature: string;
  tags: string[];
  sections: SongSection[];
  variations: SongVariation[];
  origin?: "bundled" | "imported" | "manual";
  sourceUrl?: string;
  notes?: string;
  importedAt?: string;
  updatedAt?: string;
  archivedAt?: string;
  tagGroups?: SongTagGroups;
  songMap?: SongMapNode[];
  lyricSheets?: SongLyricSheet[];
  composition?: SongComposition;
  builderPhrases?: Array<{ id: string; name: string; tuning: number[]; capo: number; measures: SongCompositionMeasure[] }>;
  builderPartVariations?: Array<{ id: string; name: string; instrument: SongInstrument; tuning: number[]; tuningLabel: string; capo: number; trackSettings: Omit<SongCompositionTrack, "id" | "name" | "instrument" | "tuning" | "tuningLabel" | "capo">; measures: SongCompositionMeasure[]; savedAt: string }>;
  builderArrangements?: Array<{ id: string; name: string; composition: SongComposition }>;
  builderRevisions?: Array<{ id: string; name: string; savedAt: string; composition: SongComposition }>;
  builderPracticeSessions?: Array<{ id: string; sectionId: string; playedAt: string; matched: number; missed: number; early: number; onTime: number; late: number; bpm?: number; measures?: Array<{ measure: number; matched: number; missed: number; early: number; onTime: number; late: number }> }>;
  builderPracticeGoals?: Array<{ id: string; sectionId: string; name: string; targetBpm: number; targetAccuracy: number; targetSessions: number; createdAt: string }>;
  /** Optional performer-specific lead/harmony/instrument lanes aligned to existing song sections. */
  partLanes?: SongArrangementPart[];
};

export type SongLibraryCollection = {
  id: string;
  name: string;
  description: string;
  songIds: string[];
  createdAt: string;
  updatedAt: string;
  defaultVariationId?: string;
};

export type SongPracticeProgress = {
  songId: string;
  variationId?: string;
  sectionsCompleted: string[];
  practiceCount: number;
  lastPracticedAt?: string;
  sectionMastery?: Record<string, number>;
  sectionConfidence?: Record<string, number>;
  confidence?: number;
  sectionReviews?: Record<string, SongSectionReviewState>;
  streakDays?: number;
  lastOutcome?: SongPracticeOutcome;
  outcomeCounts?: Partial<Record<SongPracticeOutcome, number>>;
};

export type SongPracticeOutcome = "easier" | "steady" | "needs-work";
export type SongDashboardCard = "resume" | "due" | "next" | "week" | "health";
export type SongLearningGoal = "learn-songs" | "build-technique" | "prepare-performance";
export type SongOnboarding = { instrument: SongInstrument; goal: SongLearningGoal; completedAt: string };

export type SongSectionReviewState = { sectionId: string; dueAt: string; intervalDays: number; repetitions: number; ease: number; lastReviewedAt?: string; lapses: number };
export type SongReviewResult = "again" | "hard" | "good" | "easy";
export type SongTempoRamp = { id: string; songId: string; variationId?: string; sectionId?: string; startBpm: number; currentBpm: number; endBpm: number; stepBpm: number; repetitions: number; successfulRepetitions: number; updatedAt: string };
export type RehearsalChecklistItem = { id: string; label: string; category: "gear" | "capo" | "tuning" | "lyrics" | "backing-tracks" | "changeovers" };
export type RehearsalChecklist = { id: string; name: string; items: RehearsalChecklistItem[]; createdAt: string; updatedAt: string };
export type RehearsalChecklistProgress = { checklistId: string; setlistId?: string; sessionId?: string; checkedItemIds: string[]; updatedAt: string };
export type SongChordTransitionGoal = { id: string; songId: string; from: string; to: string; targetRepetitions: number; completedRepetitions: number; source: "manual" | "auto"; completedAt?: string; updatedAt: string };
export type SongStagePreferences = { mode: "standard" | "compact" | "dark" | "large"; autoScroll: boolean; autoScrollSeconds: number };

export type SongPracticeQueue = {
  id: string;
  name: string;
  songIds: string[];
  createdAt: string;
  updatedAt: string;
  targetDurationMinutes?: number;
  isSetlist?: boolean;
};

export type SongAnnotation = {
  id: string;
  songId: string;
  sectionId: string;
  marker?: { chord?: string; measure?: number; beat?: number };
  kind?: "note" | "uncertain-chord" | "uncertain-lyric" | "uncertain-tab";
  resolvedAt?: string;
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type SongPracticePreset = {
  id: string;
  name: string;
  songId: string;
  variationId?: string;
  tempoBpm: number;
  transpose: number;
  sectionId?: string;
  metronome: boolean;
  largePrint: boolean;
  simplifyMode: boolean;
  display: SongDisplayPreferences;
  createdAt: string;
  updatedAt: string;
};

export type SongSavedSearch = {
  id: string;
  name: string;
  query: string;
  filters: {
    difficulty: string; key: string; meter: string; technique: string; instrument: string; libraryId: string; sortBy: string;
    originFilter: string; lockedFilter: string; queueId: string; tagGroup: keyof SongTagGroups; tagValue: string;
    customFieldFilter: string; customFieldValue: string; libraryTagFilter: string; vocalLowFilter: string; vocalHighFilter: string;
    changedFilter: boolean; favoritesOnly: boolean; showArchived: boolean; quickFilter?: "all" | "recent" | "due" | "ready";
  };
  createdAt: string;
  updatedAt: string;
};

export type SongSetlistEntry = {
  songId: string;
  variationId?: string;
  capo?: number;
  tuningId?: string;
  performance?: SongPerformanceOverride;
  changeNotes?: string;
  breakAfterSeconds?: number;
};

export type SongPerformanceOverride = {
  notes?: string;
  capo?: number;
  tuningId?: string;
  tempo?: number;
  simplifiedFallback?: boolean;
};

export type SongSetlist = {
  id: string;
  name: string;
  targetDurationMinutes: number;
  entries: SongSetlistEntry[];
  createdAt: string;
  updatedAt: string;
  transitionBreakSeconds?: number;
  archivedAt?: string;
};

export type SongCollaboratorComment = {
  id: string;
  songId: string;
  sectionId?: string;
  body: string;
  authorId: string;
  role: SongLibraryRole;
  createdAt: string;
  threadId?: string;
  visibility?: "shared" | "teacher-only";
};

export type SongReadinessCheck = {
  id: string;
  createdAt: string;
  sleep: "rested" | "okay" | "tired";
  workload: "light" | "typical" | "heavy";
  handFatigue: "none" | "some" | "high";
  handFatigueNote?: string;
  score: number;
  suggestion: "light" | "normal" | "focused";
};

export type SongDraft = {
  id: string;
  title: string;
  artist?: string;
  idea: string;
  chordIdeas: string[];
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
};

export type SongPracticeJournalEntry = {
  id: string;
  createdAt: string;
  songId?: string;
  sectionId?: string;
  improvement: string;
  breakdown: string;
  nextStep?: string;
};

export type SongAssignment = {
  id: string;
  songId: string;
  assigneeId: string;
  assignedBy: string;
  dueAt: string;
  feedback?: string;
  visibility: "shared" | "teacher-only";
  createdAt: string;
  updatedAt: string;
};

export type SongAssignmentComment = {
  id: string;
  assignmentId: string;
  body: string;
  authorId: string;
  role: SongLibraryRole;
  visibility: "shared" | "teacher-only";
  createdAt: string;
};

export type SongQueueHistory = { id: string; queueId: string; songIds: string[]; completedAt: string; lastSongId?: string };
export type SongResumePoint = { queueId: string; songId: string; variationId?: string; sectionId?: string; tempoBpm?: number; stepIndex?: number; updatedAt: string };
export type WeeklyPracticeGoal = { weekStart: string; targetSessions: number; completedSessions: number };
export type SongRecordingMeasureFeedback = { sectionId: string; sectionTitle: string; measureIndex: number; repeat: number; startMs: number; durationMs: number; mode: "score-aligned" | "activity-only"; expectedAttacks: number; matchedAttacks: number; missedAttacks: number; earlyAttacks: number; lateAttacks: number; chordChanges: number; matchedChordChanges: number; meanOffsetMs?: number; activityPercent: number; coachStepStart?: number; coachStepEnd?: number };
export type SongRecordingChordFeedback = { measureIndex: number; beatIndex: number; expectedChord: string; detectedChord: string; confidence: number; signatureMatch?: number };
export type SongRecordingMeta = { id: string; songId: string; sectionId?: string; durationMs: number; mimeType: string; createdAt: string; waveform?: number[]; measureFeedback?: SongRecordingMeasureFeedback[]; chordFeedback?: SongRecordingChordFeedback[]; chordAccuracyScore?: number; chordAnalysisNote?: string; trimStartMs?: number; trimEndMs?: number; tempoBpm?: number; tempoDriftPercent?: number; timingConsistencyPercent?: number; analysisNote?: string; archivedAt?: string };
export type SongSourceMetadataSnapshot = { title: string; artist: string; recordedAt: string; changedFields: Array<"title" | "artist"> };
export type SongSourceHealth = { url: string; status: "online" | "offline" | "unknown"; checkedAt: string; providerReliability?: number; freshnessScore?: number; metadataHistory?: SongSourceMetadataSnapshot[] };
export type SongPracticeSession = { id: string; songId: string; startedAt: string; durationMs: number; masteryDelta: number };
export type SongListeningAssignment = { id: string; songId: string; referenceTitle: string; referenceUrl: string; assignedTo?: string; dueAt?: string; sectionIds: string[]; prompt: string; completedAt?: string; createdAt: string; updatedAt: string };
export type SongVersionLineage = { id: string; name: string; relation: "traditional-variant" | "cover" | "arrangement" | "translation" | "other"; songIds: string[]; notes?: string; createdAt: string; updatedAt: string };
export type SongInstrumentSetupProfile = { id: string; name: string; instrument: SongInstrument; tuningId: string; maxCapo: number; notes?: string; active: boolean; updatedAt: string };
export type SongSetlistRunReview = { plannedDurationSeconds: number; actualDurationSeconds: number; transitionDurationsSeconds: number[]; stops: number; restarts: number; completedSongs: number };
export type SongRehearsalOutcome = { id: string; songId?: string; setlistId?: string; occurredAt: string; kind: "rehearsal" | "gig"; result: "smooth" | "mixed" | "rough"; readinessAtStart?: number; missedCues: number; blockers: string[]; notes: string; runReview?: SongSetlistRunReview; updatedAt: string };

export type SongVideoReference = {
  id: string;
  songId: string;
  sectionId?: string;
  title: string;
  url?: string;
  source: "source-link" | "local-reference";
  localFileName?: string;
  localMimeType?: string;
  localSizeBytes?: number;
  createdAt: string;
};

export type SongPracticePathStage = { id: string; title: string; description: string; eligibleSongIds: string[]; completedSongIds: string[] };
export type SongPracticePath = { id: string; templateId: string; name: string; description: string; stages: SongPracticePathStage[]; createdAt: string; updatedAt: string };
export type SongScheduledItem = { id: string; kind: "song" | "queue"; resourceId: string; dueAt: string; note?: string; notificationOptIn: boolean; createdAt: string };
export type SongPendingSyncOperation = { id: string; kind: "local-change" | "import" | "practice" | "archive" | "schedule"; description: string; createdAt: string };
export type SongAdaptiveOverride = { variationId: string; tempo: number; sectionId?: string; simplifyMode: boolean; updatedAt: string };
export type SongBenchmarkSummary = { sessions: number; songsPracticed: number; averageMastery: number; practiceMinutes: number; generatedAt: string };
export type SongRecommendationFocus = "balanced" | "weak-sections" | "new-songs" | "review-due";

export type SongFamily = { id: string; name: string; description?: string; tags: string[]; songIds: string[]; createdAt: string; updatedAt: string };
export type SongBookmarkMarker = { measure?: number; beat?: number; chord?: string; lyric?: string };
export type SongSectionBookmark = { id: string; songId: string; sectionId: string; marker?: SongBookmarkMarker; label: string; note?: string; createdAt: string; updatedAt: string };
export type SongVoicingMode = "open" | "barre" | "partial-barre" | "simplified";
export type SongPlayabilityProfile = { maxFretSpan: number; maxFret: number; avoidBarre: boolean; preferredMode: SongVoicingMode };
export type SongVoicingPreference = { songId: string; variationId?: string; mode: SongVoicingMode; updatedAt: string };
export type SongChordShapePreference = { chord: string; instrument: SongInstrument; shapeKey: string; comfort: "preferred" | "avoid"; updatedAt: string };
export type SongRecallAttempt = { id: string; songId: string; sectionId: string; kind: "lyrics" | "chords"; remembered: boolean; createdAt: string };
export type SongBackingTrackInstrument = "vocals" | "guitar" | "bass" | "drums" | "other";
export type SongBackingTrack = { id: string; songId: string; name: string; instrument: SongBackingTrackInstrument; sectionId?: string; measure?: number; beat?: number; offsetMs: number; alignmentBpm?: number; alignmentBookmarkId?: string; tempoMap?: Array<{ measure: number; bpm: number }>; trimStartSeconds?: number; trimEndSeconds?: number; fadeInSeconds?: number; fadeOutSeconds?: number; gainDb?: number; /** Semitone shift for reference preview and opted-in full mix export; source audio remains unchanged. */ pitchShiftSemitones?: number; includeInExport?: boolean; mimeType: string; sizeBytes: number; rightsConfirmedAt: string; createdAt: string };
export type SongDisplayPreferences = { chords: boolean; lyrics: boolean; tab: boolean; orientation?: "right" | "left" };
export type SongEquipmentNotes = { songId: string; instrument?: string; pickup?: string; effects?: string; microphone?: string; backingTrackMix?: string; updatedAt: string };
export type SongRecordingTarget = { songId: string; variationId?: string; targetBpm?: number; referenceRecordingId?: string; referenceLabel?: string; updatedAt: string };
export type SongAuditionSession = { id: string; songId: string; sectionIds: string[]; answered: number; correct: number; startedAt: string; completedAt?: string };

export type SongRehearsalRoleKind = "vocals" | "guitar" | "cues" | "gear" | "custom";
export type SongRehearsalRole = { id: string; name: string; role: SongRehearsalRoleKind; customRole?: string; claimedBy?: string; claimedAt?: string; releasedAt?: string; createdAt: string; updatedAt: string };
export type SongRehearsalAssignment = { id: string; roleId: string; resourceType: "song" | "setlist"; resourceId: string; assignedBy: string; createdAt: string; updatedAt: string; dueAt?: string; completedAt?: string };
export type SongRehearsalEvent = { id: string; songId?: string; setlistId?: string; kind: "played" | "rehearsed" | "changed" | "note" | "claimed" | "released"; summary: string; note?: string; createdAt: string };
export type SongArrangementSnapshot = { id: string; songId: string; variationId?: string; label: string; notes?: string; variation: Omit<SongVariation, "id">; createdAt: string; restoredFromId?: string };
export type SongSetlistReorderSuggestion = { setlistId: string; originalEntryIds: string[]; suggestedEntries: SongSetlistEntry[]; changes: number; originalChanges: number; explanation: string };
export type SongStageCueKind = "count-in" | "mute" | "solo" | "talk" | "custom";
export type SongStageCue = { id: string; songId: string; setlistId?: string; sectionId?: string; atSeconds?: number; kind: SongStageCueKind; text: string; createdAt: string; updatedAt: string };
export type SongReferenceLinkKind = "performance" | "tutorial" | "live-arrangement";
export type SongReferenceLink = { id: string; songId: string; kind: SongReferenceLinkKind; title: string; url: string; source: string; license: string; createdAt: string; updatedAt: string };
export type SongReadinessGate = { songId: string; score: number; ready: boolean; mastery: number; confidence: number; practiceDebt: number; checklistCompletion: number; criteria: string; blockers: string[] };
export type SongPacingSuggestion = { setlistId: string; originalEntryIds: string[]; suggestedEntries: SongSetlistEntry[]; explanation: string; changedPositions: number };
export type SongOneMorePassRecommendation = { songId: string; eligible: boolean; reason: string; heuristic: string; recordingScore?: number; auditionScore?: number };
export type SongRepertoireCalendarItem = { id: string; kind: "scheduled" | "setlist" | "gig" | "rehearsal" | "assignment" | "overdue-review"; date: string; title: string; resourceId?: string; note?: string };
export type SongConcertOverride = { id: string; songId: string; setlistId?: string; name: string; snapshotId?: string; variation: Omit<SongVariation, "id">; createdAt: string; removedAt?: string };

export type SongLibraryState = {
  libraryCare?: LibraryCare;
  version: 19;
  collections: SongLibraryCollection[];
  songs: LibrarySong[];
  archivedSongIds: string[];
  favorites: string[];
  recentSongIds: string[];
  practiceProgress: SongPracticeProgress[];
  practiceQueues: SongPracticeQueue[];
  preferences: { largePrint: boolean; handsFree: boolean; simplifyMode: boolean; benchmarkOptIn: boolean; localRole: SongLibraryRole; stage: SongStagePreferences; playabilityProfile: SongPlayabilityProfile; chordSpelling: "key" | "sharps" | "flats"; previewMuted: boolean; voiceCommandsEnabled: boolean; learningToolsTourCompleted: boolean; songDisplays: Record<string, SongDisplayPreferences>; familiarChords: string[]; dashboardCards: SongDashboardCard[]; recommendationFocus: SongRecommendationFocus; onboarding?: SongOnboarding };
  queueHistory: SongQueueHistory[];
  resumePoint?: SongResumePoint;
  weeklyGoal: WeeklyPracticeGoal;
  recordings: SongRecordingMeta[];
  sourceHealth: SongSourceHealth[];
  accountSync?: { providerId: string; encrypted: boolean; lastSyncedAt?: string };
  sharedAccess: SongLibraryShareAccess[];
  resourceAccess: SongResourceShareAccess[];
  practiceSessions: SongPracticeSession[];
  annotations: SongAnnotation[];
  setlists: SongSetlist[];
  comments: SongCollaboratorComment[];
  appliedTranspositions: Record<string, number>;
  adaptiveOverrides: Record<string, SongAdaptiveOverride>;
  videoReferences: SongVideoReference[];
  practicePaths: SongPracticePath[];
  scheduledItems: SongScheduledItem[];
  pendingSyncOps: SongPendingSyncOperation[];
  readinessHistory: SongReadinessCheck[];
  drafts: SongDraft[];
  journalEntries: SongPracticeJournalEntry[];
  assignments: SongAssignment[];
  assignmentComments: SongAssignmentComment[];
  tempoRamps: SongTempoRamp[];
  rehearsalChecklists: RehearsalChecklist[];
  checklistProgress: RehearsalChecklistProgress[];
  transitionGoals: SongChordTransitionGoal[];
  songFamilies: SongFamily[];
  sectionBookmarks: SongSectionBookmark[];
  recallAttempts: SongRecallAttempt[];
  backingTracks: SongBackingTrack[];
  voicingPreferences: SongVoicingPreference[];
  chordShapePreferences: SongChordShapePreference[];
  equipmentNotes: SongEquipmentNotes[];
  recordingTargets: SongRecordingTarget[];
  auditionSessions: SongAuditionSession[];
  rehearsalRoles: SongRehearsalRole[];
  rehearsalAssignments: SongRehearsalAssignment[];
  rehearsalEvents: SongRehearsalEvent[];
  arrangementSnapshots: SongArrangementSnapshot[];
  stageCues: SongStageCue[];
  referenceLinks: SongReferenceLink[];
  concertOverrides: SongConcertOverride[];
  practicePresets: SongPracticePreset[];
  savedSearches: SongSavedSearch[];
  /** Aliases point to the stable song id, which remains the canonical record. */
  songAliases: Record<string, string[]>;
  sectionProvenance: Record<string, SongSectionProvenance>;
  listeningAssignments: SongListeningAssignment[];
  versionLineages: SongVersionLineage[];
  instrumentSetups: SongInstrumentSetupProfile[];
  rehearsalOutcomes: SongRehearsalOutcome[];
};

export type SongLibraryRole = "owner" | "editor" | "viewer" | "commenter" | "arranger" | "setlist-manager";
export type SongLibraryShareAccess = { libraryId: string; accountId: string; role: SongLibraryRole; invitedAt: string };
export type SongResourceShareAccess = { resourceType: "song" | "queue"; resourceId: string; accountId: string; role: Exclude<SongLibraryRole, "owner">; invitedAt: string };

export const SONG_LIBRARY_STORAGE_KEY = "chord-hero-song-library-v1";

export function emptySongLibraryState(): SongLibraryState {
  return { version: 19, collections: [], songs: [], archivedSongIds: [], favorites: [], recentSongIds: [], practiceProgress: [], practiceQueues: [], preferences: { largePrint: false, handsFree: false, simplifyMode: false, benchmarkOptIn: false, localRole: "owner", stage: { mode: "standard", autoScroll: false, autoScrollSeconds: 12 }, playabilityProfile: { maxFretSpan: 4, maxFret: 7, avoidBarre: false, preferredMode: "simplified" }, chordSpelling: "key", previewMuted: true, voiceCommandsEnabled: false, learningToolsTourCompleted: false, songDisplays: {}, familiarChords: [], dashboardCards: ["resume", "due", "next", "week" ], recommendationFocus: "balanced" }, queueHistory: [], weeklyGoal: { weekStart: getWeekStart(), targetSessions: 3, completedSessions: 0 }, recordings: [], sourceHealth: [], sharedAccess: [], resourceAccess: [], practiceSessions: [], annotations: [], setlists: [], comments: [], appliedTranspositions: {}, adaptiveOverrides: {}, videoReferences: [], practicePaths: [], scheduledItems: [], pendingSyncOps: [], readinessHistory: [], drafts: [], journalEntries: [], assignments: [], assignmentComments: [], tempoRamps: [], rehearsalChecklists: [], checklistProgress: [], transitionGoals: [], songFamilies: [], sectionBookmarks: [], recallAttempts: [], backingTracks: [], voicingPreferences: [], chordShapePreferences: [], equipmentNotes: [], recordingTargets: [], auditionSessions: [], rehearsalRoles: [], rehearsalAssignments: [], rehearsalEvents: [], arrangementSnapshots: [], stageCues: [], referenceLinks: [], concertOverrides: [], practicePresets: [], savedSearches: [], songAliases: {}, sectionProvenance: {}, listeningAssignments: [], versionLineages: [], instrumentSetups: [], rehearsalOutcomes: [] };
}

const STATE_LIMITS = { collections: 100, songs: 500, favorites: 500, practiceProgress: 500, practiceQueues: 100, queueHistory: 50, recordings: 500, sourceHealth: 200, sharedAccess: 500, resourceAccess: 500, practiceSessions: 500, annotations: 500, setlists: 100, comments: 500, videoReferences: 500, practicePaths: 50, scheduledItems: 200, pendingSyncOps: 200, readinessHistory: 30, drafts: 100, journalEntries: 200, assignments: 200, assignmentComments: 500, tempoRamps: 200, rehearsalChecklists: 50, checklistProgress: 500, transitionGoals: 500, songFamilies: 100, sectionBookmarks: 500, recallAttempts: 1000, backingTracks: 200, voicingPreferences: 500, equipmentNotes: 500, recordingTargets: 500, auditionSessions: 100, rehearsalRoles: 100, rehearsalAssignments: 500, rehearsalEvents: 500, arrangementSnapshots: 200, stageCues: 500, referenceLinks: 500, concertOverrides: 100, practicePresets: 100, savedSearches: 100, sectionProvenance: 2000 } as const;
const bounded = <T>(value: unknown, limit: number): T[] => Array.isArray(value) ? value.slice(0, limit) as T[] : [];
const boundedRecord = <T>(value: unknown, limit: number): Record<string, T> => value && typeof value === "object" ? Object.fromEntries(Object.entries(value).slice(0, limit)) as Record<string, T> : {};

const clampPercent = (value: unknown) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
const clampTempo = (value: unknown, fallback = 90) => Math.max(40, Math.min(240, Math.round(Number(value) || fallback)));
const inferSectionKind = (title: string): SongSectionKind => { const value = title.toLowerCase(); if (/intro|opening/.test(value)) return "intro"; if (/pre[- ]?chorus/.test(value)) return "pre-chorus"; if (/chorus|refrain|hook/.test(value)) return "chorus"; if (/bridge|middle 8/.test(value)) return "bridge"; if (/solo|instrumental|break/.test(value)) return "solo"; if (/coda/.test(value)) return "coda"; if (/ending|outro|tag/.test(value)) return "ending"; if (/verse/.test(value)) return "verse"; return "other"; };
const defaultTagGroups = (tags: string[] = []): SongTagGroups => ({ gig: tags.filter((tag) => /gig|set|live|worship|campfire/i.test(tag)), genre: tags.filter((tag) => /folk|hymn|blues|rock|pop|country|jazz|traditional/i.test(tag)), mood: tags.filter((tag) => /upbeat|calm|sad|joy|reflective|energetic/i.test(tag)), season: tags.filter((tag) => /summer|winter|spring|fall|holiday|christmas/i.test(tag)), audience: tags.filter((tag) => /beginner|family|kids|audience|sing-along/i.test(tag)) });
const normalizeSectionProvenance = (value: unknown): SongSectionProvenance | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const item = value as Partial<SongSectionProvenance>;
  if (!["source", "user-edited", "verified"].includes(String(item.status))) return undefined;
  const date = (candidate: unknown) => typeof candidate === "string" && !Number.isNaN(Date.parse(candidate)) ? candidate : undefined;
  return { status: item.status as SongSectionProvenance["status"], sourceLabel: boundedText(item.sourceLabel, 160), lastEditedAt: date(item.lastEditedAt), lastVerifiedAt: date(item.lastVerifiedAt) };
};
function normalizeBeatGrouping(value: unknown, meterValue: unknown, measureBeats: unknown): number[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > 8) return undefined;
  const groups = value.map(Number);
  if (groups.some((group) => !Number.isInteger(group) || group < 1 || group > 16)) return undefined;
  const meter = String(meterValue || "4/4").match(/^\s*(\d{1,2})\s*\/\s*(2|4|8|16)\s*$/);
  if (!meter) return undefined;
  const numerator = Number(meter[1]);
  const denominator = Number(meter[2]);
  const beats = Number.isFinite(measureBeats) && Number(measureBeats) > 0 ? Number(measureBeats) : numerator * 4 / denominator;
  const expectedUnits = beats * denominator / 4;
  return Math.abs(groups.reduce((sum, group) => sum + group, 0) - expectedUnits) < 0.001 ? groups : undefined;
}
const normalizeSection = (section: SongSection, index: number): SongSection => ({ ...section, id: String(section.id || `section-${index + 1}`), title: String(section.title || `Section ${index + 1}`).slice(0, 120), kind: section.kind ?? inferSectionKind(String(section.title || "")), provenance: normalizeSectionProvenance(section.provenance), blocks: bounded<SongBlock>(section.blocks, 24).map((block) => ({ ...block, text: typeof block.text === "string" ? block.text.slice(0, 4000) : undefined, chords: bounded<string>(block.chords, 64).map((chord) => String(chord).slice(0, 32)), lines: bounded<string>(block.lines, 32).map((line) => String(line).slice(0, 400)) })) });
const normalizeArrangementPartLanes = (value: unknown, sections: SongSection[]): SongArrangementPart[] => {
  const sectionIds = new Set(sections.map((section) => section.id));
  const instruments = SONG_INSTRUMENTS;
  const kinds: SongArrangementPartKind[] = ["lead-vocal", "harmony-vocal", "rhythm", "lead", "bass", "other"];
  return bounded<SongArrangementPart>(value, 4).flatMap((part, index) => {
    if (!part || !instruments.includes(part.instrument) || !kinds.includes(part.kind)) return [];
    let budget = 20_000;
    const alignedSections = bounded<SongArrangementPartSection>(part.sections, 64).flatMap((section) => {
      if (!section || !sectionIds.has(section.sectionId) || budget <= 0) return [];
      const content = typeof section.content === "string" ? section.content.slice(0, Math.min(1200, budget)) : "";
      budget -= content.length;
      return [{ sectionId: section.sectionId, content }];
    });
    return [{ id: String(part.id || `part-${index + 1}`).slice(0, 100), name: String(part.name || "Arrangement part").trim().slice(0, 80) || "Arrangement part", kind: part.kind, instrument: part.instrument, performer: typeof part.performer === "string" ? part.performer.slice(0, 80) : undefined, notes: typeof part.notes === "string" ? part.notes.slice(0, 600) : undefined, sections: alignedSections }];
  });
};
export const normalizeComposition = (input: unknown): SongComposition | undefined => {
  if (!input || typeof input !== "object") return undefined;
  const value = input as Partial<SongComposition>;
  const subdivision = [4, 8, 12, 16].includes(Number(value.subdivision)) ? Number(value.subdivision) as SongComposition["subdivision"] : 8;
  const instruments = SONG_INSTRUMENTS;
  const tracks = bounded<SongCompositionTrack>(value.tracks, 16).flatMap((track, index) => {
    if (!track || !instruments.includes(track.instrument) || !Array.isArray(track.tuning)) return [];
    const tuning = track.tuning.filter((pitch) => Number.isFinite(pitch)).slice(0, 7).map((pitch) => Math.max(20, Math.min(96, Math.round(pitch))));
    if ((track.instrument === "guitar" || track.instrument === "ukulele" || track.instrument === "bass") && tuning.length < 4) return [];
    return [{ id: String(track.id || `track-${index + 1}`).slice(0, 100), name: String(track.name || "Track").slice(0, 80), instrument: track.instrument, tuning, tuningLabel: String(track.tuningLabel || "Custom").slice(0, 80), capo: Math.max(0, Math.min(12, Math.round(Number(track.capo) || 0))), muted: track.muted === true, volume: Math.max(0, Math.min(1, Number.isFinite(track.volume) ? track.volume! : 1)), pan: Math.max(-1, Math.min(1, Number(track.pan) || 0)), solo: track.solo === true, sound: (["clean", "warm", "bright", "acoustic", "electric", "organ", "bell", "synth", "muted", "picked", "round-bass", "upright-bass", "soft-piano", "nylon", "steel", "overdrive", "chorus", "marimba", "synth-bass"] as const).find((sound) => sound === track.sound) ?? "clean", reverb: Math.max(0, Math.min(1, Number(track.reverb) || 0)), swing: Number.isFinite(track.swing) ? Math.max(0, Math.min(0.5, Number(track.swing))) : undefined, humanize: Number.isFinite(track.humanize) ? Math.max(0, Math.min(100, Number(track.humanize))) : undefined, soundfontProgram: Number.isFinite(track.soundfontProgram) ? Math.max(0, Math.min(127, Math.round(track.soundfontProgram!))) : undefined, midiChannel: Number.isInteger(track.midiChannel) ? Math.max(0, Math.min(15, Number(track.midiChannel))) : undefined }];
  });
  if (!tracks.length) return undefined;
  const sections = bounded<SongCompositionSection>(value.sections, 64).map((section, sectionIndex) => {
    const rawMeasures = section?.measuresByTrack && typeof section.measuresByTrack === "object" ? section.measuresByTrack : {};
    const measuresByTrack: Record<string, SongCompositionMeasure[]> = {};
    for (const track of tracks) {
      const measures = bounded<SongCompositionMeasure>((rawMeasures as Record<string, unknown>)[track.id], 512);
      measuresByTrack[track.id] = measures.map((measure, measureIndex) => ({
        id: String(measure?.id || `measure-${measureIndex + 1}`).slice(0, 100),
        beats: Number.isFinite(measure?.beats) && measure.beats! > 0 && measure.beats! <= 16 ? measure.beats : undefined,
        beatGrouping: normalizeBeatGrouping(measure?.beatGrouping, section?.timeSignature ?? value.timeSignature, measure?.beats),
        systemBreakBefore: measure?.systemBreakBefore === true,
        repeatStart: measure?.repeatStart === true,
        repeatEnd: measure?.repeatEnd === true,
        repeatTimes: Number.isInteger(measure?.repeatTimes) ? Math.max(2, Math.min(16, Math.round(measure.repeatTimes!))) : undefined,
        tempoChanges: bounded<{ beat: number; bpm: number }>(measure?.tempoChanges, 32).filter((mark) => Number.isFinite(mark?.beat) && mark.beat >= 0 && mark.beat < 16).map((mark) => ({ beat: mark.beat, bpm: clampTempo(mark.bpm) })),
        tempoRamps: bounded<NonNullable<SongCompositionMeasure["tempoRamps"]>[number]>(measure?.tempoRamps, 16).flatMap((ramp, rampIndex) => {
          if (!ramp || !Number.isFinite(ramp.startBeat) || !Number.isFinite(ramp.endBeat) || ramp.startBeat < 0 || ramp.endBeat <= ramp.startBeat || ramp.endBeat > 16 || !Number.isFinite(ramp.startBpm) || !Number.isFinite(ramp.endBpm)) return [];
          return [{ id: String(ramp.id || `tempo-ramp-${sectionIndex + 1}-${measureIndex + 1}-${rampIndex + 1}`).slice(0, 100), startBeat: Math.max(0, Math.min(16, ramp.startBeat)), endBeat: Math.max(0, Math.min(16, ramp.endBeat)), startBpm: clampTempo(ramp.startBpm), endBpm: clampTempo(ramp.endBpm) }];
        }),
        endingPasses: Array.isArray(measure?.endingPasses) ? [...new Set(measure.endingPasses.filter((pass) => Number.isInteger(pass) && pass >= 1 && pass <= 32))].slice(0, 32).sort((a, b) => a - b) : undefined,
        events: bounded<SongCompositionEvent>(measure?.events, 128).flatMap<SongCompositionEvent>((event, eventIndex) => {
          if (!event || !Number.isFinite(event.startBeat) || !Number.isFinite(event.durationBeats) || event.startBeat < 0 || event.durationBeats <= 0 || event.startBeat > 64 || event.durationBeats > 64) return [];
          const common = { id: String(event.id || `event-${eventIndex + 1}`).slice(0, 100), startBeat: Math.round(event.startBeat * 6720) / 6720, durationBeats: Math.round(event.durationBeats * 6720) / 6720, accent: event.accent === true, bendSemitones: Number.isFinite(event.bendSemitones) ? Math.max(-12, Math.min(12, event.bendSemitones!)) : undefined, slideToFret: Number.isFinite(event.slideToFret) ? Math.max(0, Math.min(24, event.slideToFret!)) : undefined, connectedTo: typeof event.connectedTo === "string" ? event.connectedTo.slice(0, 100) : undefined, strumSeconds: Number.isFinite(event.strumSeconds) ? Math.max(0,Math.min(.5,event.strumSeconds!)) : undefined, velocity: Math.max(0.05, Math.min(1, Number(event.velocity) || 0.75)), grace: event.grace === true, splitGroup: typeof event.splitGroup === "string" ? event.splitGroup.slice(0,100) : undefined, articulation: (["staccato", "tenuto", "marcato"] as const).find((item) => item === event.articulation), dynamic: (["pp", "p", "mp", "mf", "f", "ff"] as const).find((item) => item === event.dynamic), tie: event.tie === true, tuplet: [3, 5, 7].includes(Number(event.tuplet)) ? Number(event.tuplet) : undefined, technique: (["hammer-on", "pull-off", "slide", "bend", "vibrato", "palm-mute", "strum-up", "strum-down"] as const).find((technique) => technique === event.technique), midiPitches: Array.isArray(event.midiPitches) ? event.midiPitches.filter(Number.isFinite).slice(0, 12).map((pitch) => Math.max(0, Math.min(127, Math.round(pitch)))) : undefined, lyric: typeof event.lyric === "string" ? event.lyric.slice(0, 120) : undefined };
          if (event.kind === "rest") return [{ ...common, kind: "rest" as const }];
          if (event.kind === "note" && common.midiPitches?.length) return [{ ...common, kind: "note" as const, string: event.string, fret: event.fret }];
          if (event.kind === "chord" && typeof event.chord === "string") {
            const voicing = Array.isArray(event.voicing) ? event.voicing.slice(0, 7).map((fret) => fret === null ? null : typeof fret === "number" && Number.isFinite(fret) ? Math.max(0, Math.min(24, Math.round(fret))) : null) : undefined;
            return [{ ...common, kind: "chord" as const, chord: event.chord.slice(0, 32), voicing }];
          }
          if (event.kind === "note" && Number.isInteger(event.string) && Number.isInteger(event.fret) && event.string! >= 1 && event.string! <= track.tuning.length && event.fret! >= 0 && event.fret! <= 24) {
            return [{ ...common, kind: "note" as const, string: event.string!, fret: event.fret! }];
          }
          return [];
        })
      }));
    }
    const kind = ["intro", "verse", "pre-chorus", "chorus", "bridge", "solo", "coda", "ending", "other"].includes(String(section?.kind)) ? section?.kind ?? "other" : "other";
    const rawMix = section?.mixByTrack && typeof section.mixByTrack === "object" ? section.mixByTrack : {};
    const mixByTrack = Object.fromEntries(tracks.flatMap((track) => {
      const mix = (rawMix as Record<string, { volume?: unknown; pan?: unknown; reverb?: unknown }>)[track.id];
      if (!mix || typeof mix !== "object") return [];
      return [[track.id, { volume: Number.isFinite(mix.volume) ? Math.max(0, Math.min(1, Number(mix.volume))) : undefined, pan: Number.isFinite(mix.pan) ? Math.max(-1, Math.min(1, Number(mix.pan))) : undefined, reverb: Number.isFinite(mix.reverb) ? Math.max(0, Math.min(1, Number(mix.reverb))) : undefined }]];
    }));
    const cues = bounded<NonNullable<SongCompositionSection["cues"]>[number]>(section?.cues, 128).flatMap((cue, cueIndex) => {
      if (!cue || !Number.isFinite(cue.measure) || !Number.isFinite(cue.beat) || cue.measure < 1 || cue.beat < 1) return [];
      return [{ id: String(cue.id || `cue-${sectionIndex + 1}-${cueIndex + 1}`).slice(0, 100), label: String(cue.label || "Cue").trim().slice(0, 80) || "Cue", measure: Math.max(1, Math.min(512, Math.round(cue.measure))), beat: Math.max(1, Math.min(16, Number(cue.beat))) }];
    }).sort((left, right) => left.measure - right.measure || left.beat - right.beat);
    const mixAutomation = bounded<NonNullable<SongCompositionSection["mixAutomation"]>[number]>(section?.mixAutomation, 1024).flatMap((point, pointIndex) => {
      if (!point || !tracks.some((track) => track.id === point.trackId) || !Number.isFinite(point.measure) || !Number.isFinite(point.beat) || point.measure < 1 || point.beat < 0 || point.beat > 16) return [];
      return [{ id: String(point.id || `mix-point-${sectionIndex + 1}-${pointIndex + 1}`).slice(0, 100), trackId: point.trackId, measure: Math.max(1, Math.min(512, Math.round(point.measure))), beat: Math.max(0, Math.min(16, point.beat)), volume: Number.isFinite(point.volume) ? Math.max(0, Math.min(1, point.volume!)) : undefined, pan: Number.isFinite(point.pan) ? Math.max(-1, Math.min(1, Number(point.pan))) : undefined, reverb: Number.isFinite(point.reverb) ? Math.max(0, Math.min(1, point.reverb!)) : undefined, transition: point.transition === "linear" ? "linear" as const : "hold" as const }];
    }).sort((left, right) => left.measure - right.measure || left.beat - right.beat);
    const midiAutomation = bounded<NonNullable<SongCompositionSection["midiAutomation"]>[number]>(section?.midiAutomation, 2048).flatMap((point, pointIndex) => {
      const kinds = ["program", "volume", "pan", "expression", "modulation", "sustain", "reverb"] as const;
      if (!point || !tracks.some((track) => track.id === point.trackId) || !kinds.includes(point.kind) || !Number.isFinite(point.measure) || !Number.isFinite(point.beat) || !Number.isFinite(point.value) || point.measure < 1 || point.beat < 0 || point.beat > 16) return [];
      return [{ id: String(point.id || `midi-point-${sectionIndex + 1}-${pointIndex + 1}`).slice(0, 100), trackId: point.trackId, measure: Math.max(1, Math.min(512, Math.round(point.measure))), beat: Math.max(0, Math.min(16, point.beat)), kind: point.kind, value: Math.max(0, Math.min(127, Math.round(point.value))) }];
    }).sort((left, right) => left.measure - right.measure || left.beat - right.beat);
    const validDate = (candidate: unknown) => typeof candidate === "string" && !Number.isNaN(Date.parse(candidate)) ? candidate : new Date(0).toISOString();
    const reviewThreads = bounded<NonNullable<SongCompositionSection["reviewThreads"]>[number]>(section?.reviewThreads, 200).flatMap((thread, threadIndex) => {
      if (!thread || !tracks.some((track) => track.id === thread.trackId) || !Number.isInteger(thread.measureIndex) || thread.measureIndex < 0 || typeof thread.text !== "string" || !thread.text.trim()) return [];
      const replies = bounded<NonNullable<typeof thread.replies>[number]>(thread.replies, 32).flatMap((reply, replyIndex) => reply && typeof reply.text === "string" && reply.text.trim() ? [{ id: String(reply.id || `reply-${threadIndex + 1}-${replyIndex + 1}`).slice(0, 100), author: String(reply.author || "You").slice(0, 80), text: reply.text.trim().slice(0, 1200), createdAt: validDate(reply.createdAt) }] : []);
      return [{ id: String(thread.id || `review-${sectionIndex + 1}-${threadIndex + 1}`).slice(0, 100), author: String(thread.author || "You").slice(0, 80), text: thread.text.trim().slice(0, 1200), createdAt: validDate(thread.createdAt), trackId: thread.trackId, measureIndex: Math.max(0, Math.min(511, thread.measureIndex)), eventId: typeof thread.eventId === "string" ? thread.eventId.slice(0, 100) : undefined, resolvedAt: typeof thread.resolvedAt === "string" && !Number.isNaN(Date.parse(thread.resolvedAt)) ? thread.resolvedAt : undefined, replies }];
    });
    return { id: String(section?.id || `composition-section-${sectionIndex + 1}`).slice(0, 100), title: String(section?.title || `Section ${sectionIndex + 1}`).slice(0, 120), kind: kind as SongSectionKind, repeats: Math.max(1, Math.min(32, Math.round(Number(section?.repeats) || 1))), bpm: section?.bpm ? clampTempo(section.bpm) : undefined, key: typeof section?.key === "string" ? section.key.slice(0, 12) : undefined, navigationMark: section?.navigationMark === "segno" || section?.navigationMark === "coda" ? section.navigationMark : undefined, navigationJump: ["da-capo", "dal-segno", "to-coda", "fine"].includes(String(section?.navigationJump)) ? section!.navigationJump : undefined, timeSignature: typeof section?.timeSignature === "string" ? section.timeSignature.slice(0, 12) : undefined, lyrics: typeof section?.lyrics === "string" ? section.lyrics.slice(0, 4000) : undefined, notes: typeof section?.notes === "string" ? section.notes.slice(0, 2000) : undefined, linkedTo: typeof section?.linkedTo === "string" ? section.linkedTo.slice(0, 100) : undefined, pageBreak: section?.pageBreak === true, mixByTrack, mixAutomation, midiAutomation, cues, reviewThreads, measuresByTrack };
  });
  if (!sections.length) return undefined;
  const master: Partial<SongCompositionMaster> = value.master && typeof value.master === "object" ? value.master : {};
  const lyricPronunciations = bounded<SongLyricPronunciation>(value.lyricPronunciations, 256).flatMap((entry) => typeof entry?.word === "string" && entry.word.trim() ? [{ word: entry.word.trim().slice(0, 64), syllables: Math.max(1, Math.min(12, Math.round(Number(entry.syllables) || 1))), stress: entry.stress === "light" || entry.stress === "stressed" ? entry.stress : undefined, rhymeKey: typeof entry.rhymeKey === "string" ? entry.rhymeKey.trim().toLowerCase().replace(/[^a-z0-9əɪʊæɑɔɛʌɚː-]/g, "").slice(0, 24) || undefined : undefined }] : []);
  return { version: 1, key: String(value.key || "C").slice(0, 12), bpm: clampTempo(value.bpm), timeSignature: String(value.timeSignature || "4/4").slice(0, 12), subdivision, swing: Math.max(0, Math.min(0.5, Number(value.swing) || 0)), humanize: Math.max(0, Math.min(100, Number(value.humanize) || 0)), humanizeSeed: Number.isFinite(value.humanizeSeed) ? Math.max(1, Math.min(2_147_483_647, Math.round(value.humanizeSeed!))) : 1, master: { lowCutHz: Math.max(20, Math.min(250, Number(master.lowCutHz) || 20)), lowDb: Math.max(-12, Math.min(12, Number(master.lowDb) || 0)), midDb: Math.max(-12, Math.min(12, Number(master.midDb) || 0)), highDb: Math.max(-12, Math.min(12, Number(master.highDb) || 0)), compression: Math.max(0, Math.min(100, Number(master.compression) || 0)), limiter: master.limiter === true, outputDb: Math.max(-12, Math.min(6, Number(master.outputDb) || 0)) }, tracks, sections, lyricPronunciations };
};
function normalizeBuilderPartVariations(value: unknown): NonNullable<LibrarySong["builderPartVariations"]> {
  const instruments = SONG_INSTRUMENTS;
  return bounded<NonNullable<LibrarySong["builderPartVariations"]>[number]>(value, 40).flatMap((item, index) => {
    if (!item || !instruments.includes(item.instrument) || !Array.isArray(item.measures)) return [];
    const composition = normalizeComposition({ version: 1, key: "C", bpm: 90, timeSignature: "4/4", subdivision: 8, tracks: [{ id: "variation-track", name: "Variation", instrument: item.instrument, tuning: item.tuning, tuningLabel: item.tuningLabel, capo: item.capo, ...(item.trackSettings ?? {}) }], sections: [{ id: "variation-section", title: "Variation", kind: "other", repeats: 1, measuresByTrack: { "variation-track": item.measures } }] });
    if (!composition) return [];
    const track = composition.tracks[0];
    const trackSettings = { muted: track.muted, volume: track.volume, pan: track.pan, solo: track.solo, sound: track.sound, reverb: track.reverb, swing: track.swing, humanize: track.humanize, soundfontProgram: track.soundfontProgram };
    return [{ id: String(item.id || `part-variation-${index + 1}`).slice(0, 100), name: String(item.name || "Part variation").trim().slice(0, 80) || "Part variation", instrument: track.instrument, tuning: track.tuning, tuningLabel: track.tuningLabel, capo: track.capo, trackSettings, measures: composition.sections[0].measuresByTrack[track.id], savedAt: typeof item.savedAt === "string" && !Number.isNaN(Date.parse(item.savedAt)) ? item.savedAt : new Date(0).toISOString() }];
  });
}
const normalizeLibrarySong = (song: LibrarySong, index: number): LibrarySong => { const sections = bounded<SongSection>(song.sections, 64).map(normalizeSection); const songMap = bounded<SongMapNode>(song.songMap, 64).length ? bounded<SongMapNode>(song.songMap, 64) : sections.map((section, order) => ({ sectionId: section.id, label: section.title, kind: section.kind ?? "other", order })); const lyricSheets = bounded<SongLyricSheet>(song.lyricSheets, 4).length ? bounded<SongLyricSheet>(song.lyricSheets, 4).map((sheet) => ({ ...sheet, name: String(sheet.name || "Lyric sheet").slice(0, 80), rangeLabel: sheet.rangeLabel?.slice(0, 80), sections: bounded<SongSection>(sheet.sections, 64).map(normalizeSection) })) : [{ id: `${song.id || `song-${index + 1}`}-original`, name: "Original", kind: "original" as const, sections }]; const rights = song.rights && ["public-domain", "licensed", "authorized", "user-provided", "unknown"].includes(song.rights.status) ? { status: song.rights.status, evidence: song.rights.evidence?.slice(0, 500), provider: song.rights.provider?.slice(0, 120), verifiedAt: typeof song.rights.verifiedAt === "string" && !Number.isNaN(Date.parse(song.rights.verifiedAt)) ? song.rights.verifiedAt : undefined } as SongRightsMetadata : undefined; return { ...song, rights, id: String(song.id || `song-${index + 1}`), title: String(song.title || "Untitled song").slice(0, 160), artist: String(song.artist || "Unknown artist").slice(0, 160), tags: bounded<string>(song.tags, 32).map((tag) => String(tag).slice(0, 48)), sections, songMap, lyricSheets, tagGroups: { ...defaultTagGroups(song.tags), ...(song.tagGroups ?? {}) }, variations: bounded<SongVariation>(song.variations, 16).map((variation) => ({ ...variation, bpm: clampTempo(variation.bpm, song.bpm), capo: Math.max(0, Math.min(12, Math.round(Number(variation.capo) || 0))), arrangementKind: variation.arrangementKind ?? (/finger/i.test(variation.name) ? "fingerstyle" : /simpl/i.test(variation.name) ? "simplified" : "original") })), bpm: clampTempo(song.bpm), composition: normalizeComposition(song.composition), builderArrangements: bounded<NonNullable<LibrarySong["builderArrangements"]>[number]>(song.builderArrangements, 12).flatMap((item) => { const composition = normalizeComposition(item?.composition); return composition ? [{ id: String(item.id).slice(0, 100), name: String(item.name || "Arrangement").slice(0, 80), composition }] : []; }), builderPhrases: bounded<NonNullable<LibrarySong["builderPhrases"]>[number]>(song.builderPhrases, 40).flatMap((phrase) => { const source = song.composition?.tracks[0]; if (!source || !phrase?.measures) return []; const composition = normalizeComposition({ ...song.composition, tracks: [{ ...source, tuning: phrase.tuning, capo: phrase.capo }], sections: [{ id: "phrase", title: "Phrase", kind: "other", repeats: 1, measuresByTrack: { [source.id]: phrase.measures } }] }); return composition ? [{ id: String(phrase.id).slice(0,100), name: String(phrase.name || "Phrase").slice(0,80), tuning: composition.tracks[0].tuning, capo: composition.tracks[0].capo, measures: composition.sections[0].measuresByTrack[source.id] }] : []; }), builderRevisions: bounded<NonNullable<LibrarySong["builderRevisions"]>[number]>(song.builderRevisions, 20).flatMap((revision) => { const composition = normalizeComposition(revision?.composition); return composition ? [{ id: String(revision.id).slice(0, 100), name: String(revision.name || "Autosave").slice(0, 80), savedAt: String(revision.savedAt).slice(0, 40), composition }] : []; }), builderPracticeSessions: bounded<NonNullable<LibrarySong["builderPracticeSessions"]>[number]>(song.builderPracticeSessions, 100).flatMap((session) => { if (!session || typeof session.sectionId !== "string") return []; const count = (value: unknown) => Math.max(0, Math.min(10000, Math.round(Number(value) || 0))); const playedAt = typeof session.playedAt === "string" && !Number.isNaN(Date.parse(session.playedAt)) ? session.playedAt : new Date(0).toISOString(); return [{ id: String(session.id || `practice-${index}`).slice(0, 100), sectionId: session.sectionId.slice(0, 100), playedAt, matched: count(session.matched), missed: count(session.missed), early: count(session.early), onTime: count(session.onTime), late: count(session.late), bpm: Number.isFinite(session.bpm) ? clampTempo(session.bpm, song.bpm) : undefined, measures: Array.isArray(session.measures) ? session.measures.slice(0, 512).flatMap((item) => Number.isInteger(item?.measure) && item.measure >= 1 && item.measure <= 512 ? [{ measure: item.measure, matched: count(item.matched), missed: count(item.missed), early: count(item.early), onTime: count(item.onTime), late: count(item.late) }] : []) : undefined }]; }), builderPracticeGoals: bounded<NonNullable<LibrarySong["builderPracticeGoals"]>[number]>(song.builderPracticeGoals, 32).flatMap((goal, goalIndex) => { if (!goal || typeof goal.sectionId !== "string") return []; const createdAt = typeof goal.createdAt === "string" && !Number.isNaN(Date.parse(goal.createdAt)) ? goal.createdAt : new Date(0).toISOString(); return [{ id: String(goal.id || `goal-${index}-${goalIndex}`).slice(0, 100), sectionId: goal.sectionId.slice(0, 100), name: String(goal.name || "Practice goal").slice(0, 80), targetBpm: clampTempo(goal.targetBpm, song.bpm), targetAccuracy: clampPercent(goal.targetAccuracy), targetSessions: Math.max(1, Math.min(100, Math.round(Number(goal.targetSessions) || 5))), createdAt }]; }) }; };

const REHEARSAL_ROLE_KINDS: SongRehearsalRoleKind[] = ["vocals", "guitar", "cues", "gear", "custom"];
const STAGE_CUE_KINDS: SongStageCueKind[] = ["count-in", "mute", "solo", "talk", "custom"];
const clampSeconds = (value: unknown) => Math.max(0, Math.min(86400, Math.round(Number(value) || 0)));
const boundedText = (value: unknown, limit: number) => typeof value === "string" ? value.trim().slice(0, limit) : undefined;

/** Additive v1-v19 reader used by local storage, plain backups, and encrypted backups. */
export function migrateSongLibraryState(input: unknown): SongLibraryState {
  const parsed = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const defaults = emptySongLibraryState();
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].includes(Number(parsed.version)) || !Array.isArray(parsed.collections) || !Array.isArray(parsed.songs)) return defaults;
  const rawPreferences = parsed.preferences && typeof parsed.preferences === "object" ? parsed.preferences as Partial<SongLibraryState["preferences"]> : {};
  const rawPlayability = (rawPreferences.playabilityProfile && typeof rawPreferences.playabilityProfile === "object" ? rawPreferences.playabilityProfile : {}) as Partial<SongPlayabilityProfile>;
  const rawSongDisplays = boundedRecord<SongDisplayPreferences>(rawPreferences.songDisplays, STATE_LIMITS.songs);
  const dashboardCards = bounded<SongDashboardCard>(rawPreferences.dashboardCards, 5).filter((card): card is SongDashboardCard => ["resume", "due", "next", "week", "health"].includes(card));
  const rawOnboarding = rawPreferences.onboarding && typeof rawPreferences.onboarding === "object" ? rawPreferences.onboarding as Partial<SongOnboarding> : undefined;
  const onboarding = rawOnboarding && SONG_INSTRUMENTS.includes(rawOnboarding.instrument as SongInstrument) && ["learn-songs", "build-technique", "prepare-performance"].includes(rawOnboarding.goal as string) ? { instrument: rawOnboarding.instrument as SongInstrument, goal: rawOnboarding.goal as SongLearningGoal, completedAt: typeof rawOnboarding.completedAt === "string" && !Number.isNaN(Date.parse(rawOnboarding.completedAt)) ? rawOnboarding.completedAt : new Date(0).toISOString() } : undefined;
  const preferences: SongLibraryState["preferences"] = { ...defaults.preferences, ...rawPreferences, chordSpelling: ["key", "sharps", "flats"].includes(rawPreferences.chordSpelling as string) ? rawPreferences.chordSpelling as SongLibraryState["preferences"]["chordSpelling"] : defaults.preferences.chordSpelling, recommendationFocus: ["balanced", "weak-sections", "new-songs", "review-due"].includes(rawPreferences.recommendationFocus as string) ? rawPreferences.recommendationFocus as SongRecommendationFocus : "balanced", previewMuted: rawPreferences.previewMuted !== false, voiceCommandsEnabled: rawPreferences.voiceCommandsEnabled === true, learningToolsTourCompleted: rawPreferences.learningToolsTourCompleted === true, familiarChords: [...new Set(bounded<string>(rawPreferences.familiarChords, 64).map((chord) => String(chord).trim().slice(0, 24)).filter(Boolean))], dashboardCards: dashboardCards.length ? [...new Set(dashboardCards)] : defaults.preferences.dashboardCards, onboarding, songDisplays: Object.fromEntries(Object.entries(rawSongDisplays).map(([songId, display]) => [songId.slice(0, 160), { chords: display?.chords !== false, lyrics: display?.lyrics !== false, tab: display?.tab !== false }])), playabilityProfile: {
    maxFretSpan: Math.max(1, Math.min(6, Math.round(Number(rawPlayability.maxFretSpan) || defaults.preferences.playabilityProfile.maxFretSpan))),
    maxFret: Math.max(1, Math.min(24, Math.round(Number(rawPlayability.maxFret) || defaults.preferences.playabilityProfile.maxFret))),
    avoidBarre: rawPlayability.avoidBarre === true,
    preferredMode: ["open", "barre", "partial-barre", "simplified"].includes(rawPlayability.preferredMode as string) ? rawPlayability.preferredMode as SongVoicingMode : defaults.preferences.playabilityProfile.preferredMode,
  } };
  for (const [songId, display] of Object.entries(rawSongDisplays)) if (preferences.songDisplays[songId]) preferences.songDisplays[songId].orientation = display?.orientation === "left" ? "left" : "right";
  return {
    ...defaults,
    ...parsed,
    version: 19,
    libraryCare: normalizeLibraryCare(parsed.libraryCare),
    collections: bounded<SongLibraryCollection>(parsed.collections, STATE_LIMITS.collections).map((collection) => ({ ...collection, songIds: bounded<string>(collection.songIds, STATE_LIMITS.songs) })),
    songs: bounded<LibrarySong>(parsed.songs, STATE_LIMITS.songs).map((song, index) => {
      const normalized = normalizeLibrarySong(song, index);
      normalized.lyricSheets = normalized.lyricSheets?.map((sheet) => ({
        ...sheet,
        languageCode: typeof sheet.languageCode === "string" && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/i.test(sheet.languageCode) ? sheet.languageCode.slice(0, 24) : undefined,
        transliteration: sheet.transliteration === true,
      }));
      normalized.partLanes = normalizeArrangementPartLanes(song.partLanes, normalized.sections);
      normalized.builderPartVariations = normalizeBuilderPartVariations(song.builderPartVariations);
      return normalized;
    }),
    archivedSongIds: bounded<string>(parsed.archivedSongIds, STATE_LIMITS.songs),
    favorites: bounded<string>(parsed.favorites, STATE_LIMITS.favorites),
    recentSongIds: bounded<string>(parsed.recentSongIds, 12),
    practiceProgress: bounded<SongPracticeProgress>(parsed.practiceProgress, STATE_LIMITS.practiceProgress).map((progress) => ({ ...progress, sectionMastery: boundedRecord<number>(progress.sectionMastery, 64), sectionConfidence: Object.fromEntries(Object.entries(boundedRecord<number>(progress.sectionConfidence, 64)).map(([key, value]) => [key, clampPercent(value)])), confidence: clampPercent(progress.confidence), lastOutcome: ["easier", "steady", "needs-work"].includes(String(progress.lastOutcome)) ? progress.lastOutcome : undefined, outcomeCounts: Object.fromEntries(Object.entries(boundedRecord<number>(progress.outcomeCounts, 3)).filter(([key]) => ["easier", "steady", "needs-work"].includes(key)).map(([key, value]) => [key, Math.max(0, Math.min(10000, Math.round(Number(value) || 0)))])), sectionReviews: Object.fromEntries(Object.entries(boundedRecord<SongSectionReviewState>(progress.sectionReviews, 64)).map(([key, review]) => [key, { ...review, sectionId: review.sectionId ?? key, intervalDays: Math.max(0.25, Math.min(365, Number(review.intervalDays) || 1)), repetitions: Math.max(0, Math.min(1000, Math.round(Number(review.repetitions) || 0))), ease: Math.max(1.3, Math.min(3, Number(review.ease) || 2.5)), lapses: Math.max(0, Math.min(1000, Math.round(Number(review.lapses) || 0))) }])) })),
    practiceQueues: bounded<SongPracticeQueue>(parsed.practiceQueues, STATE_LIMITS.practiceQueues).map((queue) => ({ ...queue, songIds: bounded<string>(queue.songIds, STATE_LIMITS.songs) })),
    preferences,
    queueHistory: bounded<SongQueueHistory>(parsed.queueHistory, STATE_LIMITS.queueHistory),
    resumePoint: parsed.resumePoint && typeof parsed.resumePoint === "object" ? { ...(parsed.resumePoint as SongResumePoint), queueId: String((parsed.resumePoint as SongResumePoint).queueId || "direct").slice(0, 100), songId: String((parsed.resumePoint as SongResumePoint).songId || "").slice(0, 160), variationId: boundedText((parsed.resumePoint as SongResumePoint).variationId, 100), sectionId: boundedText((parsed.resumePoint as SongResumePoint).sectionId, 120), tempoBpm: typeof (parsed.resumePoint as SongResumePoint).tempoBpm === "number" ? clampTempo((parsed.resumePoint as SongResumePoint).tempoBpm) : undefined, updatedAt: String((parsed.resumePoint as SongResumePoint).updatedAt || new Date(0).toISOString()) } : undefined,
    weeklyGoal: { ...defaults.weeklyGoal, ...(parsed.weeklyGoal && typeof parsed.weeklyGoal === "object" ? parsed.weeklyGoal : {}) },
    recordings: bounded<SongRecordingMeta>(parsed.recordings, STATE_LIMITS.recordings).map((recording) => ({ ...recording, waveform: Array.isArray(recording.waveform) ? recording.waveform.slice(0, 512).map((value) => Math.max(0, Math.min(1, Number(value) || 0))) : undefined, chordFeedback: Array.isArray(recording.chordFeedback) ? bounded<SongRecordingChordFeedback>(recording.chordFeedback, 16).flatMap((item) => item && typeof item.expectedChord === "string" && typeof item.detectedChord === "string" ? [{ ...item, measureIndex: Math.max(1, Math.min(512, Math.round(Number(item.measureIndex) || 1))), beatIndex: Math.max(1, Math.min(64, Math.round(Number(item.beatIndex) || 1))), expectedChord: item.expectedChord.slice(0, 32), detectedChord: item.detectedChord.slice(0, 32), confidence: clampPercent(item.confidence), signatureMatch: Number.isFinite(item.signatureMatch) ? clampPercent(item.signatureMatch) : undefined }] : []) : undefined, chordAccuracyScore: Number.isFinite(recording.chordAccuracyScore) ? clampPercent(recording.chordAccuracyScore) : undefined, chordAnalysisNote: boundedText(recording.chordAnalysisNote, 500), measureFeedback: Array.isArray(recording.measureFeedback) ? recording.measureFeedback.slice(0, 256).flatMap((item) => {
      if (!item || !["score-aligned", "activity-only"].includes(String(item.mode))) return [];
      const boundedCount = (value: unknown) => Math.max(0, Math.min(4096, Math.round(Number(value) || 0)));
      return [{ ...item, sectionId: String(item.sectionId || "").slice(0, 120), sectionTitle: String(item.sectionTitle || "Section").slice(0, 120), measureIndex: Math.max(1, Math.min(512, Math.round(Number(item.measureIndex) || 1))), repeat: Math.max(1, Math.min(32, Math.round(Number(item.repeat) || 1))), startMs: Math.max(0, Math.min(86_400_000, Math.round(Number(item.startMs) || 0))), durationMs: Math.max(1, Math.min(600_000, Math.round(Number(item.durationMs) || 1))), mode: item.mode as SongRecordingMeasureFeedback["mode"], expectedAttacks: boundedCount(item.expectedAttacks), matchedAttacks: boundedCount(item.matchedAttacks), missedAttacks: boundedCount(item.missedAttacks), earlyAttacks: boundedCount(item.earlyAttacks), lateAttacks: boundedCount(item.lateAttacks), chordChanges: boundedCount(item.chordChanges), matchedChordChanges: boundedCount(item.matchedChordChanges), meanOffsetMs: Number.isFinite(item.meanOffsetMs) ? Math.max(-5000, Math.min(5000, Math.round(item.meanOffsetMs!))) : undefined, activityPercent: Math.max(0, Math.min(100, Math.round(Number(item.activityPercent) || 0))), coachStepStart: Number.isInteger(item.coachStepStart) ? Math.max(0, Math.min(4096, item.coachStepStart!)) : undefined, coachStepEnd: Number.isInteger(item.coachStepEnd) ? Math.max(0, Math.min(4096, item.coachStepEnd!)) : undefined }];
    }) : undefined })),
    sourceHealth: bounded<SongSourceHealth>(parsed.sourceHealth, STATE_LIMITS.sourceHealth).map((health) => ({ ...health, metadataHistory: Array.isArray(health.metadataHistory) ? health.metadataHistory.slice(-20).flatMap((snapshot) => snapshot && typeof snapshot.title === "string" && typeof snapshot.artist === "string" && typeof snapshot.recordedAt === "string" && !Number.isNaN(Date.parse(snapshot.recordedAt)) ? [{ title: snapshot.title.slice(0, 160), artist: snapshot.artist.slice(0, 160), recordedAt: snapshot.recordedAt, changedFields: Array.isArray(snapshot.changedFields) ? snapshot.changedFields.filter((field): field is "title" | "artist" => field === "title" || field === "artist").slice(0, 2) : [] }] : []) : undefined })),
    accountSync: parsed.accountSync as SongLibraryState["accountSync"],
    sharedAccess: bounded<SongLibraryShareAccess>(parsed.sharedAccess, STATE_LIMITS.sharedAccess),
    resourceAccess: bounded<SongResourceShareAccess>(parsed.resourceAccess, STATE_LIMITS.resourceAccess),
    practiceSessions: bounded<SongPracticeSession>(parsed.practiceSessions, STATE_LIMITS.practiceSessions),
    annotations: bounded<SongAnnotation>(parsed.annotations, STATE_LIMITS.annotations).map((annotation) => ({ ...annotation, kind: ["note", "uncertain-chord", "uncertain-lyric", "uncertain-tab"].includes(String(annotation.kind)) ? annotation.kind : "note", marker: annotation.marker ? { ...annotation.marker, measure: typeof annotation.marker.measure === "number" && Number.isFinite(annotation.marker.measure) ? Math.max(1, Math.min(9999, Math.round(annotation.marker.measure))) : undefined, beat: typeof annotation.marker.beat === "number" && Number.isFinite(annotation.marker.beat) ? Math.max(1, Math.min(64, Math.round(annotation.marker.beat * 1000) / 1000)) : undefined, chord: annotation.marker.chord?.slice(0, 32) } : undefined, body: String(annotation.body || "").slice(0, 1200), resolvedAt: typeof annotation.resolvedAt === "string" && !Number.isNaN(Date.parse(annotation.resolvedAt)) ? annotation.resolvedAt : undefined })),
    setlists: bounded<SongSetlist>(parsed.setlists, STATE_LIMITS.setlists).map((setlist) => ({ ...setlist, entries: bounded<SongSetlist["entries"][number]>(setlist.entries, STATE_LIMITS.songs).map((entry) => ({ ...entry, performance: entry.performance ? { ...entry.performance, notes: entry.performance.notes?.slice(0, 400), capo: typeof entry.performance.capo === "number" ? Math.max(0, Math.min(12, entry.performance.capo)) : undefined, tempo: typeof entry.performance.tempo === "number" ? Math.max(40, Math.min(240, entry.performance.tempo)) : undefined } : undefined })) })),
    comments: bounded<SongCollaboratorComment>(parsed.comments, STATE_LIMITS.comments),
    appliedTranspositions: boundedRecord<number>(parsed.appliedTranspositions, STATE_LIMITS.songs),
    adaptiveOverrides: boundedRecord<SongAdaptiveOverride>(parsed.adaptiveOverrides, STATE_LIMITS.songs),
    videoReferences: bounded<SongVideoReference>(parsed.videoReferences, STATE_LIMITS.videoReferences),
    practicePaths: bounded<SongPracticePath>(parsed.practicePaths, STATE_LIMITS.practicePaths),
    scheduledItems: bounded<SongScheduledItem>(parsed.scheduledItems, STATE_LIMITS.scheduledItems),
    pendingSyncOps: bounded<SongPendingSyncOperation>(parsed.pendingSyncOps, STATE_LIMITS.pendingSyncOps),
    readinessHistory: bounded<SongReadinessCheck>(parsed.readinessHistory, STATE_LIMITS.readinessHistory).map((item) => ({ ...item, handFatigueNote: typeof item.handFatigueNote === "string" ? item.handFatigueNote.slice(0, 240) : undefined })),
    drafts: bounded<SongDraft>(parsed.drafts, STATE_LIMITS.drafts).map((draft) => ({ ...draft, title: String(draft.title ?? "").slice(0, 120), artist: draft.artist?.slice(0, 120), idea: String(draft.idea ?? "").slice(0, 2000), chordIdeas: bounded<string>(draft.chordIdeas, 32).map((chord) => chord.slice(0, 24)) })),
    journalEntries: bounded<SongPracticeJournalEntry>(parsed.journalEntries, STATE_LIMITS.journalEntries).map((entry) => ({ ...entry, improvement: String(entry.improvement ?? "").slice(0, 1200), breakdown: String(entry.breakdown ?? "").slice(0, 1200), nextStep: entry.nextStep?.slice(0, 800) })),
    assignments: bounded<SongAssignment>(parsed.assignments, STATE_LIMITS.assignments).map((assignment) => ({ ...assignment, feedback: assignment.feedback?.slice(0, 1200) })),
    assignmentComments: bounded<SongAssignmentComment>(parsed.assignmentComments, STATE_LIMITS.assignmentComments).map((comment) => ({ ...comment, body: String(comment.body ?? "").slice(0, 1200) })),
    tempoRamps: bounded<SongTempoRamp>(parsed.tempoRamps, STATE_LIMITS.tempoRamps).map((ramp) => ({ ...ramp, startBpm: clampTempo(ramp.startBpm), currentBpm: clampTempo(ramp.currentBpm), endBpm: clampTempo(ramp.endBpm), stepBpm: Math.max(1, Math.min(20, Math.round(Number(ramp.stepBpm) || 5))), repetitions: Math.max(1, Math.min(100, Math.round(Number(ramp.repetitions) || 3))), successfulRepetitions: Math.max(0, Math.min(1000, Math.round(Number(ramp.successfulRepetitions) || 0))) })),
    rehearsalChecklists: bounded<RehearsalChecklist>(parsed.rehearsalChecklists, STATE_LIMITS.rehearsalChecklists).map((checklist) => ({ ...checklist, name: String(checklist.name ?? "Checklist").slice(0, 100), items: bounded<RehearsalChecklistItem>(checklist.items, 32).map((item, index) => ({ ...item, id: String(item.id || `item-${index + 1}`), label: String(item.label || "Checklist item").slice(0, 120) })) })),
    checklistProgress: bounded<RehearsalChecklistProgress>(parsed.checklistProgress, STATE_LIMITS.checklistProgress).map((progress) => ({ ...progress, checkedItemIds: bounded<string>(progress.checkedItemIds, 32) })),
    transitionGoals: bounded<SongChordTransitionGoal>(parsed.transitionGoals, STATE_LIMITS.transitionGoals).map((goal) => ({ ...goal, targetRepetitions: Math.max(1, Math.min(1000, Math.round(Number(goal.targetRepetitions) || 10))), completedRepetitions: Math.max(0, Math.min(1000, Math.round(Number(goal.completedRepetitions) || 0))) })),
    songFamilies: bounded<SongFamily>(parsed.songFamilies, STATE_LIMITS.songFamilies).map((family) => ({ ...family, name: String(family.name ?? "Song family").slice(0, 100), description: typeof family.description === "string" ? family.description.slice(0, 400) : undefined, tags: bounded<string>(family.tags, 12).map((tag) => String(tag).slice(0, 48)), songIds: bounded<string>(family.songIds, 100) })),
    sectionBookmarks: bounded<SongSectionBookmark>(parsed.sectionBookmarks, STATE_LIMITS.sectionBookmarks).map((bookmark) => ({ ...bookmark, label: String(bookmark.label ?? "Bookmark").slice(0, 80), note: typeof bookmark.note === "string" ? bookmark.note.slice(0, 400) : undefined, marker: bookmark.marker ? { ...bookmark.marker, measure: typeof bookmark.marker.measure === "number" && Number.isFinite(bookmark.marker.measure) ? Math.max(1, Math.min(9999, Math.round(bookmark.marker.measure))) : undefined, beat: typeof bookmark.marker.beat === "number" && Number.isFinite(bookmark.marker.beat) ? Math.max(1, Math.min(64, Number(bookmark.marker.beat.toFixed(3)))) : undefined, chord: bookmark.marker.chord?.slice(0, 32), lyric: bookmark.marker.lyric?.slice(0, 160) } : undefined })),
    recallAttempts: bounded<SongRecallAttempt>(parsed.recallAttempts, STATE_LIMITS.recallAttempts).flatMap((attempt) => ["lyrics", "chords"].includes(attempt.kind) && typeof attempt.remembered === "boolean" ? [{ ...attempt, id: String(attempt.id || crypto.randomUUID()).slice(0, 100), songId: String(attempt.songId || "").slice(0, 160), sectionId: String(attempt.sectionId || "").slice(0, 120), kind: attempt.kind, createdAt: String(attempt.createdAt || new Date(0).toISOString()) }] : []),
    backingTracks: bounded<SongBackingTrack>(parsed.backingTracks, STATE_LIMITS.backingTracks).flatMap((track) => typeof track.mimeType === "string" && track.mimeType.startsWith("audio/") && Number(track.sizeBytes) <= 50_000_000 ? [{ ...track, id: String(track.id || "").slice(0, 100), songId: String(track.songId || "").slice(0, 160), name: String(track.name || "Backing track").slice(0, 120), instrument: ["vocals", "guitar", "bass", "drums", "other"].includes(track.instrument) ? track.instrument : "other", sectionId: typeof track.sectionId === "string" ? track.sectionId.slice(0, 120) : undefined, measure: typeof track.measure === "number" ? Math.max(1, Math.min(9999, Math.round(track.measure))) : undefined, beat: typeof track.beat === "number" ? Math.max(1, Math.min(64, Math.round(track.beat * 1000) / 1000)) : undefined, offsetMs: Math.max(-3_600_000, Math.min(3_600_000, Math.round(Number(track.offsetMs) || 0))), alignmentBpm: typeof track.alignmentBpm === "number" ? clampTempo(track.alignmentBpm) : undefined, alignmentBookmarkId: boundedText(track.alignmentBookmarkId, 100), tempoMap: bounded<{ measure: number; bpm: number }>(track.tempoMap, 128).filter((point) => Number.isInteger(point?.measure) && point.measure >= 1 && point.measure <= 9999 && Number.isFinite(point?.bpm)).map((point) => ({ measure: Math.round(point.measure), bpm: clampTempo(point.bpm) })).sort((left, right) => left.measure - right.measure), trimStartSeconds: Math.max(0, Math.min(3600, Number(track.trimStartSeconds) || 0)), trimEndSeconds: Number.isFinite(track.trimEndSeconds) && Number(track.trimEndSeconds) > 0 ? Math.min(3600, Number(track.trimEndSeconds)) : undefined, fadeInSeconds: Math.max(0, Math.min(30, Number(track.fadeInSeconds) || 0)), fadeOutSeconds: Math.max(0, Math.min(30, Number(track.fadeOutSeconds) || 0)), gainDb: Math.max(-24, Math.min(12, Number(track.gainDb) || 0)), pitchShiftSemitones: Number.isFinite(track.pitchShiftSemitones) ? Math.max(-12, Math.min(12, Math.round(track.pitchShiftSemitones!))) : 0, includeInExport: track.includeInExport === true, mimeType: track.mimeType.slice(0, 100), sizeBytes: Math.max(0, Math.min(50_000_000, Math.round(Number(track.sizeBytes) || 0))), rightsConfirmedAt: typeof track.rightsConfirmedAt === "string" && !Number.isNaN(Date.parse(track.rightsConfirmedAt)) ? track.rightsConfirmedAt : "", createdAt: String(track.createdAt || new Date(0).toISOString()) }] : []),
    voicingPreferences: bounded<SongVoicingPreference>(parsed.voicingPreferences, STATE_LIMITS.voicingPreferences).map((preference) => ({ ...preference, mode: ["open", "barre", "partial-barre", "simplified"].includes(preference.mode) ? preference.mode : "simplified" })),
    chordShapePreferences: bounded<SongChordShapePreference>(parsed.chordShapePreferences, 1000).flatMap((item) => item && typeof item.chord === "string" && typeof item.shapeKey === "string" && ["guitar", "ukulele", "bass", "piano", "vocals", "percussion"].includes(item.instrument) && ["preferred", "avoid"].includes(item.comfort) ? [{ chord: item.chord.trim().slice(0, 32), instrument: item.instrument, shapeKey: item.shapeKey.slice(0, 80), comfort: item.comfort, updatedAt: typeof item.updatedAt === "string" && !Number.isNaN(Date.parse(item.updatedAt)) ? item.updatedAt : new Date(0).toISOString() }] : []),
    equipmentNotes: bounded<SongEquipmentNotes>(parsed.equipmentNotes, STATE_LIMITS.equipmentNotes).map((notes) => ({ ...notes, instrument: notes.instrument?.slice(0, 120), pickup: notes.pickup?.slice(0, 240), effects: notes.effects?.slice(0, 240), microphone: notes.microphone?.slice(0, 240), backingTrackMix: notes.backingTrackMix?.slice(0, 240) })),
    recordingTargets: bounded<SongRecordingTarget>(parsed.recordingTargets, STATE_LIMITS.recordingTargets).map((target) => ({ ...target, targetBpm: typeof target.targetBpm === "number" ? clampTempo(target.targetBpm) : undefined, referenceLabel: target.referenceLabel?.slice(0, 160) })),
    auditionSessions: bounded<SongAuditionSession>(parsed.auditionSessions, STATE_LIMITS.auditionSessions).map((session) => ({ ...session, sectionIds: bounded<string>(session.sectionIds, 64), answered: Math.max(0, Math.min(64, Math.round(Number(session.answered) || 0))), correct: Math.max(0, Math.min(64, Math.round(Number(session.correct) || 0))) })),
    rehearsalRoles: bounded<SongRehearsalRole>(parsed.rehearsalRoles, STATE_LIMITS.rehearsalRoles).map((role, index) => ({ ...role, id: String(role.id || `role-${index + 1}`), name: String(role.name || "Bandmate").slice(0, 80), role: REHEARSAL_ROLE_KINDS.includes(role.role) ? role.role : "custom", customRole: boundedText(role.customRole, 80), claimedBy: boundedText(role.claimedBy, 80), createdAt: String(role.createdAt || new Date(0).toISOString()), updatedAt: String(role.updatedAt || role.createdAt || new Date(0).toISOString()) })),
    rehearsalAssignments: bounded<SongRehearsalAssignment>(parsed.rehearsalAssignments, STATE_LIMITS.rehearsalAssignments).map((assignment) => ({ ...assignment, roleId: String(assignment.roleId || ""), resourceType: assignment.resourceType === "setlist" ? "setlist" : "song", resourceId: String(assignment.resourceId || ""), assignedBy: String(assignment.assignedBy || "local-player").slice(0, 80), dueAt: typeof assignment.dueAt === "string" && !Number.isNaN(Date.parse(assignment.dueAt)) ? assignment.dueAt : undefined, completedAt: typeof assignment.completedAt === "string" && !Number.isNaN(Date.parse(assignment.completedAt)) ? assignment.completedAt : undefined })),
    rehearsalEvents: bounded<SongRehearsalEvent>(parsed.rehearsalEvents, STATE_LIMITS.rehearsalEvents).map((event, index) => ({ ...event, id: String(event.id || `rehearsal-event-${index + 1}`), kind: ["played", "rehearsed", "changed", "note", "claimed", "released"].includes(event.kind) ? event.kind : "note", summary: String(event.summary || "Rehearsal update").slice(0, 240), note: boundedText(event.note, 400), createdAt: String(event.createdAt || new Date(0).toISOString()) })),
    arrangementSnapshots: bounded<SongArrangementSnapshot>(parsed.arrangementSnapshots, STATE_LIMITS.arrangementSnapshots).map((snapshot, index) => ({ ...snapshot, id: String(snapshot.id || `arrangement-snapshot-${index + 1}`), label: String(snapshot.label || "Arrangement snapshot").slice(0, 100), notes: boundedText(snapshot.notes, 400), variation: { ...snapshot.variation, name: String(snapshot.variation?.name || snapshot.label || "Arrangement").slice(0, 100), bpm: clampTempo(snapshot.variation?.bpm), capo: Math.max(0, Math.min(12, Math.round(Number(snapshot.variation?.capo) || 0))), pattern: String(snapshot.variation?.pattern || "").slice(0, 120), feel: String(snapshot.variation?.feel || "").slice(0, 160), tuningId: String(snapshot.variation?.tuningId || "standard").slice(0, 40), key: String(snapshot.variation?.key || "C").slice(0, 12), timeSignature: String(snapshot.variation?.timeSignature || "4/4").slice(0, 12) } })),
    stageCues: bounded<SongStageCue>(parsed.stageCues, STATE_LIMITS.stageCues).map((cue, index) => ({ ...cue, id: String(cue.id || `stage-cue-${index + 1}`), songId: String(cue.songId || ""), setlistId: boundedText(cue.setlistId, 100), sectionId: boundedText(cue.sectionId, 100), atSeconds: cue.atSeconds === undefined ? undefined : clampSeconds(cue.atSeconds), kind: STAGE_CUE_KINDS.includes(cue.kind) ? cue.kind : "custom", text: String(cue.text || "Stage cue").slice(0, 180), createdAt: String(cue.createdAt || new Date(0).toISOString()), updatedAt: String(cue.updatedAt || cue.createdAt || new Date(0).toISOString()) })),
    referenceLinks: bounded<SongReferenceLink>(parsed.referenceLinks, STATE_LIMITS.referenceLinks).map((link, index) => ({ ...link, id: String(link.id || `reference-${index + 1}`), songId: String(link.songId || ""), kind: ["performance", "tutorial", "live-arrangement"].includes(link.kind) ? link.kind : "tutorial", title: String(link.title || "Reference link").slice(0, 120), url: String(link.url || "").slice(0, 500), source: String(link.source || "User-provided").slice(0, 120), license: String(link.license || "Verify rights at source").slice(0, 240) })),
    concertOverrides: bounded<SongConcertOverride>(parsed.concertOverrides, STATE_LIMITS.concertOverrides).map((override, index) => ({ ...override, id: String(override.id || `concert-override-${index + 1}`), songId: String(override.songId || ""), setlistId: boundedText(override.setlistId, 100), name: String(override.name || "Concert override").slice(0, 100), variation: { ...override.variation, name: String(override.variation?.name || "Concert arrangement").slice(0, 100), bpm: clampTempo(override.variation?.bpm), capo: Math.max(0, Math.min(12, Math.round(Number(override.variation?.capo) || 0))), pattern: String(override.variation?.pattern || "").slice(0, 120), feel: String(override.variation?.feel || "").slice(0, 160), tuningId: String(override.variation?.tuningId || "standard").slice(0, 40), key: String(override.variation?.key || "C").slice(0, 12), timeSignature: String(override.variation?.timeSignature || "4/4").slice(0, 12) } })),
    practicePresets: bounded<SongPracticePreset>(parsed.practicePresets, 100).map((preset, index) => ({ ...preset, id: String(preset.id || `practice-preset-${index + 1}`).slice(0, 100), name: String(preset.name || "Practice preset").slice(0, 80), songId: String(preset.songId || "").slice(0, 160), variationId: boundedText(preset.variationId, 100), tempoBpm: clampTempo(preset.tempoBpm), transpose: Math.max(-24, Math.min(24, Math.round(Number(preset.transpose) || 0))), sectionId: boundedText(preset.sectionId, 120), metronome: preset.metronome !== false, largePrint: preset.largePrint === true, simplifyMode: preset.simplifyMode === true, display: { chords: preset.display?.chords !== false, lyrics: preset.display?.lyrics !== false, tab: preset.display?.tab !== false }, createdAt: String(preset.createdAt || new Date(0).toISOString()), updatedAt: String(preset.updatedAt || preset.createdAt || new Date(0).toISOString()) })),
    savedSearches: bounded<SongSavedSearch>(parsed.savedSearches, STATE_LIMITS.savedSearches).flatMap((search, index) => {
      if (!search || !search.filters || typeof search.filters !== "object") return [];
      const filters = search.filters;
      const quickFilter = ["recent", "due", "ready"].includes(filters.quickFilter ?? "") ? filters.quickFilter : "all";
      const groups: Array<keyof SongTagGroups> = ["gig", "genre", "mood", "season", "audience"];
      return [{ id: String(search.id || `saved-search-${index + 1}`).slice(0, 100), name: String(search.name || "Saved search").trim().slice(0, 80) || "Saved search", query: String(search.query || "").slice(0, 240), filters: { difficulty: String(filters.difficulty || "All").slice(0, 80), key: String(filters.key || "All").slice(0, 16), meter: String(filters.meter || "All").slice(0, 16), technique: String(filters.technique || "All").slice(0, 32), instrument: String(filters.instrument || "All").slice(0, 32), libraryId: String(filters.libraryId || "All").slice(0, 100), sortBy: ["title", "difficulty", "bpm", "recent", "changed"].includes(String(filters.sortBy)) ? String(filters.sortBy) : "title", originFilter: String(filters.originFilter || "All").slice(0, 32), lockedFilter: String(filters.lockedFilter || "All").slice(0, 16), queueId: String(filters.queueId || "All").slice(0, 100), tagGroup: groups.includes(filters.tagGroup as keyof SongTagGroups) ? filters.tagGroup as keyof SongTagGroups : "genre", tagValue: String(filters.tagValue || "All").slice(0, 80), customFieldFilter: String(filters.customFieldFilter || "").slice(0, 80), customFieldValue: String(filters.customFieldValue || "").slice(0, 160), libraryTagFilter: String(filters.libraryTagFilter || "All").slice(0, 40), vocalLowFilter: String(filters.vocalLowFilter || "").slice(0, 3), vocalHighFilter: String(filters.vocalHighFilter || "").slice(0, 3), changedFilter: filters.changedFilter === true, favoritesOnly: filters.favoritesOnly === true, showArchived: filters.showArchived === true, quickFilter }, createdAt: String(search.createdAt || new Date(0).toISOString()), updatedAt: String(search.updatedAt || search.createdAt || new Date(0).toISOString()) }];
    }),
    songAliases: Object.fromEntries(Object.entries(boundedRecord<unknown>(parsed.songAliases, STATE_LIMITS.songs)).map(([songId, values]) => [songId.slice(0, 160), [...new Set(bounded<string>(values, 32).map((value) => String(value).trim().slice(0, 100)).filter(Boolean))]])),
    sectionProvenance: Object.fromEntries(Object.entries(boundedRecord<unknown>(parsed.sectionProvenance, STATE_LIMITS.sectionProvenance)).flatMap(([key, value]) => { const normalized = normalizeSectionProvenance(value); return normalized ? [[key.slice(0, 300), normalized]] : []; })),
    listeningAssignments: bounded<SongListeningAssignment>(parsed.listeningAssignments, 500).flatMap((item, index) => {
      if (!item || typeof item.referenceUrl !== "string" || typeof item.songId !== "string") return [];
      let url: URL; try { url = new URL(item.referenceUrl); } catch { return []; }
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return [];
      const date = (value: unknown) => typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : new Date(0).toISOString();
      return [{ id: String(item.id || `listening-${index + 1}`).slice(0, 100), songId: item.songId.slice(0, 160), referenceTitle: String(item.referenceTitle || "Listening reference").slice(0, 120), referenceUrl: url.toString().slice(0, 500), assignedTo: boundedText(item.assignedTo, 80), dueAt: typeof item.dueAt === "string" && !Number.isNaN(Date.parse(item.dueAt)) ? item.dueAt : undefined, sectionIds: [...new Set(bounded<string>(item.sectionIds, 64).map((id) => String(id).slice(0, 120)))], prompt: String(item.prompt || "").slice(0, 400), completedAt: typeof item.completedAt === "string" && !Number.isNaN(Date.parse(item.completedAt)) ? item.completedAt : undefined, createdAt: date(item.createdAt), updatedAt: date(item.updatedAt) }];
    }),
    versionLineages: bounded<SongVersionLineage>(parsed.versionLineages, 200).flatMap((item, index) => {
      if (!item || !["traditional-variant", "cover", "arrangement", "translation", "other"].includes(String(item.relation))) return [];
      const songIds = [...new Set(bounded<string>(item.songIds, 100).map((id) => String(id).slice(0, 160)).filter(Boolean))];
      if (songIds.length < 2) return [];
      const date = (value: unknown) => typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : new Date(0).toISOString();
      return [{ id: String(item.id || `lineage-${index + 1}`).slice(0, 100), name: String(item.name || "Related song versions").slice(0, 120), relation: item.relation as SongVersionLineage["relation"], songIds, notes: boundedText(item.notes, 600), createdAt: date(item.createdAt), updatedAt: date(item.updatedAt) }];
    }),
    instrumentSetups: bounded<SongInstrumentSetupProfile>(parsed.instrumentSetups, 100).flatMap((item, index) => {
      if (!item || !SONG_INSTRUMENTS.includes(String(item.instrument) as SongInstrument)) return [];
      return [{ id: String(item.id || `setup-${index + 1}`).slice(0, 100), name: String(item.name || "Instrument setup").slice(0, 100), instrument: item.instrument, tuningId: String(item.tuningId || "standard").slice(0, 48), maxCapo: Math.max(0, Math.min(12, Math.round(Number(item.maxCapo) || 0))), notes: boundedText(item.notes, 300), active: item.active === true, updatedAt: typeof item.updatedAt === "string" && !Number.isNaN(Date.parse(item.updatedAt)) ? item.updatedAt : new Date(0).toISOString() }];
    }),
    rehearsalOutcomes: bounded<SongRehearsalOutcome>(parsed.rehearsalOutcomes, 500).flatMap((item, index) => {
      if (!item || !["smooth", "mixed", "rough"].includes(String(item.result)) || !["rehearsal", "gig"].includes(String(item.kind))) return [];
      const date = (value: unknown) => typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : new Date(0).toISOString();
      const run = item.runReview;
      const runReview = run && typeof run === "object" ? { plannedDurationSeconds: Math.max(0, Math.min(86_400, Math.round(Number(run.plannedDurationSeconds) || 0))), actualDurationSeconds: Math.max(0, Math.min(86_400, Math.round(Number(run.actualDurationSeconds) || 0))), transitionDurationsSeconds: bounded<number>(run.transitionDurationsSeconds, 100).map((value) => Math.max(0, Math.min(3600, Math.round(Number(value) || 0)))), stops: Math.max(0, Math.min(100, Math.round(Number(run.stops) || 0))), restarts: Math.max(0, Math.min(100, Math.round(Number(run.restarts) || 0))), completedSongs: Math.max(0, Math.min(100, Math.round(Number(run.completedSongs) || 0))) } : undefined;
      return [{ id: String(item.id || `outcome-${index + 1}`).slice(0, 100), songId: boundedText(item.songId, 160), setlistId: boundedText(item.setlistId, 100), occurredAt: date(item.occurredAt), kind: item.kind, result: item.result, readinessAtStart: Number.isFinite(item.readinessAtStart) ? Math.max(0, Math.min(100, Math.round(item.readinessAtStart!))) : undefined, missedCues: Math.max(0, Math.min(100, Math.round(Number(item.missedCues) || 0))), blockers: [...new Set(bounded<string>(item.blockers, 12).map((value) => String(value).slice(0, 100)).filter(Boolean))], notes: String(item.notes || "").slice(0, 600), runReview, updatedAt: date(item.updatedAt) }];
    }),
  };
}

export function readSongLibraryState(): SongLibraryState {
  if (typeof window === "undefined") return emptySongLibraryState();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SONG_LIBRARY_STORAGE_KEY) ?? "null");
    return migrateSongLibraryState(parsed);
  } catch {
    // Treat malformed local data as an empty library; the bundled catalogue remains available.
  }
  return emptySongLibraryState();
}

export function writeSongLibraryState(state: SongLibraryState) {
  if (typeof window !== "undefined") window.localStorage.setItem(SONG_LIBRARY_STORAGE_KEY, JSON.stringify(migrateSongLibraryState(state)));
}

const canManageRehearsalRoles = (role: SongLibraryRole) => ["owner", "editor", "arranger", "setlist-manager"].includes(role);
export function createRehearsalRole(state: SongLibraryState, input: Pick<SongRehearsalRole, "name" | "role"> & Partial<Pick<SongRehearsalRole, "customRole">>, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole)) return state;
  const item: SongRehearsalRole = { id: `rehearsal-role-${crypto.randomUUID()}`, name: input.name.trim().slice(0, 80) || "Bandmate", role: input.role, customRole: input.role === "custom" ? input.customRole?.trim().slice(0, 80) : undefined, createdAt: now, updatedAt: now };
  return { ...state, rehearsalRoles: [item, ...state.rehearsalRoles].slice(0, STATE_LIMITS.rehearsalRoles) };
}
export function assignRehearsalRole(state: SongLibraryState, input: Omit<SongRehearsalAssignment, "id" | "createdAt" | "updatedAt">, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole) || !state.rehearsalRoles.some((role) => role.id === input.roleId)) return state;
  const assignment: SongRehearsalAssignment = { ...input, id: `rehearsal-assignment-${crypto.randomUUID()}`, resourceId: input.resourceId.slice(0, 100), assignedBy: input.assignedBy.slice(0, 80), createdAt: now, updatedAt: now };
  return { ...state, rehearsalAssignments: [assignment, ...state.rehearsalAssignments.filter((item) => !(item.roleId === input.roleId && item.resourceType === input.resourceType && item.resourceId === input.resourceId))].slice(0, STATE_LIMITS.rehearsalAssignments) };
}
export function completeRehearsalAssignment(state: SongLibraryState, assignmentId: string, complete: boolean, now = new Date().toISOString()): SongLibraryState {
  return { ...state, rehearsalAssignments: state.rehearsalAssignments.map(item => item.id === assignmentId ? { ...item, completedAt: complete ? item.completedAt ?? now : undefined, updatedAt: now } : item) };
}
export function claimRehearsalRole(state: SongLibraryState, roleId: string, accountId: string, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole) || !accountId.trim()) return state;
  return { ...state, rehearsalRoles: state.rehearsalRoles.map((role) => role.id !== roleId ? role : { ...role, claimedBy: accountId.trim().slice(0, 80), claimedAt: now, releasedAt: undefined, updatedAt: now }), rehearsalEvents: addRehearsalEvent(state, { kind: "claimed", summary: `Role claimed: ${accountId.trim().slice(0, 60)}` }, now).rehearsalEvents };
}
export function releaseRehearsalRole(state: SongLibraryState, roleId: string, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole)) return state;
  const role = state.rehearsalRoles.find((item) => item.id === roleId);
  return { ...state, rehearsalRoles: state.rehearsalRoles.map((item) => item.id !== roleId ? item : { ...item, claimedBy: undefined, releasedAt: now, updatedAt: now }), rehearsalEvents: addRehearsalEvent(state, { kind: "released", summary: `Role released: ${role?.name ?? roleId}` }, now).rehearsalEvents };
}
export function addRehearsalEvent(state: SongLibraryState, input: Omit<SongRehearsalEvent, "id" | "createdAt">, now = new Date().toISOString()): SongLibraryState {
  const event: SongRehearsalEvent = { ...input, id: `rehearsal-event-${crypto.randomUUID()}`, summary: input.summary.trim().slice(0, 240), note: input.note?.trim().slice(0, 400), createdAt: now };
  return { ...state, rehearsalEvents: [event, ...state.rehearsalEvents].slice(0, STATE_LIMITS.rehearsalEvents) };
}
export function rehearsalTimeline(state: SongLibraryState, songId?: string, setlistId?: string): SongRehearsalEvent[] {
  return state.rehearsalEvents.filter((event) => (!songId || event.songId === songId) && (!setlistId || event.setlistId === setlistId)).slice(0, 50);
}

function variationSnapshot(variation: SongVariation): Omit<SongVariation, "id"> { const { id: _id, ...snapshot } = variation; return { ...snapshot }; }
export function createArrangementSnapshot(state: SongLibraryState, song: LibrarySong, variationId?: string, label = "Snapshot", notes?: string, now = new Date().toISOString()): SongLibraryState {
  const variation = song.variations.find((item) => item.id === variationId) ?? song.variations[0];
  if (!variation) return state;
  const snapshot: SongArrangementSnapshot = { id: `arrangement-snapshot-${crypto.randomUUID()}`, songId: song.id, variationId: variation.id, label: label.trim().slice(0, 100) || "Snapshot", notes: notes?.trim().slice(0, 400), variation: variationSnapshot(variation), createdAt: now };
  return { ...state, arrangementSnapshots: [snapshot, ...state.arrangementSnapshots].slice(0, STATE_LIMITS.arrangementSnapshots) };
}
export function compareArrangementSnapshots(left: SongArrangementSnapshot, right: SongArrangementSnapshot): Array<{ field: string; left: string | number; right: string | number }> {
  const fields: Array<keyof Omit<SongVariation, "id">> = ["name", "key", "timeSignature", "bpm", "tuningId", "capo", "pattern", "feel", "arrangementKind"];
  return fields.filter((field) => left.variation[field] !== right.variation[field]).map((field) => ({ field, left: String(left.variation[field] ?? ""), right: String(right.variation[field] ?? "") }));
}
export function restoreArrangementSnapshot(state: SongLibraryState, snapshotId: string, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole)) return state;
  const snapshot = state.arrangementSnapshots.find((item) => item.id === snapshotId); if (!snapshot) return state;
  const song = state.songs.find((item) => item.id === snapshot.songId); if (!song) return state;
  const variationId = snapshot.variationId ?? song.variations[0]?.id; if (!variationId) return state;
  const next = { ...state, songs: state.songs.map((item) => item.id !== song.id ? item : { ...item, variations: item.variations.map((variation) => variation.id === variationId ? { ...snapshot.variation, id: variation.id } : variation) }) };
  return addRehearsalEvent(next, { songId: song.id, kind: "changed", summary: `Restored arrangement snapshot: ${snapshot.label}` }, now);
}

function entrySetup(entry: SongSetlistEntry): string { return `${entry.capo ?? 0}:${entry.tuningId ?? "standard"}`; }
function setupChanges(entries: SongSetlistEntry[]): number { return entries.slice(1).reduce((count, entry, index) => count + (entrySetup(entry) === entrySetup(entries[index]) ? 0 : 1), 0); }
export function suggestSetlistReorder(setlist: SongSetlist): SongSetlistReorderSuggestion {
  const original = setlist.entries.slice(0, 100); const remaining = original.map((entry, index) => ({ entry, index })); const suggested: SongSetlistEntry[] = [];
  while (remaining.length) {
    const previous = suggested[suggested.length - 1];
    remaining.sort((a, b) => (previous && entrySetup(a.entry) === entrySetup(previous) ? -1 : 0) - (previous && entrySetup(b.entry) === entrySetup(previous) ? -1 : 0) || a.index - b.index);
    suggested.push(remaining.shift()!.entry);
  }
  const originalChanges = setupChanges(original); const changes = setupChanges(suggested); const same = original.every((entry, index) => entry === suggested[index]);
  return { setlistId: setlist.id, originalEntryIds: original.map((entry, index) => `${entry.songId}:${index}`), suggestedEntries: suggested, changes, originalChanges, explanation: same ? "Current order already groups matching capo/tuning setups." : `Preview groups matching capo/tuning setups: ${originalChanges} change${originalChanges === 1 ? "" : "s"} becomes ${changes}. No setlist was changed.` };
}
export function suggestSetlistPacing(setlist: SongSetlist, songs: LibrarySong[], state: SongLibraryState): SongPacingSuggestion {
  const entries = setlist.entries.slice(0, 100); const remaining = entries.map((entry, index) => ({ entry, index })); const result: SongSetlistEntry[] = []; const intensity = (song: LibrarySong | undefined) => song?.tags.some((tag) => /upbeat|energetic|dance|rock/i.test(tag)) ? 2 : song?.tags.some((tag) => /calm|reflective|slow|ballad/i.test(tag)) ? 0 : 1; const vocals = (entry: SongSetlistEntry) => state.rehearsalAssignments.some((assignment) => assignment.resourceType === "song" && assignment.resourceId === entry.songId && state.rehearsalRoles.find((role) => role.id === assignment.roleId)?.role === "vocals");
  while (remaining.length) { const previousSong = songs.find((song) => song.id === result[result.length - 1]?.songId); remaining.sort((a, b) => { const score = (item: { entry: SongSetlistEntry; index: number }) => { const song = songs.find((candidate) => candidate.id === item.entry.songId); const previousIntensity = previousSong ? intensity(previousSong) : -1; return Math.abs(intensity(song) - previousIntensity) * 3 + (previousSong && previousSong.key === song?.key ? 1 : 0) + (previousSong && Math.abs((previousSong.bpm ?? 90) - (song?.bpm ?? 90)) < 12 ? 1 : 0) + (vocals(item.entry) ? 2 : 0); }; return score(a) - score(b) || a.index - b.index; }); result.push(remaining.shift()!.entry); }
  const changedPositions = result.reduce((count, entry, index) => count + (entry !== entries[index] ? 1 : 0), 0); return { setlistId: setlist.id, originalEntryIds: entries.map((entry, index) => `${entry.songId}:${index}`), suggestedEntries: result, changedPositions, explanation: changedPositions ? "Preview alternates stored intensity where possible, avoids adjacent key/tempo collisions, and spreads songs with assigned vocalist workload. It never changes the setlist automatically." : "Current order already satisfies the deterministic pacing heuristic." };
}

export function addStageCue(state: SongLibraryState, input: Omit<SongStageCue, "id" | "createdAt" | "updatedAt">, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole)) return state;
  const cue: SongStageCue = { ...input, id: `stage-cue-${crypto.randomUUID()}`, text: input.text.trim().slice(0, 180), atSeconds: input.atSeconds === undefined ? undefined : clampSeconds(input.atSeconds), createdAt: now, updatedAt: now };
  return { ...state, stageCues: [cue, ...state.stageCues].slice(0, STATE_LIMITS.stageCues) };
}
export function stageCuesFor(state: SongLibraryState, songId: string, setlistId?: string): SongStageCue[] { return state.stageCues.filter((cue) => cue.songId === songId && (!setlistId || !cue.setlistId || cue.setlistId === setlistId)).sort((left, right) => (left.atSeconds ?? 0) - (right.atSeconds ?? 0)).slice(0, 24); }

export function addReferenceLink(state: SongLibraryState, input: Omit<SongReferenceLink, "id" | "createdAt" | "updatedAt">, actorRole = state.preferences.localRole, now = new Date().toISOString()): SongLibraryState {
  if (!canManageRehearsalRoles(actorRole) || !/^https?:\/\/[^\s]+$/i.test(input.url.trim())) return state;
  const link: SongReferenceLink = { ...input, id: `reference-${crypto.randomUUID()}`, title: input.title.trim().slice(0, 120) || "Reference link", url: input.url.trim().slice(0, 500), source: input.source.trim().slice(0, 120) || "User-provided", license: input.license.trim().slice(0, 240) || "Verify rights at source", createdAt: now, updatedAt: now };
  return { ...state, referenceLinks: [link, ...state.referenceLinks].slice(0, STATE_LIMITS.referenceLinks) };
}

export function deriveGigReadinessGate(state: SongLibraryState, song: LibrarySong, setlist?: SongSetlist): SongReadinessGate {
  const progress = state.practiceProgress.find((item) => item.songId === song.id); const masteryValues = Object.values(progress?.sectionMastery ?? {}); const mastery = masteryValues.length ? Math.round(masteryValues.reduce((sum, value) => sum + value, 0) / masteryValues.length) : 0; const confidence = progress?.confidence ?? (Object.values(progress?.sectionConfidence ?? {}).length ? Math.round(Object.values(progress?.sectionConfidence ?? {}).reduce((sum, value) => sum + value, 0) / Object.values(progress?.sectionConfidence ?? {}).length) : 0); const debt = derivePracticeDebt(state, [song])[0]?.score ?? 100; const checklist = state.rehearsalChecklists[0]; const checked = setlist ? state.checklistProgress.find((item) => item.checklistId === checklist?.id && item.setlistId === setlist.id)?.checkedItemIds.length ?? 0 : 0; const checklistCompletion = checklist ? Math.round((checked / Math.max(1, checklist.items.length)) * 100) : 0; const score = Math.round(mastery * 0.35 + confidence * 0.25 + (100 - debt) * 0.2 + checklistCompletion * 0.2); const blockers = [mastery < 70 ? "mastery below 70%" : "", confidence < 60 ? "confidence below 60%" : "", debt > 45 ? "practice debt above 45" : "", checklist && checklistCompletion < 100 ? "rehearsal checklist incomplete" : ""].filter(Boolean); return { songId: song.id, score, ready: blockers.length === 0 && score >= 75, mastery, confidence, practiceDebt: debt, checklistCompletion, criteria: "Ready requires mastery ≥70%, confidence ≥60%, practice debt ≤45, a complete local rehearsal checklist, and a combined score ≥75.", blockers };
}
export function suggestOneMorePass(state: SongLibraryState, song: LibrarySong): SongOneMorePassRecommendation { const comparison = compareSongRecordingToTarget(state, song.id); const recordingScore = comparison.timingDifferencePercent === undefined ? undefined : Math.max(0, 100 - comparison.timingDifferencePercent); const audition = state.auditionSessions.filter((item) => item.songId === song.id && item.answered > 0).slice(0, 3); const auditionScore = audition.length ? Math.round(audition.reduce((sum, item) => sum + (item.correct / Math.max(1, item.answered)) * 100, 0) / audition.length) : undefined; const eligible = (recordingScore !== undefined && recordingScore >= 75 && recordingScore < 92) || (auditionScore !== undefined && auditionScore >= 70 && auditionScore < 90); return { songId: song.id, eligible, reason: eligible ? "Your stored recording or audition result is close to the success band; one focused pass may cross it." : "No near-success recording or audition metric is stored yet.", heuristic: "Near-success means timing consistency 75–91% or audition accuracy 70–89%; this is a transparent local heuristic, not a prediction.", recordingScore, auditionScore }; }
export function repertoireCalendar(state: SongLibraryState, songs: LibrarySong[], now = Date.now(), events: Array<{ id: string; kind: "rehearsal" | "gig"; date: string; title: string; note?: string }> = []): SongRepertoireCalendarItem[] {
  const items: SongRepertoireCalendarItem[] = state.scheduledItems.slice(0, 200).map((item) => ({ id: item.id, kind: "scheduled", date: item.dueAt, title: item.note || item.kind + " practice", resourceId: item.resourceId }));
  state.setlists.filter((setlist) => !setlist.archivedAt).slice(0, 100).forEach((setlist) => items.push({ id: "setlist:" + setlist.id, kind: "setlist", date: setlist.updatedAt, title: setlist.name, resourceId: setlist.id, note: setlist.entries.length + " songs" }));
  events.slice(0, 200).forEach(event => items.push({ id: event.id, kind: event.kind, date: event.date, title: event.title, note: event.note }));
  state.rehearsalAssignments.filter(assignment => !assignment.completedAt && assignment.dueAt).slice(0, 200).forEach(assignment => items.push({ id: assignment.id, kind: "assignment", date: assignment.dueAt!, title: "Assignment · " + (state.rehearsalRoles.find(role => role.id === assignment.roleId)?.name ?? "Bandmate"), resourceId: assignment.resourceId }));
  dueSectionReviews(state, songs, now).slice(0, 100).forEach((review) => items.push({ id: "review:" + review.songId + ":" + review.sectionId, kind: "overdue-review", date: review.dueAt, title: review.title + " review", resourceId: review.songId }));
  return items.sort((left, right) => left.date.localeCompare(right.date)).slice(0, 200);
}
export function simplifyForTonight(state: SongLibraryState, song: LibrarySong, setlistId?: string, now = new Date().toISOString()): SongLibraryState { const variation = song.variations[0]; if (!variation) return state; const snapshotState = createArrangementSnapshot(state, song, variation.id, "Source before tonight", "Created automatically before an explicit concert simplification.", now); const snapshot = snapshotState.arrangementSnapshots[0]; const override: SongConcertOverride = { id: `concert-override-${crypto.randomUUID()}`, songId: song.id, setlistId, name: "Tonight · simplified emergency override", snapshotId: snapshot?.id, variation: { ...variationSnapshot(simplifyVariation(variation)), arrangementKind: "concert" }, createdAt: now }; return { ...snapshotState, concertOverrides: [override, ...snapshotState.concertOverrides].slice(0, STATE_LIMITS.concertOverrides) }; }
export function removeConcertOverride(state: SongLibraryState, overrideId: string): SongLibraryState { return { ...state, concertOverrides: state.concertOverrides.map((override) => override.id === overrideId ? { ...override, removedAt: new Date().toISOString() } : override) }; }

export function sectionKindLabel(kind: SongSectionKind): string { return kind === "other" ? "Section" : kind[0].toUpperCase() + kind.slice(1); }
export function songMapFor(song: LibrarySong): SongMapNode[] { return song.songMap?.length ? song.songMap : song.sections.map((section, order) => ({ sectionId: section.id, label: section.title, kind: section.kind ?? inferSectionKind(section.title), order })); }

export function createSectionReviewState(sectionId: string, dueAt = new Date(0).toISOString()): SongSectionReviewState { return { sectionId, dueAt, intervalDays: 0.25, repetitions: 0, ease: 2.5, lapses: 0 }; }
export function scheduleSectionReview(previous: SongSectionReviewState | undefined, result: SongReviewResult, reviewedAt: string): SongSectionReviewState {
  const current = previous ?? createSectionReviewState("unknown", reviewedAt);
  const multipliers: Record<SongReviewResult, number> = { again: 0.25, hard: 1.25, good: 2.5, easy: 4 };
  const intervalDays = result === "again" ? 0.25 : Math.max(0.25, Math.min(365, current.intervalDays * multipliers[result]));
  const repetitions = result === "again" ? 0 : current.repetitions + 1;
  const ease = Math.max(1.3, Math.min(3, current.ease + (result === "easy" ? 0.15 : result === "hard" ? -0.15 : result === "again" ? -0.25 : 0)));
  return { ...current, dueAt: new Date(Date.parse(reviewedAt) + intervalDays * 86400000).toISOString(), intervalDays, repetitions, ease, lastReviewedAt: reviewedAt, lapses: current.lapses + (result === "again" ? 1 : 0) };
}
export function dueSectionReviews(state: SongLibraryState, songs: LibrarySong[], now = Date.now()): Array<{ songId: string; sectionId: string; title: string; dueAt: string }> {
  const songById = new Map(songs.map((song) => [song.id, song]));
  return state.practiceProgress.flatMap((progress) => Object.values(progress.sectionReviews ?? {}).filter((review) => Date.parse(review.dueAt) <= now).map((review) => ({ songId: progress.songId, sectionId: review.sectionId, title: songById.get(progress.songId)?.sections.find((section) => section.id === review.sectionId)?.title ?? review.sectionId, dueAt: review.dueAt }))).sort((left, right) => left.dueAt.localeCompare(right.dueAt));
}

export type SongPracticeDebtSection = { sectionId: string; title: string; score: number; overdue: boolean; inactiveDays: number; reason: string };
export type SongPracticeDebt = { songId: string; title: string; score: number; overdueReviews: number; inactiveDays: number; sections: SongPracticeDebtSection[]; reason: string };

/** Bounded, deterministic debt calculation used by the dashboard and queue explanation. */
export function derivePracticeDebt(state: SongLibraryState, songs: LibrarySong[], now = Date.now()): SongPracticeDebt[] {
  return songs.slice(0, 500).map((song) => {
    const progress = state.practiceProgress.find((item) => item.songId === song.id);
    const inactiveDays = progress?.lastPracticedAt ? Math.max(0, Math.floor((now - Date.parse(progress.lastPracticedAt)) / 86400000)) : 999;
    const sections = song.sections.slice(0, 64).map((section) => {
      const review = progress?.sectionReviews?.[section.id];
      const overdue = Boolean(review && Date.parse(review.dueAt) <= now);
      const sectionInactiveDays = progress?.lastPracticedAt ? inactiveDays : 999;
      const inactivityScore = Math.min(55, sectionInactiveDays === 999 ? 35 : Math.floor(sectionInactiveDays * 2.5));
      const score = Math.min(100, inactivityScore + (overdue ? 45 : review ? 0 : sectionInactiveDays >= 7 ? 15 : 0));
      return { sectionId: section.id, title: section.title, score, overdue, inactiveDays: sectionInactiveDays, reason: overdue ? "Review is overdue." : sectionInactiveDays >= 7 || sectionInactiveDays === 999 ? "Practice has been inactive." : "Review is current." };
    });
    const overdueReviews = sections.filter((section) => section.overdue).length;
    const score = sections.length ? Math.round(sections.reduce((sum, section) => sum + section.score, 0) / sections.length) : Math.min(100, inactiveDays === 999 ? 35 : Math.floor(inactiveDays * 2.5));
    return { songId: song.id, title: song.title, score, overdueReviews, inactiveDays, sections, reason: overdueReviews ? `${overdueReviews} overdue section review${overdueReviews === 1 ? "" : "s"}.` : inactiveDays >= 7 || inactiveDays === 999 ? "Needs a fresh practice touch." : "No urgent debt." };
  }).sort((left, right) => right.score - left.score || left.title.localeCompare(right.title));
}

export function practiceDebtExplanation(debt: SongPracticeDebt | undefined): string {
  if (!debt) return "Due reviews are placed first, then inactive and weak material.";
  return `${debt.reason} Score combines overdue section reviews and bounded inactivity days; it is a practice prompt, not a judgment.`;
}
export function recordSectionReview(state: SongLibraryState, songId: string, sectionId: string, result: SongReviewResult, reviewedAt = new Date().toISOString()): SongLibraryState {
  const existing = state.practiceProgress.find((progress) => progress.songId === songId);
  const review = scheduleSectionReview({ ...(existing?.sectionReviews?.[sectionId] ?? createSectionReviewState(sectionId)), sectionId }, result, reviewedAt);
  const next = existing ?? { songId, sectionsCompleted: [], practiceCount: 0, sectionMastery: {}, sectionConfidence: {}, sectionReviews: {} };
  return { ...state, practiceProgress: [...state.practiceProgress.filter((progress) => progress.songId !== songId), { ...next, sectionReviews: { ...(next.sectionReviews ?? {}), [sectionId]: review }, lastPracticedAt: reviewedAt, practiceCount: next.practiceCount + 1 }] };
}
export function setSongConfidence(state: SongLibraryState, songId: string, confidence: number, sectionId?: string): SongLibraryState {
  const existing = state.practiceProgress.find((progress) => progress.songId === songId) ?? { songId, sectionsCompleted: [], practiceCount: 0, sectionMastery: {}, sectionConfidence: {} };
  const next = sectionId ? { ...existing, sectionConfidence: { ...(existing.sectionConfidence ?? {}), [sectionId]: clampPercent(confidence) } } : { ...existing, confidence: clampPercent(confidence) };
  return { ...state, practiceProgress: [...state.practiceProgress.filter((progress) => progress.songId !== songId), next] };
}

export function clampSongTempo(value: number): number { return clampTempo(value); }
export function createTempoRamp(input: Pick<SongTempoRamp, "songId" | "variationId" | "sectionId" | "startBpm" | "endBpm" | "stepBpm" | "repetitions">, now = new Date().toISOString()): SongTempoRamp {
  const startBpm = clampTempo(input.startBpm); const endBpm = clampTempo(input.endBpm, startBpm); return { ...input, id: `ramp-${crypto.randomUUID()}`, startBpm, currentBpm: Math.min(startBpm, endBpm), endBpm: Math.max(startBpm, endBpm), stepBpm: Math.max(1, Math.min(20, Math.round(input.stepBpm))), repetitions: Math.max(1, Math.min(100, Math.round(input.repetitions))), successfulRepetitions: 0, updatedAt: now };
}
export function recordTempoRampRepetition(state: SongLibraryState, rampId: string, successful: boolean, now = new Date().toISOString()): SongLibraryState {
  return { ...state, tempoRamps: state.tempoRamps.map((ramp) => { if (ramp.id !== rampId || !successful) return ramp.id === rampId ? { ...ramp, updatedAt: now } : ramp; const repetitions = ramp.successfulRepetitions + 1; const advance = repetitions >= ramp.repetitions; return { ...ramp, successfulRepetitions: advance ? 0 : repetitions, currentBpm: advance ? Math.min(ramp.endBpm, ramp.currentBpm + ramp.stepBpm) : ramp.currentBpm, updatedAt: now }; }) };
}

export const DEFAULT_REHEARSAL_CHECKLIST_ITEMS: RehearsalChecklistItem[] = [
  { id: "gear", label: "Instrument, strap, picks, and spare strings", category: "gear" },
  { id: "capo", label: "Capo and backup capo packed", category: "capo" },
  { id: "tuning", label: "Tunings checked before the run", category: "tuning" },
  { id: "lyrics", label: "Lead sheets / lyric sheets available", category: "lyrics" },
  { id: "backing-tracks", label: "Backing tracks downloaded or cued", category: "backing-tracks" },
  { id: "changeovers", label: "Changeovers and stage positions rehearsed", category: "changeovers" },
];
export function createRehearsalChecklist(name = "Gig rehearsal checklist", now = new Date().toISOString()): RehearsalChecklist { return { id: `checklist-${crypto.randomUUID()}`, name: name.trim().slice(0, 100) || "Gig rehearsal checklist", items: DEFAULT_REHEARSAL_CHECKLIST_ITEMS.map((item) => ({ ...item })), createdAt: now, updatedAt: now }; }
export function toggleChecklistItem(state: SongLibraryState, checklistId: string, itemId: string, scope: { setlistId?: string; sessionId?: string }): SongLibraryState { const key = (item: RehearsalChecklistProgress) => `${item.checklistId}:${item.setlistId ?? ""}:${item.sessionId ?? ""}`; const current = state.checklistProgress.find((item) => key(item) === `${checklistId}:${scope.setlistId ?? ""}:${scope.sessionId ?? ""}`); const checkedItemIds = current?.checkedItemIds.includes(itemId) ? current.checkedItemIds.filter((id) => id !== itemId) : [...(current?.checkedItemIds ?? []), itemId].slice(0, 32); const next = { checklistId, ...scope, checkedItemIds, updatedAt: new Date().toISOString() }; return { ...state, checklistProgress: [...state.checklistProgress.filter((item) => key(item) !== key(next)), next].slice(0, STATE_LIMITS.checklistProgress) }; }

export function createTransitionGoal(input: Pick<SongChordTransitionGoal, "songId" | "from" | "to" | "targetRepetitions"> & Partial<Pick<SongChordTransitionGoal, "source">>, now = new Date().toISOString()): SongChordTransitionGoal { return { ...input, id: `transition-${crypto.randomUUID()}`, targetRepetitions: Math.max(1, Math.min(1000, Math.round(input.targetRepetitions))), completedRepetitions: 0, source: input.source ?? "manual", updatedAt: now }; }
export function autoTransitionGoals(song: LibrarySong, items: ChordTransitionHeatmapItem[], now = new Date().toISOString()): SongChordTransitionGoal[] { return items.slice(0, 5).map((item) => createTransitionGoal({ songId: song.id, from: item.from, to: item.to, targetRepetitions: Math.max(4, Math.min(30, Math.round(item.difficulty / 4))), source: "auto" }, now)); }
export function recordTransitionGoalRepetition(state: SongLibraryState, goalId: string, successful: boolean, now = new Date().toISOString()): SongLibraryState { return { ...state, transitionGoals: state.transitionGoals.map((goal) => { if (goal.id !== goalId) return goal; const completedRepetitions = successful ? Math.min(goal.targetRepetitions, goal.completedRepetitions + 1) : goal.completedRepetitions; return { ...goal, completedRepetitions, completedAt: completedRepetitions >= goal.targetRepetitions ? goal.completedAt ?? now : undefined, updatedAt: now }; }) }; }

export function buildLocalSharePayload(kind: "lead-sheet" | "setlist", song?: LibrarySong, setlist?: SongSetlist): string { const payload = kind === "lead-sheet" && song ? { schema: 7, kind, song: { id: song.id, title: song.title, artist: song.artist, license: song.license, sourceUrl: song.sourceUrl, map: songMapFor(song), variations: song.variations.map((variation) => ({ id: variation.id, name: variation.name, arrangementKind: variation.arrangementKind, key: variation.key, bpm: variation.bpm })) } } : { schema: 7, kind, setlist: setlist ? { id: setlist.id, name: setlist.name, entries: setlist.entries.map((entry) => ({ songId: entry.songId, variationId: entry.variationId, capo: entry.capo, tuningId: entry.tuningId })) } : undefined }; return JSON.stringify(payload);
}
export function parseLocalSharePayload(payload: string): Record<string, unknown> { const parsed = JSON.parse(payload) as Record<string, unknown>; if (![1, 2, 3, 4, 5, 6, 7].includes(Number(parsed.schema))) throw new Error("Unsupported local share schema"); return parsed; }
export function buildLocalShareCode(payload: string): string { if (typeof btoa === "function") { const bytes = new TextEncoder().encode(payload); let binary = ""; bytes.forEach((byte) => { binary += String.fromCharCode(byte); }); return `CHORDHERO-LOCAL-V7:${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`; } return `CHORDHERO-LOCAL-V7:${payload}`; }
export function buildLocalShareVisual(code: string, size = 21): boolean[][] { let hash = 2166136261; for (const character of code) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619); return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => { const finder = (originRow: number, originColumn: number) => row >= originRow && row < originRow + 7 && column >= originColumn && column < originColumn + 7 && (row === originRow || row === originRow + 6 || column === originColumn || column === originColumn + 6 || (row >= originRow + 2 && row <= originRow + 4 && column >= originColumn + 2 && column <= originColumn + 4)); if (finder(0, 0) || finder(0, size - 7) || finder(size - 7, 0)) return true; hash = Math.imul(hash ^ row * 31 + column, 16777619); return (hash >>> 28) % 2 === 1; })); }

/** Readiness is intentionally device-private and is never included in an account-sync payload. */
export function prepareSongLibraryForSync(state: SongLibraryState): SongLibraryState {
  const clean = migrateSongLibraryState(state);
  return { ...clean, readinessHistory: [], libraryCare: { ...normalizeLibraryCare(clean.libraryCare), songs: normalizeLibraryCare(clean.libraryCare).songs.map(song => ({ ...song, privateNote: "" })) } };
}

export function getWeekStart(date = new Date()): string {
  const copy = new Date(date); const day = copy.getDay(); const offset = day === 0 ? -6 : 1 - day; copy.setDate(copy.getDate() + offset); copy.setHours(0, 0, 0, 0); return copy.toISOString().slice(0, 10);
}

export function setWeeklyGoal(state: SongLibraryState, targetSessions: number): SongLibraryState {
  const weekStart = getWeekStart(); const current = state.weeklyGoal.weekStart === weekStart ? state.weeklyGoal.completedSessions : 0;
  return { ...state, weeklyGoal: { weekStart, targetSessions: Math.max(1, Math.min(30, Math.round(targetSessions))), completedSessions: current } };
}

export function completeWeeklyGoalSession(state: SongLibraryState): SongLibraryState {
  const weekStart = getWeekStart(); const current = state.weeklyGoal.weekStart === weekStart ? state.weeklyGoal : { ...state.weeklyGoal, weekStart, completedSessions: 0 };
  return { ...state, weeklyGoal: { ...current, completedSessions: Math.min(current.targetSessions, current.completedSessions + 1) } };
}

export function recordPracticeSession(state: SongLibraryState, songId: string, durationMs: number, masteryDelta = 0): SongLibraryState {
  return { ...completeWeeklyGoalSession(state), practiceSessions: [{ id: `session-${crypto.randomUUID()}`, songId, startedAt: new Date().toISOString(), durationMs: Math.max(0, durationMs), masteryDelta }, ...state.practiceSessions].slice(0, 500) };
}

export function recordPracticeOutcome(state: SongLibraryState, songId: string, outcome: SongPracticeOutcome, now = new Date().toISOString()): SongLibraryState {
  const current = state.practiceProgress.find((item) => item.songId === songId) ?? { songId, sectionsCompleted: [], practiceCount: 0 };
  const counts = { easier: 0, steady: 0, "needs-work": 0, ...(current.outcomeCounts ?? {}) };
  counts[outcome] = Math.min(10000, counts[outcome] + 1);
  const progress = { ...current, practiceCount: Math.min(10000, current.practiceCount + 1), lastOutcome: outcome, outcomeCounts: counts, lastPracticedAt: now };
  return { ...state, practiceProgress: [...state.practiceProgress.filter((item) => item.songId !== songId), progress] };
}

export function weeklyPracticeStats(state: SongLibraryState, weekStart = getWeekStart()): { sessions: number; minutes: number; averageMasteryDelta: number; streak: number } {
  const sessions = state.practiceSessions.filter((session) => session.startedAt.slice(0, 10) >= weekStart); const minutes = Math.round(sessions.reduce((sum, session) => sum + session.durationMs, 0) / 60000); const averageMasteryDelta = sessions.length ? Math.round(sessions.reduce((sum, session) => sum + session.masteryDelta, 0) / sessions.length) : 0; const dates = new Set(sessions.map((session) => session.startedAt.slice(0, 10))); let streak = 0; const cursor = new Date(); while (dates.has(cursor.toISOString().slice(0, 10))) { streak += 1; cursor.setDate(cursor.getDate() - 1); } return { sessions: sessions.length, minutes, averageMasteryDelta, streak };
}

export function weeklyRecap(state: SongLibraryState, songs: LibrarySong[], weekStart = getWeekStart()) {
  const sessions = state.practiceSessions.filter((session) => session.startedAt.slice(0, 10) >= weekStart);
  const completedSongs = [...new Set(sessions.filter((session) => session.masteryDelta >= 0).map((session) => session.songId))].map((id) => songs.find((song) => song.id === id)).filter((song): song is LibrarySong => Boolean(song));
  const improvingSections = state.practiceProgress.flatMap((progress) => Object.entries(progress.sectionMastery ?? {}).filter(([, value]) => value > 0 && value < 100).map(([sectionId, mastery]) => ({ songId: progress.songId, sectionId, mastery }))).sort((a, b) => b.mastery - a.mastery).slice(0, 5);
  return { ...weeklyPracticeStats(state, weekStart), completedSongs, improvingSections };
}

export function saveQueueResumePoint(state: SongLibraryState, point: Omit<SongResumePoint, "updatedAt">): SongLibraryState {
  return { ...state, resumePoint: { ...point, stepIndex: point.stepIndex === undefined ? undefined : Math.max(0, Math.min(9999, Math.round(point.stepIndex))), updatedAt: new Date().toISOString() } };
}

export function finishQueue(state: SongLibraryState, queue: SongPracticeQueue, lastSongId?: string): SongLibraryState {
  return { ...completeWeeklyGoalSession({ ...state, resumePoint: undefined }), queueHistory: [{ id: `history-${crypto.randomUUID()}`, queueId: queue.id, songIds: queue.songIds, completedAt: new Date().toISOString(), lastSongId }, ...state.queueHistory].slice(0, 20) };
}

export function songChords(song: Pick<LibrarySong, "sections">): string[] {
  return song.sections.flatMap((section) => section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? [] : []));
}

/** Let local edits override bundled catalogue entries without duplicating their stable IDs. */
export function mergeBundledSongOverrides(bundled: LibrarySong[], stored: LibrarySong[]): LibrarySong[] {
  const overrides = new Map<string, LibrarySong>();
  for (const song of stored) overrides.set(song.id, song);
  const bundledIds = new Set(bundled.map((song) => song.id));
  const merged = bundled.map((song) => overrides.get(song.id) ?? song);
  const appended = new Set<string>();
  for (const song of stored) {
    if (bundledIds.has(song.id) || appended.has(song.id)) continue;
    appended.add(song.id);
    merged.push(overrides.get(song.id) ?? song);
  }
  return merged;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const NOTE_TO_INDEX: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };

function chordRoot(chord: string): string | undefined {
  const match = chord.trim().match(/^([A-G](?:#|b)?)/);
  return match?.[1] ? NOTE_NAMES[NOTE_TO_INDEX[match[1]] ?? -1] : undefined;
}

function chordIntervals(chord: string): number[] {
  const quality = chord.replace(/^([A-G](?:#|b)?)/, "").toLowerCase();
  if (quality.includes("dim")) return [0, 3, 6];
  if (quality.includes("sus2")) return [0, 2, 7];
  if (quality.includes("sus")) return [0, 5, 7];
  if (quality.includes("7")) return quality.includes("maj") ? [0, 4, 7, 11] : [0, 4, 7, 10];
  if (quality.includes("m") && !quality.includes("maj")) return [0, 3, 7];
  return [0, 4, 7];
}

function uniqueChordVocabulary(song: LibrarySong): Set<string> {
  return new Set(songChords(song).map((chord) => chord.trim().replace(/\/.*$/, "").toLowerCase()).filter(Boolean));
}

export type SongRelationship = { songId: string; title: string; kind: "shares chord vocabulary" | "same rhythm/feel" | "prepares for"; score: number; reason: string };

/** Deterministic catalogue relationships. No network, AI, lyric inference, or audio analysis is used. */
export function deriveSongRelationships(song: LibrarySong, songs: LibrarySong[]): SongRelationship[] {
  const sourceVocabulary = uniqueChordVocabulary(song);
  const sourceFeel = new Set(song.variations.flatMap((variation) => [variation.timeSignature, variation.feel.toLowerCase(), variation.pattern.replace(/[DU\-]/gi, "").trim()]).filter(Boolean));
  const difficultyRank = (value: string) => ({ beginner: 1, easy: 2, intermediate: 3, advanced: 4, custom: 2 }[value.toLowerCase()] ?? 2);
  return songs.filter((candidate) => candidate.id !== song.id).map((candidate) => {
    const candidateVocabulary = uniqueChordVocabulary(candidate);
    const shared = [...sourceVocabulary].filter((chord) => candidateVocabulary.has(chord));
    const union = new Set([...sourceVocabulary, ...candidateVocabulary]).size;
    const vocabularyScore = union ? Math.round((shared.length / union) * 100) : 0;
    const candidateFeel = new Set(candidate.variations.flatMap((variation) => [variation.timeSignature, variation.feel.toLowerCase(), variation.pattern.replace(/[DU\-]/gi, "").trim()]).filter(Boolean));
    const feelScore = [...sourceFeel].filter((item) => candidateFeel.has(item)).length * 35 + (song.timeSignature === candidate.timeSignature ? 25 : 0);
    const prepares = difficultyRank(candidate.difficulty) > difficultyRank(song.difficulty) && shared.length >= Math.max(1, Math.min(3, sourceVocabulary.size));
    const options: SongRelationship[] = [];
    if (vocabularyScore >= 35) options.push({ songId: candidate.id, title: candidate.title, kind: "shares chord vocabulary", score: vocabularyScore, reason: `Shares ${shared.slice(0, 4).join(", ")}${shared.length > 4 ? " and more" : ""}.` });
    if (feelScore >= 35) options.push({ songId: candidate.id, title: candidate.title, kind: "same rhythm/feel", score: Math.min(100, feelScore), reason: `Matches ${song.timeSignature === candidate.timeSignature ? candidate.timeSignature : "a related groove"} and arrangement feel metadata.` });
    if (prepares) options.push({ songId: candidate.id, title: candidate.title, kind: "prepares for", score: Math.min(100, vocabularyScore + 30), reason: `Keeps ${shared.slice(0, 3).join(", ")} familiar before adding a harder arrangement.` });
    return options;
  }).flat().sort((left, right) => right.score - left.score).slice(0, 12);
}

function songProgressionSignature(song: LibrarySong): string {
  return songChords(song).slice(0, 12).map((chord) => chord.trim().replace(/^([A-G](?:#|b)?)/, "ROOT").replace(/\s+/g, "").toLowerCase()).join("-");
}

function songGrooveSignature(song: LibrarySong): string {
  return song.variations.slice(0, 4).map((variation) => `${variation.timeSignature}|${variation.feel.trim().toLowerCase()}|${variation.pattern.replace(/[\sDU\-]/gi, "")}`).sort().join(";");
}

export type SongFamilyMatch = { songId: string; title: string; score: number; matches: string[] };
export function deriveSongFamilyMatches(song: LibrarySong, songs: LibrarySong[]): SongFamilyMatch[] {
  const sourceProgression = songProgressionSignature(song); const sourceGroove = songGrooveSignature(song); const sourceTechniques = new Set(song.variations.map((variation) => variation.technique));
  return songs.filter((candidate) => candidate.id !== song.id).slice(0, 500).map((candidate) => {
    const matches: string[] = []; let score = 0;
    if (sourceProgression && sourceProgression === songProgressionSignature(candidate)) { score += 40; matches.push("progression"); }
    if (sourceGroove && sourceGroove === songGrooveSignature(candidate)) { score += 25; matches.push("groove"); }
    if (candidate.key === song.key || candidate.variations.some((variation) => variation.key === song.key)) { score += 15; matches.push("key"); }
    if (candidate.variations.some((variation) => sourceTechniques.has(variation.technique))) { score += 10; matches.push("technique"); }
    if (candidate.tags.some((tag) => song.tags.includes(tag))) { score += 10; matches.push("tag"); }
    return { songId: candidate.id, title: candidate.title, score, matches };
  }).filter((match) => match.score >= 35).sort((left, right) => right.score - left.score || left.title.localeCompare(right.title)).slice(0, 12);
}

export function createSongFamily(state: SongLibraryState, input: Pick<SongFamily, "name"> & Partial<Pick<SongFamily, "description" | "tags" | "songIds">>, now = new Date().toISOString()): SongLibraryState {
  const family: SongFamily = { id: `family-${crypto.randomUUID()}`, name: input.name.trim().slice(0, 100) || "Song family", description: input.description?.trim().slice(0, 400), tags: (input.tags ?? []).slice(0, 12).map((tag) => tag.trim().slice(0, 48)).filter(Boolean), songIds: [...new Set((input.songIds ?? []).slice(0, 100))], createdAt: now, updatedAt: now };
  return { ...state, songFamilies: [family, ...state.songFamilies].slice(0, STATE_LIMITS.songFamilies) };
}
export function updateSongFamily(state: SongLibraryState, familyId: string, patch: Partial<Pick<SongFamily, "name" | "description" | "tags" | "songIds">>, now = new Date().toISOString()): SongLibraryState {
  return { ...state, songFamilies: state.songFamilies.map((family) => family.id !== familyId ? family : { ...family, ...patch, name: patch.name?.trim().slice(0, 100) ?? family.name, description: patch.description?.trim().slice(0, 400) ?? family.description, tags: patch.tags ? [...new Set(patch.tags.slice(0, 12).map((tag) => tag.trim().slice(0, 48)).filter(Boolean))] : family.tags, songIds: patch.songIds ? [...new Set(patch.songIds.slice(0, 100))] : family.songIds, updatedAt: now }) };
}
export function deleteSongFamily(state: SongLibraryState, familyId: string): SongLibraryState { return { ...state, songFamilies: state.songFamilies.filter((family) => family.id !== familyId) }; }
export function setSongFamilyMembership(state: SongLibraryState, familyId: string, songId: string, included: boolean, now = new Date().toISOString()): SongLibraryState {
  const family = state.songFamilies.find((item) => item.id === familyId); if (!family) return state;
  const songIds = included ? [...new Set([...family.songIds, songId])].slice(0, 100) : family.songIds.filter((id) => id !== songId);
  return updateSongFamily(state, familyId, { songIds }, now);
}

export type SongPerformanceRiskItem = { id: "sections" | "lyrics" | "instrument" | "checklist"; label: string; status: "ready" | "watch" | "risk"; explanation: string };
export type SongPerformanceRisk = { score: number; level: "low" | "medium" | "high"; items: SongPerformanceRiskItem[]; criteria: string };
export function deriveSongPerformanceRisk(song: LibrarySong, state: SongLibraryState, setlist?: SongSetlist): SongPerformanceRisk {
  const progress = state.practiceProgress.find((item) => item.songId === song.id);
  const unknownSections = song.sections.filter((section) => (progress?.sectionConfidence?.[section.id] ?? 0) < 50).slice(0, 64);
  const lyricSections = song.sections.filter((section) => section.blocks.some((block) => block.type === "lyrics" && Boolean(block.text?.trim()))).length;
  const lyricCoverage = song.sections.length ? lyricSections / song.sections.length : 0;
  const variations = song.variations.slice(0, 16); const capoTunings = new Set(variations.map((variation) => `${variation.capo}:${variation.tuningId}`));
  const pendingChecklistItems = state.rehearsalChecklists.slice(0, 50).reduce((total, checklist) => { const progressForChecklist = state.checklistProgress.find((item) => item.checklistId === checklist.id && (!setlist || item.setlistId === setlist.id)); return total + checklist.items.slice(0, 32).filter((item) => !progressForChecklist?.checkedItemIds.includes(item.id)).length; }, 0);
  const items: SongPerformanceRiskItem[] = [
    { id: "sections", label: "Section confidence", status: unknownSections.length ? unknownSections.length >= Math.max(2, Math.ceil(song.sections.length / 2)) ? "risk" : "watch" : "ready", explanation: unknownSections.length ? `${unknownSections.length} section${unknownSections.length === 1 ? "" : "s"} unknown or below 50% confidence.` : "Every stored section is at or above 50% confidence." },
    { id: "lyrics", label: "Lyric coverage", status: lyricCoverage === 1 ? "ready" : lyricCoverage >= 0.75 ? "watch" : "risk", explanation: `${Math.round(lyricCoverage * 100)}% of stored sections include lyric text.` },
    { id: "instrument", label: "Capo / tuning changes", status: capoTunings.size <= 1 ? "ready" : capoTunings.size <= 2 ? "watch" : "risk", explanation: capoTunings.size > 1 ? `${capoTunings.size} capo/tuning combinations are stored across variations.` : "No variation-level capo or tuning change is detected." },
    { id: "checklist", label: "Pending checklist items", status: pendingChecklistItems === 0 ? "ready" : pendingChecklistItems <= 3 ? "watch" : "risk", explanation: pendingChecklistItems ? `${pendingChecklistItems} checklist item${pendingChecklistItems === 1 ? "" : "s"} remain unchecked in the local rehearsal scope.` : "No pending rehearsal checklist items in the selected scope." },
  ];
  const score = Math.min(100, items.reduce((sum, item) => sum + (item.status === "risk" ? 30 : item.status === "watch" ? 12 : 0), 0));
  return { score, level: score >= 60 ? "high" : score >= 25 ? "medium" : "low", items, criteria: "Risk is a transparent checklist from section confidence, lyric coverage, capo/tuning combinations, and pending local checklist items. It is not a prediction of performance quality." };
}

export type FretboardNote = { fret: number; note: string; tone: boolean };
export type SongFretboard = { tuningLabel: string; strings: Array<{ name: string; openNote: string; notes: FretboardNote[] }>; chordTones: string[]; scaleSuggestions: string[] };

const TUNINGS: Record<string, { label: string; notes: string[] }> = {
  standard: { label: "Standard · E A D G B E", notes: ["E", "A", "D", "G", "B", "E"] },
  "drop-d": { label: "Drop D · D A D G B E", notes: ["D", "A", "D", "G", "B", "E"] },
  "open-g": { label: "Open G · D G D G B D", notes: ["D", "G", "D", "G", "B", "D"] },
  "open-d": { label: "Open D · D A D F# A D", notes: ["D", "A", "D", "F#", "A", "D"] },
  ukulele: { label: "Ukulele · G C E A", notes: ["G", "C", "E", "A"] },
};

export function buildSongFretboard(song: LibrarySong, variation?: SongVariation): SongFretboard {
  const tuning = TUNINGS[variation?.tuningId ?? "standard"] ?? TUNINGS.standard;
  const toneIndexes = new Set(songChords(song).flatMap((chord) => {
    const root = chordRoot(chord); const rootIndex = root === undefined ? -1 : NOTE_TO_INDEX[root];
    return rootIndex < 0 ? [] : chordIntervals(chord).map((interval) => (rootIndex + interval) % 12);
  }));
  const root = NOTE_TO_INDEX[chordRoot(`${variation?.key ?? song.key}`) ?? "C"] ?? 0;
  const minorKey = /m$/i.test(variation?.key ?? song.key);
  const scaleNames = [
    `Key ${NOTE_NAMES[root]} ${minorKey ? "minor" : "major"} · ${(minorKey ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((offset) => NOTE_NAMES[(root + offset) % 12]).join(" ")}`,
    `${NOTE_NAMES[root]} ${minorKey ? "minor" : "major"} pentatonic · ${(minorKey ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]).map((offset) => NOTE_NAMES[(root + offset) % 12]).join(" ")}`,
  ];
  return { tuningLabel: tuning.label, strings: tuning.notes.map((openNote) => ({ name: openNote, openNote, notes: Array.from({ length: 13 }, (_, fret) => { const note = NOTE_NAMES[(NOTE_TO_INDEX[openNote] + fret) % 12]; return { fret, note, tone: toneIndexes.has((NOTE_TO_INDEX[openNote] + fret) % 12) }; }) })), chordTones: [...toneIndexes].sort((left, right) => left - right).map((index) => NOTE_NAMES[index]), scaleSuggestions: scaleNames };
}

export function scoreSongReadiness(input: Pick<SongReadinessCheck, "sleep" | "workload" | "handFatigue">): Pick<SongReadinessCheck, "score" | "suggestion"> {
  const score = ({ rested: 40, okay: 28, tired: 16 }[input.sleep] ?? 16) + ({ light: 30, typical: 23, heavy: 12 }[input.workload] ?? 12) + ({ none: 30, some: 18, high: 6 }[input.handFatigue] ?? 6);
  return { score, suggestion: score < 55 ? "light" : score < 78 ? "normal" : "focused" };
}

export function addReadinessCheck(state: SongLibraryState, input: Omit<SongReadinessCheck, "id" | "createdAt" | "score" | "suggestion">): SongLibraryState {
  const result = scoreSongReadiness(input);
  const item = { ...input, ...result, id: `readiness-${crypto.randomUUID()}`, createdAt: new Date().toISOString(), handFatigueNote: input.handFatigueNote?.slice(0, 240) };
  return { ...state, readinessHistory: [item, ...state.readinessHistory].slice(0, STATE_LIMITS.readinessHistory) };
}

export function resolveSetlistSongVersion(song: LibrarySong, entry: SongSetlistEntry): { variation: SongVariation; capo: number; tuningId: string; tempo: number; simplifiedFallback: boolean; notes?: string } {
  const variation = song.variations.find((item) => item.id === entry.variationId) ?? song.variations[0];
  const override = entry.performance ?? {};
  return { variation, capo: override.capo ?? entry.capo ?? variation.capo, tuningId: override.tuningId ?? entry.tuningId ?? variation.tuningId, tempo: override.tempo ?? variation.bpm, simplifiedFallback: override.simplifiedFallback ?? false, notes: override.notes ?? entry.changeNotes };
}

export function updateSetlistPerformance(state: SongLibraryState, setlistId: string, songId: string, performance: SongPerformanceOverride): SongLibraryState {
  const clean = Object.fromEntries(Object.entries(performance).filter(([, value]) => value !== undefined)) as SongPerformanceOverride;
  return { ...state, setlists: state.setlists.map((setlist) => setlist.id !== setlistId ? setlist : { ...setlist, updatedAt: new Date().toISOString(), entries: setlist.entries.map((entry) => entry.songId !== songId ? entry : { ...entry, performance: { ...entry.performance, ...clean, notes: clean.notes?.slice(0, 400) } }) }) };
}

export function addSectionBookmark(state: SongLibraryState, input: Omit<SongSectionBookmark, "id" | "createdAt" | "updatedAt">, now = new Date().toISOString()): SongLibraryState {
  const bookmark: SongSectionBookmark = { ...input, id: `bookmark-${crypto.randomUUID()}`, label: input.label.trim().slice(0, 80) || "Bookmark", note: input.note?.trim().slice(0, 400), marker: input.marker ? { ...input.marker, measure: input.marker.measure ? Math.max(1, Math.min(9999, Math.round(input.marker.measure))) : undefined, chord: input.marker.chord?.trim().slice(0, 32), lyric: input.marker.lyric?.trim().slice(0, 160) } : undefined, createdAt: now, updatedAt: now };
  return { ...state, sectionBookmarks: [bookmark, ...state.sectionBookmarks].slice(0, STATE_LIMITS.sectionBookmarks) };
}
export function updateSectionBookmark(state: SongLibraryState, bookmarkId: string, patch: Partial<Pick<SongSectionBookmark, "label" | "note" | "marker">>, now = new Date().toISOString()): SongLibraryState {
  return { ...state, sectionBookmarks: state.sectionBookmarks.map((bookmark) => bookmark.id !== bookmarkId ? bookmark : { ...bookmark, ...patch, label: patch.label?.trim().slice(0, 80) ?? bookmark.label, note: patch.note?.trim().slice(0, 400) ?? bookmark.note, updatedAt: now }) };
}
export function deleteSectionBookmark(state: SongLibraryState, bookmarkId: string): SongLibraryState { return { ...state, sectionBookmarks: state.sectionBookmarks.filter((bookmark) => bookmark.id !== bookmarkId) }; }
export function bookmarksForSong(state: SongLibraryState, songId: string): SongSectionBookmark[] { return state.sectionBookmarks.filter((bookmark) => bookmark.songId === songId).slice(0, 64); }

const KNOWN_SONG_VOICINGS: Record<SongVoicingMode, Set<string>> = {
  open: new Set(["C", "D", "E", "G", "A", "Am", "Dm", "Em", "E7", "A7", "D7", "G7"]),
  barre: new Set(["F", "F#", "Bb", "B", "Bm", "C#m", "Fm", "Gm"]),
  "partial-barre": new Set(["Cmaj7", "A7", "D7", "E7", "B7", "Fmaj7"]),
  simplified: new Set(["C", "D", "E", "G", "A", "Am", "Dm", "Em", "F", "B7"]),
};
export function knownSongChordVoicings(song: LibrarySong, mode: SongVoicingMode): string[] { return [...new Set(songChords(song).map((chord) => chord.trim()))].filter((chord) => KNOWN_SONG_VOICINGS[mode].has(chord)).slice(0, 24); }
export function setSongVoicingPreference(state: SongLibraryState, input: Omit<SongVoicingPreference, "updatedAt">, now = new Date().toISOString()): SongLibraryState {
  const preference = { ...input, updatedAt: now }; const key = (item: SongVoicingPreference) => `${item.songId}:${item.variationId ?? ""}`;
  return { ...state, voicingPreferences: [...state.voicingPreferences.filter((item) => key(item) !== key(preference)), preference].slice(0, STATE_LIMITS.voicingPreferences) };
}
export function getSongVoicingPreference(state: SongLibraryState, songId: string, variationId?: string): SongVoicingMode { return state.voicingPreferences.find((item) => item.songId === songId && item.variationId === variationId)?.mode ?? state.voicingPreferences.find((item) => item.songId === songId && !item.variationId)?.mode ?? "simplified"; }

export function setChordShapeComfort(state: SongLibraryState, preference: Omit<SongChordShapePreference, "updatedAt">, now = new Date().toISOString()): SongLibraryState {
  const chord = preference.chord.trim().slice(0, 32);
  const shapeKey = preference.shapeKey.trim().slice(0, 80);
  if (!chord || !shapeKey) return state;
  const key = (item: SongChordShapePreference) => `${item.instrument}:${item.chord.toLocaleLowerCase()}:${item.shapeKey}`;
  const entry = { ...preference, chord, shapeKey, updatedAt: now };
  return { ...state, chordShapePreferences: [...state.chordShapePreferences.filter((item) => key(item) !== key(entry)), entry].slice(-1000) };
}

export function getChordShapeComfort(preferences: SongChordShapePreference[], chord: string, instrument: SongInstrument, shapeKey: string): SongChordShapePreference["comfort"] | undefined {
  return preferences.find((item) => item.chord.toLocaleLowerCase() === chord.trim().toLocaleLowerCase() && item.instrument === instrument && item.shapeKey === shapeKey)?.comfort;
}

export function upsertSongEquipmentNotes(state: SongLibraryState, input: Omit<SongEquipmentNotes, "updatedAt">, now = new Date().toISOString()): SongLibraryState {
  const notes = { ...input, instrument: input.instrument?.trim().slice(0, 120), pickup: input.pickup?.trim().slice(0, 240), effects: input.effects?.trim().slice(0, 240), microphone: input.microphone?.trim().slice(0, 240), backingTrackMix: input.backingTrackMix?.trim().slice(0, 240), updatedAt: now };
  return { ...state, equipmentNotes: [...state.equipmentNotes.filter((item) => item.songId !== input.songId), notes].slice(0, STATE_LIMITS.equipmentNotes) };
}

export function upsertSongRecordingTarget(state: SongLibraryState, input: Omit<SongRecordingTarget, "updatedAt">, now = new Date().toISOString()): SongLibraryState {
  const target = { ...input, targetBpm: input.targetBpm === undefined ? undefined : clampTempo(input.targetBpm), referenceLabel: input.referenceLabel?.trim().slice(0, 160), updatedAt: now };
  return { ...state, recordingTargets: [...state.recordingTargets.filter((item) => !(item.songId === input.songId && item.variationId === input.variationId)), target].slice(0, STATE_LIMITS.recordingTargets) };
}
export type SongRecordingComparison = { targetBpm?: number; observedBpm?: number; tempoDifferenceBpm?: number; timingDifferencePercent?: number; recordingId?: string; heuristic: string };
export function compareSongRecordingToTarget(state: SongLibraryState, songId: string, variationId?: string): SongRecordingComparison {
  const target = state.recordingTargets.find((item) => item.songId === songId && item.variationId === variationId) ?? state.recordingTargets.find((item) => item.songId === songId && !item.variationId);
  const recording = [...state.recordings].filter((item) => item.songId === songId && !item.archivedAt).sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
  if (!target || !recording) return { targetBpm: target?.targetBpm, recordingId: recording?.id, heuristic: "Set a target and keep a local recording with analysis metadata to compare." };
  const observedBpm = recording.tempoBpm ?? (target.targetBpm && recording.tempoDriftPercent !== undefined ? target.targetBpm * (1 + recording.tempoDriftPercent / 100) : undefined);
  return { targetBpm: target.targetBpm, observedBpm: observedBpm === undefined ? undefined : Math.round(observedBpm * 10) / 10, tempoDifferenceBpm: target.targetBpm !== undefined && observedBpm !== undefined ? Math.round((observedBpm - target.targetBpm) * 10) / 10 : undefined, timingDifferencePercent: recording.timingConsistencyPercent === undefined ? undefined : Math.round((100 - recording.timingConsistencyPercent) * 10) / 10, recordingId: recording.id, heuristic: "Heuristic: uses stored recording tempo/drift and timing-consistency metadata; it is not a waveform-to-reference match." };
}

export type SongAuditionPrompt = { songId: string; sectionId: string; title: string; answer: string; revealed: boolean };
export function createAuditionPrompt(song: LibrarySong, seed = 0): SongAuditionPrompt | undefined {
  const sections = song.sections.slice(0, 64); if (!sections.length) return undefined;
  const section = sections[Math.abs(Math.round(seed)) % sections.length]; const chords = section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? [] : []);
  return { songId: song.id, sectionId: section.id, title: section.title, answer: chords.slice(0, 8).join(" · ") || "No stored chord answer", revealed: false };
}
export function revealAuditionPrompt(prompt: SongAuditionPrompt): SongAuditionPrompt { return { ...prompt, revealed: true }; }
export function recordAuditionAnswer(state: SongLibraryState, sessionId: string, correct: boolean, now = new Date().toISOString()): SongLibraryState {
  return { ...state, auditionSessions: state.auditionSessions.map((session) => session.id !== sessionId ? session : { ...session, answered: Math.min(64, session.answered + 1), correct: Math.min(64, session.correct + (correct ? 1 : 0)), completedAt: session.answered + 1 >= session.sectionIds.length ? now : session.completedAt }) };
}

export const PRACTICE_TIME_TEMPLATES = [5, 15, 30, 60] as const;
export function buildPracticeTemplateQueue(state: SongLibraryState, songs: LibrarySong[], minutes: typeof PRACTICE_TIME_TEMPLATES[number], now = Date.now()): SongPracticeQueue {
  const limit = minutes === 5 ? 2 : minutes === 15 ? 4 : minutes === 30 ? 7 : 10; const debt = derivePracticeDebt(state, songs, now); const due = debt.filter((item) => item.overdueReviews > 0); const weak = debt.filter((item) => item.score >= 45); const fresh = songs.filter((song) => !state.practiceProgress.some((progress) => progress.songId === song.id)).slice(0, 500);
  const ordered = [...due, ...weak, ...fresh.map((song) => debt.find((item) => item.songId === song.id)).filter((item): item is SongPracticeDebt => Boolean(item)), ...debt].filter((item, index, all) => all.findIndex((candidate) => candidate.songId === item.songId) === index).slice(0, limit);
  const songIds = ordered.map((item) => item.songId); const stamp = new Date(now).toISOString();
  return { id: `queue-template-${minutes}`, name: `${minutes}-minute due-first practice`, songIds, createdAt: stamp, updatedAt: stamp, targetDurationMinutes: minutes };
}

export type PreShowSong = { index: number; title: string; stageInfo: string; checklist: string[]; arrangement: string; cues: SongStageCue[] };
export type PreShowView = { setlistId: string; name: string; totalMinutes: number; songs: PreShowSong[]; emergencyPlan: string };
export function buildPreShowView(state: SongLibraryState, setlist: SongSetlist, songs: LibrarySong[]): PreShowView {
  const timeline = estimateSetlistTimeline(setlist, songs); const setlistChecklist = state.rehearsalChecklists.slice(0, 50).flatMap((checklist) => { const progress = state.checklistProgress.find((item) => item.checklistId === checklist.id && item.setlistId === setlist.id); return checklist.items.slice(0, 32).filter((item) => !progress?.checkedItemIds.includes(item.id)).map((item) => item.label); }).slice(0, 32);
  return { setlistId: setlist.id, name: setlist.name, totalMinutes: timeline.totalMinutes, songs: setlist.entries.slice(0, 100).map((entry, index) => { const song = songs.find((item) => item.id === entry.songId); const resolved = song ? resolveSetlistSongVersion(song, entry) : undefined; return { index: index + 1, title: song?.title ?? "Missing song", stageInfo: resolved ? `${resolved.tempo} BPM · capo ${resolved.capo} · ${resolved.tuningId}${resolved.notes ? ` · ${resolved.notes}` : ""}` : "Resolve arrangement", checklist: [entry.changeNotes, resolved?.notes].filter((value): value is string => Boolean(value)).slice(0, 4), arrangement: resolved?.simplifiedFallback ? "Simplified fallback ready" : "Use selected arrangement; simplify only if needed", cues: song ? stageCuesFor(state, song.id, setlist.id) : [] }; }), emergencyPlan: "If a section drops out, keep the pulse, use the simplified arrangement, and re-enter at the next marked section." };
}

export type SongWarmup = { id: string; transition: string; instruction: string; repetitions: number; tempo: number };
export function deriveTransitionWarmups(items: ChordTransitionHeatmapItem[], bpm = 60): SongWarmup[] {
  return items.slice(0, 8).map((item, index) => ({ id: `warmup-${item.from}-${item.to}-${index}`, transition: item.label, instruction: `Place ${item.from}, release gently, then land ${item.to} on a slow count. Keep the motion small.`, repetitions: Math.max(4, Math.min(12, Math.round(item.difficulty / 10))), tempo: Math.max(40, Math.min(140, Math.round(bpm * (item.difficulty > 70 ? 0.65 : 0.8)))) }));
}

export function buildRotationQueue(state: SongLibraryState, songs: LibrarySong[], queueName = "Rotation · neglected first"): { queue: SongPracticeQueue; explanation: string } {
  const now = Date.now();
  const scored = songs.map((song) => {
    const progress = state.practiceProgress.find((item) => item.songId === song.id);
    const daysSince = progress?.lastPracticedAt ? Math.max(0, (now - Date.parse(progress.lastPracticedAt)) / 86400000) : 90;
    const recentPenalty = state.recentSongIds.includes(song.id) ? 35 : 0;
    const favoritePenalty = state.favorites.includes(song.id) ? 18 : 0;
    const frequencyPenalty = Math.min(28, (progress?.practiceCount ?? 0) * 2);
    return { id: song.id, score: Math.min(100, Math.round(daysSince + 55 - recentPenalty - favoritePenalty - frequencyPenalty)) };
  }).sort((left, right) => right.score - left.score);
  const ids = scored.slice(0, 10).map((item) => item.id);
  return { queue: { id: `queue-rotation-${Date.now()}`, name: queueName, songIds: ids, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), targetDurationMinutes: Math.max(10, ids.length * 7) }, explanation: "Neglected and never-practiced songs rise to the top. Recently practiced, frequently practiced, and favorite songs are still eligible but are gently deprioritized." };
}

export type SongRetentionEstimate = { metadataBytes: number; recordingReferenceBytes: number; estimatedAudioBytes: number; videoReferenceBytes: number; archivedMetadataBytes: number; audioCount: number; videoCount: number; suggestion: string };
export function estimateSongLibraryRetention(state: SongLibraryState): SongRetentionEstimate {
  const recordingReferenceBytes = state.recordings.reduce((sum, recording) => sum + JSON.stringify(recording).length * 2, 0);
  const estimatedAudioBytes = state.recordings.reduce((sum, recording) => sum + Math.max(1000, recording.durationMs * 16), 0);
  const videoReferenceBytes = state.videoReferences.reduce((sum, reference) => sum + JSON.stringify(reference).length * 2, 0);
  const metadataBytes = JSON.stringify({ ...state, recordings: [], videoReferences: [] }).length * 2 + recordingReferenceBytes + videoReferenceBytes;
  const archivedMetadataBytes = state.recordings.filter((recording) => recording.archivedAt).reduce((sum, recording) => sum + JSON.stringify(recording).length * 2, 0) + state.videoReferences.filter((reference) => state.archivedSongIds.includes(reference.songId)).reduce((sum, reference) => sum + JSON.stringify(reference).length * 2, 0);
  return { metadataBytes, recordingReferenceBytes, estimatedAudioBytes, videoReferenceBytes, archivedMetadataBytes, audioCount: state.recordings.length, videoCount: state.videoReferences.length, suggestion: archivedMetadataBytes ? "Review archived metadata first. Deleting a reference does not delete an audio file unless you explicitly confirm that separate action." : "No archived metadata is currently eligible for cleanup." };
}

export function archiveDraft(state: SongLibraryState, draftId: string, archived = true): SongLibraryState {
  return { ...state, drafts: state.drafts.map((draft) => draft.id === draftId ? { ...draft, archivedAt: archived ? new Date().toISOString() : undefined, updatedAt: new Date().toISOString() } : draft) };
}

export function deleteDraft(state: SongLibraryState, draftId: string): SongLibraryState { return { ...state, drafts: state.drafts.filter((draft) => draft.id !== draftId) }; }
export function captureSongDraft(state: SongLibraryState, input: Pick<SongDraft, "title" | "artist" | "idea" | "chordIdeas">): SongLibraryState {
  const now = new Date().toISOString();
  const draft = { ...input, id: `draft-${crypto.randomUUID()}`, title: input.title.trim().slice(0, 120), artist: input.artist?.trim().slice(0, 120), idea: input.idea.trim().slice(0, 2000), chordIdeas: input.chordIdeas.slice(0, 32).map((chord) => chord.trim().slice(0, 24)).filter(Boolean), createdAt: now, updatedAt: now };
  return { ...state, drafts: [draft, ...state.drafts].slice(0, STATE_LIMITS.drafts) };
}

export function addJournalEntry(state: SongLibraryState, input: Omit<SongPracticeJournalEntry, "id" | "createdAt">): SongLibraryState {
  const entry = { ...input, id: `journal-${crypto.randomUUID()}`, createdAt: new Date().toISOString(), improvement: input.improvement.slice(0, 1200), breakdown: input.breakdown.slice(0, 1200), nextStep: input.nextStep?.slice(0, 800) };
  return { ...state, journalEntries: [entry, ...state.journalEntries].slice(0, STATE_LIMITS.journalEntries) };
}

export function addSongAssignment(state: SongLibraryState, input: Omit<SongAssignment, "id" | "createdAt" | "updatedAt">): SongLibraryState {
  const now = new Date().toISOString();
  const assignment = { ...input, id: `assignment-${crypto.randomUUID()}`, createdAt: now, updatedAt: now, feedback: input.feedback?.slice(0, 1200) };
  return { ...state, assignments: [assignment, ...state.assignments].slice(0, STATE_LIMITS.assignments) };
}

export function addAssignmentComment(state: SongLibraryState, input: Omit<SongAssignmentComment, "id" | "createdAt">): SongLibraryState {
  const comment = { ...input, id: `assignment-comment-${crypto.randomUUID()}`, createdAt: new Date().toISOString(), body: input.body.slice(0, 1200) };
  return { ...state, assignmentComments: [comment, ...state.assignmentComments].slice(0, STATE_LIMITS.assignmentComments) };
}

export function visibleAssignmentComments(state: SongLibraryState, assignmentId: string, role: SongLibraryRole): SongAssignmentComment[] {
  const canSeePrivate = role === "owner" || role === "editor";
  return state.assignmentComments.filter((comment) => comment.assignmentId === assignmentId && (comment.visibility === "shared" || canSeePrivate));
}

export function formatSongLibraryBytes(bytes: number): string { if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`; return `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }

export type SongContentExportAssessment = { allowed: boolean; reason: string };
/** Conservative content-sharing check. Metadata and the original URL may still be exported when song text is blocked. */
export function assessSongContentExport(song: LibrarySong): SongContentExportAssessment {
  const status = song.rights?.status;
  if (status === "unknown") return { allowed: false, reason: "Rights are explicitly unverified." };
  if (status === "public-domain" || status === "licensed" || status === "authorized") return { allowed: true, reason: `Rights marked ${status}. Verify the terms for your intended use.` };
  if (status === "user-provided" && song.origin !== "imported") return { allowed: true, reason: "User-authored/local content; confirm you have sharing rights." };
  const license = song.license ?? "";
  if (/unlicensed|not licensed|not authorized|no permission|copyright protected/i.test(license)) return { allowed: false, reason: "License metadata says this content is not cleared for export." };
  if (song.origin === "imported") {
    if (/public[ -]domain|authorized|licensed/i.test(license)) return { allowed: true, reason: "Legacy license text indicates clearance; verify the source terms." };
    return { allowed: false, reason: "Imported content needs explicit public-domain, licensed, or authorized rights metadata." };
  }
  return { allowed: true, reason: "Non-imported local content; confirm you have sharing rights." };
}

export function serializeSetlistExport(setlist: SongSetlist, songs: LibrarySong[], format: "setlist" | "lyrics" | "changeover"): string {
  if (format === "changeover") return [`${setlist.name} · Changeover checklist`, "", ...setlist.entries.map((entry, index) => { const song = songs.find((item) => item.id === entry.songId); const resolved = song ? resolveSetlistSongVersion(song, entry) : undefined; return `${index + 1}. ${song?.title ?? "Missing song"} — ${resolved?.tuningId ?? entry.tuningId ?? "standard"}, capo ${resolved?.capo ?? entry.capo ?? 0}${resolved?.tempo ? `, ${resolved.tempo} BPM` : ""}${resolved?.notes ? ` · ${resolved.notes}` : ""}`; })].join("\n");
  if (format === "lyrics") return setlist.entries.map((entry) => { const song = songs.find((item) => item.id === entry.songId); if (!song) return ""; const resolved = resolveSetlistSongVersion(song, entry); const rights = assessSongContentExport(song); if (!rights.allowed) return [`### ${song.title} · ${song.artist}`, `Content omitted: ${rights.reason}`, song.sourceUrl ? `Source: ${song.sourceUrl}` : "No source URL saved."].join("\n"); return [`### ${song.title} · ${song.artist}`, `Capo ${resolved.capo} · ${resolved.tuningId} · ${resolved.tempo} BPM`, ...song.sections.flatMap((section) => [``, section.title, ...section.blocks.flatMap((block) => block.type === "lyrics" ? [block.text ?? ""] : block.type === "chords" ? [`Chords: ${(block.chords ?? []).join(" ")}`] : block.type === "tab" ? (block.lines ?? []) : [])])].join("\n"); }).join("\n\n");
  return [`${setlist.name} · Setlist`, "", ...setlist.entries.map((entry, index) => { const song = songs.find((item) => item.id === entry.songId); const resolved = song ? resolveSetlistSongVersion(song, entry) : undefined; return `${index + 1}. ${song?.title ?? "Missing song"} · ${resolved?.tempo ?? song?.bpm ?? "?"} BPM · capo ${resolved?.capo ?? 0}${resolved?.tuningId ? ` · ${resolved.tuningId}` : ""}`; })].join("\n");
}

export function songText(song: LibrarySong): string {
  return song.sections.flatMap((section) => [section.title, ...section.blocks.flatMap((block) => [block.text ?? "", ...(block.lines ?? []), ...(block.chords ?? [])])]).join(" ");
}

export function matchesSongFilters(
  song: LibrarySong,
  filters: { query: string; difficulty: string; key: string; meter: string; technique: string; libraryId: string; instrument?: string; tagGroup?: keyof SongTagGroups; tagValue?: string },
  collections: SongLibraryCollection[],
) {
  const query = filters.query.trim().toLocaleLowerCase();
  const haystack = [song.title, song.artist, song.source, song.license, song.key, song.timeSignature, ...song.tags, songText(song)].join(" ").toLocaleLowerCase();
  if (query && !haystack.includes(query)) return false;
  if (filters.difficulty !== "All" && song.difficulty !== filters.difficulty) return false;
  if (filters.key !== "All" && song.key !== filters.key && !song.variations.some((variation) => variation.key === filters.key)) return false;
  if (filters.meter !== "All" && song.timeSignature !== filters.meter && !song.variations.some((variation) => variation.timeSignature === filters.meter)) return false;
  if (filters.technique !== "All" && !song.variations.some((variation) => variation.technique === filters.technique)) return false;
  if (filters.instrument && filters.instrument !== "All" && !song.variations.some((variation) => (variation.instrument ?? "guitar") === filters.instrument)) return false;
  if (filters.tagGroup && filters.tagValue && filters.tagValue !== "All" && !(song.tagGroups?.[filters.tagGroup] ?? []).includes(filters.tagValue)) return false;
  if (filters.libraryId !== "All" && !collections.find((collection) => collection.id === filters.libraryId)?.songIds.includes(song.id)) return false;
  return true;
}

export function transposeChord(chord: string, semitones: number): string {
  const match = chord.match(/^([A-G])([#b]?)(.*)$/);
  if (!match || semitones === 0) return chord;
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const flats: Record<string, string> = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#" };
  const root = flats[`${match[1]}${match[2]}`] ?? `${match[1]}${match[2]}`;
  const index = names.indexOf(root);
  if (index < 0) return chord;
  return `${names[(index + semitones + 120) % 12]}${match[3]}`;
}

export function recordSongPractice(state: SongLibraryState, songId: string, variationId?: string): SongLibraryState {
  const now = new Date().toISOString();
  const existing = state.practiceProgress.find((progress) => progress.songId === songId);
  const previousDate = existing?.lastPracticedAt?.slice(0, 10);
  const today = now.slice(0, 10);
  const wasYesterday = previousDate && (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${previousDate}T00:00:00Z`)) === 86400000;
  const progress = existing
    ? { ...existing, variationId, practiceCount: existing.practiceCount + 1, lastPracticedAt: now, streakDays: previousDate === today ? (existing.streakDays ?? 1) : wasYesterday ? (existing.streakDays ?? 1) + 1 : 1 }
    : { songId, variationId, sectionsCompleted: [], practiceCount: 1, lastPracticedAt: now, sectionMastery: {}, sectionConfidence: {}, confidence: 0, sectionReviews: {}, streakDays: 1 };
  return {
    ...state,
    practiceProgress: [...state.practiceProgress.filter((item) => item.songId !== songId), progress],
    recentSongIds: [songId, ...state.recentSongIds.filter((id) => id !== songId)].slice(0, 12),
  };
}

export function setSectionMastery(state: SongLibraryState, songId: string, sectionId: string, mastery: number): SongLibraryState {
  const existing = state.practiceProgress.find((progress) => progress.songId === songId);
  const next = existing ?? { songId, sectionsCompleted: [], practiceCount: 0, sectionMastery: {} };
  const sectionMastery = { ...(next.sectionMastery ?? {}), [sectionId]: Math.max(0, Math.min(100, Math.round(mastery))) };
  const sectionsCompleted = Object.entries(sectionMastery).filter(([, value]) => value >= 100).map(([id]) => id);
  return { ...state, practiceProgress: [...state.practiceProgress.filter((item) => item.songId !== songId), { ...next, sectionMastery, sectionsCompleted }] };
}

export function addSongAnnotation(state: SongLibraryState, input: Omit<SongAnnotation, "id" | "createdAt" | "updatedAt">): SongLibraryState {
  const now = new Date().toISOString();
  return { ...state, annotations: [{ ...input, id: `annotation-${crypto.randomUUID()}`, createdAt: now, updatedAt: now }, ...state.annotations].slice(0, 500) };
}

export function resolveSongAnnotation(state: SongLibraryState, annotationId: string, resolved: boolean, now = new Date().toISOString()): SongLibraryState {
  return { ...state, annotations: state.annotations.map((annotation) => annotation.id === annotationId ? { ...annotation, resolvedAt: resolved ? now : undefined, updatedAt: now } : annotation) };
}

export function createSongPracticePreset(input: Omit<SongPracticePreset, "id" | "createdAt" | "updatedAt">, now = new Date().toISOString()): SongPracticePreset {
  return { ...input, id: `practice-preset-${crypto.randomUUID()}`, name: input.name.trim().slice(0, 80) || "Practice preset", tempoBpm: clampTempo(input.tempoBpm), transpose: Math.max(-24, Math.min(24, Math.round(input.transpose))), display: { chords: input.display.chords, lyrics: input.display.lyrics, tab: input.display.tab }, createdAt: now, updatedAt: now };
}

export function setSectionProvenance(state: SongLibraryState, songId: string, sectionId: string, provenance: Pick<SongSectionProvenance, "status" | "sourceLabel">, now = new Date().toISOString()): SongLibraryState {
  const key = `${songId}:${sectionId}`;
  const previous = state.sectionProvenance[key];
  const next: SongSectionProvenance = {
    status: provenance.status,
    sourceLabel: provenance.sourceLabel?.trim().slice(0, 160) || undefined,
    lastEditedAt: provenance.status === "user-edited" ? now : previous?.lastEditedAt,
    lastVerifiedAt: provenance.status === "verified" ? now : previous?.lastVerifiedAt,
  };
  return { ...state, sectionProvenance: { ...state.sectionProvenance, [key]: next } };
}

export type SongLibraryCleanupFinding = { id: string; kind: "stale-draft" | "orphan-annotation" | "orphan-video-reference" | "orphan-listening-assignment" | "orphan-lineage" | "orphan-rehearsal-outcome" | "unused-duplicate-variation"; songId?: string; recordId: string; label: string; action: "archive-draft" | "remove-annotation" | "remove-video-reference" | "remove-listening-assignment" | "remove-lineage" | "remove-rehearsal-outcome" | "remove-variation" };

/** Finds conservative, metadata-only cleanup candidates; never inspects/deletes media blobs. */
export function inspectSongLibraryCleanup(state: SongLibraryState, catalogSongs: LibrarySong[], now = Date.now()): SongLibraryCleanupFinding[] {
  const songs = new Map(catalogSongs.map((song) => [song.id, song]));
  const findings: SongLibraryCleanupFinding[] = [];
  const cutoff = now - 90 * 24 * 60 * 60 * 1000;
  for (const draft of state.drafts) if (!draft.archivedAt && Date.parse(draft.updatedAt) < cutoff) findings.push({ id: `draft:${draft.id}`, kind: "stale-draft", recordId: draft.id, label: `Archive draft “${draft.title || "Untitled"}” (last edited ${draft.updatedAt.slice(0, 10)})`, action: "archive-draft" });
  for (const annotation of state.annotations) {
    const song = songs.get(annotation.songId);
    if (!song || !song.sections.some((section) => section.id === annotation.sectionId)) findings.push({ id: `annotation:${annotation.id}`, kind: "orphan-annotation", songId: annotation.songId, recordId: annotation.id, label: `Remove annotation with missing ${song ? "section" : "song"} reference`, action: "remove-annotation" });
  }
  for (const reference of state.videoReferences) {
    const song = songs.get(reference.songId);
    if (!song || reference.sectionId && !song.sections.some((section) => section.id === reference.sectionId)) findings.push({ id: `video:${reference.id}`, kind: "orphan-video-reference", songId: reference.songId, recordId: reference.id, label: `Remove “${reference.title}” reference with missing ${song ? "section" : "song"}`, action: "remove-video-reference" });
  }
  for (const assignment of state.listeningAssignments) {
    const song = songs.get(assignment.songId);
    if (!song || assignment.sectionIds.some((sectionId) => !song.sections.some((section) => section.id === sectionId))) findings.push({ id: `listening:${assignment.id}`, kind: "orphan-listening-assignment", songId: assignment.songId, recordId: assignment.id, label: `Remove listening assignment “${assignment.referenceTitle}” with a missing song or section`, action: "remove-listening-assignment" });
  }
  for (const lineage of state.versionLineages) {
    const available = lineage.songIds.filter((songId) => songs.has(songId));
    if (available.length < 2 || available.length !== lineage.songIds.length) findings.push({ id: `lineage:${lineage.id}`, kind: "orphan-lineage", recordId: lineage.id, label: `Review “${lineage.name}” relationship with missing song versions`, action: "remove-lineage" });
  }
  for (const outcome of state.rehearsalOutcomes) {
    if (outcome.songId && !songs.has(outcome.songId) || outcome.setlistId && !state.setlists.some((setlist) => setlist.id === outcome.setlistId)) findings.push({ id: `outcome:${outcome.id}`, kind: "orphan-rehearsal-outcome", songId: outcome.songId, recordId: outcome.id, label: "Remove rehearsal outcome with a missing song or setlist reference", action: "remove-rehearsal-outcome" });
  }
  for (const song of catalogSongs) {
    const signatures = new Set<string>();
    const first = song.variations[0];
    if (first) signatures.add([first.technique, first.key, first.timeSignature, first.capo, first.tuningId, first.pattern, first.feel].join("|").toLowerCase());
    for (const variation of song.variations.slice(1)) {
      const signature = [variation.technique, variation.key, variation.timeSignature, variation.capo, variation.tuningId, variation.pattern, variation.feel].join("|").toLowerCase();
      const referenced = state.practiceProgress.some((item) => item.songId === song.id && item.variationId === variation.id)
        || state.recordings.some((item) => item.songId === song.id && (item as SongRecordingMeta & { variationId?: string }).variationId === variation.id)
        || state.arrangementSnapshots.some((item) => item.songId === song.id && item.variationId === variation.id)
        || state.setlists.some((setlist) => setlist.entries.some((entry) => entry.songId === song.id && entry.variationId === variation.id))
        || state.resumePoint?.songId === song.id && state.resumePoint.variationId === variation.id;
      if (!referenced && signatures.has(signature)) findings.push({ id: `variation:${song.id}:${variation.id}`, kind: "unused-duplicate-variation", songId: song.id, recordId: variation.id, label: `Remove unused duplicate variation “${variation.name}” from ${song.title}`, action: "remove-variation" });
      signatures.add(signature);
    }
  }
  return findings.slice(0, 200);
}

export function applySongLibraryCleanup(state: SongLibraryState, findingIds: string[], catalogSongs: LibrarySong[], now = new Date().toISOString()): SongLibraryState {
  const selected = new Set(findingIds);
  const findings = inspectSongLibraryCleanup(state, catalogSongs, Date.parse(now)).filter((finding) => selected.has(finding.id));
  const next = { ...state };
  for (const finding of findings) {
    if (finding.action === "archive-draft") next.drafts = next.drafts.map((draft) => draft.id === finding.recordId ? { ...draft, archivedAt: now, updatedAt: now } : draft);
    if (finding.action === "remove-annotation") next.annotations = next.annotations.filter((annotation) => annotation.id !== finding.recordId);
    if (finding.action === "remove-video-reference") next.videoReferences = next.videoReferences.filter((reference) => reference.id !== finding.recordId);
    if (finding.action === "remove-listening-assignment") next.listeningAssignments = next.listeningAssignments.filter((assignment) => assignment.id !== finding.recordId);
    if (finding.action === "remove-lineage") next.versionLineages = next.versionLineages.filter((lineage) => lineage.id !== finding.recordId);
    if (finding.action === "remove-rehearsal-outcome") next.rehearsalOutcomes = next.rehearsalOutcomes.filter((outcome) => outcome.id !== finding.recordId);
    if (finding.action === "remove-variation" && finding.songId) next.songs = next.songs.map((song) => song.id === finding.songId && song.variations.length > 1 ? { ...song, variations: song.variations.filter((variation) => variation.id !== finding.recordId) } : song);
  }
  return next;
}

export function addCollaboratorComment(state: SongLibraryState, input: Omit<SongCollaboratorComment, "id" | "createdAt">): SongLibraryState {
  return { ...state, comments: [{ ...input, id: `comment-${crypto.randomUUID()}`, createdAt: new Date().toISOString() }, ...state.comments].slice(0, 500) };
}

export function sourceFreshnessScore(health?: SongSourceHealth, now = Date.now()): number {
  if (!health) return 0;
  const ageDays = Math.max(0, (now - Date.parse(health.checkedAt)) / 86400000);
  const ageScore = Math.max(0, 40 - Math.round(ageDays * 2));
  const linkScore = health.status === "online" ? 40 : health.status === "unknown" ? 15 : 0;
  return Math.max(0, Math.min(100, linkScore + ageScore + Math.round((health.providerReliability ?? 0.5) * 20)));
}

export type SongAdaptiveRecommendation = {
  tempo: number;
  variationId: string;
  sectionId?: string;
  simplifyMode: boolean;
  reason: string;
};

/** Pure, conservative practice guidance. It only returns an override; source variations stay intact. */
export function recommendAdaptiveDifficulty(song: LibrarySong, variation: SongVariation, progress?: SongPracticeProgress, recordings: SongRecordingMeta[] = []): SongAdaptiveRecommendation {
  const mastery = Object.values(progress?.sectionMastery ?? {});
  const averageMastery = mastery.length ? mastery.reduce((sum, value) => sum + value, 0) / mastery.length : 0;
  const weakest = mastery.length ? Math.min(...mastery) : 0;
  const recentFeedback = recordings.filter((record) => record.songId === song.id).slice(0, 3);
  const timing = recentFeedback.length ? recentFeedback.reduce((sum, record) => sum + (record.timingConsistencyPercent ?? 70), 0) / recentFeedback.length : 70;
  const practiceCount = progress?.practiceCount ?? 0;
  const simplifyMode = averageMastery < 55 || timing < 58 || practiceCount < 2;
  const tempoFactor = simplifyMode ? (timing < 58 ? 0.65 : 0.75) : averageMastery >= 85 && timing >= 78 ? 1 : 0.9;
  const tempo = Math.max(40, Math.min(240, Math.round(variation.bpm * tempoFactor)));
  const sectionId = song.sections.find((section) => (progress?.sectionMastery?.[section.id] ?? 0) === weakest)?.id;
  const reason = sectionId ? `Loop ${song.sections.find((section) => section.id === sectionId)?.title ?? "the weakest section"} at ${tempo} BPM; recent timing is ${Math.round(timing)}%.` : `Start at ${tempo} BPM while your timing stabilizes, then revisit the original ${variation.bpm} BPM variation.`;
  return { tempo, variationId: variation.id, sectionId, simplifyMode, reason };
}

export function applyAdaptiveRecommendation(state: SongLibraryState, songId: string, recommendation: SongAdaptiveRecommendation): SongLibraryState {
  return { ...state, adaptiveOverrides: { ...state.adaptiveOverrides, [songId]: { ...recommendation, updatedAt: new Date().toISOString() } } };
}

export const PRACTICE_PATH_TEMPLATES = [
  { id: "first-gig", name: "First gig", description: "Build a short, reliable set with repeatable transitions." },
  { id: "fingerpicking-foundations", name: "Fingerpicking foundations", description: "Move from steady patterns into clean section changes." },
  { id: "genre-folk", name: "Genre · folk", description: "Explore folk-tagged and traditional songs with a consistent groove." },
] as const;

export function createPracticePath(templateId: string, songs: LibrarySong[]): SongPracticePath {
  const template = PRACTICE_PATH_TEMPLATES.find((item) => item.id === templateId) ?? PRACTICE_PATH_TEMPLATES[0];
  const eligible = songs.filter((song) => templateId === "fingerpicking-foundations" ? song.variations.some((variation) => variation.technique === "fingerpicking") : templateId === "genre-folk" ? song.tags.some((tag) => /folk|traditional/i.test(tag)) : true).slice(0, 24).map((song) => song.id);
  const stages = [0, 1, 2].map((index) => ({ id: `${template.id}-stage-${index + 1}`, title: ["Start steady", "Build confidence", "Ready to share"][index], description: ["Choose two songs and learn the easiest variation.", "Practice the weakest sections and record one pass.", "Complete a short queue without stopping."][index], eligibleSongIds: eligible.slice(index * 8, (index + 1) * 8), completedSongIds: [] }));
  const now = new Date().toISOString();
  return { id: `path-${template.id}`, templateId: template.id, name: template.name, description: template.description, stages, createdAt: now, updatedAt: now };
}

export function startPracticePath(path: SongPracticePath): SongPracticeQueue {
  const stage = path.stages.find((item) => item.completedSongIds.length < item.eligibleSongIds.length) ?? path.stages[0];
  const songIds = stage?.eligibleSongIds.slice(0, 8) ?? [];
  const now = new Date().toISOString();
  return { id: `queue-path-${path.templateId}-${Date.now()}`, name: `${path.name} · ${stage?.title ?? "practice"}`, songIds, createdAt: now, updatedAt: now, targetDurationMinutes: Math.max(10, songIds.length * 8) };
}

export function recordPracticePathProgress(state: SongLibraryState, templateId: string, songIds: string[]): SongLibraryState {
  return { ...state, practicePaths: state.practicePaths.map((path) => { if (path.templateId !== templateId) return path; let advanced = false; const stages = path.stages.map((stage) => { if (advanced || stage.eligibleSongIds.length === 0 || stage.completedSongIds.length >= stage.eligibleSongIds.length) return stage; advanced = true; return { ...stage, completedSongIds: [...new Set([...stage.completedSongIds, ...songIds.filter((songId) => stage.eligibleSongIds.includes(songId))])].slice(0, stage.eligibleSongIds.length) }; }); return { ...path, stages, updatedAt: new Date().toISOString() }; }) };
}

export type SetlistTimelineItem = { songId: string; title: string; startMinute: number; durationMinutes: number; breakAfterSeconds: number; change: boolean };
export function estimateSetlistTimeline(setlist: SongSetlist, songs: LibrarySong[], defaultBreakSeconds = 30): { totalMinutes: number; songMinutes: number; breakMinutes: number; items: SetlistTimelineItem[] } {
  let cursor = 0;
  const items = setlist.entries.slice(0, 100).map((entry, index) => {
    const song = songs.find((item) => item.id === entry.songId);
    const variation = song?.variations.find((item) => item.id === entry.variationId) ?? song?.variations[0];
    const durationMinutes = Math.max(2, Math.min(15, song ? song.sections.length * 1.8 + (variation?.bpm ?? song.bpm) / 120 : 4));
    const previous = setlist.entries[index - 1];
    const change = Boolean(previous && (previous.tuningId !== entry.tuningId || previous.capo !== entry.capo));
    const breakAfterSeconds = index < setlist.entries.length - 1 ? Math.max(0, entry.breakAfterSeconds ?? (change ? setlist.transitionBreakSeconds ?? defaultBreakSeconds : 0)) : 0;
    const item = { songId: entry.songId, title: song?.title ?? "Missing song", startMinute: Math.round(cursor * 10) / 10, durationMinutes: Math.round(durationMinutes * 10) / 10, breakAfterSeconds, change };
    cursor += durationMinutes + breakAfterSeconds / 60;
    return item;
  });
  const songMinutes = items.reduce((sum, item) => sum + item.durationMinutes, 0);
  return { totalMinutes: Math.round(cursor * 10) / 10, songMinutes: Math.round(songMinutes * 10) / 10, breakMinutes: Math.round((cursor - songMinutes) * 10) / 10, items };
}

export type SongProficiencyBadge = { id: string; title: string; description: string; earned: boolean };
export function deriveProficiencyBadges(song: LibrarySong, progress?: SongPracticeProgress, targetTempo?: number): SongProficiencyBadge[] {
  const mastery = Object.values(progress?.sectionMastery ?? {});
  const average = mastery.length ? mastery.reduce((sum, value) => sum + value, 0) / mastery.length : 0;
  const completed = song.sections.length > 0 && song.sections.every((section) => (progress?.sectionMastery?.[section.id] ?? 0) >= 100);
  const tempo = targetTempo ?? song.bpm;
  return [
    { id: "steady-start", title: "Steady start", description: "Practiced this song at least twice.", earned: (progress?.practiceCount ?? 0) >= 2 },
    { id: "section-builder", title: "Section builder", description: "Average section mastery reached 70%.", earned: average >= 70 },
    { id: "tempo-ready", title: "Tempo ready", description: `Mastery is strong at the ${tempo} BPM target.`, earned: average >= 85 && (progress?.practiceCount ?? 0) >= 3 && tempo >= Math.round(song.bpm * 0.8) },
    { id: "rehearsal-ready", title: "Rehearsal ready", description: "Every section is marked complete.", earned: completed },
  ];
}

export type ChordTransitionHeatmapItem = { from: string; to: string; count: number; difficulty: number; label: string };
export function computeChordTransitionHeatmap(song: LibrarySong, progress?: SongPracticeProgress, recordings: SongRecordingMeta[] = []): ChordTransitionHeatmapItem[] {
  const transitions = new Map<string, ChordTransitionHeatmapItem>();
  const feedbackPenalty = recordings.filter((record) => record.songId === song.id).slice(0, 3).reduce((sum, record) => sum + (100 - (record.timingConsistencyPercent ?? 70)) / 3, 0);
  song.sections.forEach((section) => {
    const masteryPenalty = 100 - (progress?.sectionMastery?.[section.id] ?? 0);
    const chords = section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? [] : []);
    for (let index = 0; index < chords.length - 1; index += 1) {
      const from = chords[index]; const to = chords[index + 1]; if (!from || !to || from === to) continue;
      const key = `${from}→${to}`; const previous = transitions.get(key);
      transitions.set(key, { from, to, count: (previous?.count ?? 0) + 1, difficulty: Math.min(100, Math.round((previous?.difficulty ?? 0) + masteryPenalty / 2 + feedbackPenalty)), label: `${from} to ${to}` });
    }
  });
  return [...transitions.values()].sort((a, b) => b.difficulty - a.difficulty).slice(0, 24);
}

export function deriveProficiencyBenchmark(state: SongLibraryState): SongBenchmarkSummary | null {
  if (!state.preferences.benchmarkOptIn) return null;
  const values = state.practiceProgress.flatMap((progress) => Object.values(progress.sectionMastery ?? {}));
  return { sessions: state.practiceSessions.length, songsPracticed: new Set(state.practiceSessions.map((session) => session.songId)).size, averageMastery: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0, practiceMinutes: Math.round(state.practiceSessions.reduce((sum, session) => sum + session.durationMs, 0) / 60000), generatedAt: new Date().toISOString() };
}

export function rolePermissions(role: SongLibraryRole): { canEditSongs: boolean; canComment: boolean; canArrange: boolean; canManageSetlists: boolean; canSchedule: boolean; canManageAssignments: boolean; canCommentAssignments: boolean; canEditAssignmentFeedback: boolean } {
  return { canEditSongs: role === "owner" || role === "editor" || role === "arranger", canComment: role !== "viewer", canArrange: role === "owner" || role === "editor" || role === "arranger", canManageSetlists: role === "owner" || role === "editor" || role === "setlist-manager", canSchedule: role === "owner" || role === "editor" || role === "setlist-manager", canManageAssignments: role === "owner" || role === "editor", canCommentAssignments: role !== "viewer", canEditAssignmentFeedback: role === "owner" || role === "editor" };
}

export function enqueuePendingSync(state: SongLibraryState, description: string, kind: SongPendingSyncOperation["kind"] = "local-change"): SongLibraryState {
  const item = { id: `pending-${crypto.randomUUID()}`, kind, description: description.slice(0, 160), createdAt: new Date().toISOString() };
  return { ...state, pendingSyncOps: [item, ...state.pendingSyncOps].slice(0, STATE_LIMITS.pendingSyncOps) };
}

export function pendingSyncSummary(state: SongLibraryState): string {
  const count = state.pendingSyncOps.length;
  return count === 0 ? "No local changes are waiting for sync." : `${count} local change${count === 1 ? "" : "s"} waiting for review before sync.`;
}

export function clearPendingSyncOperations(state: SongLibraryState): SongLibraryState { return { ...state, pendingSyncOps: [] }; }

export function archiveSong(state: SongLibraryState, songId: string, archived: boolean): SongLibraryState {
  const archivedSongIds = archived ? [...new Set([...state.archivedSongIds, songId])] : state.archivedSongIds.filter((id) => id !== songId);
  return { ...state, archivedSongIds, songs: state.songs.map((song) => song.id === songId ? { ...song, archivedAt: archived ? new Date().toISOString() : undefined } : song), recordings: state.recordings.map((record) => record.songId === songId ? { ...record, archivedAt: archived ? new Date().toISOString() : undefined } : record) };
}

export function archiveSetlist(state: SongLibraryState, setlistId: string, archived: boolean): SongLibraryState { return { ...state, setlists: state.setlists.map((setlist) => setlist.id === setlistId ? { ...setlist, archivedAt: archived ? new Date().toISOString() : undefined } : setlist) }; }

export function addVideoReference(state: SongLibraryState, reference: Omit<SongVideoReference, "id" | "createdAt">): SongLibraryState { return { ...state, videoReferences: [{ ...reference, id: `video-${crypto.randomUUID()}`, createdAt: new Date().toISOString() }, ...state.videoReferences].slice(0, STATE_LIMITS.videoReferences) }; }

export function scheduleLocalItem(state: SongLibraryState, item: Omit<SongScheduledItem, "id" | "createdAt">): SongLibraryState { return { ...state, scheduledItems: [{ ...item, id: `scheduled-${crypto.randomUUID()}`, createdAt: new Date().toISOString() }, ...state.scheduledItems].slice(0, STATE_LIMITS.scheduledItems) }; }

export function dueScheduledItems(state: SongLibraryState, now = Date.now()): SongScheduledItem[] { return state.scheduledItems.filter((item) => Date.parse(item.dueAt) <= now).slice(0, 20); }

export function simplifyVariation(variation: SongVariation): SongVariation {
  return { ...variation, id: `${variation.id}-simplified`, name: `${variation.name} · Simplified`, bpm: Math.max(40, Math.round(variation.bpm * 0.75)), pattern: variation.pattern.replace(/\s+/g, " ").split(" ").filter((step) => step === "D" || step === "U" || step === "-" || step === "d").filter((_, index) => index % 2 === 0).join(" ") || "D - D -", feel: "Reduced BPM and fewer subdivisions for a steadier first pass." };
}

export function simplifyChord(chord: string): string {
  const substitutions: Record<string, string> = { F: "C", "F#": "C", Bb: "F", B: "G", Bm: "G", "B7": "G", E: "Am", "E7": "Am", Dm: "C" };
  return substitutions[chord] ?? chord;
}

export function suggestFamiliarChordAlternatives(song: LibrarySong, familiarChords: string[]): Array<{ original: string; suggestion: string }> {
  const familiar = new Set(familiarChords.map((chord) => chord.trim().toLowerCase()));
  return [...new Set(songChords(song).map((chord) => chord.trim()).filter(Boolean))].flatMap((original) => {
    const suggestion = simplifyChord(original);
    return suggestion !== original && familiar.has(suggestion.toLowerCase()) ? [{ original, suggestion }] : [];
  }).slice(0, 8);
}

export type SongPracticePriority = { songId: string; title: string; score: number; reasons: string[] };
export function explainPracticePriority(progressRecords: SongPracticeProgress[], songs: LibrarySong[], now = Date.now(), limit = 5, focus: SongRecommendationFocus = "balanced", feedback: ReadonlyMap<string, "more" | "too-easy" | "not-relevant"> = new Map()): SongPracticePriority[] {
  const progressBySong = new Map(progressRecords.map((item) => [item.songId, item]));
  return songs.map((song) => {
    const progress = progressBySong.get(song.id);
    const mastery = Object.values(progress?.sectionMastery ?? {});
    const lowest = mastery.length ? Math.min(...mastery) : undefined;
    const overdue = Object.values(progress?.sectionReviews ?? {}).filter((review) => Date.parse(review.dueAt) <= now);
    const daysSince = progress?.lastPracticedAt ? Math.max(0, (now - Date.parse(progress.lastPracticedAt)) / 86400000) : undefined;
    const reasons: string[] = [];
    if (!progress) reasons.push("New to your practice history");
    if (lowest !== undefined && lowest < 80) {
      const sectionId = Object.entries(progress?.sectionMastery ?? {}).find(([, value]) => value === lowest)?.[0];
      const sectionTitle = song.sections.find((section) => section.id === sectionId)?.title ?? sectionId;
      reasons.push(`Weakest tracked section: ${sectionTitle} (${lowest}%)`);
    }
    if (overdue.length) reasons.push(`${overdue.length} section review${overdue.length === 1 ? " is" : "s are"} due`);
    if (progress?.lastOutcome === "needs-work") reasons.push("Your last session marked it as needing work");
    if (daysSince !== undefined && daysSince >= 14) reasons.push(`Not practiced for ${Math.floor(daysSince)} days`);
    if (!reasons.length) reasons.push("Useful review to keep the song fresh");
    const weakness = lowest === undefined ? 65 : 100 - lowest;
    const newSong = progress ? 0 : 35;
    const reviewAge = daysSince === undefined ? 25 : Math.min(30, Math.round(daysSince) * 2);
    const weights = focus === "weak-sections" ? [0.72, 0.10, 0.18] : focus === "new-songs" ? [0.22, 0.60, 0.18] : focus === "review-due" ? [0.25, 0.10, 0.65] : [0.5, 0.3, 0.2];
    const preference = feedback.get(song.id);
    if (preference) reasons.unshift(preference === "more" ? "You requested more of this song (+25)" : preference === "too-easy" ? "You marked this song too easy (−20)" : "You marked this song not relevant (−40)");
    const score = Math.max(0, Math.min(100, Math.round(weakness * weights[0] + newSong * weights[1] + reviewAge * weights[2] + (overdue.length ? focus === "review-due" ? 32 : 15 : 0) + (progress?.lastOutcome === "needs-work" ? 18 : 0) + (preference === "more" ? 25 : preference === "too-easy" ? -20 : preference === "not-relevant" ? -40 : 0))));
    return { songId: song.id, title: song.title, score, reasons };
  }).sort((left, right) => right.score - left.score || left.title.localeCompare(right.title)).slice(0, Math.max(0, Math.min(20, limit)));
}

export function buildSmartPracticePlan(state: SongLibraryState, songs: LibrarySong[], planName = "Smart practice plan", focus: SongRecommendationFocus = state.preferences.recommendationFocus): SongPracticeQueue {
  const now = Date.now();
  const dueSongIds = [...new Set(dueSectionReviews(state, songs, now).map((item) => item.songId))];
  const scored = songs.map((song) => {
    const progress = state.practiceProgress.find((item) => item.songId === song.id);
    const masteryValues = Object.values(progress?.sectionMastery ?? {});
    const weak = masteryValues.length ? 100 - Math.min(...masteryValues) : 65;
    const unpracticed = progress ? 0 : 35;
    const reviewDue = progress?.lastPracticedAt ? Math.min(30, Math.round((now - Date.parse(progress.lastPracticedAt)) / 86400000) * 2) : 25;
    const nextReview = progress?.lastPracticedAt ? Date.parse(progress.lastPracticedAt) + Math.max(1, Math.min(14, (progress.streakDays ?? 1) * 2)) * 86400000 : 0;
    const feedbackBoost = progress?.lastOutcome === "needs-work" ? 18 : 0;
    const weights = focus === "weak-sections" ? [0.72, 0.10, 0.18] : focus === "new-songs" ? [0.22, 0.60, 0.18] : focus === "review-due" ? [0.25, 0.10, 0.65] : [0.5, 0.3, 0.2];
    return { song, score: weak * weights[0] + unpracticed * weights[1] + reviewDue * weights[2] + feedbackBoost + (dueSongIds.includes(song.id) && focus === "review-due" ? 30 : 0), nextReview };
  }).sort((a, b) => b.score - a.score);
  const picked: typeof scored = [];
  const due = scored.filter((item) => dueSongIds.includes(item.song.id));
  const weak = scored.filter((item) => item.score >= 40);
  const fresh = scored.filter((item) => !state.practiceProgress.some((progress) => progress.songId === item.song.id));
  const scheduled = scored.filter((item) => item.nextReview > 0 && item.nextReview <= now);
  const buckets = focus === "new-songs" ? [fresh, weak, due, scheduled] : focus === "review-due" ? [due, scheduled, weak, fresh] : focus === "weak-sections" ? [weak, due, scheduled, fresh] : [due, weak, fresh, scheduled];
  buckets.forEach((bucket) => bucket.slice(0, 3).forEach((item) => { if (!picked.some((candidate) => candidate.song.id === item.song.id)) picked.push(item); }));
  scored.forEach((item) => { if (picked.length < 8 && !picked.some((candidate) => candidate.song.id === item.song.id)) picked.push(item); });
  return { id: `queue-smart-${Date.now()}`, name: planName, songIds: picked.slice(0, 8).map((item) => item.song.id), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), targetDurationMinutes: Math.max(10, Math.min(120, picked.length * 8)) };
}

export function serializeSongPreset(song: LibrarySong, format: "chordpro" | "plain-tab" | "musicxml", licensed = false): string {
  const rights = assessSongContentExport(song);
  if (!rights.allowed) throw new Error(`Content export blocked: ${rights.reason}`);
  if (format === "musicxml") {
    if (!licensed) throw new Error("MusicXML export requires confirmation that the source is licensed.");
    throw new Error("Use the async MusicXML export review so the score writer stays out of the initial Song Library bundle.");
  }
  const blockText = (block: SongBlock) => block.text ?? block.lines?.join("\n") ?? "";
  if (format === "chordpro") return [`{title: ${song.title}}`, `{artist: ${song.artist}}`, ...song.sections.flatMap((section) => ["", `{comment: ${section.title}}`, ...section.blocks.flatMap((block) => block.type === "lyrics" ? [blockText(block)] : block.type === "chords" ? [(block.chords ?? []).map((chord) => `[${chord}]`).join("")] : block.type === "tab" ? [block.lines?.join("\n") ?? block.text ?? ""] : [`# ${blockText(block)}`])])].join("\n");
  return [`Title: ${song.title}`, `Artist: ${song.artist}`, ...song.sections.flatMap((section) => ["", `[${section.title}]`, ...section.blocks.flatMap((block) => block.type === "chords" ? [`Chords: ${(block.chords ?? []).join(" ")}`] : block.type === "tab" ? block.lines ?? block.text?.split(/\r?\n/) ?? [] : block.type === "lyrics" ? [blockText(block)] : [])])].join("\n");
}

export function parseSongPreset(text: string, format: "chordpro" | "plain-tab", source = "Imported preset"): Pick<LibrarySong, "title" | "artist" | "sections" | "source" | "license"> {
  const title = text.match(/^\{title:\s*([^}]+)\}/im)?.[1]?.trim() ?? text.match(/^Title:\s*(.+)$/im)?.[1]?.trim() ?? "Imported preset";
  const artist = text.match(/^\{artist:\s*([^}]+)\}/im)?.[1]?.trim() ?? text.match(/^Artist:\s*(.+)$/im)?.[1]?.trim() ?? "Unknown artist";
  const lines = text.split(/\r?\n/); const sections: SongSection[] = []; let current: SongSection = { id: `section-${crypto.randomUUID()}`, title: "Main section", blocks: [] };
  lines.forEach((line) => { const heading = format === "chordpro" ? line.match(/^\{comment:\s*([^}]+)\}/i)?.[1] : line.match(/^\[([^\]]+)\]$/)?.[1]; if (heading) { if (current.blocks.length) sections.push(current); current = { id: `section-${crypto.randomUUID()}`, title: heading, blocks: [] }; return; } if (format === "chordpro" && /^#\s+/.test(line)) { current.blocks.push({ type: "annotation", text: line.replace(/^#\s+/, "") }); return; } const chords = format === "chordpro" ? [...line.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]) : line.match(/^Chords:\s*(.*)$/i)?.[1]?.split(/\s+/).filter(Boolean); if (chords?.length) { current.blocks.push({ type: "chords", chords }); const lyricText = format === "chordpro" ? line.replace(/\[[^\]]+\]/g, "").trim() : ""; if (lyricText) current.blocks.push({ type: "lyrics", text: lyricText }); } else if (line.trim() && !/^\{(title|artist):/i.test(line) && !/^Artist:|^Title:/i.test(line)) { const isTab = format === "plain-tab" && line.includes("|") || /^\s*[A-Ga-g](?:#|b)?\s*[|:]/.test(line); current.blocks.push({ type: isTab ? "tab" : "lyrics", ...(isTab ? { lines: [line] } : { text: line }) }); } }); if (current.blocks.length || !sections.length) sections.push(current);
  return { title, artist, sections, source, license: "User-imported preset; verify rights before sharing" };
}

export function canonicalizeSourceUrl(url: string): string {
  try { const parsed = new URL(url.trim()); parsed.hash = ""; parsed.search = ""; return `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}`.toLowerCase(); } catch { return url.trim().toLowerCase().replace(/\/$/, ""); }
}

export function hasDuplicateSource(state: SongLibraryState, sourceUrl: string): boolean {
  const canonical = canonicalizeSourceUrl(sourceUrl);
  return state.songs.some((song) => song.sourceUrl && canonicalizeSourceUrl(song.sourceUrl) === canonical);
}

export function hasDuplicateSong(state: SongLibraryState, title: string, artist: string): boolean {
  const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const target = `${normalize(title)}::${normalize(artist)}`;
  return state.songs.some((song) => normalize(song.artist) === normalize(artist)
    && [song.title, ...(state.songAliases?.[song.id] ?? [])].some((candidate) => `${normalize(candidate)}::${normalize(song.artist)}` === target));
}

/** Stores a user-confirmed source metadata snapshot; this intentionally never fetches provider page content. */
export function recordSourceMetadataSnapshot(state: SongLibraryState, url: string, title: string, artist: string, now = new Date().toISOString()): SongLibraryState {
  let sourceURL: string;
  try {
    const parsed = new URL(url);
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.username || parsed.password) return state;
    sourceURL = url.trim().slice(0, 500);
  } catch { return state; }
  const cleanTitle = title.trim().slice(0, 160);
  const cleanArtist = artist.trim().slice(0, 160);
  if (!cleanTitle || !cleanArtist || Number.isNaN(Date.parse(now))) return state;
  const current = state.sourceHealth.find((item) => item.url === sourceURL);
  const history = current?.metadataHistory ?? [];
  const prior = history.at(-1);
  const changedFields: Array<"title" | "artist"> = prior ? [
    ...(prior.title !== cleanTitle ? ["title" as const] : []),
    ...(prior.artist !== cleanArtist ? ["artist" as const] : []),
  ] : [];
  const snapshot: SongSourceMetadataSnapshot = { title: cleanTitle, artist: cleanArtist, recordedAt: now, changedFields };
  const health: SongSourceHealth = { ...(current ?? { url: sourceURL, status: "unknown" as const, checkedAt: now }), metadataHistory: [...history, snapshot].slice(-20) };
  return { ...state, sourceHealth: [...state.sourceHealth.filter((item) => item.url !== sourceURL), health].slice(-STATE_LIMITS.sourceHealth) };
}

export function mergeSourceHealthStatus(previous: SongSourceHealth | undefined, checked: SongSourceHealth): SongSourceHealth {
  return { ...checked, metadataHistory: previous?.metadataHistory };
}

export async function checkSourceHealth(url: string): Promise<SongSourceHealth> {
  const checkedAt = new Date().toISOString();
  const providerReliability = /ultimate-guitar\.com/i.test(url) ? 0.75 : /\.edu|\.gov|imslp|musescore/i.test(url) ? 0.9 : 0.55;
  if (typeof navigator !== "undefined" && !navigator.onLine) return { url, status: "offline", checkedAt, providerReliability, freshnessScore: 0 };
  try { await fetch(url, { method: "HEAD", mode: "no-cors", signal: AbortSignal.timeout(5000) }); return { url, status: "online", checkedAt, providerReliability, freshnessScore: sourceFreshnessScore({ url, status: "online", checkedAt, providerReliability }) }; } catch { return { url, status: "offline", checkedAt, providerReliability, freshnessScore: sourceFreshnessScore({ url, status: "offline", checkedAt, providerReliability }) }; }
}

export function setLibraryPreference(state: SongLibraryState, preference: Partial<SongLibraryState["preferences"]>): SongLibraryState {
  return { ...state, preferences: { ...state.preferences, ...preference } };
}

export function playVariationPreview(variation: Pick<SongVariation, "pattern" | "bpm">, audioContext: AudioContext): void {
  const beatMs = 60000 / variation.bpm;
  const steps = variation.pattern.split(/\s+/).filter(Boolean).slice(0, 16);
  steps.forEach((step, index) => {
    const start = audioContext.currentTime + (index * beatMs) / 1000;
    const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain();
    oscillator.frequency.value = step.toUpperCase().startsWith("D") ? 180 : 420; gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(0.12, start + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.08);
    oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(start); oscillator.stop(start + 0.09);
  });
}

export function toggleFavorite(state: SongLibraryState, songId: string): SongLibraryState {
  const favorites = state.favorites.includes(songId) ? state.favorites.filter((id) => id !== songId) : [...state.favorites, songId];
  return { ...state, favorites };
}

export function createManualSong(input: { title: string; artist: string; key: string; timeSignature: string; bpm: number; chords: string[]; lyrics?: string }): LibrarySong {
  const id = `manual-${crypto.randomUUID()}`;
  return {
    id, title: input.title.trim() || "Untitled song", artist: input.artist.trim() || "My song", source: "Created on this device", license: "User-created", rights: { status: "user-provided", evidence: "Created locally; share only when rights permit." }, difficulty: "custom", bpm: input.bpm, key: input.key, timeSignature: input.timeSignature, tags: ["custom", "manual"], origin: "manual",
    sections: [{ id: `${id}-main`, title: "Main section", blocks: [{ type: "chords", chords: input.chords }, ...(input.lyrics?.trim() ? [{ type: "lyrics" as const, text: input.lyrics.trim() }] : [])] }],
    variations: [{ id: `${id}-variation`, name: "My arrangement", technique: "strumming", key: input.key, timeSignature: input.timeSignature, bpm: input.bpm, tuningId: "standard", capo: 0, pattern: "D - D U - U D U", feel: "Adjust this arrangement to your practice goal." }],
  };
}

export function normalizeImportedSong(input: { title: string; artist: string; sourceUrl: string; notes?: string }): LibrarySong {
  const now = new Date().toISOString();
  const id = `imported-${crypto.randomUUID()}`;
  return {
    id,
    title: input.title.trim() || "Imported song",
    artist: input.artist.trim() || "Unknown artist",
    source: "Ultimate Guitar source link",
    license: "External source; content remains at the original provider",
    rights: { status: "unknown", evidence: "Source metadata only; verify rights at the original provider." },
    difficulty: "custom",
    bpm: 90,
    key: "C",
    timeSignature: "4/4",
    tags: ["imported", "source-link"],
    sections: [{ id: `${id}-notes`, title: "Practice notes", blocks: input.notes?.trim() ? [{ type: "annotation", text: input.notes.trim() }] : [] }],
    variations: [{ id: `${id}-variation`, name: "Source-link practice", technique: "strumming", key: "C", timeSignature: "4/4", bpm: 90, tuningId: "standard", capo: 0, pattern: "Choose a pattern in Song Coach", feel: "Open the original source for the protected tab or lyrics." }],
    origin: "imported",
    sourceUrl: input.sourceUrl.trim(),
    notes: input.notes?.trim(),
    importedAt: now,
  };
}
