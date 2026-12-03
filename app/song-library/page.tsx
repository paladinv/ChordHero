"use client";

import LocalizedCopy from "../../components/LocalizedCopy";
import { useLocale } from "../../lib/localeClient";
import Link from "next/link";
import dynamic from "next/dynamic";
import { applyBulkSongTags, createIntegrityBackup, duplicatePairs, inspectBackup, inspectBackupCompatibility, mergeRestoredLibrary, normalizeLibraryCare, parseSongLibraryTags, previewBulkSongTags, readIntegrityBackup, unresolvedLibraryHealth, updateSongCare } from "../../lib/songLibraryCare";
import type { libraryHealth } from "../../lib/songLibraryHealth";
import type { LibraryCareEvent } from "../../lib/songLibraryCare";
import { matchesQuickSongFilter, type QuickSongFilter } from "../../lib/songLibraryQuickFilter";
const SongLibraryCare = dynamic(() => import("../../components/SongLibraryCare"));
const SongLibraryLearningTools = dynamic(() => import("../../components/SongLibraryLearningTools"));
const SongLibraryInsights = dynamic(() => import("../../components/SongLibraryInsights"));
const SongLibraryVocabulary = dynamic(() => import("../../components/SongLibraryVocabulary"));
const SongLibraryPracticeFocus = dynamic(() => import("../../components/SongLibraryPracticeFocus"), { loading: () => <p className="muted" role="status">Preparing focused practice…</p> });
const SongLibraryTagSuggestions = dynamic(() => import("../../components/SongLibraryTagSuggestions"));
const SongScoreFollower = dynamic(() => import("../../components/SongScoreFollower"), { loading: () => <p className="muted" role="status">Preparing score follower…</p> });
const SongLibraryLyricSheets = dynamic(() => import("../../components/SongLibraryLyricSheets"), { loading: () => <p className="muted" role="status">Preparing lyric editor…</p> });
const SongLibraryChordFollow = dynamic(() => import("../../components/SongLibraryChordFollow"), { ssr: false, loading: () => <p className="muted" role="status">Preparing live chord follow…</p> });
const SongLibraryCalendarTools = dynamic(() => import("../../components/SongLibraryCalendarTools"), { loading: () => <p className="muted" role="status">Preparing calendar tools…</p> });
const SongLibraryPortabilityReview = dynamic(() => import("../../components/SongLibraryPortabilityReview"));
const SongLibraryEarTraining = dynamic(() => import("../../components/SongLibraryEarTraining"), { loading: () => <p className="muted" role="status">Preparing ear training…</p> });
const SongLibraryVoicingPath = dynamic(() => import("../../components/SongLibraryVoicingPath"), { loading: () => <p className="muted" role="status">Planning a low-movement voicing path…</p> });
const SongLibraryShapeComfort = dynamic(() => import("../../components/SongLibraryShapeComfort"), { loading: () => <p className="muted" role="status">Loading your fingering profile…</p> });
const SongLibraryVocalPitchCoach = dynamic(() => import("../../components/SongLibraryVocalPitchCoach"), { ssr: false, loading: () => <p className="muted" role="status">Preparing local vocal pitch coach…</p> });
const SongLibraryScanImport = dynamic(() => import("../../components/SongLibraryScanImport"), { loading: () => <p className="muted" role="status">Preparing local scan review…</p> });
const SongLibraryFullArchive = dynamic(() => import("../../components/SongLibraryFullArchive"), { loading: () => <p className="muted" role="status">Preparing full archive tools…</p> });
const SongLibraryDebrief = dynamic(() => import("../../components/SongLibraryDebrief"), { loading: () => <p className="muted" role="status">Preparing rehearsal debrief…</p> });
const SongLibraryPartLanes = dynamic(() => import("../../components/SongLibraryPartLanes"), { loading: () => <p className="muted" role="status">Preparing part lanes…</p> });
const SongLibraryMediaPackTools = dynamic(() => import("../../components/SongLibraryMediaPackTools"), { loading: () => <p className="muted" role="status">Preparing media pack tools…</p> });
const SongLibraryRehearsalClock = dynamic(() => import("../../components/SongLibraryRehearsalClock"), { loading: () => <p className="muted" role="status">Connecting clock tools…</p> });
const SongLibraryAudioDraft = dynamic(() => import("../../components/SongLibraryAudioDraft"), { ssr: false, loading: () => <p className="muted" role="status">Preparing local audio analysis…</p> });
const SongLibraryVersionLineage = dynamic(() => import("../../components/SongLibraryVersionLineage"));
const SongLibrarySetupProfiles = dynamic(() => import("../../components/SongLibrarySetupProfiles"));
const SongLibraryListeningAssignments = dynamic(() => import("../../components/SongLibraryListeningAssignments"));
const SongLibraryRehearsalOutcome = dynamic(() => import("../../components/SongLibraryRehearsalOutcome"));
const SongLibraryRehearsalHub = dynamic(() => import("../../components/SongLibraryRehearsalHub"), { loading: () => <p className="muted" role="status">Loading rehearsal workshop…</p> });
const SongLibraryEntitySearch = dynamic(() => import("../../components/SongLibraryDiscoveryTools").then((module) => module.SongLibraryEntitySearch), { loading: () => <p className="muted" role="status">Building the local library index…</p> });
const SongLibraryActionInbox = dynamic(() => import("../../components/SongLibraryDiscoveryTools").then((module) => module.SongLibraryActionInbox), { loading: () => <p className="muted" role="status">Gathering actions…</p> });
const SongLibraryRightsReview = dynamic(() => import("../../components/SongLibraryRightsReview"));
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import featureStyles from "./SongLibraryFeatures.module.css";
import ChordDiagram from "../../components/ChordDiagram";
import { CHORD_LOOKUP } from "../../lib/chords";
import sharedSongContent from "../../shared/content/v1/songs.json";
import {
  emptySongLibraryState,
  matchesSongFilters,
  normalizeImportedSong,
  createManualSong,
  recordSongPractice,
  setSectionMastery,
  setLibraryPreference,
  hasDuplicateSource,
  hasDuplicateSong,
  checkSourceHealth,
  setWeeklyGoal,
  saveQueueResumePoint,
  finishQueue,
  recordPracticeSession,
  recordPracticeOutcome,
  explainPracticePriority,
  weeklyPracticeStats,
  weeklyRecap,
  playVariationPreview,
  toggleFavorite,
  addSongAnnotation,
  resolveSongAnnotation,
  createSongPracticePreset,
  setSectionProvenance,
  inspectSongLibraryCleanup,
  applySongLibraryCleanup,
  addCollaboratorComment,
  sourceFreshnessScore,
  simplifyVariation,
  simplifyChord,
  parseSongPreset,
  readSongLibraryState,
  migrateSongLibraryState,
  songChords,
  transposeChord,
  recommendAdaptiveDifficulty,
  applyAdaptiveRecommendation,
  PRACTICE_PATH_TEMPLATES,
  createPracticePath,
  startPracticePath,
  recordPracticePathProgress,
  estimateSetlistTimeline,
  deriveProficiencyBadges,
  computeChordTransitionHeatmap,
  deriveProficiencyBenchmark,
  rolePermissions,
  enqueuePendingSync,
  archiveSong,
  archiveSetlist,
  addVideoReference,
  scheduleLocalItem,
  dueScheduledItems,
  pendingSyncSummary,
  addReadinessCheck,
  scoreSongReadiness,
  deriveSongRelationships,
  buildSongFretboard,
  resolveSetlistSongVersion,
  updateSetlistPerformance,
  deriveTransitionWarmups,
  buildRotationQueue,
  derivePracticeDebt,
  practiceDebtExplanation,
  deriveSongFamilyMatches,
  createSongFamily,
  setSongFamilyMembership,
  deriveSongPerformanceRisk,
  buildPracticeTemplateQueue,
  PRACTICE_TIME_TEMPLATES,
  addSectionBookmark,
  bookmarksForSong,
  getSongVoicingPreference,
  knownSongChordVoicings,
  mergeBundledSongOverrides,
  setSongVoicingPreference,
  setChordShapeComfort,
  upsertSongEquipmentNotes,
  upsertSongRecordingTarget,
  compareSongRecordingToTarget,
  createAuditionPrompt,
  revealAuditionPrompt,
  buildPreShowView,
  createRehearsalRole,
  assignRehearsalRole,
  completeRehearsalAssignment,
  claimRehearsalRole,
  releaseRehearsalRole,
  rehearsalTimeline,
  addRehearsalEvent,
  createArrangementSnapshot,
  compareArrangementSnapshots,
  restoreArrangementSnapshot,
  suggestSetlistReorder,
  suggestSetlistPacing,
  addStageCue,
  stageCuesFor,
  addReferenceLink,
  deriveGigReadinessGate,
  suggestOneMorePass,
  repertoireCalendar,
  simplifyForTonight,
  removeConcertOverride,
  dueSectionReviews,
  recordSectionReview,
  setSongConfidence,
  assessSongContentExport,
  clampSongTempo,
  createTempoRamp,
  recordTempoRampRepetition,
  createRehearsalChecklist,
  toggleChecklistItem,
  createTransitionGoal,
  autoTransitionGoals,
  recordTransitionGoalRepetition,
  buildLocalSharePayload,
  buildLocalShareCode,
  buildLocalShareVisual,
  songMapFor,
  estimateSongLibraryRetention,
  formatSongLibraryBytes,
  recordSourceMetadataSnapshot,
  mergeSourceHealthStatus,
  captureSongDraft,
  archiveDraft,
  addJournalEntry,
  addSongAssignment,
  addAssignmentComment,
  visibleAssignmentComments,
  serializeSetlistExport,
  type SongPerformanceOverride,
  type SongInstrument,
  type SongArrangementPart,
  type LibrarySong,
  type SongLibraryState,
  type SongSavedSearch,
  type SongReviewResult,
  type SongStagePreferences,
  type SongVoicingMode,
  type SongRehearsalRoleKind,
  type SongStageCueKind,
  type SongReferenceLinkKind,
  type SongLibraryCleanupFinding,
  type SongDashboardCard,
  type SongLearningGoal,
  type SongPracticeOutcome,
  type SongRecommendationFocus,
  type SongDisplayPreferences,
  writeSongLibraryState,
} from "../../lib/songLibrary";
import { deleteRecording, inspectLocalMediaAvailability, loadRecording, saveRecording } from "../../lib/songRecording";
import type { OfflineMediaAsset, ParsedFullLibraryArchive } from "../../lib/songLibraryMediaPack";
import { analyzeRecording, trimRecording as trimAudioRecording } from "../../lib/songRecordingAnalysis";
import { analyzeRecordingChordFeedback, reviewRecordingByMeasure } from "../../lib/songLibraryRehearsalTools";
import { recommendQueue, setLibraryPermission, setResourcePermission } from "../../lib/songSync";
import { retrySourceHealth } from "../../lib/songSourceDiagnostics";
import { decryptLibraryBackup, encryptLibraryBackup } from "../../lib/songCloudBackup";
import { ultimateGuitarSource } from "../../lib/songSource";
import { assessSongVoicingCompatibility, auditSongArrangement, spellChordName } from "../../lib/songLibraryLearning";
import { findCanonicalTitleMatch } from "../../lib/songLibraryIdentity";
import { reviewSongPresetRoundTrip, type SongPresetRoundTripReview } from "../../lib/songLibraryExportReview";
import { normalizeSongArrangementTemplateStore, removeSongArrangementTemplate, saveSongArrangementTemplate, SONG_ARRANGEMENT_TEMPLATE_STORAGE_KEY, type SongArrangementTemplate } from "../../lib/songArrangementTemplates";
import { createOfflineLibraryPack, createOfflineRehearsalPack, parseOfflineRehearsalPack } from "../../lib/songLibraryOffline";
import { differingOfflineImportFields, mergeOfflineImportFields, type OfflineImportFieldChoice } from "../../lib/songLibraryImportReview";
import type { SongLibraryInboxAction, SongLibrarySearchResult } from "../../lib/songLibraryDiscovery";

const BUNDLED_SONGS = sharedSongContent.songs as unknown as LibrarySong[];
const techniqueLabels: Record<string, string> = { All: "All techniques", strumming: "Strumming", fingerpicking: "Fingerpicking", plectrum: "Plectrum" };
type SongLibraryView = "browse" | "practice" | "setlists" | "manage";
type BackupRestorePreview = { imported: SongLibraryState; integrity: "verified" | "legacy"; sourceVersion?: number; unsupportedFields: string[]; audioMetadataCount: number; localVideoReferenceCount: number; newSongs: number; exactSongMatches: number; conflictingIds: string[]; titleArtistMatches: string[]; mediaAssets?: OfflineMediaAsset[] };
type OfflinePackConflictChoice = { action: "keep-existing" | "merge-fields" | "import-separately"; fields: OfflineImportFieldChoice };
type SetlistExportReview = { setlistId: string; items: Array<{ songId: string; title: string; artist: string; allowed: boolean; reason: string; sourceUrl?: string }> };

export default function SongLibraryPage() {
  const { formatDate } = useLocale();
  const [state, setState] = useState<SongLibraryState>(() => emptySongLibraryState());
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [activeView, setActiveView] = useState<SongLibraryView>("browse");
  const [entitySearchOpen, setEntitySearchOpen] = useState(false);
  const [actionInboxOpen, setActionInboxOpen] = useState(false);
  const [practiceFocusMode, setPracticeFocusMode] = useState(false);
  const [searchTools, setSearchTools] = useState<Pick<typeof import("../../lib/songLibrarySearch"), "buildSongSearchIndex" | "rankSongSearch"> | null>(null);
  const [searchLoadFailed, setSearchLoadFailed] = useState(false);
  const [arrangementTemplates, setArrangementTemplates] = useState<SongArrangementTemplate[]>([]);
  const [arrangementTemplatesLoaded, setArrangementTemplatesLoaded] = useState(false);
  const [arrangementTemplateName, setArrangementTemplateName] = useState("");
  const [selectedArrangementTemplateId, setSelectedArrangementTemplateId] = useState("");
  useEffect(() => {
    setState(readSongLibraryState());
    setLibraryLoaded(true);
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get("view");
    if (requestedView && ["browse", "practice", "setlists", "manage"].includes(requestedView)) {
      setActiveView(requestedView as SongLibraryView);
      if (window.location.hash) requestAnimationFrame(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" }));
    }
    const songId = params.get("songId");
    if (songId) setSelectedId(songId);
    const variationId = params.get("variationId");
    if (variationId) setSelectedVariationId(variationId);
    const sectionId = params.get("sectionId");
    if (sectionId) { setPracticeSectionId(sectionId); if (songId) setReturnSectionTarget({ songId, sectionId }); }
  }, []);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SONG_ARRANGEMENT_TEMPLATE_STORAGE_KEY);
      if (stored) setArrangementTemplates(normalizeSongArrangementTemplateStore(JSON.parse(stored)));
    } catch {
      setStatus("Saved arrangement templates could not be read; the stored data was left untouched.");
    } finally {
      setArrangementTemplatesLoaded(true);
    }
  }, []);
  useEffect(() => {
    if (!arrangementTemplatesLoaded) return;
    try {
      localStorage.setItem(SONG_ARRANGEMENT_TEMPLATE_STORAGE_KEY, JSON.stringify({ version: 1, templates: arrangementTemplates }));
    } catch {
      setStatus("Could not save arrangement templates in this browser. Your song library is unchanged.");
    }
  }, [arrangementTemplates, arrangementTemplatesLoaded]);
  const latestState = useRef(state);
  const libraryRevision = useRef(0);
  const notifiedScheduleIds = useRef<Set<string>>(new Set());
  latestState.current = state;
  const [query, setQuery] = useState("");
  const loadSongSearch = useCallback(async () => {
    if (searchTools) return;
    setSearchLoadFailed(false);
    try {
      const { buildSongSearchIndex, rankSongSearch } = await import("../../lib/songLibrarySearch");
      setSearchTools({ buildSongSearchIndex, rankSongSearch });
    } catch {
      setSearchLoadFailed(true);
    }
  }, [searchTools]);
  useEffect(() => { if (query.trim()) void loadSongSearch(); }, [loadSongSearch, query]);
  const [builderFirstTerm, setBuilderFirstTerm] = useState("");
  const [builderSecondTerm, setBuilderSecondTerm] = useState("");
  const [builderOperator, setBuilderOperator] = useState<"AND" | "OR">("AND");
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);
  const [bulkTagText, setBulkTagText] = useState("");
  const [bulkTagMode, setBulkTagMode] = useState<"add" | "remove">("add");
  const [bulkTagEditorOpen, setBulkTagEditorOpen] = useState(false);
  const [bulkUndo, setBulkUndo] = useState<{ before: SongLibraryState; label: string; at: number } | null>(null);
  const [healthFocusId, setHealthFocusId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState("All");
  const [key, setKey] = useState("All");
  const [meter, setMeter] = useState("All");
  const [technique, setTechnique] = useState("All");
  const [instrument, setInstrument] = useState("All");
  const [tagGroup, setTagGroup] = useState<"gig" | "genre" | "mood" | "season" | "audience">("genre");
  const [tagValue, setTagValue] = useState("All");
  const [libraryTagFilter, setLibraryTagFilter] = useState("All");
  const [libraryId, setLibraryId] = useState("All");
  const [sortBy, setSortBy] = useState("title");
  const [originFilter, setOriginFilter] = useState("All");
  const [customFieldFilter, setCustomFieldFilter] = useState("");
  const [customFieldValue, setCustomFieldValue] = useState("");
  const [lockedFilter, setLockedFilter] = useState("All");
  const [changedFilter, setChangedFilter] = useState(false);
  const [vocalLowFilter, setVocalLowFilter] = useState("");
  const [vocalHighFilter, setVocalHighFilter] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [quickFilter, setQuickFilter] = useState<QuickSongFilter>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [queueId, setQueueId] = useState("All");
  const [manualSections, setManualSections] = useState([{ title: "Verse", chords: "", lyrics: "", tab: "" }]);
  const [isOnline, setIsOnline] = useState(true);
  const [onboardingInstrument, setOnboardingInstrument] = useState<SongInstrument>("guitar");
  const [onboardingGoal, setOnboardingGoal] = useState<SongLearningGoal>("learn-songs");
  const [offlineAudit, setOfflineAudit] = useState<Awaited<ReturnType<typeof inspectLocalMediaAvailability>> | null>(null);
  const [offlineAuditStatus, setOfflineAuditStatus] = useState("");
  const [checkingOffline, setCheckingOffline] = useState(false);
  const [healthFindings, setHealthFindings] = useState<ReturnType<typeof libraryHealth>>([]);
  const [healthCheckedAt, setHealthCheckedAt] = useState<string | null>(null);
  const [healthPreview, setHealthPreview] = useState<{ songId: string; title: string; issue: string } | null>(null);
  const [goalInput, setGoalInput] = useState("3");
  const [recording, setRecording] = useState<MediaRecorder | null>(null);
  const [scoreChordReview, setScoreChordReview] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState("");
  const [playingRecording, setPlayingRecording] = useState<string | null>(null);
  const [waveformZoom, setWaveformZoom] = useState(1);
  const [comparisonRecordingId, setComparisonRecordingId] = useState<string | null>(null);
  const recordingAudio = useRef<HTMLAudioElement | null>(null);
  const [trimDraft, setTrimDraft] = useState<Record<string, { start: number; end: number }>>({});
  const [selectedId, setSelectedId] = useState(BUNDLED_SONGS[0]?.id ?? "");
  const [selectedVariationId, setSelectedVariationId] = useState(BUNDLED_SONGS[0]?.variations[0]?.id ?? "");
  const [practiceSectionId, setPracticeSectionId] = useState("");
  const [returnSectionTarget, setReturnSectionTarget] = useState<{ songId: string; sectionId: string } | null>(null);
  const [selectedLyricSheetId, setSelectedLyricSheetId] = useState("");
  const [lyricEditorOpen, setLyricEditorOpen] = useState(false);
  const [lyricEditorNew, setLyricEditorNew] = useState(false);
  const [liveChordFollowOpen, setLiveChordFollowOpen] = useState(false);
  const [calendarToolsOpen, setCalendarToolsOpen] = useState(false);
  const [earTrainingOpen, setEarTrainingOpen] = useState(false);
  const [audioDraftOpen, setAudioDraftOpen] = useState(false);
  const [versionLineageOpen, setVersionLineageOpen] = useState(false);
  const [listeningAssignmentOpen, setListeningAssignmentOpen] = useState(false);
  const [setupProfilesOpen, setSetupProfilesOpen] = useState(false);
  const [rehearsalOutcomeOpen, setRehearsalOutcomeOpen] = useState(false);
  const [rehearsalHubOpen, setRehearsalHubOpen] = useState(false);
  const [rightsReviewOpen, setRightsReviewOpen] = useState(false);
  const [songScanOpen, setSongScanOpen] = useState(false);
  const [voicingPathOpen, setVoicingPathOpen] = useState(false);
  const [partLanesOpen, setPartLanesOpen] = useState(false);
  const [rehearsalClockOpen, setRehearsalClockOpen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceArtist, setSourceArtist] = useState("");
  const [sourceNotes, setSourceNotes] = useState("");
  const [status, setStatus] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualArtist, setManualArtist] = useState("");
  const [manualKey, setManualKey] = useState("C");
  const [manualMeter, setManualMeter] = useState("4/4");
  const [manualBpm, setManualBpm] = useState("90");
  const [manualChords, setManualChords] = useState("");
  const [manualLyrics, setManualLyrics] = useState("");
  const [annotationDraft, setAnnotationDraft] = useState({ sectionId: "", body: "", chord: "", measure: "" });
  const [uncertaintyDraft, setUncertaintyDraft] = useState({ body: "", kind: "uncertain-chord" as "uncertain-chord" | "uncertain-lyric" | "uncertain-tab", sectionId: "", measure: "", beat: "", chord: "" });
  const [practicePresetName, setPracticePresetName] = useState("");
  const [presetMetronome, setPresetMetronome] = useState(true);
  const [aliasDraft, setAliasDraft] = useState("");
  const [sectionProvenanceDrafts, setSectionProvenanceDrafts] = useState<Record<string, { status: "source" | "user-edited" | "verified"; sourceLabel: string }>>({});
  const [cleanupFindings, setCleanupFindings] = useState<SongLibraryCleanupFinding[]>([]);
  const [cleanupSelection, setCleanupSelection] = useState<string[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentEventId, setCommentEventId] = useState("");
  const [viewerMode, setViewerMode] = useState(false);
  const [transposePreview, setTransposePreview] = useState(0);
  const [setlistName, setSetlistName] = useState("Live set");
  const [setlistDuration, setSetlistDuration] = useState("45");
  const [setlistChangeNotes, setSetlistChangeNotes] = useState("");
  const [presetFormat, setPresetFormat] = useState<"chordpro" | "plain-tab" | "musicxml">("chordpro");
  const [licensedMusicXml, setLicensedMusicXml] = useState(false);
  const [presetRoundTrip, setPresetRoundTrip] = useState<{ songId: string; format: "chordpro" | "plain-tab" | "musicxml"; licensed: boolean; report: SongPresetRoundTripReview } | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoSectionId, setVideoSectionId] = useState("");
  const [scheduleAt, setScheduleAt] = useState("");
  const [scheduleNote, setScheduleNote] = useState("");
  const [scheduleKind, setScheduleKind] = useState<"song" | "queue">("song");
  const [setlistBreakSeconds, setSetlistBreakSeconds] = useState("30");
  const [readinessSleep, setReadinessSleep] = useState<"rested" | "okay" | "tired">("okay");
  const [readinessWorkload, setReadinessWorkload] = useState<"light" | "typical" | "heavy">("typical");
  const [readinessFatigue, setReadinessFatigue] = useState<"none" | "some" | "high">("none");
  const [readinessNote, setReadinessNote] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftArtist, setDraftArtist] = useState("");
  const [draftIdea, setDraftIdea] = useState("");
  const [draftChords, setDraftChords] = useState("");
  const [journalImprovement, setJournalImprovement] = useState("");
  const [journalBreakdown, setJournalBreakdown] = useState("");
  const [journalNextStep, setJournalNextStep] = useState("");
  const [journalSectionId, setJournalSectionId] = useState("");
  const [sessionMinutes, setSessionMinutes] = useState("15");
  const [sessionOutcome, setSessionOutcome] = useState<SongPracticeOutcome>("steady");
  const [sessionImprovement, setSessionImprovement] = useState("");
  const [sessionBreakdown, setSessionBreakdown] = useState("");
  const [sessionNextStep, setSessionNextStep] = useState("");
  const [sessionSectionId, setSessionSectionId] = useState("");
  const [manualAuditIssues, setManualAuditIssues] = useState<string[] | null>(null);
  const [assignmentStudent, setAssignmentStudent] = useState("student-local");
  const [assignmentDueAt, setAssignmentDueAt] = useState("");
  const [assignmentFeedback, setAssignmentFeedback] = useState("");
  const [assignmentVisibility, setAssignmentVisibility] = useState<"shared" | "teacher-only">("shared");
  const [assignmentComment, setAssignmentComment] = useState("");
  const [concertSetlistId, setConcertSetlistId] = useState("");
  const [concertTempo, setConcertTempo] = useState("");
  const [concertCapo, setConcertCapo] = useState("");
  const [concertTuning, setConcertTuning] = useState("");
  const [concertNotes, setConcertNotes] = useState("");
  const [concertSimplified, setConcertSimplified] = useState(false);
  const [warmupRepetitions, setWarmupRepetitions] = useState<Record<string, number>>({});
  const [exportFormat, setExportFormat] = useState<"setlist" | "lyrics" | "changeover">("setlist");
  const [setlistExportReview, setSetlistExportReview] = useState<SetlistExportReview | null>(null);
  const [importFormat, setImportFormat] = useState<"chordpro" | "plain-tab">("chordpro");
  const [importText, setImportText] = useState("");
  const [importReview, setImportReview] = useState<LibrarySong | null>(null);
  const [restorePreview, setRestorePreview] = useState<BackupRestorePreview | null>(null);
  const [fullArchiveOpen, setFullArchiveOpen] = useState(false);
  const [offlinePackReview, setOfflinePackReview] = useState<ReturnType<typeof parseOfflineRehearsalPack> | null>(null);
  const [offlinePackMedia, setOfflinePackMedia] = useState<OfflineMediaAsset[]>([]);
  const [offlineMediaPack, setOfflineMediaPack] = useState<ReturnType<typeof createOfflineRehearsalPack> | null>(null);
  const [mediaPackSaving, setMediaPackSaving] = useState(false);
  const [offlinePackChoices, setOfflinePackChoices] = useState<Record<string, OfflinePackConflictChoice>>({});
  const [shareKind, setShareKind] = useState<"lead-sheet" | "setlist">("lead-sheet");
  const [shareCode, setShareCode] = useState("");
  const [shareVisual, setShareVisual] = useState<boolean[][]>([]);
  const [rampStart, setRampStart] = useState("60");
  const [rampEnd, setRampEnd] = useState("90");
  const [rampStep, setRampStep] = useState("5");
  const [rampRepetitions, setRampRepetitions] = useState("3");
  const [manualGoalFrom, setManualGoalFrom] = useState("");
  const [manualGoalTo, setManualGoalTo] = useState("");
  const [manualGoalTarget, setManualGoalTarget] = useState("10");
  const [timerSetlistId, setTimerSetlistId] = useState("");
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerElapsedSeconds, setTimerElapsedSeconds] = useState(0);
  const [familyFilter, setFamilyFilter] = useState("All");
  const [bookmarkLabel, setBookmarkLabel] = useState("");
  const [bookmarkNote, setBookmarkNote] = useState("");
  const [bookmarkMeasure, setBookmarkMeasure] = useState("");
  const [bookmarkBeat, setBookmarkBeat] = useState("");
  const [bookmarkSectionId, setBookmarkSectionId] = useState(BUNDLED_SONGS[0]?.sections[0]?.id ?? "");
  const [bookmarkChord, setBookmarkChord] = useState("");
  const [bookmarkLyric, setBookmarkLyric] = useState("");
  const [voicingMode, setVoicingMode] = useState<SongVoicingMode>("simplified");
  const [equipmentDraft, setEquipmentDraft] = useState({ instrument: "", pickup: "", effects: "", microphone: "", backingTrackMix: "" });
  const [targetBpm, setTargetBpm] = useState("");
  const [referenceLabel, setReferenceLabel] = useState("");
  const [auditionPrompt, setAuditionPrompt] = useState<ReturnType<typeof createAuditionPrompt>>();
  const [roleName, setRoleName] = useState("");
  const [roleKind, setRoleKind] = useState<SongRehearsalRoleKind>("guitar");
  const [roleClaimAccount, setRoleClaimAccount] = useState("local-player");
  const [roleAssignmentDueAt, setRoleAssignmentDueAt] = useState("");
  const [timelineNote, setTimelineNote] = useState("");
  const [debriefOpen, setDebriefOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [snapshotNotes, setSnapshotNotes] = useState("");
  const [compareSnapshotId, setCompareSnapshotId] = useState("");
  const [cueKind, setCueKind] = useState<SongStageCueKind>("count-in");
  const [cueText, setCueText] = useState("");
  const [cueSectionId, setCueSectionId] = useState("");
  const [cueSeconds, setCueSeconds] = useState("");
  const [referenceKind, setReferenceKind] = useState<SongReferenceLinkKind>("tutorial");
  const [referenceTitle, setReferenceTitle] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [referenceSource, setReferenceSource] = useState("");
  const [referenceLicense, setReferenceLicense] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsOnline(window.navigator.onLine);
      const online = () => setIsOnline(true); const offline = () => setIsOnline(false);
      window.addEventListener("online", online); window.addEventListener("offline", offline);
      return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
    }
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    const currentState = latestState.current;
    const links = currentState.songs.filter((song) => song.sourceUrl).map((song) => song.sourceUrl as string).filter((url, index, urls) => urls.indexOf(url) === index);
    if (!links.length) return;
    let cancelled = false;
    void Promise.all(links.map((url) => checkSourceHealth(url))).then((health) => { if (!cancelled) { const prior = latestState.current.sourceHealth; const merged = health.map((item) => mergeSourceHealthStatus(prior.find((old) => old.url === item.url), item)); const next = { ...latestState.current, sourceHealth: [...prior.filter((item) => !merged.some((entry) => entry.url === item.url)), ...merged] }; libraryRevision.current++; setBulkUndo(null); setState(next); writeSongLibraryState(next); } });
    return () => { cancelled = true; };
  }, [isOnline]);

  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    dueScheduledItems(state).forEach((item) => {
      if (!item.notificationOptIn || notifiedScheduleIds.current.has(item.id)) return;
      notifiedScheduleIds.current.add(item.id);
      new Notification("Chord Hero practice reminder", { body: item.note || `Your ${item.kind} practice item is due.` });
    });
  }, [state]);

  useEffect(() => {
    if (!timerRunning) return;
    const intervalId = window.setInterval(() => setTimerElapsedSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning]);

  useEffect(() => {
    if (!bulkUndo) return;
    const expiresAt = bulkUndo.at + 10 * 60 * 1000;
    const timeout = window.setTimeout(() => setBulkUndo((current) => current?.at === bulkUndo.at ? null : current), Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [bulkUndo]);
  useEffect(() => { setManualAuditIssues(null); }, [manualTitle, manualArtist, manualKey, manualMeter, manualBpm, manualChords, manualLyrics, manualSections]);
  useEffect(() => { setSessionSectionId(""); }, [selectedId]);

  const careForFilters = useMemo(() => normalizeLibraryCare(state.libraryCare), [state.libraryCare]);
  const careBySongId = useMemo(() => new Map(careForFilters.songs.map((item) => [item.songId, item])), [careForFilters]);
  const allSongs = useMemo(() => mergeBundledSongOverrides(BUNDLED_SONGS, state.songs).map((song) => {
    const personalTags = careBySongId.get(song.id)?.tags ?? [];
    return personalTags.length ? { ...song, tags: [...new Set([...song.tags, ...personalTags])] } : song;
  }), [careBySongId, state.songs]);
  const offlineMediaCandidates = useMemo(() => {
    if (!offlineMediaPack) return [];
    const eligibleSongIds = new Set(offlineMediaPack.songs.map((song) => song.id));
    const recordings = state.recordings.filter((item) => eligibleSongIds.has(item.songId)).map((item) => ({
      record: { id: item.id, songId: item.songId, name: `Practice recording · ${new Date(item.createdAt).toLocaleDateString()}`, mimeType: item.mimeType, sizeBytes: 0, storageKey: item.id, sectionId: item.sectionId, kind: "recording" as const, recording: item },
      label: `Recording · ${Math.round(item.durationMs / 1000)} sec`,
    }));
    const backingTracks = state.backingTracks.filter((item) => eligibleSongIds.has(item.songId)).map((item) => ({
      record: { id: item.id, songId: item.songId, name: item.name, mimeType: item.mimeType, sizeBytes: item.sizeBytes, storageKey: `backing-track:${item.id}`, sectionId: item.sectionId, kind: "backing-track" as const, backingTrack: item },
      label: `Backing track · ${item.instrument}`,
    }));
    const videos = state.videoReferences.filter((item) => item.source === "local-reference" && item.localMimeType && eligibleSongIds.has(item.songId)).map((item) => ({
      record: { id: item.id, songId: item.songId, name: item.title, mimeType: item.localMimeType!, sizeBytes: item.localSizeBytes ?? 0, storageKey: `video-reference:${item.id}`, sectionId: item.sectionId, kind: "video-reference" as const, videoReference: item },
      label: `Local technique video · ${item.localFileName ?? "video"}`,
    }));
    return [...recordings, ...backingTracks, ...videos].slice(0, 100);
  }, [offlineMediaPack, state.backingTracks, state.recordings, state.videoReferences]);
  const fullArchiveCandidates = useMemo(() => {
    const recordings = state.recordings.map((item) => ({ record: { id: item.id, songId: item.songId, name: `Practice recording · ${new Date(item.createdAt).toLocaleDateString()}`, mimeType: item.mimeType, sizeBytes: 0, storageKey: item.id, sectionId: item.sectionId, kind: "recording" as const, recording: item }, label: `Recording · ${Math.round(item.durationMs / 1000)} sec` }));
    const backingTracks = state.backingTracks.map((item) => ({ record: { id: item.id, songId: item.songId, name: item.name, mimeType: item.mimeType, sizeBytes: item.sizeBytes, storageKey: `backing-track:${item.id}`, sectionId: item.sectionId, kind: "backing-track" as const, backingTrack: item }, label: `Backing track · ${item.instrument}` }));
    const videos = state.videoReferences.filter((item) => item.source === "local-reference" && item.localMimeType).map((item) => ({ record: { id: item.id, songId: item.songId, name: item.title, mimeType: item.localMimeType!, sizeBytes: item.localSizeBytes ?? 0, storageKey: `video-reference:${item.id}`, sectionId: item.sectionId, kind: "video-reference" as const, videoReference: item }, label: `Technique video · ${item.localFileName ?? "local video"}` }));
    return [...recordings, ...backingTracks, ...videos].slice(0, 100);
  }, [state.backingTracks, state.recordings, state.videoReferences]);
  const searchIndex = useMemo(() => searchTools?.buildSongSearchIndex(allSongs, state.songAliases), [allSongs, searchTools, state.songAliases]);
  const offlinePackConflicts = useMemo(() => offlinePackReview?.songs.flatMap((incoming) => {
    const existing = allSongs.find((song) => song.id === incoming.id)
      ?? allSongs.find((song) => song.title.trim().toLocaleLowerCase() === incoming.title.trim().toLocaleLowerCase() && song.artist.trim().toLocaleLowerCase() === incoming.artist.trim().toLocaleLowerCase())
      ?? findCanonicalTitleMatch(allSongs, incoming.title, incoming.artist, state.songAliases)
      ?? (incoming.sourceUrl ? allSongs.find((song) => song.sourceUrl === incoming.sourceUrl) : undefined);
    return existing ? [{ incoming, existing, fields: differingOfflineImportFields(existing, incoming) }] : [];
  }) ?? [], [allSongs, offlinePackReview, state.songAliases]);
  const runLibraryHealthCheck = async () => {
    let libraryHealth: typeof import("../../lib/songLibraryHealth").libraryHealth;
    try { ({ libraryHealth } = await import("../../lib/songLibraryHealth")); } catch { setStatus("Library health check could not be loaded. Please try again."); return; }
    const knownChords = new Set(CHORD_LOOKUP.keys());
    const findings = libraryHealth(allSongs, knownChords);
    const addIssue = (songId: string, title: string, issue: string) => {
      const finding = findings.find((item) => item.songId === songId);
      if (finding) { if (!finding.issues.includes(issue)) finding.issues.push(issue); }
      else findings.push({ songId, title, issues: [issue] });
    };
    for (const pair of duplicatePairs(allSongs)) {
      addIssue(pair[0].id, pair[0].title, `Possible duplicate of ${pair[1].title} · ${pair[1].artist}.`);
      addIssue(pair[1].id, pair[1].title, `Possible duplicate of ${pair[0].title} · ${pair[0].artist}.`);
    }
    for (const song of allSongs) if (song.sourceUrl) {
      const source = state.sourceHealth.find((item) => item.url === song.sourceUrl);
      if (!source) addIssue(song.id, song.title, "Source link has not been checked yet.");
      else if (source.status === "offline") addIssue(song.id, song.title, "Source link was unavailable at the last check.");
      else if (Date.now() - Date.parse(source.checkedAt) > 30 * 86400000) addIssue(song.id, song.title, "Source link check is older than 30 days.");
    }
    for (const song of allSongs) {
      const structuralIssues = auditSongArrangement(song);
      if (!structuralIssues.length) continue;
      const existing = findings.find((finding) => finding.songId === song.id);
      if (existing) existing.issues.push(...structuralIssues.map((issue) => `Content check: ${issue}`));
      else findings.push({ songId: song.id, title: song.title, issues: structuralIssues.map((issue) => `Content check: ${issue}`) });
    }
    const unresolved = unresolvedLibraryHealth(findings, careForFilters.healthAcknowledgements);
    setHealthFindings(unresolved.slice(0, 100));
    setHealthCheckedAt(new Date().toISOString());
    setStatus(`Library health check complete: ${unresolved.length} song${unresolved.length === 1 ? "" : "s"} to review. Intentional issues you acknowledged are hidden from unresolved findings.`);
  };
  const reviewCleanupCandidates = () => {
    const findings = inspectSongLibraryCleanup(state, allSongs);
    setCleanupFindings(findings);
    setCleanupSelection([]);
    setStatus(findings.length ? `${findings.length} conservative cleanup candidate${findings.length === 1 ? "" : "s"} found. Review and select before applying.` : "No cleanup candidates found.");
  };
  const applySelectedCleanup = () => {
    const selectedFindings = cleanupFindings.filter((finding) => cleanupSelection.includes(finding.id));
    if (!selectedFindings.length || !permissions.canEditSongs) return;
    const label = `Cleaned ${selectedFindings.length} selected library item${selectedFindings.length === 1 ? "" : "s"}`;
    if (!window.confirm(`Apply ${selectedFindings.length} selected cleanup action(s)? This only changes metadata; audio and video files are not deleted. You can undo for 10 minutes.`)) return;
    const before = state;
    const next = applySongLibraryCleanup(state, selectedFindings.map((finding) => finding.id), allSongs);
    if (updateState(next, label)) {
      setBulkUndo({ before, label, at: Date.now() });
      setCleanupSelection([]);
      setCleanupFindings(inspectSongLibraryCleanup(next, [...BUNDLED_SONGS, ...next.songs]));
      setStatus(`${label}. No media files were deleted; undo is available for 10 minutes.`);
    }
  };
  const practicePriorities = useMemo(() => explainPracticePriority(state.practiceProgress, allSongs, Date.now(), 3, state.preferences.recommendationFocus, new Map(careForFilters.songs.flatMap(item => item.recommendationFeedback ? [[item.songId, item.recommendationFeedback] as const] : []))), [allSongs, careForFilters.songs, state.practiceProgress, state.preferences.recommendationFocus]);
  const isArchivedSong = (song: LibrarySong) => Boolean(song.archivedAt || state.archivedSongIds.includes(song.id));
  const visibleSongs = useMemo(() => allSongs.filter((song) => showArchived || !(song.archivedAt || state.archivedSongIds.includes(song.id))), [allSongs, showArchived, state.archivedSongIds]);
  const selectedSong = visibleSongs.find((song) => song.id === selectedId) ?? visibleSongs[0];
  const selectedSongId = selectedSong?.id;
  const selectedSongSections = selectedSong?.sections;
  useEffect(() => { setAliasDraft((state.songAliases[selectedSongId ?? ""] ?? []).join(", ")); }, [selectedSongId, state.songAliases]);
  const selectedDisplay = selectedSong ? state.preferences.songDisplays[selectedSong.id] ?? { chords: true, lyrics: true, tab: true, orientation: "right" as const } : { chords: true, lyrics: true, tab: true, orientation: "right" as const };
  const practiceSection = selectedSong?.sections.find((section) => section.id === practiceSectionId) ?? selectedSong?.sections[0];
  useEffect(() => {
    if (!returnSectionTarget || selectedSongId !== returnSectionTarget.songId || !selectedSongSections?.some((section) => section.id === returnSectionTarget.sectionId)) return;
    const target = returnSectionTarget;
    const timeout = window.setTimeout(() => {
      document.getElementById(`library-section-${target.sectionId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      setReturnSectionTarget(null);
    }, 100);
    return () => window.clearTimeout(timeout);
  }, [returnSectionTarget, selectedSongId, selectedSongSections]);
  const selectedQueue = state.practiceQueues.find((queue) => queue.id === queueId);
  const selectedVariation = selectedSong?.variations.find((variation) => variation.id === selectedVariationId) ?? selectedSong?.variations[0];
  const adaptiveOverride = selectedSong ? state.adaptiveOverrides[selectedSong.id] : undefined;
  const practiceVariation = selectedVariation ? { ...(state.preferences.simplifyMode ? simplifyVariation(selectedVariation) : selectedVariation), ...(adaptiveOverride ? { bpm: adaptiveOverride.tempo } : {}) } : selectedVariation;
  const customFieldNames = useMemo(() => Array.from(new Set(careForFilters.songs.flatMap(item => Object.keys(item.fields)))).sort(), [careForFilters]);
  const tagValues = useMemo(() => Array.from(new Set(allSongs.flatMap((song) => song.tagGroups?.[tagGroup] ?? []))).sort(), [allSongs, tagGroup]);
  const libraryTagValues = useMemo(() => [...new Set(careForFilters.songs.flatMap((item) => item.tags))].sort((left, right) => left.localeCompare(right)), [careForFilters]);
  const bulkTagToken = bulkTagText.split(/[,;\n]/).at(-1) ?? "";
  const filteredSongs = useMemo(() => {
    const searchScores = searchTools && searchIndex ? searchTools.rankSongSearch(searchIndex, query) : new Map<string, number>();
    const now=Date.now(); const requestedLow=vocalLowFilter?Number(vocalLowFilter):undefined; const requestedHigh=vocalHighFilter?Number(vocalHighFilter):undefined;
    const progressById = new Map(state.practiceProgress.map(item => [item.songId, item]));
    const recentIds = new Set(state.recentSongIds);
    const songs = visibleSongs.filter((song) => {
      if(!matchesSongFilters(song, { query: "", difficulty, key, meter, technique, libraryId, instrument, tagGroup, tagValue }, state.collections))return false;
      if(query.trim() && !searchScores.has(song.id))return false;
      if(originFilter!=="All"&&(song.origin??"bundled")!==originFilter)return false;
      const progress = progressById.get(song.id);
      if (!matchesQuickSongFilter(song, progress, recentIds, quickFilter, now)) return false;
      const careSong=careBySongId.get(song.id);
      if(libraryTagFilter !== "All" && !careSong?.tags.some((tag) => tag.toLocaleLowerCase() === libraryTagFilter.toLocaleLowerCase()))return false;
      if(lockedFilter==="Locked"&&!careSong?.locked||lockedFilter==="Unlocked"&&careSong?.locked)return false;
      if(customFieldFilter&&customFieldValue.trim()&&!String(careSong?.fields[customFieldFilter]??"").toLocaleLowerCase().includes(customFieldValue.trim().toLocaleLowerCase()))return false;
      if(requestedLow!==undefined||requestedHigh!==undefined){if(careSong?.vocalLow===undefined||careSong.vocalHigh===undefined)return false;if(requestedHigh!==undefined&&careSong.vocalLow>requestedHigh||requestedLow!==undefined&&careSong.vocalHigh<requestedLow)return false;}
      if(changedFilter){const changedAt=Math.max(Date.parse(song.updatedAt??"")||0,Date.parse(careSong?.updatedAt??"")||0);if(!changedAt||now-changedAt>30*86400000)return false;}
      return !favoritesOnly||state.favorites.includes(song.id);
    }).filter((song) => queueId === "All" || state.practiceQueues.find((queue) => queue.id === queueId)?.songIds.includes(song.id));
    const changedAt=(song:LibrarySong)=>Math.max(Date.parse(song.updatedAt??"")||0,Date.parse(careBySongId.get(song.id)?.updatedAt??"")||0);
    const recentOrder = new Map(state.recentSongIds.map((id, index) => [id, index]));
    return [...songs].sort((left, right) => query.trim() && sortBy === "title" ? (searchScores.get(right.id) ?? 0) - (searchScores.get(left.id) ?? 0) || left.title.localeCompare(right.title) : sortBy === "difficulty" ? left.difficulty.localeCompare(right.difficulty) : sortBy === "bpm" ? left.bpm - right.bpm : sortBy === "recent" ? (recentOrder.get(left.id) ?? Number.MAX_SAFE_INTEGER) - (recentOrder.get(right.id) ?? Number.MAX_SAFE_INTEGER) || left.title.localeCompare(right.title) : sortBy === "changed" ? changedAt(right)-changedAt(left) : left.title.localeCompare(right.title));
  }, [careBySongId, changedFilter, customFieldFilter, customFieldValue, difficulty, favoritesOnly, instrument, key, libraryId, libraryTagFilter, meter, originFilter, query, queueId, quickFilter, searchIndex, searchTools, sortBy, state.collections, state.favorites, state.practiceProgress, state.practiceQueues, state.recentSongIds, tagGroup, tagValue, technique, visibleSongs, vocalHighFilter, vocalLowFilter, lockedFilter]);
  const hasActiveSongFilters = Boolean(quickFilter !== "all" || query.trim() || difficulty !== "All" || key !== "All" || meter !== "All" || technique !== "All" || instrument !== "All" || libraryId !== "All" || originFilter !== "All" || libraryTagFilter !== "All" || lockedFilter !== "All" || changedFilter || vocalLowFilter || vocalHighFilter || favoritesOnly || queueId !== "All" || tagValue !== "All" || customFieldFilter || customFieldValue.trim());
  const bulkTagPreview = useMemo(() => previewBulkSongTags({ libraryCare: careForFilters }, filteredSongs, selectedSongIds, bulkTagText, bulkTagMode), [bulkTagMode, bulkTagText, careForFilters, filteredSongs, selectedSongIds]);
  const selectedVisibleCount = useMemo(() => filteredSongs.reduce((count, song) => count + Number(selectedSongIds.includes(song.id)), 0), [filteredSongs, selectedSongIds]);
  const resumeSong = state.resumePoint ? visibleSongs.find((song) => song.id === state.resumePoint?.songId) : undefined;
  const selectedProgress = selectedSong ? state.practiceProgress.find((progress) => progress.songId === selectedSong.id) : undefined;
  const averageMastery = selectedProgress?.sectionMastery && Object.values(selectedProgress.sectionMastery).length ? Math.round(Object.values(selectedProgress.sectionMastery).reduce((sum, value) => sum + value, 0) / Object.values(selectedProgress.sectionMastery).length) : 0;
  const weeklyStats = useMemo(() => weeklyPracticeStats(state), [state]);
  const weeklyRecapData = useMemo(() => weeklyRecap(state, allSongs), [allSongs, state]);
  const keys = useMemo(() => Array.from(new Set(allSongs.flatMap((song) => [song.key, ...song.variations.map((variation) => variation.key)]))).sort(), [allSongs]);
  const meters = useMemo(() => Array.from(new Set(allSongs.flatMap((song) => [song.timeSignature, ...song.variations.map((variation) => variation.timeSignature)]))).sort(), [allSongs]);
  const difficulties = useMemo(() => Array.from(new Set(allSongs.map((song) => song.difficulty))).sort(), [allSongs]);
  const instruments = useMemo(() => ["guitar", "ukulele", "bass"] as SongInstrument[], []);
  const adaptiveRecommendation = useMemo(() => selectedSong && selectedVariation ? recommendAdaptiveDifficulty(selectedSong, selectedVariation, selectedProgress, state.recordings) : undefined, [selectedProgress, selectedSong, selectedVariation, state.recordings]);
  const badges = useMemo(() => selectedSong ? deriveProficiencyBadges(selectedSong, selectedProgress, adaptiveOverride?.tempo) : [], [adaptiveOverride?.tempo, selectedProgress, selectedSong]);
  const transitionHeatmap = useMemo(() => selectedSong ? computeChordTransitionHeatmap(selectedSong, selectedProgress, state.recordings) : [], [selectedProgress, selectedSong, state.recordings]);
  const benchmark = useMemo(() => deriveProficiencyBenchmark(state), [state]);
  const selectedSetlistTimeline = useMemo(() => selectedQueue ? estimateSetlistTimeline({ id: "preview", name: selectedQueue.name, entries: selectedQueue.songIds.map((songId) => { const song = allSongs.find((item) => item.id === songId); const variation = song?.variations[0]; return { songId, variationId: variation?.id, capo: variation?.capo ?? 0, tuningId: variation?.tuningId ?? "standard" }; }), targetDurationMinutes: selectedQueue.targetDurationMinutes ?? 30, createdAt: "", updatedAt: "", transitionBreakSeconds: Number(setlistBreakSeconds) || 30 }, allSongs) : undefined, [allSongs, selectedQueue, setlistBreakSeconds]);
  const permissions = rolePermissions(state.preferences.localRole);
  const readinessPreview = useMemo(() => scoreSongReadiness({ sleep: readinessSleep, workload: readinessWorkload, handFatigue: readinessFatigue }), [readinessFatigue, readinessSleep, readinessWorkload]);
  const relationships = useMemo(() => selectedSong ? deriveSongRelationships(selectedSong, allSongs) : [], [allSongs, selectedSong]);
  const fretboard = useMemo(() => selectedSong ? buildSongFretboard(selectedSong, selectedVariation) : undefined, [selectedSong, selectedVariation]);
  const warmups = useMemo(() => deriveTransitionWarmups(transitionHeatmap, selectedVariation?.bpm ?? selectedSong?.bpm ?? 60), [selectedSong?.bpm, selectedVariation?.bpm, transitionHeatmap]);
  const rotationPreview = useMemo(() => buildRotationQueue(state, allSongs), [allSongs, state]);
  const retention = useMemo(() => estimateSongLibraryRetention(state), [state]);
  const activeConcertSetlist = state.setlists.find((setlist) => setlist.id === concertSetlistId);
  const activeConcertEntry = activeConcertSetlist?.entries.find((entry) => entry.songId === selectedSong?.id);
  const resolvedConcert = selectedSong && activeConcertEntry ? resolveSetlistSongVersion(selectedSong, activeConcertEntry) : undefined;
  const dueReviews = useMemo(() => dueSectionReviews(state, allSongs), [allSongs, state]);
  const practiceDebt = useMemo(() => derivePracticeDebt(state, allSongs), [allSongs, state]);
  const dueDebt = useMemo(() => practiceDebt.filter((item) => item.overdueReviews > 0).slice(0, 12), [practiceDebt]);
  const familyMatches = useMemo(() => selectedSong ? deriveSongFamilyMatches(selectedSong, allSongs) : [], [allSongs, selectedSong]);
  const visibleFamilies = useMemo(() => state.songFamilies.filter((family) => familyFilter === "All" || family.id === familyFilter).slice(0, 20), [familyFilter, state.songFamilies]);
  const selectedRisk = useMemo(() => selectedSong ? deriveSongPerformanceRisk(selectedSong, state, state.setlists.find((setlist) => setlist.id === timerSetlistId)) : undefined, [selectedSong, state, timerSetlistId]);
  const selectedBookmarks = useMemo(() => selectedSong ? bookmarksForSong(state, selectedSong.id) : [], [selectedSong?.id, state.sectionBookmarks]);
  const selectedComparison = useMemo(() => selectedSong ? compareSongRecordingToTarget(state, selectedSong.id, selectedVariation?.id) : undefined, [selectedSong?.id, selectedVariation?.id, state.recordingTargets, state.recordings]);
  const activePreShow = useMemo(() => { const setlist = state.setlists.find((item) => item.id === timerSetlistId); return setlist ? buildPreShowView(state, setlist, allSongs) : undefined; }, [allSongs, state, timerSetlistId]);
  const rehearsalEvents = useMemo(() => rehearsalTimeline(state, selectedSong?.id, timerSetlistId || undefined), [selectedSong?.id, state.rehearsalEvents, timerSetlistId]);
  const selectedRoles = useMemo(() => state.rehearsalRoles.filter((role) => !role.releasedAt).slice(0, 24), [state.rehearsalRoles]);
  const selectedSnapshots = useMemo(() => state.arrangementSnapshots.filter((snapshot) => snapshot.songId === selectedSong?.id).slice(0, 24), [selectedSong?.id, state.arrangementSnapshots]);
  const compareSnapshot = useMemo(() => selectedSnapshots.find((snapshot) => snapshot.id === compareSnapshotId), [compareSnapshotId, selectedSnapshots]);
  const currentSnapshot = useMemo(() => selectedSnapshots.find((snapshot) => snapshot.variationId === selectedVariation?.id), [selectedSnapshots, selectedVariation?.id]);
  const snapshotDifferences = useMemo(() => currentSnapshot && compareSnapshot ? compareArrangementSnapshots(currentSnapshot, compareSnapshot) : [], [compareSnapshot, currentSnapshot]);
  const activeV7Setlist = activeConcertSetlist ?? state.setlists.find((setlist) => setlist.id === timerSetlistId) ?? state.setlists.find((setlist) => !setlist.archivedAt);
  const capoSuggestion = useMemo(() => activeV7Setlist ? suggestSetlistReorder(activeV7Setlist) : undefined, [activeV7Setlist]);
  const pacingSuggestion = useMemo(() => activeV7Setlist ? suggestSetlistPacing(activeV7Setlist, allSongs, state) : undefined, [activeV7Setlist, allSongs, state.rehearsalAssignments, state.rehearsalRoles]);
  const stageCues = useMemo(() => selectedSong ? stageCuesFor(state, selectedSong.id, timerSetlistId || undefined) : [], [selectedSong?.id, state.stageCues, timerSetlistId]);
  const readinessGate = useMemo(() => selectedSong ? deriveGigReadinessGate(state, selectedSong, activeV7Setlist) : undefined, [activeV7Setlist, selectedSong, state]);
  const oneMorePass = useMemo(() => selectedSong ? suggestOneMorePass(state, selectedSong) : undefined, [selectedSong, state.auditionSessions, state.recordings, state.recordingTargets]);
  const calendarItems = useMemo(() => repertoireCalendar(state, allSongs, Date.now(), normalizeLibraryCare(state.libraryCare).events), [allSongs, state, state.libraryCare]);
  const shapeCards = useMemo(() => selectedSong ? knownSongChordVoicings(selectedSong, voicingMode).map((name) => CHORD_LOOKUP.get(name)).filter((chord): chord is NonNullable<typeof chord> => Boolean(chord)).slice(0, 12) : [], [selectedSong, voicingMode]);
  const shapeCompatibility = useMemo(() => assessSongVoicingCompatibility(selectedVariation, shapeCards), [selectedVariation, shapeCards]);
  const activeOverrides = useMemo(() => state.concertOverrides.filter((override) => !override.removedAt && (!selectedSong || override.songId === selectedSong.id)).slice(0, 8), [selectedSong?.id, state.concertOverrides]);

  useEffect(() => {
    if (!selectedSong) return;
    setVoicingMode(getSongVoicingPreference(state, selectedSong.id, selectedVariation?.id));
    const notes = state.equipmentNotes.find((item) => item.songId === selectedSong.id);
    setEquipmentDraft({ instrument: notes?.instrument ?? "", pickup: notes?.pickup ?? "", effects: notes?.effects ?? "", microphone: notes?.microphone ?? "", backingTrackMix: notes?.backingTrackMix ?? "" });
    const target = state.recordingTargets.find((item) => item.songId === selectedSong.id && item.variationId === selectedVariation?.id) ?? state.recordingTargets.find((item) => item.songId === selectedSong.id && !item.variationId);
    setTargetBpm(target?.targetBpm ? String(target.targetBpm) : ""); setReferenceLabel(target?.referenceLabel ?? "");
  }, [selectedSong?.id, selectedVariation?.id]);
  const selectedMap = useMemo(() => selectedSong ? songMapFor(selectedSong) : [], [selectedSong]);
  const selectedLyricSheet = selectedSong?.lyricSheets?.find((sheet) => sheet.id === selectedLyricSheetId) ?? selectedSong?.lyricSheets?.[0];
  const selectedGoals = useMemo(() => state.transitionGoals.filter((goal) => goal.songId === selectedSong?.id), [selectedSong?.id, state.transitionGoals]);
  const selectedRamps = useMemo(() => state.tempoRamps.filter((ramp) => ramp.songId === selectedSong?.id), [selectedSong?.id, state.tempoRamps]);

  const updateState = (next: SongLibraryState, description = "Local library change", kind: Parameters<typeof enqueuePendingSync>[2] = "local-change") => {
    const addedSetlists = next.setlists.filter(setlist => !state.setlists.some(existing => existing.id === setlist.id));
    const vocalWarnings = addedSetlists.flatMap(setlist => setlist.entries.flatMap(entry => {
      const range = state.libraryCare?.songs.find(song => song.songId === entry.songId);
      const shift = state.appliedTranspositions[entry.songId] ?? 0;
      return range?.vocalLow !== undefined && range.vocalHigh !== undefined && shift !== 0 ? [`${allSongs.find(song => song.id === entry.songId)?.title ?? entry.songId}: projected range ${range.vocalLow + shift}–${range.vocalHigh + shift} (saved ${range.vocalLow}–${range.vocalHigh})`] : [];
    }));
    if (vocalWarnings.length && !window.confirm(`Review vocal transposition before adding this setlist:\n${vocalWarnings.join("\n")}\nContinue?`)) return false;
    const protectedIds = state.libraryCare?.songs.filter(song => song.locked).map(song => song.songId) ?? [];
    const changedLocked = protectedIds.some(id => {
      const before = state.songs.find(song => song.id === id) ?? allSongs.find(song => song.id === id);
      const after = next.songs.find(song => song.id === id) ?? allSongs.find(song => song.id === id);
      return JSON.stringify(before) !== JSON.stringify(after);
    });
    if (changedLocked && !window.confirm("An approved arrangement is locked. Confirm changes to the locked song?")) return false;
    for (const after of next.songs) {
      const before = state.songs.find(song => song.id === after.id) ?? allSongs.find(song => song.id === after.id);
      if (!before || before === after) continue;
      const changed = (["title", "artist", "sections", "variations", "tags", "key", "difficulty", "composition", "partLanes"] as const).filter(field => JSON.stringify(before[field]) !== JSON.stringify(after[field]));
      if (changed.length) next = updateSongCare(next, after.id, {}, `Changed ${changed.join(", ")}`);
    }
    const withPending = enqueuePendingSync(next, description, kind);
    const eventful = addRehearsalEvent(withPending, { kind: "changed", summary: description, songId: selectedSong?.id, setlistId: activeV7Setlist?.id });
    eventful.rehearsalEvents = eventful.rehearsalEvents.slice(0, 100);
    libraryRevision.current++;
    setBulkUndo(null);
    setState(eventful);
    writeSongLibraryState(eventful);
    return true;
  };

  const applyBulkAction = (action: "archive" | "favorite" | "queue" | "collection") => {
    const ids = [...new Set(selectedSongIds)].filter((id) => filteredSongs.some((song) => song.id === id));
    if (!ids.length) return;
    if ((action === "archive" || action === "collection") && !permissions.canEditSongs || action === "queue" && !permissions.canArrange) { setStatus("Your local role cannot make that bulk change."); return; }
    let next = state;
    let label = "";
    if (action === "archive") {
      next = { ...state, archivedSongIds: [...new Set([...state.archivedSongIds, ...ids])].slice(0, 500) };
      label = `Archived ${ids.length} selected song${ids.length === 1 ? "" : "s"}`;
    } else if (action === "favorite") {
      next = { ...state, favorites: [...new Set([...state.favorites, ...ids])].slice(0, 500) };
      label = `Favorited ${ids.length} selected song${ids.length === 1 ? "" : "s"}`;
    } else if (action === "collection") {
      const target = state.collections.find((collection) => collection.id === libraryId) ?? state.collections[0];
      if (!target) { setStatus("Create a collection first, then choose it in the collection filter before using bulk add."); return; }
      next = { ...state, collections: state.collections.map((collection) => collection.id === target.id ? { ...collection, songIds: [...new Set([...collection.songIds, ...ids])].slice(0, 500), updatedAt: new Date().toISOString() } : collection) };
      label = `Added ${ids.length} selected song${ids.length === 1 ? "" : "s"} to ${target.name}`;
    } else {
      const target = state.practiceQueues.find((queue) => queue.id === queueId);
      if (target) next = { ...state, practiceQueues: state.practiceQueues.map((queue) => queue.id === target.id ? { ...queue, songIds: [...new Set([...queue.songIds, ...ids])].slice(0, 500), updatedAt: new Date().toISOString() } : queue) };
      else {
        const now = new Date().toISOString();
        const queue = { id: `queue-${crypto.randomUUID()}`, name: "Selected songs", songIds: ids, createdAt: now, updatedAt: now, targetDurationMinutes: Math.min(120, ids.length * 8) };
        next = { ...state, practiceQueues: [queue, ...state.practiceQueues].slice(0, 100) };
        setQueueId(queue.id);
      }
      label = `Added ${ids.length} selected song${ids.length === 1 ? "" : "s"} to the practice queue`;
    }
    if (updateState(next, label, action === "archive" ? "archive" : "local-change")) {
      setBulkUndo({ before: state, label, at: Date.now() });
      setSelectedSongIds([]);
      setStatus(`${label}. You can undo this change.`);
    }
  };

  const applyBulkTags = () => {
    const ids = [...new Set(selectedSongIds)].filter((id) => filteredSongs.some((song) => song.id === id));
    const tags = parseSongLibraryTags(bulkTagText);
    if (!ids.length || !tags.length || !permissions.canEditSongs) return;
    const before = state;
    const next = applyBulkSongTags(state, ids, bulkTagText, bulkTagMode);
    if (next === state) { setStatus(bulkTagMode === "add" ? "Those tags are already present on the selected songs." : "None of those tags were present on the selected songs."); return; }
    const label = `${bulkTagMode === "add" ? "Added" : "Removed"} ${tags.length} personal tag${tags.length === 1 ? "" : "s"} on ${ids.length} song${ids.length === 1 ? "" : "s"}`;
    if (updateState(next, label)) {
      setBulkUndo({ before, label, at: Date.now() });
      setSelectedSongIds([]);
      setStatus(`${label}. Tags are private to this device and can be filtered or searched.`);
    }
  };

  const undoBulkAction = () => {
    if (!bulkUndo) return;
    const snapshot = bulkUndo;
    if (Date.now() - snapshot.at > 10 * 60 * 1000) { setBulkUndo(null); setStatus("Undo window expired; the current library was left unchanged."); return; }
    if (updateState(snapshot.before, `Undo: ${snapshot.label}`)) { setBulkUndo(null); setStatus(`Undid “${snapshot.label}”.`); }
  };

  const updateLocalOnly = (next: SongLibraryState) => { const eventful = addRehearsalEvent(next, { kind: "changed", summary: "Saved a private practice readiness check", songId: selectedSong?.id }); eventful.rehearsalEvents = eventful.rehearsalEvents.slice(0, 100); libraryRevision.current++; setBulkUndo(null); setState(eventful); writeSongLibraryState(eventful); };

  const openHealthGuide = (songId: string) => {
    setSelectedId(songId);
    setHealthFocusId(songId);
    setActiveView("manage");
    window.setTimeout(() => document.getElementById("song-library-care")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const reviewSection = (sectionId: string, result: SongReviewResult) => {
    if (!selectedSong) return;
    updateState(recordSectionReview(state, selectedSong.id, sectionId, result), `Reviewed ${selectedSong.title} section`, "practice");
    setStatus(`${result === "again" ? "Reset" : "Scheduled"} ${selectedSong.sections.find((section) => section.id === sectionId)?.title ?? "section"} review.`);
  };
  const updateConfidence = (sectionId: string | undefined, value: number) => { if (selectedSong) updateState(setSongConfidence(state, selectedSong.id, value, sectionId), "Updated confidence separately from mastery", "practice"); };
  const saveTempoRamp = () => {
    if (!selectedSong || !selectedVariation) return;
    const ramp = createTempoRamp({ songId: selectedSong.id, variationId: selectedVariation.id, startBpm: clampSongTempo(Number(rampStart)), endBpm: clampSongTempo(Number(rampEnd)), stepBpm: Math.max(1, Math.min(20, Number(rampStep) || 5)), repetitions: Math.max(1, Math.min(100, Number(rampRepetitions) || 3)) });
    updateState({ ...state, tempoRamps: [ramp, ...state.tempoRamps] }, `Created tempo ramp for ${selectedSong.title}`, "practice"); setStatus("Tempo ramp saved. It advances only after successful repetitions.");
  };
  const generateTransitionGoals = () => { if (!selectedSong) return; const generated = autoTransitionGoals(selectedSong, transitionHeatmap).filter((goal) => !state.transitionGoals.some((existing) => existing.songId === goal.songId && existing.from === goal.from && existing.to === goal.to && !existing.completedAt)); updateState({ ...state, transitionGoals: [...generated, ...state.transitionGoals].slice(0, 500) }, "Generated chord-transition goals", "practice"); setStatus(`${generated.length} automatic transition goal${generated.length === 1 ? "" : "s"} added.`); };
  const addManualTransitionGoal = () => { if (!selectedSong || !manualGoalFrom.trim() || !manualGoalTo.trim()) return; const goal = createTransitionGoal({ songId: selectedSong.id, from: manualGoalFrom.trim(), to: manualGoalTo.trim(), targetRepetitions: Number(manualGoalTarget) || 10, source: "manual" }); updateState({ ...state, transitionGoals: [goal, ...state.transitionGoals].slice(0, 500) }, "Added a manual chord-transition goal", "practice"); setManualGoalFrom(""); setManualGoalTo(""); setStatus("Manual transition goal saved."); };
  const shareSelected = () => { const payload = buildLocalSharePayload(shareKind, shareKind === "lead-sheet" ? selectedSong : undefined, shareKind === "setlist" ? state.setlists.find((setlist) => setlist.id === concertSetlistId) : undefined); const code = buildLocalShareCode(payload); setShareCode(code); setShareVisual(buildLocalShareVisual(code)); setStatus("Local share payload prepared. It contains metadata and source links only."); };
  const reviewImport = () => { if (!importText.trim()) return; try { const parsed = parseSongPreset(importText, importFormat); const reviewed: LibrarySong = { ...normalizeImportedSong({ title: parsed.title, artist: parsed.artist, sourceUrl: "local://reviewed-preset", notes: "Imported after explicit review; parsed content stays local." }), ...parsed, id: `review-${Date.now()}`, sourceUrl: undefined, origin: "manual", license: "User-provided preset; verify rights before sharing", rights: { status: "user-provided", evidence: "Imported after user review; share only with permission." }, importedAt: new Date().toISOString(), tags: ["imported", "reviewed"], variations: [{ id: `review-${Date.now()}-variation`, name: "Reviewed arrangement", technique: "strumming", key: "C", timeSignature: "4/4", bpm: 90, tuningId: "standard", capo: 0, pattern: "D - D -", feel: "Parsed preset for local review.", arrangementKind: "original" }] }; setImportReview(reviewed); } catch { setStatus("That preset could not be parsed."); } };
  const confirmImportReview = () => { if (!importReview) return; const duplicate = findCanonicalTitleMatch(allSongs, importReview.title, importReview.artist, state.songAliases); if (duplicate && !window.confirm(`“${importReview.title}” matches the canonical song “${duplicate.title}”. Save this as a separate reviewed copy anyway?`)) { setSelectedId(duplicate.id); setImportReview(null); setStatus(`Opened canonical match “${duplicate.title}”.`); return; } updateState({ ...state, songs: [...state.songs, importReview].slice(0, 500) }, "Confirmed reviewed song import", "import"); setSelectedId(importReview.id); setSelectedVariationId(importReview.variations[0]?.id ?? ""); setImportReview(null); setImportText(""); setStatus("Reviewed preset saved locally after confirmation. Rights remain your responsibility."); };
  const createChecklist = () => { const checklist = createRehearsalChecklist(); updateState({ ...state, rehearsalChecklists: [checklist, ...state.rehearsalChecklists].slice(0, 50) }, "Created a reusable rehearsal checklist"); setStatus("Reusable rehearsal checklist created."); };
  const saveRehearsalRole = () => { if (!roleName.trim()) return; updateState(createRehearsalRole(state, { name: roleName, role: roleKind, customRole: roleKind === "custom" ? roleName : undefined }), "Created rehearsal role"); setRoleName(""); setStatus("Bandmate role saved locally."); };
  const claimRole = (roleId: string) => { updateState(claimRehearsalRole(state, roleId, roleClaimAccount.trim() || "local-player"), "Claimed rehearsal role"); setStatus("Rehearsal role claimed locally."); };
  const releaseRole = (roleId: string) => { updateState(releaseRehearsalRole(state, roleId), "Released rehearsal role"); setStatus("Rehearsal role released locally."); };
  const assignRole = (roleId: string, resourceType: "song" | "setlist", resourceId: string) => { updateState(assignRehearsalRole(state, { roleId, resourceType, resourceId, assignedBy: "local-player", dueAt: roleAssignmentDueAt ? new Date(roleAssignmentDueAt).toISOString() : undefined }), "Assigned rehearsal role"); setRoleAssignmentDueAt(""); setStatus("Role assignment saved locally."); };
  const saveSnapshot = () => { if (!selectedSong || !selectedVariation) return; updateState(createArrangementSnapshot(state, selectedSong, selectedVariation.id, snapshotLabel || `${selectedVariation.name} · ${new Date()}`, snapshotNotes), "Saved immutable arrangement snapshot"); setSnapshotLabel(""); setSnapshotNotes(""); setStatus("Arrangement snapshot saved. Restore requires an explicit action."); };
  const restoreSnapshot = () => { if (!compareSnapshot) return; updateState(restoreArrangementSnapshot(state, compareSnapshot.id), `Restored arrangement snapshot: ${compareSnapshot.label}`); setStatus(`Restored ${compareSnapshot.label}; the action was explicit and the snapshot remains available.`); };
  const logTimelineNote = () => { if (!timelineNote.trim()) return; updateState(addRehearsalEvent(state, { songId: selectedSong?.id, setlistId: activeV7Setlist?.id, kind: "note", summary: timelineNote }), "Logged concise rehearsal timeline note", "practice"); setTimelineNote(""); };
  const saveCue = () => { if (!selectedSong || !cueText.trim()) return; updateState(addStageCue(state, { songId: selectedSong.id, setlistId: timerSetlistId || concertSetlistId || undefined, sectionId: cueSectionId || undefined, atSeconds: cueSeconds ? Number(cueSeconds) : undefined, kind: cueKind, text: cueText }), "Saved stage cue"); setCueText(""); setCueSeconds(""); setStatus("Stage cue saved for pre-show and timer context."); };
  const saveReference = () => { if (!selectedSong || !referenceTitle.trim() || !referenceUrl.trim()) return; const next = addReferenceLink(state, { songId: selectedSong.id, kind: referenceKind, title: referenceTitle, url: referenceUrl, source: referenceSource || "User-provided", license: referenceLicense || "Verify rights at source" }); if (next === state) { setStatus("Reference links must use an http(s) URL."); return; } updateState(next, "Saved metadata-only reference link"); setReferenceTitle(""); setReferenceUrl(""); setStatus("Metadata-only reference saved; external content was not copied."); };
  const simplifyTonight = () => { if (!selectedSong) return; updateState(simplifyForTonight(state, selectedSong, activeV7Setlist?.id), "Created reversible simplify-for-tonight override"); setStatus("Tonight override created. The source arrangement is unchanged and can be restored by removing the override."); };
  const printChordCards = () => { document.body.classList.add("print-v7-chord-cards"); window.addEventListener("afterprint", () => document.body.classList.remove("print-v7-chord-cards"), { once: true }); window.print(); };

  const saveReadiness = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateLocalOnly(addReadinessCheck(state, { sleep: readinessSleep, workload: readinessWorkload, handFatigue: readinessFatigue, handFatigueNote: readinessNote.trim() || undefined }));
    setReadinessNote(""); setStatus(`Private self-check saved locally · ${readinessPreview.suggestion} session suggested (${readinessPreview.score}/100).`);
  };

  const saveDraft = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftTitle.trim() && !draftIdea.trim() && !draftChords.trim()) return;
    updateState(captureSongDraft(state, { title: draftTitle || "Untitled idea", artist: draftArtist, idea: draftIdea, chordIdeas: draftChords.split(/[\s,]+/).filter(Boolean) }), "Captured a local song idea");
    setDraftTitle(""); setDraftArtist(""); setDraftIdea(""); setDraftChords(""); setStatus("Song idea captured in the local inbox.");
  };

  const promoteDraft = (draft: SongLibraryState["drafts"][number]) => {
    if (!permissions.canEditSongs) { setStatus("Your local role cannot promote drafts into songs."); return; }
    const song = createManualSong({ title: draft.title, artist: draft.artist ?? "My song", key: "C", timeSignature: "4/4", bpm: 90, chords: draft.chordIdeas, lyrics: draft.idea });
    updateState({ ...archiveDraft(state, draft.id), songs: [...state.songs, song] }, `Promoted song draft: ${draft.title}`);
    setSelectedId(song.id); setSelectedVariationId(song.variations[0]?.id ?? ""); setStatus(`${draft.title} is now a manual song.`);
  };

  const saveJournal = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!journalImprovement.trim() && !journalBreakdown.trim()) return;
    updateState(addJournalEntry(state, { songId: selectedSong?.id, sectionId: journalSectionId || undefined, improvement: journalImprovement.trim(), breakdown: journalBreakdown.trim(), nextStep: journalNextStep.trim() || undefined }), "Added a practice journal entry", "practice");
    setJournalImprovement(""); setJournalBreakdown(""); setJournalNextStep(""); setJournalSectionId(""); setStatus("Practice journal entry saved locally.");
  };

  const saveAssignment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSong || !assignmentDueAt || !permissions.canManageAssignments) return;
    updateState(addSongAssignment(state, { songId: selectedSong.id, assigneeId: assignmentStudent.trim() || "student-local", assignedBy: "local-teacher", dueAt: new Date(assignmentDueAt).toISOString(), feedback: assignmentFeedback.trim() || undefined, visibility: assignmentVisibility }), "Created a local song assignment");
    setAssignmentDueAt(""); setAssignmentFeedback(""); setStatus("Local assignment created. No account or message was sent.");
  };

  const saveAssignmentComment = (assignmentId: string, visibility: "shared" | "teacher-only") => {
    if (!assignmentComment.trim() || !permissions.canCommentAssignments) return;
    updateState(addAssignmentComment(state, { assignmentId, body: assignmentComment.trim(), authorId: "local-player", role: state.preferences.localRole, visibility }), "Added an assignment comment");
    setAssignmentComment("");
  };

  const saveConcertOverride = () => {
    if (!activeConcertSetlist || !selectedSong || !permissions.canManageSetlists) return;
    const performance: SongPerformanceOverride = { tempo: concertTempo ? Math.max(40, Math.min(240, Number(concertTempo))) : undefined, capo: concertCapo ? Math.max(0, Math.min(12, Number(concertCapo))) : undefined, tuningId: concertTuning.trim() || undefined, notes: concertNotes.trim() || undefined, simplifiedFallback: concertSimplified };
    updateState(updateSetlistPerformance(state, activeConcertSetlist.id, selectedSong.id, performance), `Updated concert version for ${selectedSong.title}`);
    setStatus("Concert override saved. The source song and variation are unchanged.");
  };

  const createRotationQueue = () => { if (!permissions.canArrange) { setStatus("Your local role cannot create queues."); return; } updateState({ ...state, practiceQueues: [rotationPreview.queue, ...state.practiceQueues] }, "Created a neglected-song rotation queue"); setQueueId(rotationPreview.queue.id); setStatus(rotationPreview.explanation); };

  const downloadText = (filename: string, content: string) => { const anchor = document.createElement("a"); anchor.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" })); anchor.download = filename; anchor.click(); URL.revokeObjectURL(anchor.href); };
  const downloadBlob = (blob: Blob, filename: string) => { const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 30_000); };
  const openMediaPackExport = (setlist: SongLibraryState["setlists"][number]) => {
    const pack = createOfflineRehearsalPack(setlist, allSongs);
    if (!pack.setlist.entries.length) { setStatus("This setlist has no entries to export."); return; }
    setOfflineMediaPack(pack);
    setStatus("Choose the audio/video files to include. No local media has been read yet.");
  };
  const exportSetlist = (setlist: SongLibraryState["setlists"][number]) => {
    if (exportFormat === "lyrics") {
      const items = [...new Set(setlist.entries.map((entry) => entry.songId))].flatMap((songId) => {
        const song = allSongs.find((item) => item.id === songId);
        return song ? [{ songId, title: song.title, artist: song.artist, ...assessSongContentExport(song), sourceUrl: song.sourceUrl }] : [];
      });
      setSetlistExportReview({ setlistId: setlist.id, items });
      setStatus("Review rights metadata before exporting this lyric sheet. Unverified imported text will be omitted.");
      return;
    }
    downloadText(`${setlist.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${exportFormat}.txt`, serializeSetlistExport(setlist, allSongs, exportFormat));
    setStatus(`${exportFormat} metadata export prepared client-side.`);
  };
  const confirmReviewedSetlistExport = () => {
    const setlist = state.setlists.find((item) => item.id === setlistExportReview?.setlistId);
    if (!setlist || !setlistExportReview) return;
    const safeName = setlist.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "setlist";
    downloadText(`${safeName}-lyrics.txt`, serializeSetlistExport(setlist, allSongs, "lyrics"));
    const omitted = setlistExportReview.items.filter((item) => !item.allowed).length;
    setSetlistExportReview(null);
    setStatus(`Lyric sheet exported. ${omitted} song${omitted === 1 ? "" : "s"} were source-only because rights were not cleared.`);
  };
  const exportOfflinePack = (setlist: SongLibraryState["setlists"][number]) => {
    const pack = createOfflineRehearsalPack(setlist, allSongs);
    const safeName = setlist.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "rehearsal";
    const content = JSON.stringify(pack, null, 2);
    downloadText(`${safeName}-offline-pack.json`, content);
    setStatus(`Offline pack exported: ${pack.songs.length} lead sheet(s), ${pack.sourceOnly.length} source-only link(s), approximately ${formatSongLibraryBytes(new TextEncoder().encode(content).byteLength)}. Audio files are not embedded.`);
  };
  const exportOfflineCollection = (collection: SongLibraryState["collections"][number]) => {
    const pack = createOfflineLibraryPack(collection, allSongs);
    if (!pack.setlist.entries.length) { setStatus(`“${collection.name}” has no songs available to export.`); return; }
    const safeName = collection.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "library";
    const content = JSON.stringify(pack, null, 2);
    downloadText(`${safeName}-offline-library.json`, content);
    setStatus(`Offline library exported: ${pack.songs.length} local sheet(s), ${pack.sourceOnly.length} source-only link(s), approximately ${formatSongLibraryBytes(new TextEncoder().encode(content).byteLength)}. Audio/video media is not embedded.`);
  };
  const exportSelectedSongs = () => {
    const songs = filteredSongs.filter((song) => selectedSongIds.includes(song.id));
    if (!songs.length) return;
    const now = new Date().toISOString();
    const collection = { id: "selected-song-export", name: "Selected songs", description: "Rights-aware export of selected search results.", songIds: songs.map((song) => song.id), createdAt: now, updatedAt: now };
    const pack = createOfflineLibraryPack(collection, songs, now);
    const content = JSON.stringify(pack, null, 2);
    downloadText("selected-songs-offline-library.json", content);
    setStatus(`Selected songs exported: ${pack.songs.length} offline sheet(s), ${pack.sourceOnly.length} source-only link(s). Media is not embedded.`);
  };
  const importOfflinePack = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    const isMediaZip = file.name.toLocaleLowerCase().endsWith(".zip");
    if (file.size > (isMediaZip ? 110 * 1024 * 1024 : 8_000_000)) { setStatus(isMediaZip ? "Media rehearsal ZIPs must be 110 MB or smaller." : "JSON rehearsal packs must be 8 MB or smaller."); return; }
    try {
      let pack: ReturnType<typeof parseOfflineRehearsalPack>;
      let assets: OfflineMediaAsset[] = [];
      if (isMediaZip) {
        const { parseOfflineMediaArchive } = await import("../../lib/songLibraryMediaPack");
        const parsed = await parseOfflineMediaArchive(await file.arrayBuffer());
        pack = parsed.pack; assets = parsed.assets;
      } else pack = parseOfflineRehearsalPack(JSON.parse(await file.text()));
      setOfflinePackReview(pack);
      setOfflinePackMedia(assets);
      setOfflinePackChoices({});
      setStatus(`Pack validated${assets.length ? ` · ${assets.length} media file(s) · ${(assets.reduce((sum, asset) => sum + asset.blob.size, 0) / (1024 * 1024)).toFixed(1)} MB` : ""}. Review rights, duplicate matches, chords/sections, media, and the ordered setlist before saving.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "That offline rehearsal pack could not be imported.");
    }
  };
  const updateOfflinePackAction = (songId: string, action: OfflinePackConflictChoice["action"]) => setOfflinePackChoices((current) => ({ ...current, [songId]: { ...(current[songId] ?? { fields: {} }), action } }));
  const updateOfflinePackField = (songId: string, field: keyof OfflineImportFieldChoice, value: "existing" | "incoming") => setOfflinePackChoices((current) => ({ ...current, [songId]: { ...(current[songId] ?? { action: "keep-existing", fields: {} }), fields: { ...(current[songId]?.fields ?? {}), [field]: value } } }));
  const confirmOfflinePackImport = async (pack: ReturnType<typeof parseOfflineRehearsalPack>) => {
    if (mediaPackSaving) return;
    setMediaPackSaving(true);
    const startingRevision = libraryRevision.current;
    const stagedKeys: string[] = [];
    try {
    const idMap = new Map<string, string>();
    const additions: LibrarySong[] = [];
    const matchesExisting = (song: LibrarySong) => allSongs.find((current) => current.id === song.id) ?? allSongs.find((current) => current.title.trim().toLocaleLowerCase() === song.title.trim().toLocaleLowerCase() && current.artist.trim().toLocaleLowerCase() === song.artist.trim().toLocaleLowerCase()) ?? (song.sourceUrl ? allSongs.find((current) => current.sourceUrl === song.sourceUrl) : undefined);
    for (const song of pack.songs) {
      const duplicate = matchesExisting(song);
      if (duplicate) {
        const choice = offlinePackChoices[song.id] ?? { action: "keep-existing" as const, fields: {} };
        if (choice.action === "keep-existing") { idMap.set(song.id, duplicate.id); continue; }
        const id = `offline-${crypto.randomUUID()}`;
        idMap.set(song.id, id);
        additions.push(choice.action === "merge-fields" ? mergeOfflineImportFields(duplicate, song, choice.fields, id) : { ...song, id, origin: song.origin ?? "imported" });
        continue;
      }
      const id = allSongs.some((current) => current.id === song.id) ? `offline-${crypto.randomUUID()}` : song.id;
      idMap.set(song.id, id);
      additions.push({ ...song, id, origin: song.origin ?? "imported" });
    }
    for (const source of pack.sourceOnly) {
      const duplicate = allSongs.find((song) => source.url && song.sourceUrl === source.url) ?? allSongs.find((song) => song.title.trim().toLocaleLowerCase() === source.title.trim().toLocaleLowerCase() && song.artist.trim().toLocaleLowerCase() === source.artist.trim().toLocaleLowerCase());
      if (duplicate) { idMap.set(source.songId, duplicate.id); continue; }
      const placeholder = { ...normalizeImportedSong({ title: source.title, artist: source.artist, sourceUrl: source.url, notes: `Offline pack source reference · ${source.license}` }), rights: source.rights ?? { status: "unknown" as const, evidence: "Source-only metadata; verify at provider." } };
      idMap.set(source.songId, placeholder.id);
      additions.push(placeholder);
    }
    const setlist = { ...pack.setlist, id: `setlist-${crypto.randomUUID()}`, name: `${pack.setlist.name} (offline copy)`, entries: pack.setlist.entries.flatMap((entry) => { const songId = idMap.get(entry.songId); return songId ? [{ ...entry, songId }] : []; }), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    if (!setlist.entries.length) { setStatus("This pack has no songs that can be restored on this device."); return; }
    const existingCollectionNames = new Set(state.collections.map((collection) => collection.name.trim().toLocaleLowerCase()));
    let importedCollection: SongLibraryState["collections"][number] | undefined;
    if (pack.library) {
      const baseName = `${pack.library.name} (offline copy)`;
      let name = baseName;
      let suffix = 2;
      while (existingCollectionNames.has(name.toLocaleLowerCase())) { name = `${baseName} ${suffix}`; suffix += 1; }
      const now = new Date().toISOString();
      importedCollection = { id: `collection-${crypto.randomUUID()}`, name, description: pack.library.description || `Imported from reviewed offline library “${pack.library.name}”.`, songIds: [...new Set(setlist.entries.map((entry) => entry.songId))].slice(0, 500), createdAt: now, updatedAt: now };
    }
    if (state.setlists.length >= 100 || (importedCollection && state.collections.length >= 100)) { setStatus("The local library is at its setlist or collection limit; nothing from this pack was saved."); return; }
    const songMap = new Map(state.songs.map((song) => [song.id, song]));
    for (const song of additions) songMap.set(song.id, song);
    if (songMap.size > 500) { setStatus("The local song limit would be exceeded; nothing from this pack was saved."); return; }
    const retainedSongIds = new Set([...allSongs.map((song) => song.id), ...songMap.keys()]);
    const importedRecordings: SongLibraryState["recordings"] = [];
    const importedBackingTracks: SongLibraryState["backingTracks"] = [];
    const importedVideoReferences: SongLibraryState["videoReferences"] = [];
    const eligibleMedia = offlinePackMedia.filter((asset) => {
      const mappedSong = idMap.get(asset.record.songId);
      return Boolean(mappedSong && retainedSongIds.has(mappedSong));
    });
    if (state.recordings.length + eligibleMedia.filter((asset) => asset.record.kind === "recording").length > 500 || state.backingTracks.length + eligibleMedia.filter((asset) => asset.record.kind === "backing-track").length > 200 || state.videoReferences.length + eligibleMedia.filter((asset) => asset.record.kind === "video-reference").length > 500) throw new Error("The local media-reference limit would be exceeded; no files were saved.");
    for (const asset of eligibleMedia) {
      const record = asset.record;
      const songId = idMap.get(record.songId);
      if (!songId || !retainedSongIds.has(songId)) continue;
      const idPrefix = record.kind === "recording" ? "recording" : record.kind === "backing-track" ? "track" : "video";
      const id = `${idPrefix}-${crypto.randomUUID()}`;
      const storageKey = record.kind === "recording" ? id : `${record.kind === "backing-track" ? "backing-track" : "video-reference"}:${id}`;
      if (await loadRecording(storageKey)) throw new Error("A generated media ID already exists locally; retry the import to avoid replacing any file.");
      if (record.kind === "recording") {
        if (!record.recording) throw new Error(`“${record.name}” has no recording metadata.`);
        importedRecordings.push({ ...record.recording, id, songId, mimeType: record.mimeType });
      } else if (record.kind === "backing-track") {
        if (!record.backingTrack) throw new Error(`“${record.name}” has no backing-track metadata.`);
        importedBackingTracks.push({ ...record.backingTrack, id, songId, mimeType: record.mimeType, sizeBytes: asset.blob.size });
      } else {
        if (!record.videoReference || record.videoReference.source !== "local-reference") throw new Error(`“${record.name}” has no local-video metadata.`);
        importedVideoReferences.push({ ...record.videoReference, id, songId, source: "local-reference", localMimeType: record.mimeType, localSizeBytes: asset.blob.size });
      }
      await saveRecording(storageKey, asset.blob);
      stagedKeys.push(storageKey);
    }
    if (libraryRevision.current !== startingRevision) throw new Error("The library changed while this pack was being prepared. Review it again before importing.");
    const saved = updateState({ ...state, songs: [...songMap.values()], recordings: [...importedRecordings, ...state.recordings], backingTracks: [...importedBackingTracks, ...state.backingTracks], videoReferences: [...importedVideoReferences, ...state.videoReferences], setlists: [setlist, ...state.setlists], collections: importedCollection ? [importedCollection, ...state.collections] : state.collections }, `Imported offline rehearsal pack: ${setlist.name}`, "import");
    if (!saved) {
      await Promise.all(stagedKeys.map((key) => deleteRecording(key)));
      setStatus("Import was cancelled before saving. Staged media files were removed."); return;
    }
    if (importedCollection) setLibraryId(importedCollection.id);
    setConcertSetlistId(setlist.id); setTimerSetlistId(setlist.id); setActiveView("setlists"); setOfflinePackReview(null); setOfflinePackMedia([]); setOfflinePackChoices({});
    setStatus(`Imported ${additions.length} song/source record(s), a ${setlist.entries.length}-entry setlist${importedCollection ? `, and collection “${importedCollection.name}”` : ""}. ${pack.sourceOnly.length} reference(s) remain online-only; ${stagedKeys.length} authorized media file(s) were stored locally.`);
    } catch (error) {
      await Promise.all(stagedKeys.map((key) => deleteRecording(key).catch(() => undefined)));
      setStatus(error instanceof Error ? error.message : "The reviewed offline pack could not be saved; staged media was cleaned up.");
    } finally { setMediaPackSaving(false); }
  };

  const clearArchivedMetadata = () => {
    if (!permissions.canManageAssignments) { setStatus("Only owner/editor roles can clean up library metadata."); return; }
    if (!window.confirm("Remove archived recording and video metadata only? Stored audio files will not be deleted.")) return;
    const archivedSongs = new Set(state.archivedSongIds);
    updateState({ ...state, recordings: state.recordings.filter((recording) => !recording.archivedAt), videoReferences: state.videoReferences.filter((reference) => !archivedSongs.has(reference.songId)) }, "Removed archived media metadata", "archive");
    setStatus("Archived metadata removed. Physical recordings remain untouched.");
  };

  const deleteArchivedAudio = async () => {
    if (!permissions.canManageAssignments) { setStatus("Only owner/editor roles can delete stored audio."); return; }
    if (!window.confirm("Permanently delete the stored audio files for archived recordings? This cannot be undone; metadata will also be removed.")) return;
    const archived = state.recordings.filter((recording) => recording.archivedAt);
    await Promise.all(archived.map((recording) => deleteRecording(recording.id)));
    updateState({ ...state, recordings: state.recordings.filter((recording) => !recording.archivedAt) }, "Deleted archived recording files after confirmation", "archive");
    setStatus("Confirmed archived audio deletion. Non-archived recordings were kept.");
  };

  const selectSong = (song: LibrarySong) => {
    setSelectedId(song.id);
    setAliasDraft((state.songAliases[song.id] ?? []).join(", "));
    setSelectedVariationId(song.variations[0]?.id ?? "");
    setPracticeSectionId(song.sections[0]?.id ?? "");
    setSelectedLyricSheetId(song.lyricSheets?.[0]?.id ?? "");
    setBookmarkSectionId(song.sections[0]?.id ?? "");
    setTransposePreview(state.appliedTranspositions[song.id] ?? 0);
    updateState(recordSongPractice(state, song.id, song.variations[0]?.id));
  };

  const savePartLanes = (partLanes: SongArrangementPart[]) => {
    if (!selectedSong || !permissions.canEditSongs) return;
    const savedSong = { ...selectedSong, partLanes };
    const songs = state.songs.some((song) => song.id === selectedSong.id)
      ? state.songs.map((song) => song.id === selectedSong.id ? savedSong : song)
      : [...state.songs, savedSong];
    if (updateState({ ...state, songs }, `Saved part lanes for ${selectedSong.title}`)) setStatus("Part-level arrangement saved with section alignment.");
  };

  const selectFocusSong = (songId: string) => {
    const song = allSongs.find((item) => item.id === songId);
    if (!song) return;
    setSelectedId(song.id);
    setSelectedVariationId(song.variations[0]?.id ?? "");
    setPracticeSectionId(song.sections[0]?.id ?? "");
    setSelectedLyricSheetId(song.lyricSheets?.[0]?.id ?? "");
  };

  const applyBulkTagSuggestion = (tag: string) => {
    const lastSeparator = Math.max(bulkTagText.lastIndexOf(","), bulkTagText.lastIndexOf(";"), bulkTagText.lastIndexOf("\n"));
    const prefix = bulkTagText.slice(0, lastSeparator + 1);
    setBulkTagText(`${prefix}${prefix ? " " : ""}${tag}`);
  };

  const startFocusedPractice = () => {
    if (!selectedSong) return;
    const practiced = recordSongPractice(state, selectedSong.id, practiceVariation?.id);
    const queue = state.practiceQueues.find((item) => item.id === queueId);
    updateState(saveQueueResumePoint(practiced, { queueId: queue?.id ?? "direct", songId: selectedSong.id, variationId: practiceVariation?.id, sectionId: practiceSection?.id, tempoBpm: practiceVariation?.bpm }), "Started focused Song Coach practice", "practice");
  };

  const toggleSongFavorite = () => selectedSong && updateState(toggleFavorite(state, selectedSong.id));

  const applyAdaptive = () => {
    if (!selectedSong || !adaptiveRecommendation) return;
    updateState(applyAdaptiveRecommendation(state, selectedSong.id, adaptiveRecommendation), "Applied adaptive tempo, simplification, and section loop", "practice");
    setStatus(`Adaptive plan saved: ${adaptiveRecommendation.tempo} BPM${adaptiveRecommendation.sectionId ? " with a section loop" : ""}. The original variation is unchanged.`);
  };

  const createPath = (templateId: string) => {
    const path = createPracticePath(templateId, visibleSongs);
    updateState({ ...state, practicePaths: [path, ...state.practicePaths.filter((item) => item.templateId !== templateId)] }, `Created practice path: ${path.name}`);
    setStatus(`${path.name} path created with ${path.stages.reduce((sum, stage) => sum + stage.eligibleSongIds.length, 0)} eligible song slots.`);
  };

  const startPathQueue = (path: SongLibraryState["practicePaths"][number]) => {
    const queue = startPracticePath(path);
    updateState({ ...state, practiceQueues: [queue, ...state.practiceQueues] }, `Started practice path queue: ${path.name}`);
    setQueueId(queue.id);
    setStatus(`Started ${queue.name}.`);
  };

  const addVideo = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!permissions.canArrange) { setStatus("Your local role cannot attach arrangement references."); return; }
    if (!selectedSong || (!videoUrl.trim() && !videoTitle.trim())) return;
    updateState(addVideoReference(state, { songId: selectedSong.id, sectionId: videoSectionId || undefined, title: videoTitle.trim() || "Technique clip", url: videoUrl.trim() || undefined, source: "source-link" }), "Added a section video reference");
    setVideoTitle(""); setVideoUrl(""); setVideoSectionId(""); setStatus("Video reference saved as local metadata; no media was downloaded.");
  };

  const attachLocalVideo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!selectedSong || !file || !permissions.canArrange) return;
    event.target.value = "";
    if (!file.type.startsWith("video/") || file.size > 50 * 1024 * 1024) { setStatus("Choose a video file no larger than 50 MB to store as a local technique clip."); return; }
    const next = addVideoReference(state, { songId: selectedSong.id, sectionId: videoSectionId || undefined, title: videoTitle.trim() || file.name, source: "local-reference", localFileName: file.name.slice(0, 160), localMimeType: file.type, localSizeBytes: file.size });
    const reference = next.videoReferences[0];
    const storageKey = `video-reference:${reference.id}`;
    try {
      await saveRecording(storageKey, file);
      if (!updateState(next, "Attached a local technique clip reference")) { await deleteRecording(storageKey); return; }
      setVideoTitle(""); setVideoSectionId(""); setStatus("Local video saved in browser storage. It remains on this device until you explicitly export it.");
    } catch (error) {
      await deleteRecording(storageKey).catch(() => undefined);
      setStatus(error instanceof Error ? `The video could not be saved locally: ${error.message}` : "The video could not be saved locally.");
    }
  };

  const schedulePractice = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const resourceId = scheduleKind === "song" ? selectedSong?.id : selectedQueue?.id;
    if (!resourceId || !scheduleAt) return;
    let notificationOptIn = false;
    if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    notificationOptIn = typeof Notification !== "undefined" && Notification.permission === "granted";
    updateState(scheduleLocalItem(state, { kind: scheduleKind, resourceId, dueAt: new Date(scheduleAt).toISOString(), note: scheduleNote.trim() || undefined, notificationOptIn }), "Scheduled a local practice reminder", "schedule");
    setScheduleAt(""); setScheduleNote(""); setStatus(notificationOptIn ? "Local reminder scheduled with browser notification permission." : "Local reminder scheduled; browser notifications remain off.");
  };
  const saveImportedCalendarEvents = (incoming: LibraryCareEvent[]) => {
    if (incoming.length === 0) return;
    const care = normalizeLibraryCare(state.libraryCare);
    updateState({ ...state, libraryCare: normalizeLibraryCare({ ...care, events: [...incoming, ...care.events].slice(0, 200) }) }, "Imported local calendar events");
  };

  const toggleArchiveSelected = () => {
    if (!selectedSong || !permissions.canEditSongs) { setStatus("Your local role cannot archive songs."); return; }
    const archived = !isArchivedSong(selectedSong);
    updateState(archiveSong(state, selectedSong.id, archived), `${archived ? "Archived" : "Unarchived"} ${selectedSong.title}`, "archive");
    setStatus(`${selectedSong.title} ${archived ? "archived" : "restored"}. Historic practice remains available.`);
  };

  const previewVariation = (variation: LibrarySong["variations"][number]) => {
    if (typeof window === "undefined") return;
    const audio = new AudioContext(); playVariationPreview(variation, audio); window.setTimeout(() => void audio.close(), Math.max(1200, variation.pattern.split(/\s+/).length * (60000 / variation.bpm) + 300));
  };

  const updatePreference = (preference: "largePrint" | "handsFree" | "simplifyMode") => {
    const nextValue = !state.preferences[preference]; updateState(setLibraryPreference(state, { [preference]: nextValue }));
  };

  const saveOnboarding = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const dashboardCards: SongDashboardCard[] = onboardingGoal === "learn-songs" ? ["next", "resume", "week"] : onboardingGoal === "build-technique" ? ["due", "next", "week"] : ["resume", "health", "next"];
    updateState(setLibraryPreference(state, { onboarding: { instrument: onboardingInstrument, goal: onboardingGoal, completedAt: new Date().toISOString() }, dashboardCards }), "Completed Song Library setup");
    setInstrument(onboardingInstrument);
    setStatus("Setup saved. Your dashboard and filters are ready to use.");
  };

  const toggleDashboardCard = (card: SongDashboardCard, visible: boolean) => {
    const cards = state.preferences.dashboardCards;
    if (!visible && cards.length === 1 && cards[0] === card) { setStatus("Keep at least one dashboard card visible."); return; }
    const next = visible ? [...cards, card] : cards.filter((item) => item !== card);
    updateState(setLibraryPreference(state, { dashboardCards: [...new Set(next)].slice(0, 5) }), "Updated dashboard layout");
  };

  const moveDashboardCard = (card: SongDashboardCard, direction: -1 | 1) => {
    const cards = [...state.preferences.dashboardCards];
    const index = cards.indexOf(card);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= cards.length) return;
    [cards[index], cards[target]] = [cards[target], cards[index]];
    updateState(setLibraryPreference(state, { dashboardCards: cards }), "Reordered dashboard cards");
  };

  const toggleFamiliarChord = (chord: string) => {
    const familiarChords = state.preferences.familiarChords.includes(chord)
      ? state.preferences.familiarChords.filter((item) => item !== chord)
      : [...state.preferences.familiarChords, chord].slice(-64);
    updateState(setLibraryPreference(state, { familiarChords }), "Updated familiar chord vocabulary", "practice");
  };

  const savePracticeOutcome = (outcome: SongPracticeOutcome) => {
    if (!selectedSong) return;
    updateState(recordPracticeOutcome(state, selectedSong.id, outcome), "Logged a quick practice outcome", "practice");
    setStatus(`${selectedSong.title}: noted as ${outcome === "needs-work" ? "needing more work" : outcome === "easier" ? "feeling easier" : "about the same"}.`);
  };

  const savePracticeWrapUp = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSong) return;
    const minutes = Math.max(1, Math.min(240, Math.round(Number(sessionMinutes) || 15)));
    const outcomeText = sessionOutcome === "easier" ? "This felt easier today." : sessionOutcome === "needs-work" ? "This still needs more work." : "This felt about the same today.";
    let next = recordPracticeSession(state, selectedSong.id, minutes * 60_000, 0);
    next = recordPracticeOutcome(next, selectedSong.id, sessionOutcome);
    next = addJournalEntry(next, {
      songId: selectedSong.id,
      sectionId: sessionSectionId || undefined,
      improvement: sessionImprovement.trim() || outcomeText,
      breakdown: sessionBreakdown.trim(),
      nextStep: sessionNextStep.trim() || undefined,
    });
    if (!updateState(next, `Logged ${minutes} minutes of ${selectedSong.title} practice`, "practice")) return;
    setSessionImprovement("");
    setSessionBreakdown("");
    setSessionNextStep("");
    setStatus(`${minutes}-minute wrap-up saved. Your outcome updates practice priorities; the next recommendation is ready below.`);
  };

  const checkOfflineReadiness = async () => {
    if (checkingOffline) return;
    setCheckingOffline(true);
    setOfflineAuditStatus("Checking local media keys and browser storage…");
    try {
      const result = await inspectLocalMediaAvailability(state.recordings.map((item) => item.id), state.backingTracks.map((item) => item.id));
      setOfflineAudit(result);
      const missing = result.recordings.missingIds.length + result.backingTracks.missingIds.length;
      setOfflineAuditStatus(missing ? `${missing} referenced audio item${missing === 1 ? " is" : "s are"} not stored on this device.` : "All referenced recordings and backing tracks are available on this device.");
    } catch {
      setOfflineAuditStatus("Local audio storage could not be checked in this browser.");
    } finally {
      setCheckingOffline(false);
    }
  };

  function updateSongDisplay<K extends keyof SongDisplayPreferences>(key: K, value: SongDisplayPreferences[K]) {
    if (!selectedSong) return;
    updateState({ ...state, preferences: { ...state.preferences, songDisplays: { ...state.preferences.songDisplays, [selectedSong.id]: { ...selectedDisplay, [key]: value } } } }, "Updated this song's display preferences");
  }

  const updateManualSection = (index: number, field: "title" | "chords" | "lyrics" | "tab", value: string) => setManualSections((sections) => sections.map((section, sectionIndex) => sectionIndex === index ? { ...section, [field]: value } : section));

  const applySearchBuilder = () => {
    const first = builderFirstTerm.trim();
    const second = builderSecondTerm.trim();
    if (!first || !second) return;
    setQuery(builderOperator === "OR" ? `${JSON.stringify(first)} OR ${JSON.stringify(second)}` : `${JSON.stringify(first)} ${JSON.stringify(second)}`);
    setActiveView("browse");
    setStatus(builderOperator === "OR" ? "Search builder applied: either phrase may match." : "Search builder applied: both phrases must match.");
  };

  const saveManualArrangementTemplate = () => {
    if (!permissions.canEditSongs) return;
    const name = arrangementTemplateName.trim();
    if (!name) return;
    const existing = arrangementTemplates.find((template) => template.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existing && !window.confirm(`Replace the saved template “${existing.name}” with this layout?`)) return;
    const next = saveSongArrangementTemplate(arrangementTemplates, { name, key: manualKey, timeSignature: manualMeter, bpm: Number(manualBpm), sections: manualSections });
    setArrangementTemplates(next);
    setSelectedArrangementTemplateId(next[0]?.id ?? "");
    setArrangementTemplateName("");
    setStatus(`Saved “${name.slice(0, 80)}” as a browser-local arrangement template.`);
  };

  const applyManualArrangementTemplate = (template: SongArrangementTemplate) => {
    setManualKey(template.key);
    setManualMeter(template.timeSignature);
    setManualBpm(String(template.bpm));
    setManualSections(template.sections.map((section) => ({ ...section })));
    setStatus(`Applied “${template.name}” to the manual song editor. Review its text before saving a song.`);
  };

  const startRecording = async () => {
    if (!selectedSong || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) { setRecordingStatus("Audio recording is unavailable in this browser."); return; }
    try {
      const songForRecording = selectedSong; const sectionForRecording = practiceSection?.id; const tempoForRecording = practiceVariation?.bpm ?? selectedSong.bpm; const meterForRecording = practiceVariation?.timeSignature ?? selectedSong.timeSignature; const includeChordReview = scoreChordReview;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const recorder = new MediaRecorder(stream); const chunks: Blob[] = []; const startedAt = Date.now();
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const id = `recording-${crypto.randomUUID()}`; const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" }); await saveRecording(id, blob);
        const chordReview = includeChordReview ? await analyzeRecordingChordFeedback(songForRecording, sectionForRecording, tempoForRecording, meterForRecording, blob).catch(() => undefined) : undefined;
        const analysis = chordReview?.analysis ?? await analyzeRecording(blob, 96, tempoForRecording).catch(() => ({ peaks: [], onsetMs: [], durationMs: Date.now() - startedAt, tempoDriftPercent: 0, timingConsistencyPercent: 0, analysisNote: "Analysis unavailable for this recording." }));
        const measureFeedback = reviewRecordingByMeasure(songForRecording, sectionForRecording, analysis.onsetMs ?? [], analysis.durationMs, analysis.peaks, tempoForRecording);
        const current = readSongLibraryState();
        const recordingMeta = { id, songId: songForRecording.id, sectionId: sectionForRecording, durationMs: analysis.durationMs, mimeType: blob.type, waveform: analysis.peaks, measureFeedback, chordFeedback: chordReview?.evidence, chordAccuracyScore: chordReview?.score, chordAnalysisNote: chordReview?.note, tempoBpm: tempoForRecording, tempoDriftPercent: analysis.tempoDriftPercent, timingConsistencyPercent: analysis.timingConsistencyPercent, analysisNote: analysis.analysisNote, createdAt: new Date().toISOString() };
        updateState({ ...current, recordings: [recordingMeta, ...current.recordings] }, "Saved local recording with measure feedback", "practice");
        setRecordingStatus(chordReview ? `Recording saved locally. ${chordReview.note}` : includeChordReview ? "Recording saved locally; chord review was skipped because no written chord progression was available, the file exceeded the local review limit, or analysis was unavailable. Timing feedback is still saved." : measureFeedback.some((item) => item.mode === "score-aligned") ? "Recording saved locally; score-aligned measure timing is ready to review." : "Recording saved locally; activity-by-measure map is ready to review.");
      };
      recorder.start(); setRecording(recorder); setRecordingStatus("Recording…");
    } catch { setRecordingStatus("Microphone permission was not granted."); }
  };

  const stopRecording = () => { recording?.stop(); setRecording(null); };
  const reviewSavedRecordingChords = async (recordID: string) => {
    const record = state.recordings.find((item) => item.id === recordID);
    const song = allSongs.find((item) => item.id === record?.songId);
    if (!record || !song) return;
    setRecordingStatus("Analyzing up to 16 beats locally; audio will not be uploaded.");
    const blob = await loadRecording(recordID);
    if (!blob) { setRecordingStatus("Recording is unavailable for review."); return; }
    try {
      const review = await analyzeRecordingChordFeedback(song, record.sectionId, record.tempoBpm ?? song.bpm, song.timeSignature, blob);
      if (!review) { setRecordingStatus("No written chord progression was available, or the recording exceeds the 25 MB review limit."); return; }
      const latest = readSongLibraryState();
      updateState({ ...latest, recordings: latest.recordings.map((item) => item.id === recordID ? { ...item, chordFeedback: review.evidence, chordAccuracyScore: review.score, chordAnalysisNote: review.note } : item) }, `Reviewed chord evidence for ${song.title}`, "practice");
      setRecordingStatus(review.note);
    } catch (error) { setRecordingStatus(error instanceof Error ? `Chord review unavailable: ${error.message}` : "Chord review was unavailable."); }
  };
  const playRecording = async (id: string) => { const blob = await loadRecording(id); if (!blob) { setRecordingStatus("Recording is unavailable."); return; } recordingAudio.current?.pause(); const url = URL.createObjectURL(blob); const audio = new Audio(url); recordingAudio.current = audio; setPlayingRecording(id); audio.onended = () => { URL.revokeObjectURL(url); setPlayingRecording(null); }; await audio.play(); };
  const removeRecording = async (id: string) => { await deleteRecording(id); updateState({ ...state, recordings: state.recordings.filter((record) => record.id !== id) }); };
  const trimSavedRecording = async (recordID: string) => { const record = state.recordings.find((item) => item.id === recordID); const draft = trimDraft[recordID]; if (!record || !draft) return; const blob = await loadRecording(recordID); if (!blob) return; const trimmed = await trimAudioRecording(blob, draft.start, draft.end); await saveRecording(recordID, trimmed); const analysis = await analyzeRecording(trimmed, 96, record.tempoBpm ?? practiceVariation?.bpm); const recordingSong = allSongs.find((item) => item.id === record.songId); const measureFeedback = recordingSong ? reviewRecordingByMeasure(recordingSong, record.sectionId, analysis.onsetMs, analysis.durationMs, analysis.peaks, record.tempoBpm ?? practiceVariation?.bpm) : record.measureFeedback; updateState({ ...state, recordings: state.recordings.map((item) => item.id === recordID ? { ...item, durationMs: analysis.durationMs, waveform: analysis.peaks, measureFeedback, chordFeedback: undefined, chordAccuracyScore: undefined, chordAnalysisNote: record.chordFeedback ? "Trimming changed the audio window. Run the optional chord review again to refresh these estimates." : undefined, tempoDriftPercent: analysis.tempoDriftPercent, timingConsistencyPercent: analysis.timingConsistencyPercent, analysisNote: analysis.analysisNote, trimStartMs: draft.start, trimEndMs: draft.end, mimeType: trimmed.type } : item) }); setRecordingStatus("Recording trimmed and its measure map re-analyzed. Old chord estimates were cleared."); };
  const makeRecommendedQueue = () => { if (!permissions.canArrange) { setStatus("Your local role cannot create practice queues."); return; } const queue = recommendQueue({ ...state, songs: allSongs }, "Smart practice plan"); updateState({ ...state, practiceQueues: [...state.practiceQueues, queue] }); setQueueId(queue.id); setStatus("Balanced weak sections, new songs, and due reviews into a smart plan."); };
  const retrySource = (url: string) => { setStatus("Checking source…"); void retrySourceHealth(url).then(({ health, history }) => { const nextHealth = mergeSourceHealthStatus(state.sourceHealth.find((item) => item.url === url), health); updateState({ ...state, sourceHealth: [...state.sourceHealth.filter((item) => item.url !== url), nextHealth] }); setStatus(`${health.status === "online" ? "Source is available" : "Source unavailable"} · ${history.length} attempt(s).`); }); };
  const confirmSourceMetadata = (song: LibrarySong) => {
    if (!song.sourceUrl) return;
    const next = recordSourceMetadataSnapshot(state, song.sourceUrl, song.title, song.artist);
    if (next === state) { setStatus("Could not save the source metadata snapshot; verify the URL and song fields."); return; }
    updateState(next, `Saved a user-verified source metadata snapshot for ${song.title}`);
  };
  const openSearchResult = (item: SongLibrarySearchResult) => {
    setEntitySearchOpen(false);
    if (item.setlistId) { setConcertSetlistId(item.setlistId); setTimerSetlistId(item.setlistId); setActiveView("setlists"); }
    else if (item.queueId) { setQueueId(item.queueId); setActiveView("practice"); }
    else if (item.collectionId) { setLibraryId(item.collectionId); setActiveView("browse"); }
    else if (item.songId) {
      const song = allSongs.find((candidate) => candidate.id === item.songId);
      if (song) { setSelectedId(song.id); setSelectedVariationId(song.variations[0]?.id ?? ""); setPracticeSectionId(song.sections[0]?.id ?? ""); }
      setActiveView("browse");
    } else setActiveView(item.kind === "draft" ? "manage" : "browse");
    setStatus(`Opened ${item.kind}: ${item.title}.`);
  };
  const openInboxAction = (item: SongLibraryInboxAction) => {
    setActionInboxOpen(false);
    if (item.kind === "sync") { window.location.href = "/song-library/conflicts"; return; }
    if (item.setlistId) { setConcertSetlistId(item.setlistId); setTimerSetlistId(item.setlistId); setActiveView("setlists"); }
    else if (item.queueId) { setQueueId(item.queueId); setActiveView("practice"); }
    else if (item.songId) {
      const song = allSongs.find((candidate) => candidate.id === item.songId);
      if (song) { setSelectedId(song.id); setSelectedVariationId(song.variations[0]?.id ?? ""); setPracticeSectionId(song.sections[0]?.id ?? ""); }
      setActiveView("browse");
    } else setActiveView("manage");
    setStatus(`Opened inbox item: ${item.title}.`);
  };
  const shareLibrary = () => { const library = state.collections.find((collection) => collection.id === libraryId); const accountID = window.prompt("Account email or ID to invite"); if (!library || !accountID) return; const role = window.prompt("Permission: viewer, commenter, arranger, setlist-manager, or editor", "viewer") as Exclude<SongLibraryState["sharedAccess"][number]["role"], "owner"> | null; if (!role || !["viewer", "commenter", "arranger", "setlist-manager", "editor"].includes(role)) return; const scope = window.prompt("Share library, selected song, or selected queue", "library"); if (scope === "song" && selectedSong) { updateState(setResourcePermission(state, "song", selectedSong.id, accountID, role), `Shared ${selectedSong.title} with ${role}`); setStatus(`Invited ${accountID} to ${selectedSong.title}.`); } else if (scope === "queue" && selectedQueue) { updateState(setResourcePermission(state, "queue", selectedQueue.id, accountID, role), `Shared ${selectedQueue.name} with ${role}`); setStatus(`Invited ${accountID} to ${selectedQueue.name}.`); } else { updateState(setLibraryPermission(state, library.id, accountID, role), `Shared ${library.name} with ${role}`); setStatus(`Invited ${accountID} to ${library.name}.`); } };

  const addQueue = () => {
    if (!permissions.canArrange) { setStatus("Your local role cannot edit practice queues."); return; }
    if (queueId !== "All" && selectedSong) {
      const existingQueue = state.practiceQueues.find((queue) => queue.id === queueId);
      if (existingQueue && !existingQueue.songIds.includes(selectedSong.id)) {
        updateState({ ...state, practiceQueues: state.practiceQueues.map((queue) => queue.id === queueId ? { ...queue, songIds: [...queue.songIds, selectedSong.id], updatedAt: new Date().toISOString() } : queue) }); setStatus(`Added ${selectedSong.title} to ${existingQueue.name}.`); return;
      }
    }
    const name = window.prompt("Name this practice queue", "Today's practice")?.trim(); if (!name) return;
    const now = new Date().toISOString(); const queue = { id: `queue-${crypto.randomUUID()}`, name, songIds: selectedSong ? [selectedSong.id] : [], createdAt: now, updatedAt: now, targetDurationMinutes: 30 };
    updateState({ ...state, practiceQueues: [...state.practiceQueues, queue] }); setQueueId(queue.id); setStatus(`Created ${name}.`);
  };

  const moveQueueSong = (queueID: string, songID: string, direction: -1 | 1) => {
    if (!permissions.canArrange) return;
    const queue = state.practiceQueues.find((item) => item.id === queueID); if (!queue) return; const index = queue.songIds.indexOf(songID); const target = index + direction; if (index < 0 || target < 0 || target >= queue.songIds.length) return;
    const songIds = [...queue.songIds]; [songIds[index], songIds[target]] = [songIds[target], songIds[index]];
    updateState({ ...state, practiceQueues: state.practiceQueues.map((item) => item.id === queueID ? { ...item, songIds, updatedAt: new Date().toISOString() } : item) });
  };

  const saveResume = (queue: typeof state.practiceQueues[number], songID: string) => updateState(saveQueueResumePoint(state, { queueId: queue.id, songId: songID, variationId: selectedVariation?.id }));
  const completeSelectedQueue = () => { const queue = state.practiceQueues.find((item) => item.id === queueId); if (queue) { const path = state.practicePaths.find((item) => queue.name.startsWith(item.name)); const progressed = path ? recordPracticePathProgress(state, path.templateId, queue.songIds) : state; updateState(finishQueue(progressed, queue, selectedSong?.id), "Completed a practice queue", "practice"); setStatus("Queue completed. Your weekly goal was updated."); } };
  const saveAnnotation = (event: React.FormEvent<HTMLFormElement>, sectionId: string) => { event.preventDefault(); if (!annotationDraft.body.trim()) return; updateState(addSongAnnotation(state, { songId: selectedSong?.id ?? "", sectionId, body: annotationDraft.body.trim(), marker: { chord: annotationDraft.chord.trim() || undefined, measure: annotationDraft.measure ? Number(annotationDraft.measure) : undefined } })); setAnnotationDraft({ sectionId: "", body: "", chord: "", measure: "" }); setStatus("Personal annotation saved to this section."); };
  const saveBookmark = (event: React.FormEvent<HTMLFormElement>, fallbackSectionId: string) => { event.preventDefault(); if (!selectedSong || !bookmarkLabel.trim()) return; const sectionId = bookmarkSectionId || fallbackSectionId; updateState(addSectionBookmark(state, { songId: selectedSong.id, sectionId, label: bookmarkLabel, note: bookmarkNote, marker: { measure: bookmarkMeasure ? Number(bookmarkMeasure) : undefined, beat: bookmarkBeat ? Number(bookmarkBeat) : undefined, chord: bookmarkChord || undefined, lyric: bookmarkLyric || undefined } }), "Saved a section bookmark", "practice"); setBookmarkLabel(""); setBookmarkNote(""); setBookmarkMeasure(""); setBookmarkBeat(""); setBookmarkChord(""); setBookmarkLyric(""); setStatus("Bookmark saved at the selected measure and beat."); };
  const saveVoicingPreference = (mode: SongVoicingMode) => { if (!selectedSong) return; setVoicingMode(mode); updateState(setSongVoicingPreference(state, { songId: selectedSong.id, variationId: selectedVariation?.id, mode }), "Saved chord-voicing preference", "practice"); };
  const saveChordShapePreference = (preference: Parameters<typeof setChordShapeComfort>[1]) => updateState(setChordShapeComfort(state, preference), "Updated personal chord-shape comfort", "practice");
  const saveEquipment = () => { if (!selectedSong) return; updateState(upsertSongEquipmentNotes(state, { songId: selectedSong.id, ...equipmentDraft }), "Saved bounded equipment notes", "practice"); setStatus("Equipment notes saved locally."); };
  const saveRecordingTarget = () => { if (!selectedSong) return; updateState(upsertSongRecordingTarget(state, { songId: selectedSong.id, variationId: selectedVariation?.id, targetBpm: targetBpm ? Number(targetBpm) : undefined, referenceLabel }), "Saved recording target metadata", "practice"); setStatus("Target/reference metadata saved. Comparisons remain heuristic."); };
  const createTemplateQueue = (minutes: typeof PRACTICE_TIME_TEMPLATES[number]) => { if (!permissions.canArrange) return; const queue = buildPracticeTemplateQueue(state, allSongs, minutes); updateState({ ...state, practiceQueues: [queue, ...state.practiceQueues.filter((item) => item.id !== queue.id)].slice(0, 100) }, `Created ${minutes}-minute due-first template`, "practice"); setQueueId(queue.id); setStatus(`${minutes}-minute template created: due reviews first, then weak and new songs.`); };
  const startAudition = () => { if (!selectedSong) return; setAuditionPrompt(createAuditionPrompt(selectedSong, Math.floor(Math.random() * Math.max(1, selectedSong.sections.length)))); setStatus("Audition prompt ready. Reveal the answer whenever you want."); };
  const createFamily = () => { const name = window.prompt("Song family name", "Acoustic set"); if (!name?.trim()) return; updateState(createSongFamily(state, { name, tags: tagValue !== "All" ? [tagValue] : [], songIds: selectedSong ? [selectedSong.id] : [] }), "Created a song family", "practice"); setStatus("Song family created with bounded membership."); };
  const saveComment = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!selectedSong || !commentDraft.trim() || viewerMode || !permissions.canComment) return; updateState(addCollaboratorComment(state, { songId: selectedSong.id, sectionId: annotationDraft.sectionId || undefined, threadId: commentEventId || undefined, body: commentDraft.trim(), authorId: "local-player", role: state.preferences.localRole })); setCommentDraft(""); };
  const createSetlist = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!permissions.canManageSetlists) return; const sourceQueue = selectedQueue; const entries = (sourceQueue?.songIds ?? (selectedSong ? [selectedSong.id] : [])).map((songId) => { const song = allSongs.find((item) => item.id === songId); const variation = song?.variations[0]; return { songId, variationId: variation?.id, capo: variation?.capo ?? 0, tuningId: variation?.tuningId ?? "standard", changeNotes: setlistChangeNotes.trim() || undefined }; }); if (!entries.length) return; const now = new Date().toISOString(); const setlist = { id: `setlist-${crypto.randomUUID()}`, name: setlistName.trim() || "Live set", targetDurationMinutes: Math.max(5, Number(setlistDuration) || 45), entries, transitionBreakSeconds: Math.max(0, Math.min(600, Number(setlistBreakSeconds) || 30)), createdAt: now, updatedAt: now }; updateState({ ...state, setlists: [setlist, ...state.setlists] }, `Created setlist: ${setlist.name}`); setStatus(`Setlist ready · ${entries.length} songs · ${setlist.targetDurationMinutes} min target.`); };
  const launchSetlist = (setlist: SongLibraryState["setlists"][number]) => { const first = setlist.entries[0]; const song = allSongs.find((item) => item.id === first?.songId); if (!first || !song) return; const resolved = resolveSetlistSongVersion(song, first); setConcertSetlistId(setlist.id); window.location.href = `/songs?songId=${encodeURIComponent(song.id)}&variationId=${encodeURIComponent(first.variationId ?? song.variations[0]?.id ?? "")}&tempo=${resolved.tempo}&capo=${resolved.capo}&tuning=${encodeURIComponent(resolved.tuningId)}&simplify=${resolved.simplifiedFallback ? "1" : "0"}&setlistId=${encodeURIComponent(setlist.id)}`; };
  const exportPreset = async () => {
    if (!selectedSong) return;
    const report = await reviewSongPresetRoundTrip(selectedSong, presetFormat, licensedMusicXml);
    setPresetRoundTrip({ songId: selectedSong.id, format: presetFormat, licensed: licensedMusicXml, report });
    setStatus(report.allowed ? report.faithful ? "Export review passed for the supported fields. Check the listed metadata omissions before downloading." : "Export prepared with round-trip differences. Review them before downloading." : report.warnings[0] ?? "Export is not available.");
  };
  const downloadReviewedPreset = async () => {
    if (!selectedSong) return;
    const matchesCurrent = presetRoundTrip?.songId === selectedSong.id && presetRoundTrip.format === presetFormat && presetRoundTrip.licensed === licensedMusicXml;
    if (!matchesCurrent) { await exportPreset(); setStatus("Review refreshed for the current song and format. Check it before downloading."); return; }
    const report = presetRoundTrip.report;
    if (!report.allowed || !report.text) { setStatus(report.warnings[0] ?? "Export is not available."); return; }
    const extension = presetFormat === "musicxml" ? "musicxml" : presetFormat === "chordpro" ? "pro" : "txt";
    const url = URL.createObjectURL(new Blob([report.text], { type: presetFormat === "musicxml" ? "application/vnd.recordare.musicxml+xml" : "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${selectedSong.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.${extension}`; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`${presetFormat} preset exported after review.`);
  };
  const importPreset = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || (presetFormat === "musicxml" && !licensedMusicXml)) { setStatus("MusicXML import requires confirming that you have a license for the file."); return; }
    if (file.size > 5 * 1024 * 1024) { setStatus("Preset files must be 5 MB or smaller."); event.target.value = ""; return; }
    void file.text().then(async (text) => {
      if (presetFormat === "musicxml") {
        const parser = await import("../../lib/songLibraryMusicXML");
        return parser.parseSongMusicXML(text, "Licensed MusicXML import");
      }
      return { ...parseSongPreset(text, presetFormat, presetFormat + " preset"), composition: undefined, rights: undefined };
    }).then((parsed) => {
      const composition = parsed.composition;
      const rights = parsed.rights;
      const song = createManualSong({ title: parsed.title, artist: parsed.artist, key: composition?.key ?? "C", timeSignature: composition?.timeSignature ?? "4/4", bpm: composition?.bpm ?? 90, chords: parsed.sections.flatMap((section) => section.blocks.flatMap((block) => block.chords ?? [])), lyrics: parsed.sections.flatMap((section) => section.blocks.flatMap((block) => block.text ?? "")).join("\n") });
      const imported = { ...song, ...parsed, id: song.id, origin: "imported" as const, importedAt: new Date().toISOString(), rights: rights ?? { status: "user-provided" as const, evidence: "Imported text preset; verify rights before sharing." } };
      updateState({ ...state, songs: [...state.songs, imported] }); setStatus("Preset imported locally with score measures and supported metadata.");
    }).catch((error) => setStatus(error instanceof Error ? error.message : "That preset could not be imported."));
    event.target.value = "";
  };

  const buildManualSongDraft = () => {
    const song = createManualSong({ title: manualTitle, artist: manualArtist, key: manualKey, timeSignature: manualMeter, bpm: Math.max(40, Math.min(240, Number(manualBpm) || 90)), chords: manualChords.split(/[,\s]+/).map((chord) => chord.trim()).filter(Boolean), lyrics: manualLyrics });
    const sections = manualSections.map((section, index) => ({
      id: `${song.id}-section-${index + 1}`,
      title: section.title.trim() || `Section ${index + 1}`,
      blocks: [
        { type: "chords" as const, chords: section.chords.split(/[,\s]+/).map((chord) => chord.trim()).filter(Boolean) },
        ...(section.lyrics.trim() ? [{ type: "lyrics" as const, text: section.lyrics.trim() }] : []),
        ...(section.tab.trim() ? [{ type: "tab" as const, lines: section.tab.split("\n") }] : []),
      ],
    }));
    return { ...song, sections };
  };
  const reviewManualSongDraft = () => {
    const issues = auditSongArrangement(buildManualSongDraft());
    setManualAuditIssues(issues);
    setStatus(issues.length ? `Draft review found ${issues.length} item${issues.length === 1 ? "" : "s"} to check. You can still save it.` : "Draft review passed the local structure checks.");
  };

  const saveManualSong = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!permissions.canEditSongs) { setStatus("Your local role cannot create songs."); return; }
    const song = buildManualSongDraft();
    const next = { ...state, songs: [...state.songs, song] };
    const practiced = recordSongPractice(next, song.id, song.variations[0]?.id);
    updateState(practiced); setSelectedId(song.id); setSelectedVariationId(song.variations[0]?.id ?? ""); setManualTitle(""); setManualArtist(""); setManualChords(""); setManualLyrics(""); setManualSections([{ title: "Verse", chords: "", lyrics: "", tab: "" }]); setStatus("Created a custom song on this device.");
  };

  const exportLibrary = async () => {
    try {
      const payload = await createIntegrityBackup(state);
      const url = URL.createObjectURL(new Blob([payload], { type: "application/json" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "chord-hero-song-library.json"; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("SHA-256 checksummed backup exported.");
    } catch { setStatus("Backup export failed; this browser does not provide secure checksum support."); }
  };

  const exportEncryptedLibrary = async () => { const password = window.prompt("Create a password for this encrypted backup"); if (!password) return; const payload = await encryptLibraryBackup(state, password); const url = URL.createObjectURL(new Blob([payload], { type: "application/json" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "chord-hero-encrypted-library.json"; anchor.click(); URL.revokeObjectURL(url); setStatus("Encrypted backup exported. Keep the password safe."); };

  const importLibrary = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    if(file.size>10_000_000){setStatus("Backup exceeds 10 MB.");event.target.value="";return;}
    void file.text().then(async text=>{const checked=await readIntegrityBackup(JSON.parse(text));const issues=inspectBackup(checked.state);if(issues.length)throw new Error(issues.join(" "));const compatibility=inspectBackupCompatibility(checked.state);return {imported:migrateSongLibraryState(checked.state),integrity:checked.integrity,compatibility};}).then(({imported,integrity,compatibility})=>prepareRestorePreview(imported,integrity,compatibility)).catch(error=>setStatus(error instanceof Error?error.message:"That backup could not be reviewed."));
    event.target.value = "";
  };

  const prepareRestorePreview = (imported: SongLibraryState, integrity: "verified" | "legacy", compatibility = inspectBackupCompatibility(imported), mediaAssets: OfflineMediaAsset[] = []) => {
    const existing = allSongs;
    const exact = imported.songs.filter((song) => existing.some((item) => item.id === song.id && JSON.stringify(item) === JSON.stringify(song))).length;
    const conflictingIds = imported.songs.filter((song) => existing.some((item) => item.id === song.id && JSON.stringify(item) !== JSON.stringify(song))).map((song) => song.title);
    const titleArtistMatches = imported.songs.filter((song) => existing.some((item) => item.id !== song.id && item.title.trim().toLocaleLowerCase() === song.title.trim().toLocaleLowerCase() && item.artist.trim().toLocaleLowerCase() === song.artist.trim().toLocaleLowerCase())).map((song) => song.title + " · " + song.artist);
    const newSongs = imported.songs.filter((song) => !existing.some((item) => item.id === song.id || item.title.trim().toLocaleLowerCase() === song.title.trim().toLocaleLowerCase() && item.artist.trim().toLocaleLowerCase() === song.artist.trim().toLocaleLowerCase())).length;
    setRestorePreview({ imported, integrity, ...compatibility, audioMetadataCount: imported.backingTracks.length, localVideoReferenceCount: imported.videoReferences.filter((reference) => reference.source === "local-reference").length, newSongs, exactSongMatches: exact, conflictingIds, titleArtistMatches, mediaAssets });
    setStatus(mediaAssets.length ? "Full archive validated, including selected media. Review the restore before merging." : "Backup reviewed. Choose whether to merge it; existing data wins on conflicts.");
  };
  const confirmBackupRestore = () => {
    const preview = restorePreview;
    if (!preview) return;
    void (async () => {
      const songs = preview.imported.songs.filter((importedSong) => !BUNDLED_SONGS.some((bundled) => bundled.id === importedSong.id || bundled.title.trim().toLocaleLowerCase() === importedSong.title.trim().toLocaleLowerCase() && bundled.artist.trim().toLocaleLowerCase() === importedSong.artist.trim().toLocaleLowerCase()));
      const merged = mergeRestoredLibrary(state, { ...preview.imported, songs });
      const stagedKeys: string[] = [];
      const matchesMetadata = (asset: OfflineMediaAsset) => {
        const record = asset.record;
        if (record.kind === "recording") { const item = merged.recordings.find((value) => value.id === record.id); return Boolean(item && item.songId === record.songId && item.mimeType === record.mimeType && item.durationMs === record.recording?.durationMs && item.createdAt === record.recording?.createdAt); }
        if (record.kind === "backing-track") { const item = merged.backingTracks.find((value) => value.id === record.id); return Boolean(item && item.songId === record.songId && item.mimeType === record.mimeType && item.sizeBytes === record.sizeBytes && item.name === record.backingTrack?.name); }
        const item = merged.videoReferences.find((value) => value.id === record.id && value.source === "local-reference");
        return Boolean(item && item.songId === record.songId && item.localMimeType === record.mimeType && item.title === record.videoReference?.title);
      };
      try {
        for (const asset of preview.mediaAssets ?? []) {
          if (!matchesMetadata(asset)) continue;
          const { record, blob } = asset;
          const storageKey = record.kind === "recording" ? record.id : `${record.kind === "backing-track" ? "backing-track" : "video-reference"}:${record.id}`;
          if (await loadRecording(storageKey)) continue;
          await saveRecording(storageKey, blob);
          stagedKeys.push(storageKey);
        }
        const completed = updateState(merged, "Merged complete library archive", "import");
        if (!completed) { await Promise.all(stagedKeys.map((key) => deleteRecording(key))); return; }
        const restoredMediaCount = stagedKeys.length;
        setRestorePreview(null);
        setStatus(`Archive merged safely. ${restoredMediaCount} media file(s) restored; existing records and files were left untouched.`);
      } catch (error) {
        await Promise.all(stagedKeys.map((key) => deleteRecording(key).catch(() => undefined)));
        setStatus(error instanceof Error ? `Archive restore was rolled back: ${error.message}` : "Archive restore failed and staged media was removed.");
      }
    })();
  };
  const reviewFullArchive = (archive: ParsedFullLibraryArchive) => prepareRestorePreview(archive.state, archive.integrity, inspectBackupCompatibility(archive.state), archive.assets);
  const importEncryptedLibrary = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; const password = window.prompt("Password for encrypted backup"); if (!password) return; void file.text().then((payload) => decryptLibraryBackup(payload, password)).then((imported) => prepareRestorePreview(imported,"verified",inspectBackupCompatibility(imported))).catch(() => setStatus("Could not decrypt that backup.")); event.target.value = ""; };

  const createLibrary = () => {
    if (!permissions.canEditSongs) { setStatus("Your local role cannot create libraries."); return; }
    const name = window.prompt("Name your song library", "My practice songs")?.trim();
    if (!name) return;
    const now = new Date().toISOString();
    const collection = { id: `library-${crypto.randomUUID()}`, name, description: "A personal song collection", songIds: [], createdAt: now, updatedAt: now };
    updateState({ ...state, collections: [...state.collections, collection] });
    setLibraryId(collection.id);
    setStatus(`Created ${name}.`);
  };

  const captureSearchFilters = (): SongSavedSearch["filters"] => ({ difficulty, key, meter, technique, instrument, libraryId, sortBy, originFilter, lockedFilter, queueId, tagGroup, tagValue, customFieldFilter, customFieldValue, libraryTagFilter, vocalLowFilter, vocalHighFilter, changedFilter, favoritesOnly, showArchived, quickFilter });
  const saveCurrentSearch = () => {
    const name = window.prompt("Name this saved search", query.trim() || "My smart library")?.trim();
    if (!name) return;
    const now = new Date().toISOString();
    const savedSearch: SongSavedSearch = { id: `saved-search-${crypto.randomUUID()}`, name: name.slice(0, 80), query: query.slice(0, 240), filters: captureSearchFilters(), createdAt: now, updatedAt: now };
    updateState({ ...state, savedSearches: [savedSearch, ...state.savedSearches].slice(0, 100) }, `Saved search “${savedSearch.name}”`);
  };
  const applySavedSearch = (saved: SongSavedSearch) => {
    const filters = saved.filters;
    setQuickFilter(filters.quickFilter ?? "all");
    setQuery(saved.query); setDifficulty(filters.difficulty); setKey(filters.key); setMeter(filters.meter); setTechnique(filters.technique); setInstrument(filters.instrument); setLibraryId(filters.libraryId); setSortBy(filters.sortBy); setOriginFilter(filters.originFilter); setLockedFilter(filters.lockedFilter); setQueueId(filters.queueId); setTagGroup(filters.tagGroup); setTagValue(filters.tagValue); setCustomFieldFilter(filters.customFieldFilter); setCustomFieldValue(filters.customFieldValue); setLibraryTagFilter(filters.libraryTagFilter); setVocalLowFilter(filters.vocalLowFilter); setVocalHighFilter(filters.vocalHighFilter); setChangedFilter(filters.changedFilter); setFavoritesOnly(filters.favoritesOnly); setShowArchived(filters.showArchived);
    setStatus(`Applied “${saved.name}”. Results stay live as your library changes.`);
  };
  const removeSavedSearch = (saved: SongSavedSearch) => updateState({ ...state, savedSearches: state.savedSearches.filter((item) => item.id !== saved.id) }, `Removed saved search “${saved.name}”`);

  const saveAliases = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSong || !permissions.canEditSongs) return;
    const aliases = [...new Set(aliasDraft.split(/[\n,;]/).map((value) => value.trim().slice(0, 100)).filter((value) => value && value.toLocaleLowerCase() !== selectedSong.title.toLocaleLowerCase()))].slice(0, 32);
    const collisions = aliases.flatMap((alias) => {
      const match = findCanonicalTitleMatch(allSongs.filter((song) => song.id !== selectedSong.id), alias, selectedSong.artist, state.songAliases);
      return match ? [`${alias} → ${match.title} · ${match.artist}`] : [];
    });
    if (collisions.length) { setStatus(`Alias collides with another canonical song: ${collisions.join(", ")}. Resolve that record first.`); return; }
    updateState({ ...state, songAliases: { ...state.songAliases, [selectedSong.id]: aliases } }, `Updated alternate titles for ${selectedSong.title}`);
    setStatus(aliases.length ? `Saved ${aliases.length} alternate title${aliases.length === 1 ? "" : "s"} under ${selectedSong.title}.` : "Cleared alternate titles.");
  };

  const savePracticeShortcut = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSong || !selectedVariation || !permissions.canArrange) return;
    const shortcut = createSongPracticePreset({ name: practicePresetName, songId: selectedSong.id, variationId: selectedVariation.id, tempoBpm: practiceVariation?.bpm ?? selectedSong.bpm, transpose: state.appliedTranspositions[selectedSong.id] ?? 0, sectionId: practiceSection?.id, metronome: presetMetronome, largePrint: state.preferences.largePrint, simplifyMode: state.preferences.simplifyMode, display: { chords: selectedDisplay.chords, lyrics: selectedDisplay.lyrics, tab: selectedDisplay.tab } });
    updateState({ ...state, practicePresets: [shortcut, ...state.practicePresets].slice(0, 100) }, `Saved practice shortcut “${shortcut.name}”`, "practice");
    setPracticePresetName("");
  };
  const applyPracticeShortcut = (shortcut: SongLibraryState["practicePresets"][number]) => {
    if (!selectedSong || shortcut.songId !== selectedSong.id) return;
    setSelectedVariationId(shortcut.variationId ?? selectedSong.variations[0]?.id ?? "");
    setPracticeSectionId(shortcut.sectionId ?? selectedSong.sections[0]?.id ?? "");
    setTransposePreview(shortcut.transpose);
    setPresetMetronome(shortcut.metronome);
    const next = { ...state, appliedTranspositions: { ...state.appliedTranspositions, [selectedSong.id]: shortcut.transpose }, preferences: { ...state.preferences, largePrint: shortcut.largePrint, simplifyMode: shortcut.simplifyMode, songDisplays: { ...state.preferences.songDisplays, [selectedSong.id]: { ...selectedDisplay, ...shortcut.display } } } };
    updateState(next, `Applied practice shortcut “${shortcut.name}”`, "practice");
    setStatus(`Applied “${shortcut.name}”. Launch it from Practice now.`);
  };

  const saveSectionProvenance = (songId: string, sectionId: string) => {
    const key = `${songId}:${sectionId}`;
    const draft = sectionProvenanceDrafts[key];
    const current = state.sectionProvenance[key];
    const provenance = draft ?? { status: current?.status ?? "source" as const, sourceLabel: current?.sourceLabel ?? selectedSong?.source ?? "User-authored" };
    updateState(setSectionProvenance(state, songId, sectionId, provenance), "Updated section content provenance");
  };

  const addToLibrary = (collectionId: string) => {
    if (!permissions.canEditSongs) return;
    if (!selectedSong) return;
    const now = new Date().toISOString();
    const collections = state.collections.map((collection) => collection.id === collectionId && !collection.songIds.includes(selectedSong.id)
      ? { ...collection, songIds: [...collection.songIds, selectedSong.id], updatedAt: now }
      : collection);
    updateState({ ...state, collections });
    setStatus(`Saved ${selectedSong.title} to your library.`);
  };

  const removeFromLibrary = (collectionId: string) => {
    if (!permissions.canEditSongs) return;
    if (!selectedSong) return;
    const collections = state.collections.map((collection) => collection.id === collectionId
      ? { ...collection, songIds: collection.songIds.filter((id) => id !== selectedSong.id), updatedAt: new Date().toISOString() }
      : collection);
    updateState({ ...state, collections });
    setStatus(`Removed ${selectedSong.title}.`);
  };

  const setDefaultVariation = (collectionId: string, variationId: string) => {
    if (!permissions.canArrange) return;
    updateState({ ...state, collections: state.collections.map((collection) => collection.id === collectionId ? { ...collection, defaultVariationId: variationId, updatedAt: new Date().toISOString() } : collection) });
    setStatus("Default practice variation updated.");
  };

  const deleteLibrary = (collectionId: string) => {
    if (!permissions.canEditSongs) return;
    const collection = state.collections.find((item) => item.id === collectionId);
    if (!collection || !window.confirm(`Delete ${collection.name}? Songs will remain in the catalogue.`)) return;
    const label = `Deleted library “${collection.name}”`;
    if (updateState({ ...state, collections: state.collections.filter((item) => item.id !== collectionId) }, label)) {
      setBulkUndo({ before: state, label, at: Date.now() });
      if (libraryId === collectionId) setLibraryId("All");
      setStatus(`${label}. Songs remain in the catalogue; undo is available for 10 minutes.`);
    }
  };

  const renameLibrary = (collectionId: string) => {
    if (!permissions.canEditSongs) return;
    const collection = state.collections.find((item) => item.id === collectionId);
    const name = collection && window.prompt("Rename song library", collection.name)?.trim();
    if (!collection || !name) return;
    updateState({ ...state, collections: state.collections.map((item) => item.id === collectionId ? { ...item, name, updatedAt: new Date().toISOString() } : item) });
  };

  const saveSourceLink = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!permissions.canEditSongs) { setStatus("Your local role cannot save source links."); return; }
    if (!sourceUrl.trim()) return;
    if (hasDuplicateSource(state, sourceUrl) || hasDuplicateSong(state, sourceTitle, sourceArtist)) { setStatus("That song or source link is already saved."); return; }
    const song = normalizeImportedSong({ title: sourceTitle, artist: sourceArtist, sourceUrl, notes: sourceNotes });
    const next = { ...state, songs: [...state.songs, song] };
    updateState(next);
    void checkSourceHealth(song.sourceUrl ?? "").then((health) => updateState({ ...next, sourceHealth: [...next.sourceHealth.filter((item) => item.url !== health.url), mergeSourceHealthStatus(next.sourceHealth.find((item) => item.url === health.url), health)] }));
    setSelectedId(song.id);
    setSelectedVariationId(song.variations[0].id);
    setSourceUrl(""); setSourceTitle(""); setSourceArtist(""); setSourceNotes("");
    setStatus("Saved the source link locally. The original page remains the source for protected tab and lyric content.");
  };

  const clearSongFilters = () => {
    setQuickFilter("all");
    setQuery(""); setBuilderFirstTerm(""); setBuilderSecondTerm("");
    setDifficulty("All"); setKey("All"); setMeter("All"); setTechnique("All"); setInstrument("All");
    setLibraryId("All"); setOriginFilter("All"); setLibraryTagFilter("All"); setLockedFilter("All"); setQueueId("All");
    setTagGroup("genre"); setTagValue("All"); setCustomFieldFilter(""); setCustomFieldValue("");
    setVocalLowFilter(""); setVocalHighFilter(""); setChangedFilter(false); setFavoritesOnly(false); setShowArchived(false); setSortBy("title"); setSelectedSongIds([]);
    setStatus("Search and song filters cleared.");
  };

  return (
    <main className={`page focused-page song-library-page ${featureStyles.scope}`} data-song-view={activeView} data-practice-focus={practiceFocusMode ? "true" : "false"} onKeyDown={(event) => { const target = event.target as HTMLElement; if (activeView === "browse" && !practiceFocusMode && event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !target.closest("input, textarea, select, [contenteditable='true']")) { event.preventDefault(); document.getElementById("song-library-search")?.focus(); } }}>
      <section className="studio-heading">
        <div>
          <span className="tag">Song Library</span>
          <h1><LocalizedCopy id="songLibraryTitle" /></h1>
          <p>Search fifty traditional and public-domain songs, save collections, and choose the right-hand arrangement for today&apos;s practice.</p>
        </div>
        <div className="studio-session-note"><span className="label">Catalogue</span><strong>{allSongs.length} songs · {allSongs.reduce((total, song) => total + song.variations.length, 0)} variations</strong><span>{isOnline ? "Online · source links available" : "Offline · bundled songs remain available"}</span></div>
      </section>

      <nav className="song-library-view-tabs" aria-label="Song Library views">
        {(["browse", "practice", "setlists", "manage"] as SongLibraryView[]).map((view) => <button key={view} type="button" aria-pressed={activeView === view} className={activeView === view ? "active" : ""} onClick={() => {
          setPracticeFocusMode(false);
          setActiveView(view);
          const url = new URL(window.location.href);
          url.searchParams.set("view", view);
          window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
        }}>{view === "setlists" ? "Setlists" : view[0].toUpperCase() + view.slice(1)}</button>)}
        <button type="button" aria-pressed={practiceFocusMode} disabled={!selectedSong} onClick={() => { setActiveView("browse"); setPracticeFocusMode((enabled) => !enabled); }}>{practiceFocusMode ? "Exit focus" : "Focus practice"}</button>
      </nav>

      <div className="chip-row" role="group" aria-label="Library discovery tools">
        <button className="btn" type="button" aria-expanded={entitySearchOpen} onClick={() => { setEntitySearchOpen((open) => !open); setActionInboxOpen(false); }}>{entitySearchOpen ? "Close library-wide search" : "Search all library items"}</button>
        <button className="btn" type="button" aria-expanded={actionInboxOpen} onClick={() => { setActionInboxOpen((open) => !open); setEntitySearchOpen(false); }}>{actionInboxOpen ? "Close action inbox" : "Open action inbox"}</button>
      </div>
      {entitySearchOpen && <SongLibraryEntitySearch state={state} songs={allSongs} onOpen={openSearchResult} />}
      {actionInboxOpen && <SongLibraryActionInbox state={state} onOpen={openInboxAction} />}

      {practiceFocusMode && selectedSong && <SongLibraryPracticeFocus songs={allSongs} song={selectedSong} variationId={selectedVariation?.id ?? ""} sectionId={practiceSection?.id ?? ""} tempoBpm={practiceVariation?.bpm ?? selectedSong.bpm} transpose={state.appliedTranspositions[selectedSong.id] ?? 0} largePrint={state.preferences.largePrint} handsFree={state.preferences.handsFree} onSongChange={selectFocusSong} onVariationChange={setSelectedVariationId} onSectionChange={setPracticeSectionId} onStartPractice={startFocusedPractice} onExit={() => setPracticeFocusMode(false)} />}

      {libraryLoaded && !state.preferences.onboarding && <form className="library-management-card" hidden={activeView !== "manage"} onSubmit={saveOnboarding} aria-labelledby="song-library-setup-title">
        <span className="label">Quick setup · optional</span><h2 id="song-library-setup-title">Shape your practice dashboard</h2>
        <p className="muted">Choose your main instrument and goal. These preferences stay in this browser and can be changed later.</p>
        <div className="two-inputs"><label>Main instrument<select value={onboardingInstrument} onChange={(event) => setOnboardingInstrument(event.target.value as SongInstrument)}><option value="guitar">Guitar</option><option value="ukulele">Ukulele</option><option value="bass">Bass</option></select></label><label>Current goal<select value={onboardingGoal} onChange={(event) => setOnboardingGoal(event.target.value as SongLearningGoal)}><option value="learn-songs">Learn songs</option><option value="build-technique">Build technique</option><option value="prepare-performance">Prepare for a performance</option></select></label></div>
        <button className="btn primary" type="submit">Personalize my library</button>
      </form>}

      <section className="song-library-v6-dashboard" data-song-view-group="practice" aria-labelledby="personal-dashboard-title">
        <div className="library-management-card v6-dashboard-card">
          <span className="label">Custom dashboard</span><h2 id="personal-dashboard-title">Your practice at a glance</h2>
          <p className="muted">Choose which cards appear and reorder them. Layout is saved locally.</p>
          <label className="recommendation-focus">Recommendation focus<select value={state.preferences.recommendationFocus} onChange={(event) => updateState(setLibraryPreference(state, { recommendationFocus: event.target.value as SongRecommendationFocus }), "Changed recommendation focus", "practice")}><option value="balanced">Balanced · weak, new, and review</option><option value="weak-sections">Weak sections first</option><option value="new-songs">Discover new songs</option><option value="review-due">Due reviews first</option></select></label>
          <p className="muted">This changes only the ranking and generated queue mix; it never changes mastery or removes songs.</p>
          <div className="chip-row" aria-label="Choose dashboard cards">{(["resume", "due", "next", "week", "health"] as SongDashboardCard[]).map((card) => <label className="checkbox-label" key={card}><input type="checkbox" checked={state.preferences.dashboardCards.includes(card)} onChange={(event) => toggleDashboardCard(card, event.target.checked)} />{({ resume: "Resume", due: "Due reviews", next: "Next practice", week: "This week", health: "Library health" })[card]}</label>)}</div>
          <div className="quick-dashboard-cards" aria-live="polite">{state.preferences.dashboardCards.map((card, index) => <article className="library-management-card" key={card}>
            <div className="card-heading"><div><span className="label">{({ resume: "Continue", due: "Review", next: "Suggested", week: "This week", health: "Library check" })[card]}</span><h3>{({ resume: resumeSong?.title ?? "No session saved", due: `${dueDebt.length} songs due`, next: practicePriorities[0]?.title ?? "Build your library", week: `${weeklyStats.sessions} sessions · ${weeklyStats.minutes} min`, health: healthCheckedAt ? `${healthFindings.length} items to review` : "Not checked yet" })[card]}</h3></div><span><button type="button" className="text-button" disabled={index === 0} aria-label={`Move ${card} card earlier`} onClick={() => moveDashboardCard(card, -1)}>↑</button> <button type="button" className="text-button" disabled={index === state.preferences.dashboardCards.length - 1} aria-label={`Move ${card} card later`} onClick={() => moveDashboardCard(card, 1)}>↓</button></span></div>
            {card === "resume" && (resumeSong ? <Link className="btn primary" href={`/songs?songId=${encodeURIComponent(resumeSong.id)}&variationId=${encodeURIComponent(state.resumePoint?.variationId ?? "")}&sectionId=${encodeURIComponent(state.resumePoint?.sectionId ?? "")}&step=${state.resumePoint?.stepIndex ?? 0}&tempo=${state.resumePoint?.tempoBpm ?? resumeSong.bpm}`}>Resume {state.resumePoint?.sectionId ? resumeSong.sections.find((section) => section.id === state.resumePoint?.sectionId)?.title ?? "section" : "practice"}</Link> : <p className="muted">Open a song in Song Coach to save a practice position.</p>)}
            {card === "due" && <div>{dueDebt.slice(0, 2).map((item) => <button className="queue-row" type="button" key={item.songId} onClick={() => setSelectedId(item.songId)}><span>{item.title}</span><small>{item.overdueReviews} overdue section{item.overdueReviews === 1 ? "" : "s"}</small></button>)}{!dueDebt.length && <p className="muted">No overdue section reviews.</p>}</div>}
            {card === "next" && <div>{practicePriorities.slice(0, 2).map((item) => <button className="queue-row" type="button" key={item.songId} onClick={() => { setSelectedId(item.songId); setActiveView("browse"); }}><span><strong>{item.title}</strong><small>{item.reasons.slice(0, 2).join(" · ")}</small></span><b>{item.score}</b></button>)}<p className="muted">Set or clear feedback in a song’s detail. It adjusts dashboard priority by +25, −20, or −40 points without changing mastery or generated queues.</p><details className="recommendation-explanation"><summary>How are suggestions ranked?</summary><p>Priority combines tracked mastery, new-song status, review age, overdue sections and your last outcome. The focus selector changes their weights. Feedback adjusts the selected song’s score before ranking; scores are capped at 0–100.</p></details></div>}
            {card === "week" && <p className="muted">{state.weeklyGoal.completedSessions}/{state.weeklyGoal.targetSessions} sessions toward your weekly goal · {weeklyStats.streak}-day streak.</p>}
            {card === "health" && <>
              <p className="muted">Checks cover source links, chord symbols, section structure, and arrangement freshness. Review previews are read-only; no song content changes until you edit and save it.</p>
              <button className="btn" type="button" onClick={runLibraryHealthCheck}>Run library health check</button>
              {healthCheckedAt && <p className="muted">Last checked {formatDate(new Date(healthCheckedAt))}.</p>}
              {healthFindings.slice(0, 2).map((item) => <article className="health-guide-row" key={item.songId}><strong>{item.title}</strong><small>{item.issues.slice(0, 2).join(" · ")}</small><p>{item.issues[0]?.includes("source") ? "Review the provider URL and rights metadata; protected tab or lyric content is not imported by this check." : item.issues[0]?.includes("chord") ? "Compare each chord symbol with the chord catalogue, then correct spelling or add an authorized voicing." : item.issues[0]?.includes("lyrics") ? "Add or confirm text only when you have permission; instrumental songs can be marked intentional in the health report." : "Review the affected section structure and variation metadata; no practice history will be removed."}</p><button className="text-button" type="button" onClick={() => setHealthPreview({ songId: item.songId, title: item.title, issue: item.issues[0] ?? "Review this song" })}>Preview suggested review</button></article>)}
              {healthPreview && <div className="health-fix-preview" role="status"><strong>Review preview · {healthPreview.title}</strong><p><b>Finding:</b> {healthPreview.issue}</p><p><b>Suggested next step:</b> {healthPreview.issue.toLocaleLowerCase().includes("source") ? "Check link status and attribution metadata; retain a source-only link if content rights are unclear." : healthPreview.issue.toLocaleLowerCase().includes("duplicate") ? "Compare both canonical records and choose which record should retain practice history before merging." : healthPreview.issue.toLocaleLowerCase().includes("chord") ? "Inspect the chord spelling and compare it with the known chord catalogue before editing." : "Inspect the named section or variation and make only a deliberate, reversible metadata/content edit."}</p><small>No changes have been applied. Practice history, recordings, and source content remain untouched.</small><div className="chip-row"><button className="btn" type="button" onClick={() => { openHealthGuide(healthPreview.songId); setHealthPreview(null); }}>Continue to guided review</button><button className="text-button" type="button" onClick={() => setHealthPreview(null)}>Cancel</button></div></div>}
              {healthFocusId && <p className="muted" role="status">Selected song opened in Manage. Review its local care notes before editing.</p>}
              <button className="btn" type="button" onClick={() => void checkOfflineReadiness()} disabled={checkingOffline}>{checkingOffline ? "Checking…" : "Check offline audio readiness"}</button>
              <p className="muted">{offlineAuditStatus || (isOnline ? "Device online. Media check runs only when requested." : "Device offline. Bundled content remains available; check that referenced audio is stored locally.")}</p>
              {offlineAudit && <p className="muted">Recordings {offlineAudit.recordings.availableIds.length}/{offlineAudit.recordings.availableIds.length + offlineAudit.recordings.missingIds.length} · backing tracks {offlineAudit.backingTracks.availableIds.length}/{offlineAudit.backingTracks.availableIds.length + offlineAudit.backingTracks.missingIds.length}{offlineAudit.storage.usageBytes !== undefined ? ` · browser storage ${(offlineAudit.storage.usageBytes / (1024 * 1024)).toFixed(1)} MB` : ""}. Links do not guarantee the media exists on another device.</p>}
            </>}
          </article>)}</div>
        </div>
      </section>

      <section className="song-library-v6-dashboard" data-song-view-group="practice" aria-labelledby="v6-dashboard-title">
        <div className="library-management-card v6-dashboard-card">
          <span className="label">Song Library v6 dashboard</span><h2 id="v6-dashboard-title">Practice signal, kept local</h2>
          <div className="v6-stat-grid"><span><b>Total</b><strong>{allSongs.length}</strong></span><span><b>Active / archived</b><strong>{visibleSongs.length} / {allSongs.length - visibleSongs.length}</strong></span><span><b>Due debt</b><strong>{dueDebt.length} songs</strong></span><span><b>Rehearsals</b><strong>{state.practiceSessions.length}</strong></span><span><b>Risk watch</b><strong>{practiceDebt.filter((item) => item.score >= 50).length}</strong></span></div>
          <p className="muted">Due reviews come first. Inactivity and overdue sections raise the practice-debt prompt; it is a bounded, non-punitive planning signal.</p>
          <div className="v6-debt-list">{dueDebt.slice(0, 5).map((debt) => <button className="queue-row" type="button" key={debt.songId} onClick={() => setSelectedId(debt.songId)}><span><strong>{debt.title}</strong><small>{debt.reason}</small></span><b>{debt.score}/100</b></button>)}{!dueDebt.length && <span className="muted">No overdue song reviews.</span>}</div>
        </div>
        <div className="library-management-card v6-dashboard-card">
          <span className="label">Deterministic practice templates</span><h2>Choose a bounded session</h2><p className="muted">Each template creates a capped queue from due, weak, then new songs. The order is deterministic for the current local state.</p><div className="chip-row">{PRACTICE_TIME_TEMPLATES.map((minutes) => <button className="chip" type="button" key={minutes} onClick={() => createTemplateQueue(minutes)} disabled={!permissions.canArrange}>{minutes} min</button>)}</div><p className="muted">{practiceDebt.length ? practiceDebt.slice(0, 3).map((item) => `${item.title}: ${item.score}/100`).join(" · ") : "Add songs to generate a template."}</p>
        </div>
        {activeView === "practice" && <SongLibraryInsights songs={visibleSongs} practiceProgress={state.practiceProgress} recommendationFocus={state.preferences.recommendationFocus} />}
      </section>

      <section className="library-management-card song-cleanup-assistant" data-song-view-group="manage" aria-labelledby="song-cleanup-title">
        <span className="label">Library cleanup assistant</span><h2 id="song-cleanup-title">Review safe cleanup candidates</h2>
        <p className="muted">Finds stale drafts, broken section references, and unreferenced duplicate variations. Nothing is selected by default; cleanup does not delete audio or video files. Applied changes can be undone for 10 minutes.</p>
        <div className="chip-row"><button className="btn" type="button" onClick={reviewCleanupCandidates}>Scan this library</button><button className="btn primary" type="button" onClick={applySelectedCleanup} disabled={!cleanupSelection.length || !permissions.canEditSongs}>Apply {cleanupSelection.length || "selected"} cleanup action{cleanupSelection.length === 1 ? "" : "s"}</button>{cleanupFindings.length > 0 && <button className="text-button" type="button" onClick={() => setCleanupSelection(cleanupSelection.length === cleanupFindings.length ? [] : cleanupFindings.map((finding) => finding.id))}>{cleanupSelection.length === cleanupFindings.length ? "Clear selection" : "Select all candidates"}</button>}</div>
        {cleanupFindings.length > 0 ? <div className="cleanup-candidate-list">{cleanupFindings.map((finding) => <label key={finding.id}><input type="checkbox" checked={cleanupSelection.includes(finding.id)} onChange={(event) => setCleanupSelection((current) => event.target.checked ? [...new Set([...current, finding.id])] : current.filter((id) => id !== finding.id))} disabled={!permissions.canEditSongs} /><span>{finding.label}</span><small>{finding.kind.replace(/-/g, " ")}</small></label>)}</div> : <p className="muted">Run a scan to preview possible cleanup. No automatic cleanup runs in the background.</p>}
        {bulkUndo && <p className="muted" role="status">Latest change: {bulkUndo.label}. Use the Undo button in the status notice.</p>}
      </section>
      <div id="song-library-care" data-song-view-group="manage"><SongLibraryCare state={state} songs={allSongs} song={selectedSong} revision={libraryRevision.current} onChange={updateState} /></div>
      {selectedSong && <div data-song-view-group="practice"><SongLibraryLearningTools song={selectedSong} variation={selectedVariation} state={state} keyName={selectedVariation?.key ?? selectedSong.key} tempoBpm={practiceVariation?.bpm ?? selectedSong.bpm} displayChords={selectedDisplay.chords} recording={Boolean(recording)} canManageTracks={permissions.canEditSongs && !state.libraryCare?.songs.find((item) => item.songId === selectedSong.id)?.locked} onStartRecording={() => void startRecording()} onStopRecording={stopRecording} onChange={updateState} /></div>}
      <section className="song-library-feature-grid v6-feature-grid" data-song-view-group="practice">
        <div className="library-management-card feature-card"><span className="label">Song families</span><h2>Group by stored tags + similarity</h2><p className="muted">Suggestions compare stored progression, groove, key, technique, and tags. Membership is explicit and stays compact.</p><div className="two-inputs"><select value={familyFilter} onChange={(event) => setFamilyFilter(event.target.value)} aria-label="Song family filter"><option value="All">All families</option>{state.songFamilies.slice(0, 20).map((family) => <option key={family.id} value={family.id}>{family.name}</option>)}</select><button className="btn" type="button" onClick={createFamily} disabled={!permissions.canEditSongs}>New family</button></div>{visibleFamilies.map((family) => <div className="family-row" key={family.id}><strong>{family.name}</strong><span>{family.songIds.length}/100 songs · {family.tags.join(", ") || "no tags"}</span>{selectedSong && <label><input type="checkbox" checked={family.songIds.includes(selectedSong.id)} onChange={(event) => updateState(setSongFamilyMembership(state, family.id, selectedSong.id, event.target.checked), "Updated song family membership", "practice")} /> selected song</label>}</div>)}{selectedSong && <p className="muted">Similarity suggestions for {selectedSong.title}: {familyMatches.slice(0, 4).map((match) => `${match.title} (${match.score})`).join(" · ") || "none yet"}</p>}</div>
        <div className="library-management-card feature-card"><span className="label">Performance-risk checklist</span><h2>{selectedRisk ? `${selectedRisk.level} watch · ${selectedRisk.score}/100` : "Select a song"}</h2><p className="muted">{selectedRisk?.criteria ?? "Criteria are transparent and derived locally."}</p>{selectedRisk?.items.map((item) => <div className={`risk-row ${item.status}`} key={item.id}><strong>{item.label}</strong><span>{item.status}</span><small>{item.explanation}</small></div>)}</div>
      </section>

      <section className="song-library-feature-grid v6-feature-grid" data-song-view-group="setlists">
        <div className="library-management-card feature-card"><span className="label">Hands-free rehearsal timer</span><h2>Run a setlist timeline</h2><select value={timerSetlistId} onChange={(event) => { setTimerSetlistId(event.target.value); setTimerElapsedSeconds(0); setTimerRunning(false); }} aria-label="Timer setlist"><option value="">Choose a setlist</option>{state.setlists.filter((setlist) => !setlist.archivedAt).slice(0, 20).map((setlist) => <option key={setlist.id} value={setlist.id}>{setlist.name}</option>)}</select><div className="timer-readout" aria-live="polite">{Math.floor(timerElapsedSeconds / 60).toString().padStart(2, "0")}:{(timerElapsedSeconds % 60).toString().padStart(2, "0")} · {activePreShow?.totalMinutes ?? 0} min planned</div><div className="chip-row"><button className="btn primary" type="button" onClick={() => setTimerRunning((running) => !running)} disabled={!activePreShow}>{timerRunning ? "Pause timer" : "Start timer"}</button><button className="btn" type="button" onClick={() => { setTimerElapsedSeconds(0); setTimerRunning(false); }}><LocalizedCopy id="reset" /></button></div><p className="muted">Browser-safe visual timer with live announcements; no audio is required. The interval is cleaned up when paused or unmounted.</p></div>
        <div className="library-management-card feature-card pre-show-card"><span className="label">Pre-show mode</span><h2>{activePreShow?.name ?? "Select a setlist"}</h2>{activePreShow ? <div className="pre-show-list" aria-live="polite">{activePreShow.songs.slice(0, 12).map((item) => <article key={`${item.index}-${item.title}`}><strong>{item.index}. {item.title}</strong><span>{item.stageInfo}</span><small>{item.arrangement}{item.checklist.length ? ` · ${item.checklist.join(" · ")}` : ""}{item.cues.length ? ` · cues: ${item.cues.map((cue) => `${cue.kind}${cue.atSeconds !== undefined ? ` @${cue.atSeconds}s` : ""} — ${cue.text}`).join(" · ")}` : ""}</small></article>)}<p><b>Emergency plan:</b> {activePreShow.emergencyPlan}</p></div> : <p className="muted">Pre-show composes stage info, pending checklist context, cues, and the resolved or simplified arrangement for the selected setlist.</p>}</div>
      </section>

      {selectedSong && <section className="song-library-feature-grid v6-feature-grid" data-song-view-group="manage">
        <div className="library-management-card feature-card"><span className="label">Section bookmarks</span><h2>Mark the exact return point</h2><p className="muted">Bookmarks store a section plus optional measure, chord, lyric marker, label, and personal note.</p>{selectedBookmarks.slice(0, 8).map((bookmark) => <div className="bookmark-row" key={bookmark.id}><strong>{bookmark.label}</strong><span>{selectedSong.sections.find((section) => section.id === bookmark.sectionId)?.title ?? bookmark.sectionId} · {bookmark.marker?.measure ? `measure ${bookmark.marker.measure}` : "section"}</span><button className="text-button" type="button" onClick={() => document.getElementById(`library-section-${bookmark.sectionId}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>Navigate</button><small>{bookmark.note || bookmark.marker?.chord || bookmark.marker?.lyric || "No personal note"}</small></div>)}<form className="bookmark-form" onSubmit={(event) => saveBookmark(event, selectedSong.sections[0]?.id ?? "")}><input value={bookmarkLabel} onChange={(event) => setBookmarkLabel(event.target.value)} placeholder="Bookmark label" aria-label="Bookmark label" maxLength={80} /><input value={bookmarkMeasure} onChange={(event) => setBookmarkMeasure(event.target.value)} placeholder="Measure" aria-label="Bookmark measure" inputMode="numeric" /><input value={bookmarkChord} onChange={(event) => setBookmarkChord(event.target.value)} placeholder="Chord" aria-label="Bookmark chord" /><input value={bookmarkLyric} onChange={(event) => setBookmarkLyric(event.target.value)} placeholder="Lyric marker" aria-label="Bookmark lyric marker" maxLength={160} /><input value={bookmarkNote} onChange={(event) => setBookmarkNote(event.target.value)} placeholder="Personal note" aria-label="Bookmark note" maxLength={400} /><button className="btn" type="submit">Save at first section</button></form></div>
        <div className="library-management-card feature-card"><span className="label">Voicing + recording reference</span><h2>Keep the target honest</h2><label>Preferred voicing<select value={voicingMode} onChange={(event) => saveVoicingPreference(event.target.value as SongVoicingMode)}><option value="open"><LocalizedCopy id="open" /></option><option value="barre">Barre</option><option value="partial-barre">Partial barre</option><option value="simplified">Simplified</option></select></label><p className="muted">Known stored shapes only: {knownSongChordVoicings(selectedSong, voicingMode).join(", ") || "none for this song/mode; no diagram is shown"}.</p><p className={shapeCompatibility.status === "verified" ? "voicing-compatible" : "muted"} role="status">{shapeCompatibility.status === "verified" ? "Verified shape compatibility" : shapeCompatibility.status === "unavailable" ? "No compatible authored shape data" : "Reference only · verify before playing"}. {shapeCompatibility.message}</p><div className="two-inputs"><input type="number" min="40" max="240" value={targetBpm} onChange={(event) => setTargetBpm(event.target.value)} placeholder="Target BPM" aria-label="Target BPM" /><input value={referenceLabel} onChange={(event) => setReferenceLabel(event.target.value)} placeholder="Reference recording label" aria-label="Reference recording label" maxLength={160} /></div><button className="btn" type="button" onClick={saveRecordingTarget}>Save target</button><p className="muted">{selectedComparison?.heuristic}</p>{selectedComparison?.tempoDifferenceBpm !== undefined && <p>Tempo difference: {selectedComparison.tempoDifferenceBpm > 0 ? "+" : ""}{selectedComparison.tempoDifferenceBpm} BPM · timing difference {selectedComparison.timingDifferencePercent ?? "—"}%</p>}<div className="equipment-form"><span className="label">Equipment notes</span><input value={equipmentDraft.instrument} onChange={(event) => setEquipmentDraft({ ...equipmentDraft, instrument: event.target.value })} placeholder="Instrument" maxLength={120} aria-label="Instrument" /><input value={equipmentDraft.pickup} onChange={(event) => setEquipmentDraft({ ...equipmentDraft, pickup: event.target.value })} placeholder="Pickup" maxLength={240} aria-label="Pickup" /><input value={equipmentDraft.effects} onChange={(event) => setEquipmentDraft({ ...equipmentDraft, effects: event.target.value })} placeholder="Effects" maxLength={240} aria-label="Effects" /><input value={equipmentDraft.microphone} onChange={(event) => setEquipmentDraft({ ...equipmentDraft, microphone: event.target.value })} placeholder="Microphone" maxLength={240} aria-label="Microphone" /><input value={equipmentDraft.backingTrackMix} onChange={(event) => setEquipmentDraft({ ...equipmentDraft, backingTrackMix: event.target.value })} placeholder="Backing-track mix" maxLength={240} aria-label="Backing-track mix" /><button className="btn" type="button" onClick={saveEquipment}>Save equipment</button></div><button className="btn" type="button" onClick={startAudition}>New audition prompt</button>{auditionPrompt && <div className="audition-card"><strong>Prompt: {auditionPrompt.title}</strong>{auditionPrompt.revealed ? <p>{auditionPrompt.answer}</p> : <p className="muted">Answer from memory, then reveal.</p>}<button className="text-button" type="button" onClick={() => setAuditionPrompt(auditionPrompt.revealed ? auditionPrompt : revealAuditionPrompt(auditionPrompt))}>{auditionPrompt.revealed ? "Shown" : "Reveal answer"}</button><span className="muted">Local, accessible scoring: self-checks are for practice, not punishment.</span></div>}</div>
      </section>}

      <section className="song-library-layout" data-song-view-group="browse">
        <div className="song-library-browser">
          <div className="song-library-toolbar">
          <label className="search-field"><span className="sr-only">Search songs</span><input id="song-library-search" value={query} onFocus={() => void loadSongSearch()} onChange={(event) => setQuery(event.target.value)} placeholder="Search songs, prog:G D Em C, or groove:shuffle fingerpicking" /><small className="muted">Press / outside an input to focus search. Search text normally, use <code>prog:G D Em C</code> for a transposed progression, or <code>groove:shuffle fingerpicking</code> / <code>arrangement:fingerstyle</code> for arrangement metadata.</small></label>
            <button className="btn" type="button" onClick={saveCurrentSearch} disabled={!permissions.canEditSongs}>Save search</button>
            <button className="btn" type="button" onClick={createLibrary} disabled={!permissions.canEditSongs}>New library</button>
          </div>
          <div className="chip-row" role="group" aria-label="Quick song filters">{([ ["all", "All songs"], ["recent", "Recently practiced"], ["due", "Needs review"], ["ready", "Ready for rehearsal"] ] as const).map(([value, label]) => <button className="filter-toggle" type="button" key={value} aria-pressed={quickFilter === value} onClick={() => { setQuickFilter(value); if (value === "recent") setSortBy("recent"); }}>{label}</button>)}<small className="muted">Ready means 80% song confidence and 80% mastery in every section; it is not a performance guarantee.</small></div>
          <details className="song-search-builder">
            <summary>Build a phrase search</summary>
            <p className="muted">Combine two phrases while all selected song filters continue to apply. AND requires both phrases; OR accepts either.</p>
            <div className="two-inputs"><input aria-label="First search phrase" value={builderFirstTerm} onChange={(event) => setBuilderFirstTerm(event.target.value)} maxLength={100} placeholder="First phrase, e.g. Amazing Grace" /><select aria-label="Search phrase logic" value={builderOperator} onChange={(event) => setBuilderOperator(event.target.value as "AND" | "OR")}><option value="AND">Match both (AND)</option><option value="OR">Match either (OR)</option></select><input aria-label="Second search phrase" value={builderSecondTerm} onChange={(event) => setBuilderSecondTerm(event.target.value)} maxLength={100} placeholder="Second phrase, e.g. House of the Rising Sun" /></div>
            <div className="chip-row"><button className="btn" type="button" onClick={applySearchBuilder} disabled={!builderFirstTerm.trim() || !builderSecondTerm.trim()}>Apply phrase search</button><small className="muted">You can save the resulting query as a live search.</small></div>
          </details>
          {state.savedSearches.length > 0 && <div className="saved-search-strip" aria-label="Saved smart libraries"><span className="label">Saved searches · live smart libraries</span>{state.savedSearches.map((saved) => <span className="saved-search-item" key={saved.id}><button className="filter-toggle" type="button" onClick={() => applySavedSearch(saved)}>{saved.name}</button><button className="text-button" type="button" aria-label={`Delete saved search ${saved.name}`} onClick={() => removeSavedSearch(saved)}>×</button></span>)}</div>}
          <div className="song-basic-filters">
            <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)} aria-label="Difficulty"><option value="All">All difficulties</option>{difficulties.map((value) => <option key={value}>{value}</option>)}</select>
            <select value={key} onChange={(event) => setKey(event.target.value)} aria-label="Key"><option value="All">All keys</option>{keys.map((value) => <option key={value}>{value}</option>)}</select>
            <select value={meter} onChange={(event) => setMeter(event.target.value)} aria-label="Time signature"><option value="All">All meters</option>{meters.map((value) => <option key={value}>{value}</option>)}</select>
            <select value={technique} onChange={(event) => setTechnique(event.target.value)} aria-label="Technique">{Object.entries(techniqueLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          </div>
          <details className="song-advanced-filters">
            <summary>More filters and sorting</summary>
            <div className="song-filter-grid">
            <select value={instrument} onChange={(event) => setInstrument(event.target.value)} aria-label="Instrument"><option value="All">All instruments</option>{instruments.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select>
            <select value={libraryId} onChange={(event) => setLibraryId(event.target.value)} aria-label="Song library"><option value="All">All collections</option>{state.collections.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Sort songs"><option value="title">Sort: title</option><option value="difficulty">Sort: difficulty</option><option value="bpm">Sort: tempo</option><option value="recent">Sort: recently practiced</option></select>
            <select value={originFilter} onChange={(event) => setOriginFilter(event.target.value)} aria-label="Song origin"><option value="All">All origins</option><option value="bundled">Bundled</option><option value="imported">Imported</option><option value="manual">Manual</option></select>
            <select value={lockedFilter} onChange={(event) => setLockedFilter(event.target.value)} aria-label="Arrangement lock"><option value="All">Any lock status</option><option value="Locked">Locked</option><option value="Unlocked">Unlocked</option></select>
            <select value={queueId} onChange={(event) => setQueueId(event.target.value)} aria-label="Practice queue"><option value="All">All queues</option>{state.practiceQueues.map((queue) => <option key={queue.id} value={queue.id}>{queue.name}</option>)}</select>
            <select value={tagGroup} onChange={(event) => { const next = event.target.value as typeof tagGroup; setTagGroup(next); setTagValue("All"); }} aria-label="Tag category"><option value="gig">Gig</option><option value="genre">Genre</option><option value="mood">Mood</option><option value="season">Season</option><option value="audience">Audience</option></select>
            <select value={tagValue} onChange={(event) => setTagValue(event.target.value)} aria-label={`${tagGroup} tag`}><option value="All"><LocalizedCopy id="all" />{" "}{tagGroup} tags</option>{tagValues.map((value) => <option key={value}>{value}</option>)}</select>
            <select value={libraryTagFilter} onChange={(event) => setLibraryTagFilter(event.target.value)} aria-label="Personal library tag filter"><option value="All">All personal tags</option>{libraryTagValues.map((value) => <option key={value}>{value}</option>)}</select>
            <select value={customFieldFilter} onChange={(event) => setCustomFieldFilter(event.target.value)} aria-label="Custom field filter"><option value="">Any custom field</option>{customFieldNames.map(value=><option key={value}>{value}</option>)}</select>
            <input aria-label="Custom field value filter" value={customFieldValue} onChange={event=>setCustomFieldValue(event.target.value)} placeholder="Custom-field value"/>
            <label className="filter-range">Vocal range MIDI<input type="number" min="24" max="100" aria-label="Minimum vocal note" value={vocalLowFilter} onChange={event=>setVocalLowFilter(event.target.value)} placeholder="Low"/><input type="number" min="24" max="100" aria-label="Maximum vocal note" value={vocalHighFilter} onChange={event=>setVocalHighFilter(event.target.value)} placeholder="High"/></label>
            <button className={`filter-toggle ${changedFilter ? "active" : ""}`} type="button" onClick={()=>setChangedFilter(value=>!value)} aria-pressed={changedFilter}>Changed in 30 days</button>
            <button className="filter-toggle" type="button" onClick={()=>setSortBy(sortBy==="changed"?"title":"changed")}>Sort: {sortBy==="changed"?"recently changed":"changed"}</button>
            <button className={`filter-toggle ${favoritesOnly ? "active" : ""}`} type="button" onClick={() => setFavoritesOnly((value) => !value)} aria-pressed={favoritesOnly}>★ Favorites</button>
            <button className={`filter-toggle ${showArchived ? "active" : ""}`} type="button" onClick={() => setShowArchived((value) => !value)} aria-pressed={showArchived}>▣ {showArchived ? "Showing archived" : "Hide archived"}</button>
            </div>
          </details>
          <div className="song-library-count" role="status" aria-live="polite" aria-atomic="true">{query.trim() && !searchTools ? searchLoadFailed ? "Search unavailable" : "Preparing search…" : `${filteredSongs.length} result${filteredSongs.length === 1 ? "" : "s"}`}</div>
          <div className="song-bulk-toolbar" role="group" aria-label="Bulk song actions"><label><input type="checkbox" aria-label="Select all visible songs" checked={filteredSongs.length > 0 && filteredSongs.every((song) => selectedSongIds.includes(song.id))} onChange={(event) => setSelectedSongIds(event.target.checked ? filteredSongs.map((song) => song.id) : [])} /> Select all visible</label><span role="status" aria-live="polite" aria-atomic="true">{selectedVisibleCount} visible selected</span><button className="text-button" type="button" disabled={!selectedSongIds.length} onClick={() => setSelectedSongIds([])}>Clear selection</button><button className="text-button" type="button" disabled={!selectedVisibleCount} onClick={exportSelectedSongs}>Export selected</button><button className="text-button" type="button" disabled={!selectedSongIds.length} onClick={() => applyBulkAction("favorite")}>Favorite</button><button className="text-button" type="button" disabled={!selectedSongIds.length || !permissions.canArrange} onClick={() => applyBulkAction("queue")}>Add to queue</button><button className="text-button" type="button" disabled={!selectedSongIds.length || !permissions.canEditSongs} onClick={() => applyBulkAction("collection")}>Add to collection</button><button className="text-button" type="button" disabled={!selectedSongIds.length || !permissions.canEditSongs} onClick={() => applyBulkAction("archive")}>Archive</button></div>
          <details className="song-bulk-tag-editor" onToggle={(event) => setBulkTagEditorOpen(event.currentTarget.open)}><summary>Bulk personal tags</summary><p className="muted">Add or remove private, device-only tags from selected songs. Review the exact changed-song count before applying; no song arrangement metadata is modified.</p><div className="two-inputs"><label>Action<select value={bulkTagMode} onChange={(event) => setBulkTagMode(event.target.value as "add" | "remove")}><option value="add">Add tags</option><option value="remove">Remove tags</option></select></label><label>Tags<input value={bulkTagText} onChange={(event) => setBulkTagText(event.target.value)} maxLength={800} placeholder="e.g. campfire, summer gig" aria-label="Personal tags to add or remove" /></label></div>{bulkTagEditorOpen && <SongLibraryTagSuggestions tags={libraryTagValues} input={bulkTagToken} onSelect={applyBulkTagSuggestion} />}{bulkTagText.trim() && <div className="bulk-tag-preview" role="status" aria-live="polite"><strong>Preview · {bulkTagPreview.changedCount} song{bulkTagPreview.changedCount === 1 ? "" : "s"} will change</strong><span>{bulkTagPreview.tags.length ? `${bulkTagMode === "add" ? "Add" : "Remove"}: ${bulkTagPreview.tags.join(", ")}` : "Enter one or more tags separated by commas."}</span><span>{bulkTagPreview.unchangedCount} selected song{bulkTagPreview.unchangedCount === 1 ? " already needs no change" : "s already need no change"}.</span>{bulkTagPreview.examples.map((example) => <small key={example.songId}>{example.title}: {example.before.join(", ") || "no tags"} → {example.after.join(", ") || "no tags"}</small>)}</div>}<button className="btn" type="button" onClick={applyBulkTags} disabled={!selectedSongIds.length || !bulkTagText.trim() || !bulkTagPreview.changedCount || !permissions.canEditSongs}>Apply to {bulkTagPreview.changedCount} changed</button></details>
          <div className="song-library-list" role="list" aria-label="Song search results">
            {query.trim() && !searchTools ? <div className="empty-state" role="status"><strong>{searchLoadFailed ? "Search could not be loaded." : "Preparing musical search…"}</strong><span>{searchLoadFailed ? "Tap or focus the search field to retry." : "Your catalogue is ready; search results will appear in a moment."}</span></div> : <>{filteredSongs.map((song) => <div className="song-library-select-row" role="listitem" key={song.id}><input type="checkbox" aria-label={`Select ${song.title}`} checked={selectedSongIds.includes(song.id)} onChange={(event) => setSelectedSongIds((ids) => event.target.checked ? [...new Set([...ids, song.id])] : ids.filter((id) => id !== song.id))} /><button className={`song-library-row ${song.id === selectedSong?.id ? "active" : ""}`} type="button" onClick={() => selectSong(song)}><span><strong>{song.title}</strong><small>{song.artist} · {song.difficulty} · {song.timeSignature} · {isArchivedSong(song) ? "archived" : song.origin === "imported" ? "source link · online only" : "saved locally"}</small></span><span className="song-row-tag">{isArchivedSong(song) ? "Archived" : song.origin === "imported" ? "Saved link" : (song.tagGroups?.genre?.[0] ?? song.tags[0] ?? "Traditional")}</span></button></div>)}
              {!filteredSongs.length && <div className="empty-state"><strong>{allSongs.length ? "No songs match those filters." : "No songs in the catalogue yet."}</strong><span>{hasActiveSongFilters ? "Broaden the search or clear all active filters to see the full catalogue." : "Try adding a song or importing a source link."}</span>{hasActiveSongFilters && <button className="btn" type="button" onClick={clearSongFilters}>Clear all filters</button>}</div>}</>}
          </div>
        </div>

        {selectedSong && <aside className="song-library-detail">
          <div className="detail-kicker">{selectedSong.origin === "imported" ? "Saved source link" : selectedSong.license}</div>
          <h2>{selectedSong.title}</h2>
          <p className="muted">{selectedSong.artist} · {selectedSong.source}</p>
          <div className="song-detail-section"><button className="text-button" type="button" aria-expanded={liveChordFollowOpen} onClick={() => setLiveChordFollowOpen((open) => !open)}>{liveChordFollowOpen ? "Close live chord follow" : "Try live chord follow"}</button>{liveChordFollowOpen && <SongLibraryChordFollow key={selectedSong.id} chords={songChords(selectedSong)} />}</div>
          <div className="song-detail-section lyric-language-tools"><span className="label">Multilingual and transliterated lyric sheets</span><p className="muted">{selectedLyricSheet?.languageCode ? "Language: " + selectedLyricSheet.languageCode : "Language not specified"}{selectedLyricSheet?.transliteration ? " · transliteration" : ""} · section structure stays linked to the song map.</p><div className="chip-row"><button className="btn" type="button" onClick={() => { setLyricEditorNew(true); setLyricEditorOpen(true); }} disabled={(selectedSong.lyricSheets?.length ?? 0) >= 4}>Add translation</button><button className="text-button" type="button" onClick={() => { setLyricEditorNew(false); setLyricEditorOpen(true); }}>Edit selected sheet</button></div>{lyricEditorOpen && <SongLibraryLyricSheets song={selectedSong} sheet={lyricEditorNew ? undefined : selectedLyricSheet} createNew={lyricEditorNew} onClose={() => setLyricEditorOpen(false)} onSave={(sheet) => { const oldSheets = selectedSong.lyricSheets ?? []; const exists = oldSheets.some((item) => item.id === sheet.id); const sheets = exists ? oldSheets.map((item) => item.id === sheet.id ? sheet : item) : [...oldSheets, sheet]; if (sheets.length > 4) { setStatus("A song can have at most four lyric sheets."); return; } const updatedSong = { ...selectedSong, lyricSheets: sheets, ...(sheet.kind === "original" ? { sections: sheet.sections } : {}) }; updateState({ ...state, songs: [...state.songs.filter((item) => item.id !== selectedSong.id), updatedSong] }, "Saved a section-linked lyric sheet"); setSelectedLyricSheetId(sheet.id); setLyricEditorOpen(false); setStatus("Lyric sheet saved locally with stable section links."); }} />}</div>
          <p className="muted">Origin: {selectedSong.origin ?? "bundled"} · License: {selectedSong.license || "not specified"} · Rights: {selectedSong.rights?.status ?? "not specified"}{selectedSong.rights?.evidence ? ` · ${selectedSong.rights.evidence}` : ""}</p>
          <label>Recommendation feedback<select value={careBySongId.get(selectedSong.id)?.recommendationFeedback ?? ""} onChange={(event) => { const value = event.target.value as "" | "more" | "too-easy" | "not-relevant"; updateState(updateSongCare(state, selectedSong.id, { recommendationFeedback: value || undefined }, "Updated recommendation feedback"), "Updated recommendation feedback", "practice"); }}><option value="">No feedback</option><option value="more">Recommend this song more</option><option value="too-easy">Too easy</option><option value="not-relevant">Not relevant</option></select></label>
          <div className="song-detail-meta"><span>{selectedSong.key}</span><span>{selectedSong.timeSignature}</span><span>{selectedSong.difficulty}</span><span>{selectedSong.bpm} BPM</span><span>{isArchivedSong(selectedSong) ? "Archived" : "Active"}</span></div>
          <form className="song-alias-form" onSubmit={saveAliases}><label>Alternate titles for this canonical song<input value={aliasDraft} onChange={(event) => setAliasDraft(event.target.value)} placeholder="Comma-separated aliases" maxLength={1200} aria-describedby="song-alias-help" /></label><small id="song-alias-help" className="muted">Search and import duplicate checks recognize these aliases but keep practice history attached to “{selectedSong.title}”.</small><button className="text-button" type="submit" disabled={!permissions.canEditSongs}>Save aliases</button>{(state.songAliases[selectedSong.id] ?? []).length > 0 && <span className="muted">Canonical ID: {selectedSong.id}</span>}</form>
          <div className="song-detail-section"><div className="chip-row"><button className="btn" type="button" aria-expanded={versionLineageOpen} onClick={() => setVersionLineageOpen((open) => !open)}>{versionLineageOpen ? "Hide song versions" : "Connect related song versions"}</button><button className="btn" type="button" aria-expanded={listeningAssignmentOpen} onClick={() => setListeningAssignmentOpen((open) => !open)}>{listeningAssignmentOpen ? "Hide listening tasks" : "Create a listening assignment"}</button></div>{versionLineageOpen && <SongLibraryVersionLineage song={selectedSong} songs={allSongs} state={state} editable={permissions.canEditSongs} onChange={(next, description) => updateState(next, description)} onSelect={(songId) => { setSelectedId(songId); setActiveView("browse"); }} />}{listeningAssignmentOpen && <SongLibraryListeningAssignments song={selectedSong} state={state} editable={permissions.canArrange} canComplete={permissions.canCommentAssignments || permissions.canManageAssignments} onChange={(next, description) => updateState(next, description, "practice")} />}</div>
          {selectedSong.sourceUrl && <p><a href={isOnline ? selectedSong.sourceUrl : undefined} target="_blank" rel="noreferrer" className={`source-link ${!isOnline ? "source-link-disabled" : ""}`} aria-disabled={!isOnline}>{isOnline ? "Open original source ↗" : "Source unavailable offline"}</a></p>}
          <div className="song-detail-section song-display-options"><span className="label">This song&apos;s display</span><label><input type="checkbox" checked={selectedDisplay.chords} onChange={(event) => updateSongDisplay("chords", event.target.checked)}/> Chord names</label><label><input type="checkbox" checked={selectedDisplay.lyrics} onChange={(event) => updateSongDisplay("lyrics", event.target.checked)}/> Lyrics</label><label><input type="checkbox" checked={selectedDisplay.tab} onChange={(event) => updateSongDisplay("tab", event.target.checked)}/> Tab</label><label>Chord diagrams<select value={selectedDisplay.orientation ?? "right"} onChange={(event) => updateSongDisplay("orientation", event.target.value === "left" ? "left" : "right")}><option value="right">Right-handed</option><option value="left">Left-handed (mirrored)</option></select></label><p className="muted">Display preferences are saved locally per song and do not edit its arrangement.</p></div>
          <div className="song-detail-section song-map-card"><span className="label">Song map · navigate by form</span><div className="chip-row" aria-label="Song map">{selectedMap.map((node) => <button className="chip" type="button" key={node.sectionId} onClick={() => document.getElementById(`library-section-${node.sectionId}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>{node.order + 1}. {node.label} · {node.kind}</button>)}</div><div className="two-inputs"><label>Practice focus<select value={practiceSection?.id ?? ""} onChange={(event) => setPracticeSectionId(event.target.value)}>{selectedSong.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label><label className="lyric-sheet-selector">Lyric sheet<select value={selectedLyricSheet?.id ?? ""} onChange={(event) => setSelectedLyricSheetId(event.target.value)} aria-label="Lyric sheet selector">{selectedSong.lyricSheets?.map((sheet) => <option key={sheet.id} value={sheet.id}>{sheet.name}{sheet.rangeLabel ? ` · ${sheet.rangeLabel}` : ""}</option>) ?? <option value="">Original</option>}</select></label></div><p className="muted">Sections are labeled as intro, verse, chorus, bridge, solo, or ending from stored metadata. No source content is inferred or copied.</p></div>
          {practiceSection && <SongScoreFollower song={selectedSong} sectionId={practiceSection.id} variationId={selectedVariation?.id} tempo={practiceVariation?.bpm ?? selectedSong.bpm} transpose={state.appliedTranspositions[selectedSong.id] ?? 0} leftHanded={selectedDisplay.orientation === "left"} autoScrollDefault={state.preferences.stage.autoScroll} returnTo={`/song-library?view=browse&songId=${encodeURIComponent(selectedSong.id)}&variationId=${encodeURIComponent(selectedVariation?.id ?? "")}&sectionId=${encodeURIComponent(practiceSection.id)}`} />}
          <div className="variation-picker"><span className="label">Arrangements for this song · source and practice history stay grouped</span>{selectedSong.variations.map((variation) => { const shown = state.preferences.simplifyMode ? simplifyVariation(variation) : variation; return <div className={`variation-card ${variation.id === selectedVariation?.id ? "active" : ""}`} key={variation.id}><button type="button" onClick={() => setSelectedVariationId(variation.id)}><strong>{shown.name}</strong><span>{shown.arrangementKind ?? "original"} · {techniqueLabels[shown.technique]} · {shown.instrument ?? "guitar"} · {shown.tuningLabel ?? shown.tuningId} · capo {shown.capo} · {shown.key} · {shown.timeSignature} · {shown.bpm} BPM</span><small>{shown.pattern}</small></button><button className="variation-preview" type="button" onClick={() => previewVariation(shown)}>▶ Preview pattern</button>{state.collections.filter((collection) => collection.songIds.includes(selectedSong.id)).map((collection) => <button className="variation-default" key={collection.id} type="button" onClick={() => setDefaultVariation(collection.id, variation.id)} disabled={!permissions.canArrange}>{collection.defaultVariationId === variation.id ? `Default for ${collection.name}` : `Set default for ${collection.name}`}</button>)}</div>; })}</div>
          <div className="song-detail-section arrangement-practice-tools"><span className="label">Arrangement practice tools</span><p className="muted">Optional focused tools; their heavier code and any media are loaded only when opened.</p><div className="chip-row"><button className="btn" type="button" aria-expanded={earTrainingOpen} onClick={() => setEarTrainingOpen((open) => !open)}>{earTrainingOpen ? "Hide ear training" : "Practice chord ear training"}</button><button className="btn" type="button" aria-expanded={voicingPathOpen} onClick={() => setVoicingPathOpen((open) => !open)}>{voicingPathOpen ? "Hide voicing path" : "Plan low-movement voicings"}</button><button className="btn" type="button" aria-expanded={partLanesOpen} onClick={() => setPartLanesOpen((open) => !open)}>{partLanesOpen ? "Hide part lanes" : "Edit arrangement parts"}</button><button className="btn" type="button" aria-expanded={rehearsalClockOpen} onClick={() => setRehearsalClockOpen((open) => !open)}>{rehearsalClockOpen ? "Hide shared clock" : "Shared rehearsal clock"}</button></div>{earTrainingOpen && <SongLibraryEarTraining key={selectedSong.id} song={selectedSong} />}{voicingPathOpen && <SongLibraryVoicingPath key={selectedSong.id + ":" + voicingMode} song={selectedSong} mode={voicingMode} profile={state.preferences.playabilityProfile} shapePreferences={state.chordShapePreferences} />}{partLanesOpen && <SongLibraryPartLanes key={selectedSong.id} song={selectedSong} defaultInstrument={selectedVariation?.instrument ?? "guitar"} editable={permissions.canEditSongs && !Boolean(state.libraryCare?.songs.find((item) => item.songId === selectedSong.id)?.locked)} onSave={savePartLanes} />}{rehearsalClockOpen && selectedVariation && <SongLibraryRehearsalClock key={selectedSong.id} songTitle={selectedSong.title} bpm={practiceVariation?.bpm ?? selectedSong.bpm} meter={selectedVariation.timeSignature || selectedSong.timeSignature} />}</div>
          {voicingPathOpen && <SongLibraryShapeComfort song={selectedSong} instrument={selectedVariation?.instrument ?? "guitar"} preferences={state.chordShapePreferences} onChange={saveChordShapePreference} />}
          <div className="song-detail-section"><span className="label">Confidence · separate from mastery</span><p className="muted">Mastery measures remembered material; confidence is your editable readiness signal.</p><label>Whole-song confidence <input type="range" min="0" max="100" step="5" value={selectedProgress?.confidence ?? 0} onChange={(event) => updateConfidence(undefined, Number(event.target.value))} /></label><strong>{selectedProgress?.confidence ?? 0}% confidence</strong></div>
          <section className="song-detail-section practice-shortcuts"><span className="label">Practice setup shortcuts</span><p className="muted">Save this song’s variation, tempo, section, transpose, display, simplification, and metronome choices for one-tap reuse.</p><form className="inline-form" onSubmit={savePracticeShortcut}><input aria-label="Practice shortcut name" value={practicePresetName} onChange={(event) => setPracticePresetName(event.target.value)} placeholder="Name this setup (e.g. Slow verse)" maxLength={80} required /><label><input type="checkbox" checked={presetMetronome} onChange={(event) => setPresetMetronome(event.target.checked)} /> Metronome on</label><button className="btn" type="submit" disabled={!permissions.canArrange}>Save setup</button></form>{state.practicePresets.filter((shortcut) => shortcut.songId === selectedSong.id).map((shortcut) => { const returnTo = `/song-library?view=browse&songId=${encodeURIComponent(selectedSong.id)}&variationId=${encodeURIComponent(shortcut.variationId ?? "")}&sectionId=${encodeURIComponent(shortcut.sectionId ?? "")}`; const href = `/songs?songId=${encodeURIComponent(selectedSong.id)}&variationId=${encodeURIComponent(shortcut.variationId ?? "")}&sectionId=${encodeURIComponent(shortcut.sectionId ?? "")}&tempo=${shortcut.tempoBpm}&transpose=${shortcut.transpose}&largePrint=${shortcut.largePrint ? "1" : "0"}&simplify=${shortcut.simplifyMode ? "1" : "0"}&metronome=${shortcut.metronome ? "1" : "0"}&displayChords=${shortcut.display.chords ? "1" : "0"}&displayLyrics=${shortcut.display.lyrics ? "1" : "0"}&displayTab=${shortcut.display.tab ? "1" : "0"}&returnTo=${encodeURIComponent(returnTo)}`; return <div className="practice-shortcut-row" key={shortcut.id}><span><strong>{shortcut.name}</strong><small>{shortcut.tempoBpm} BPM · {selectedSong.sections.find((section) => section.id === shortcut.sectionId)?.title ?? "whole song"} · transpose {shortcut.transpose > 0 ? "+" : ""}{shortcut.transpose}</small></span><button className="text-button" type="button" onClick={() => applyPracticeShortcut(shortcut)}>Apply</button><Link className="text-button" href={href} onClick={() => { const practiced = recordSongPractice(state, selectedSong.id, shortcut.variationId); updateState(saveQueueResumePoint(practiced, { queueId: queueId === "All" ? "direct" : queueId, songId: selectedSong.id, variationId: shortcut.variationId, sectionId: shortcut.sectionId, tempoBpm: shortcut.tempoBpm }), "Started saved practice setup", "practice"); }}>Practice now</Link><button className="text-button" type="button" aria-label={`Delete practice setup ${shortcut.name}`} onClick={() => updateState({ ...state, practicePresets: state.practicePresets.filter((item) => item.id !== shortcut.id) }, `Deleted practice setup “${shortcut.name}”`)}>Delete</button></div>; })}{!state.practicePresets.some((shortcut) => shortcut.songId === selectedSong.id) && <p className="muted">No saved setup yet.</p>}</section>
          <div className="song-detail-actions"><Link className="btn primary" href={`/songs?songId=${encodeURIComponent(selectedSong.id)}&variationId=${encodeURIComponent(selectedVariation?.id ?? "")}&tempo=${practiceVariation?.bpm ?? ""}&loopSection=${encodeURIComponent(adaptiveOverride?.sectionId ?? "")}&instrument=${encodeURIComponent(selectedVariation?.instrument ?? "guitar")}&tuning=${encodeURIComponent(selectedVariation?.tuningId ?? "standard")}&transpose=${state.appliedTranspositions[selectedSong.id] ?? 0}&largePrint=${state.preferences.largePrint ? "1" : "0"}&handsFree=${state.preferences.handsFree ? "1" : "0"}&simplify=${practiceVariation && practiceVariation.id !== selectedVariation?.id ? "1" : "0"}`} onClick={() => { const practiced = recordSongPractice(state, selectedSong.id, practiceVariation?.id); const queue = state.practiceQueues.find((item) => item.id === queueId); updateState(queue ? saveQueueResumePoint(practiced, { queueId: queue.id, songId: selectedSong.id, variationId: practiceVariation?.id }) : practiced, "Opened Song Coach", "practice"); }}>Open Song Coach</Link><button className="btn" type="button" onClick={toggleSongFavorite} aria-pressed={state.favorites.includes(selectedSong.id)}>{state.favorites.includes(selectedSong.id) ? "★ Favorited" : "☆ Favorite"}</button><button className="btn" type="button" onClick={addQueue} disabled={!permissions.canArrange}>Add to queue</button><button className="btn" type="button" onClick={toggleArchiveSelected}>{isArchivedSong(selectedSong) ? "Unarchive song" : "Archive song"}</button>{state.collections.map((collection) => { const saved = collection.songIds.includes(selectedSong.id); return <button className="btn" key={collection.id} type="button" onClick={() => saved ? removeFromLibrary(collection.id) : addToLibrary(collection.id)} disabled={!permissions.canEditSongs}>{saved ? `Remove from ${collection.name}` : `Save to ${collection.name}`}</button>; })}</div>
          <div className="song-detail-section"><Link className="btn" href={`/songs?songId=${encodeURIComponent(selectedSong.id)}&variationId=${encodeURIComponent(selectedVariation?.id ?? "")}&tempo=${practiceVariation?.bpm ?? selectedSong.bpm}&sectionId=${encodeURIComponent(practiceSection?.id ?? "")}&instrument=${encodeURIComponent(selectedVariation?.instrument ?? "guitar")}&tuning=${encodeURIComponent(selectedVariation?.tuningId ?? "standard")}&transpose=${state.appliedTranspositions[selectedSong.id] ?? 0}&largePrint=${state.preferences.largePrint ? "1" : "0"}&handsFree=${state.preferences.handsFree ? "1" : "0"}&voiceCommands=${state.preferences.voiceCommandsEnabled ? "1" : "0"}&displayChords=${selectedDisplay.chords ? "1" : "0"}&displayLyrics=${selectedDisplay.lyrics ? "1" : "0"}&displayTab=${selectedDisplay.tab ? "1" : "0"}&diagramOrientation=${selectedDisplay.orientation ?? "right"}&simplify=${practiceVariation && practiceVariation.id !== selectedVariation?.id ? "1" : "0"}&returnTo=${encodeURIComponent(`/song-library?view=browse&songId=${encodeURIComponent(selectedSong.id)}&variationId=${encodeURIComponent(selectedVariation?.id ?? "")}&sectionId=${encodeURIComponent(practiceSection?.id ?? "")}`)}`} onClick={() => { const practiced = recordSongPractice(state, selectedSong.id, practiceVariation?.id); const queue = state.practiceQueues.find((item) => item.id === queueId); updateState(saveQueueResumePoint(practiced, { queueId: queue?.id ?? "direct", songId: selectedSong.id, variationId: practiceVariation?.id, sectionId: practiceSection?.id, tempoBpm: practiceVariation?.bpm }), "Started focused Song Coach practice", "practice"); }}>Practice {practiceSection?.title ?? "selected section"} · {practiceVariation?.bpm ?? selectedSong.bpm} BPM</Link><p className="muted">Coach opens with this section looped. Return to this Song Library section from the Coach to continue where you left off.</p></div>
          {selectedDisplay.chords && <div className="song-detail-section"><span className="label">Transpose preview</span><div className="chip-row">{[-2, -1, 0, 1, 2].map((semitones) => <button className={`chip ${transposePreview === semitones ? "active" : ""}`} type="button" key={semitones} onClick={() => setTransposePreview(semitones)}>{semitones === 0 ? "Original" : `${semitones > 0 ? "+" : ""}${semitones}`}</button>)}<button className="btn" type="button" onClick={() => { updateState({ ...state, appliedTranspositions: { ...state.appliedTranspositions, [selectedSong.id]: transposePreview } }); setStatus(`Applied ${transposePreview === 0 ? "original key" : `${transposePreview > 0 ? "+" : ""}${transposePreview} semitone`} practice view.`); }}>Apply preview</button></div><div className="song-chord-inline transpose-preview" aria-label="Transposed chord preview">{songChords(selectedSong).map((rawChord, index) => { const chord = state.preferences.simplifyMode ? simplifyChord(rawChord) : rawChord; return <span className={transposePreview !== 0 ? "changed" : ""} key={`${rawChord}-${index}`}>{spellChordName(transposeChord(chord, transposePreview), state.preferences.chordSpelling, selectedVariation?.key ?? selectedSong.key)}</span>; })}</div><p className="muted">Changed chord names are highlighted before you apply them. Spelling follows your sharp/flat preference.</p></div>}
          <div className="song-detail-section adaptive-card"><span className="label">Adaptive difficulty</span><h3>{adaptiveRecommendation ? `${adaptiveRecommendation.tempo} BPM · ${adaptiveRecommendation.simplifyMode ? "simplified first pass" : "original complexity"}` : "Select a variation"}</h3><p className="muted">{adaptiveRecommendation?.reason ?? "Recommendations use section mastery, practice count, and recent timing feedback."}</p>{adaptiveRecommendation?.sectionId && <p className="adaptive-loop">Loop: {selectedSong.sections.find((section) => section.id === adaptiveRecommendation.sectionId)?.title}</p>}<button className="btn" type="button" onClick={applyAdaptive} disabled={!adaptiveRecommendation}>Apply recommendation</button>{adaptiveOverride && <span className="muted">Applied locally; source variation and original BPM are preserved.</span>}</div>
          {(selectedLyricSheet?.sections ?? selectedSong.sections).map((section) => {
            const progress = state.practiceProgress.find((item) => item.songId === selectedSong.id);
            const mastery = progress?.sectionMastery?.[section.id] ?? 0;
            const confidence = progress?.sectionConfidence?.[section.id] ?? 0;
            const review = progress?.sectionReviews?.[section.id];
            const annotations = state.annotations.filter((annotation) => annotation.songId === selectedSong.id && annotation.sectionId === section.id);
            const provenanceKey = `${selectedSong.id}:${section.id}`;
            const provenance = state.sectionProvenance[provenanceKey] ?? section.provenance;
            const draft = sectionProvenanceDrafts[provenanceKey] ?? { status: provenance?.status ?? (selectedSong.origin === "manual" ? "user-edited" as const : "source" as const), sourceLabel: provenance?.sourceLabel ?? selectedSong.source };
            return <div className="song-detail-section" id={`library-section-${section.id}`} key={section.id}>
              <span className="label">{section.title} · {section.kind ?? "section"} · {mastery}% mastered · {confidence}% confident</span>
              <span className="muted section-provenance-summary">Content: {provenance?.status ?? draft.status} · {provenance?.sourceLabel ?? draft.sourceLabel}{provenance?.lastEditedAt ? ` · edited ${formatDate(new Date(provenance.lastEditedAt))}` : ""}{provenance?.lastVerifiedAt ? ` · verified ${formatDate(new Date(provenance.lastVerifiedAt))}` : ""}</span>
              <details className="section-provenance-editor"><summary>Review content provenance</summary><p className="muted">Track whether this section is source material, personally edited, or verified. This records attribution; it does not change the section text.</p><label>Status<select value={draft.status} onChange={(event) => setSectionProvenanceDrafts({ ...sectionProvenanceDrafts, [provenanceKey]: { ...draft, status: event.target.value as typeof draft.status } })}><option value="source">Source / imported</option><option value="user-edited">User-edited</option><option value="verified">Verified against source</option></select></label><label>Source or attribution<input value={draft.sourceLabel} onChange={(event) => setSectionProvenanceDrafts({ ...sectionProvenanceDrafts, [provenanceKey]: { ...draft, sourceLabel: event.target.value } })} maxLength={160} /></label><button className="text-button" type="button" onClick={() => saveSectionProvenance(selectedSong.id, section.id)}>Save provenance</button></details>
              <input aria-label={`Mastery for ${section.title}`} type="range" min="0" max="100" step="10" value={mastery} onChange={(event) => updateState(setSectionMastery(state, selectedSong.id, section.id, Number(event.target.value)))} />
              <label>Confidence <input aria-label={`Confidence for ${section.title}`} type="range" min="0" max="100" step="5" value={confidence} onChange={(event) => updateConfidence(section.id, Number(event.target.value))} /></label>
              <div className="review-controls"><span>{review && Date.parse(review.dueAt) <= Date.now() ? "Due now" : review ? `Due ${formatDate(new Date(review.dueAt))}` : "New review"}</span>{(["again", "hard", "good", "easy"] as SongReviewResult[]).map((result) => <button className="text-button" type="button" key={result} onClick={() => reviewSection(section.id, result)}>{result}</button>)}</div>
              {section.blocks.map((block, index) => block.type === "lyrics" && selectedDisplay.lyrics ? <p key={index}>{block.text}</p> : block.type === "tab" && selectedDisplay.tab ? <pre key={index}>{block.lines?.join("\n")}</pre> : block.type === "annotation" ? <p className="muted" key={index}>{block.text}</p> : null)}
              {annotations.map((annotation) => <p className="annotation-note" key={annotation.id}><strong>Note{annotation.marker?.chord ? ` · ${spellChordName(annotation.marker.chord, state.preferences.chordSpelling, selectedVariation?.key ?? selectedSong.key)}` : ""}{annotation.marker?.measure ? ` · measure ${annotation.marker.measure}` : ""}:</strong> {annotation.body}</p>)}
              <form className="inline-form annotation-form" onSubmit={(event) => saveAnnotation(event, section.id)}><input aria-label={`Annotation for ${section.title}`} value={annotationDraft.sectionId === section.id ? annotationDraft.body : ""} onChange={(event) => setAnnotationDraft({ ...annotationDraft, sectionId: section.id, body: event.target.value })} placeholder="Add a personal note…" /><input aria-label="Optional chord marker" value={annotationDraft.sectionId === section.id ? annotationDraft.chord : ""} onChange={(event) => setAnnotationDraft({ ...annotationDraft, sectionId: section.id, chord: event.target.value })} placeholder="Chord" /><input aria-label="Optional measure marker" inputMode="numeric" value={annotationDraft.sectionId === section.id ? annotationDraft.measure : ""} onChange={(event) => setAnnotationDraft({ ...annotationDraft, sectionId: section.id, measure: event.target.value })} placeholder="Measure" /><button className="text-button" type="submit">Save note</button></form>
            </div>;
          })}
          {selectedSong.origin === "imported" && <p className="import-notice">Full offline tab/lyric import is available only when an authorized provider is configured. This saved link does not copy protected source content.</p>}
          <div className="song-detail-section"><span className="label">Proficiency badges</span><div className="badge-grid">{badges.map((badge) => <span className={`proficiency-badge ${badge.earned ? "earned" : ""}`} key={badge.id} title={badge.description}>{badge.earned ? "●" : "○"} {badge.title}</span>)}</div><span className="muted">Badges are derived from practice data and cannot be edited.</span></div>
          <div className="song-detail-section"><span className="label">Chord-transition heatmap</span><p className="muted">Most troublesome consecutive changes, computed from section mastery and recent timing feedback.</p><div className="transition-heatmap" aria-label="Chord transition heatmap">{transitionHeatmap.length ? transitionHeatmap.map((item) => <span key={`${item.from}-${item.to}`} style={{ "--heat": `${Math.max(8, item.difficulty)}%` } as React.CSSProperties}><strong>{item.label}</strong><small>{item.count}× · difficulty {item.difficulty}/100</small></span>) : <span className="muted">Add chord blocks and practice feedback to see transitions.</span>}</div></div>
          <form className="song-detail-section" onSubmit={addVideo}><span className="label">Section videos and technique clips</span><div className="two-inputs"><select aria-label="Video section" value={videoSectionId} onChange={(event) => setVideoSectionId(event.target.value)}><option value="">Whole song</option>{selectedSong.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select><input aria-label="Video title" value={videoTitle} onChange={(event) => setVideoTitle(event.target.value)} placeholder="Technique clip title" /></div><div className="two-inputs"><input aria-label="Video source URL" type="url" value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="Source link (no download)" /><label className="btn">Attach local video reference<input type="file" accept="video/*" hidden onChange={attachLocalVideo} /></label></div><button className="btn" type="submit">Save source reference</button>{state.videoReferences.filter((reference) => reference.songId === selectedSong.id).map((reference) => <p className="video-reference" key={reference.id}>{reference.title} · {reference.source === "local-reference" ? `Local file: ${reference.localFileName}` : reference.url ? <a href={reference.url} target="_blank" rel="noreferrer">Open source ↗</a> : "Metadata only"}</p>)}</form>
          <div className="song-detail-section collaborator-comments"><div className="card-heading"><span className="label">Collaborator comments</span><button className="text-button" type="button" onClick={() => setViewerMode((value) => !value)} aria-pressed={viewerMode}>{viewerMode ? "Viewer mode on" : "Preview as viewer"}</button></div><p className="muted">Commenter access can add notes without edit access. Comments do not modify even a locked arrangement.</p>{state.comments.filter((comment) => comment.songId === selectedSong.id).map((comment) => <p className="comment-note" key={comment.id}><strong>{comment.authorId}</strong> · {formatDate(new Date(comment.createdAt), { dateStyle: "short", timeStyle: "short" })} · {comment.role}{comment.threadId?" · "+(rehearsalEvents.find(item=>item.id===comment.threadId)?.summary??"rehearsal thread"):""}<br />{comment.body}</p>)}<form className="inline-form" onSubmit={saveComment}><select aria-label="Comment thread" value={commentEventId} onChange={event=>setCommentEventId(event.target.value)}><option value="">Song / arrangement</option>{rehearsalEvents.slice(0,20).map(item=><option key={item.id} value={item.id}>{item.kind} · {item.summary}</option>)}</select><input aria-label="Collaborator comment" value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} placeholder="Leave a timestamped comment…" disabled={viewerMode||!permissions.canComment} /><button className="text-button" type="submit" disabled={viewerMode||!permissions.canComment||!commentDraft.trim()}>Comment</button></form>{viewerMode && <p className="muted">Viewer access can read comments and lead sheets; editing is disabled.</p>}{!permissions.canComment&&<p className="muted">Your current role is read-only. A commenter role can post without editing the song.</p>}</div>
          {selectedProgress && <p className="muted">Practiced {selectedProgress.practiceCount} time(s) · {selectedProgress.streakDays ?? 1}-day streak · {averageMastery}% average mastery.</p>}
          {selectedSong.origin === "imported" && <><p className="muted">Source status: {state.sourceHealth.find((health) => health.url === selectedSong.sourceUrl)?.status ?? (isOnline ? "not checked" : "offline")} · freshness score {sourceFreshnessScore(state.sourceHealth.find((health) => health.url === selectedSong.sourceUrl))}/100 {selectedSong.sourceUrl && <button className="text-button" type="button" onClick={() => retrySource(selectedSong.sourceUrl as string)}>Retry health check</button>}</p>{selectedSong.sourceUrl && (() => { const health = state.sourceHealth.find((item) => item.url === selectedSong.sourceUrl); const history = health?.metadataHistory ?? []; const latest = history.at(-1); const changed = latest?.changedFields.length ? latest.changedFields.join(" and ") : "No metadata changes recorded"; return <details className="source-metadata-history"><summary>Source metadata history · {history.length} verified snapshot(s)</summary><p className="muted">Confirm the title and artist after checking the source page. The app records your confirmation only; it does not fetch, scrape, or mirror provider content.</p><button className="btn" type="button" onClick={() => confirmSourceMetadata(selectedSong)}>Confirm current title and artist</button>{history.slice(-8).reverse().map((snapshot, index) => <p key={`${snapshot.recordedAt}-${index}`}><strong>{snapshot.title} · {snapshot.artist}</strong><small> · {formatDate(new Date(snapshot.recordedAt))} · {snapshot.changedFields.length ? `Changed: ${snapshot.changedFields.join(", ")}` : changed}</small></p>)}</details>; })()}</>}
          <div className="recording-controls"><span className="label">Performance review</span><label className="muted">Waveform zoom <input aria-label="Waveform zoom" type="range" min="1" max="4" step="1" value={waveformZoom} onChange={(event) => setWaveformZoom(Number(event.target.value))} /></label><label className="muted"><input type="checkbox" checked={scoreChordReview} disabled={Boolean(recording)} onChange={(event) => setScoreChordReview(event.target.checked)} /> Opt in to local chord-vs-score estimates (maximum 120 seconds / 25 MB). Estimates are uncertain; nothing is uploaded.</label>{recording ? <button className="btn" type="button" onClick={stopRecording}>Stop recording</button> : <button className="btn" type="button" onClick={startRecording}>Record yourself</button>}<span className="muted" role="status" aria-live="polite">{recordingStatus}</span>{state.recordings.filter((item) => item.songId === selectedSong.id).map((item) => { const comparison = comparisonRecordingId && comparisonRecordingId !== item.id ? state.recordings.find((record) => record.id === comparisonRecordingId && record.songId === selectedSong.id) : undefined; return <div className="recording-row" key={item.id}><span>{Math.round(item.durationMs / 100) / 10}s</span><span className="waveform-stack"><span className="waveform" aria-label="Recording waveform" aria-valuemin={0} aria-valuemax={100} aria-valuenow={playingRecording === item.id ? 50 : 0} style={{ transform: `scaleX(${waveformZoom})`, transformOrigin: "left center" }} onClick={(event) => { const audio = recordingAudio.current; if (!audio) return; const bounds = event.currentTarget.getBoundingClientRect(); audio.currentTime = ((event.clientX - bounds.left) / bounds.width) * audio.duration; }} role="slider" tabIndex={0}>{(item.waveform ?? []).map((peak, index) => <i key={index} style={{ height: `${Math.max(8, peak * 100)}%` }} />)}</span>{comparison && <span className="waveform waveform-overlay" aria-label={`Comparison waveform for ${comparison.id}`}>{(comparison.waveform ?? []).map((peak, index) => <i key={index} style={{ height: `${Math.max(8, peak * 100)}%` }} />)}</span>}</span>{item.sectionId && <span className="muted">Section: {item.sectionId}</span>}<button className="text-button" type="button" onClick={() => void playRecording(item.id)}>{playingRecording === item.id ? "Playing…" : "Play"}</button><button className="text-button" type="button" onClick={() => setComparisonRecordingId(comparisonRecordingId === item.id ? null : item.id)}>{comparisonRecordingId === item.id ? "Comparing" : "Compare"}</button><button className="text-button" type="button" onClick={() => void removeRecording(item.id)}><LocalizedCopy id="delete" /></button><button className="text-button" type="button" onClick={() => setTrimDraft({ ...trimDraft, [item.id]: trimDraft[item.id] ?? { start: 0, end: item.durationMs } })}>Trim</button>{trimDraft[item.id] && <><input aria-label="Trim start" type="range" min="0" max={item.durationMs} value={trimDraft[item.id].start} onChange={(event) => setTrimDraft({ ...trimDraft, [item.id]: { ...trimDraft[item.id], start: Number(event.target.value) } })} /><input aria-label="Trim end" type="range" min="0" max={item.durationMs} value={trimDraft[item.id].end} onChange={(event) => setTrimDraft({ ...trimDraft, [item.id]: { ...trimDraft[item.id], end: Number(event.target.value) } })} /><button className="text-button" type="button" onClick={() => void trimSavedRecording(item.id)}>Save trim</button></>}</div>; })}<label className="muted">Compare with<select aria-label="Compare recording" value={comparisonRecordingId ?? ""} onChange={(event) => setComparisonRecordingId(event.target.value || null)}><option value="">No overlay</option>{state.recordings.filter((item) => item.songId === selectedSong.id).map((item) => <option key={item.id} value={item.id}>{formatDate(new Date(item.createdAt), { dateStyle: "short", timeStyle: "short" })}</option>)}</select></label>{state.recordings.filter((item) => item.songId === selectedSong.id && item.tempoDriftPercent !== undefined).slice(0, 1).map((item) => <p className="analysis-feedback" key={`${item.id}-analysis`}>Heuristic feedback: tempo drift {item.tempoDriftPercent}% · timing consistency {item.timingConsistencyPercent}%. {item.analysisNote}</p>)}</div>
          {selectedSong && state.recordings.filter((item) => item.songId === selectedSong.id && !item.chordAnalysisNote).slice(0, 1).map((item) => <button className="btn" key={`${item.id}-review`} type="button" onClick={() => void reviewSavedRecordingChords(item.id)}>Review a saved take against written chords</button>)}
          {selectedSong && state.recordings.filter((item) => item.songId === selectedSong.id && item.chordAnalysisNote).slice(0, 6).map((item) => <details className="recording-chord-review" key={`${item.id}-chords`}><summary>{item.chordAccuracyScore === undefined ? "Chord review · no reliable aggregate score" : `Estimated fit to written chords ${item.chordAccuracyScore}%`}</summary><p className="muted">{item.chordAnalysisNote}</p>{item.chordFeedback?.slice(0, 8).map((sample, index) => <p key={`${sample.measureIndex}-${sample.beatIndex}-${index}`}>Bar {sample.measureIndex}, beat {sample.beatIndex}: expected {sample.expectedChord} · closest template {sample.detectedChord} · {sample.confidence}% template confidence.</p>)}<button className="text-button" type="button" onClick={() => void reviewSavedRecordingChords(item.id)}>Re-run local review</button></details>)}
        </aside>}
      </section>

      {selectedSong && <section className="library-management-card" data-song-view-group="practice setlists">
        <div className="library-management-card"><span className="label">Band and gig rehearsal</span><h2>Open the rehearsal workshop</h2><p className="muted">Plan adjacent-song medleys, measure a full setlist run, open shared Song Builder playback, and review recording bars or arrangement issues.</p><button className="btn primary" type="button" aria-expanded={rehearsalHubOpen} onClick={() => setRehearsalHubOpen((open) => !open)}>{rehearsalHubOpen ? "Close rehearsal workshop" : "Open rehearsal workshop"}</button></div>
        {rehearsalHubOpen && <SongLibraryRehearsalHub state={state} songs={allSongs} song={selectedSong} canManage={permissions.canManageSetlists} builderAvailable={state.songs.some((item) => item.id === selectedSong.id)} onChange={(next, description) => updateState(next, description, "practice")} onLaunchSong={(songId) => { selectFocusSong(songId); setActiveView("practice"); setPracticeFocusMode(true); }} />}
      </section>}

      {selectedSong && <section className="song-library-feature-grid v6-feature-grid" data-song-view-group="practice" aria-label="Practice feedback and familiar chords">
        <div className="library-management-card feature-card">
          <span className="label">Quick session outcome</span><h2>How did {selectedSong.title} feel?</h2>
          <p className="muted">A one-tap note updates your local practice history and helps rank future suggestions. It does not change mastery automatically.</p>
          <div className="chip-row">{([{ id: "easier", label: "Easier today" }, { id: "steady", label: "About the same" }, { id: "needs-work", label: "Needs more work" }] as const).map((item) => <button className={`chip ${selectedProgress?.lastOutcome === item.id ? "active" : ""}`} type="button" key={item.id} aria-pressed={selectedProgress?.lastOutcome === item.id} onClick={() => savePracticeOutcome(item.id)}>{item.label}</button>)}</div>
          {selectedProgress?.outcomeCounts && <p className="muted">Logged: {selectedProgress.outcomeCounts.easier ?? 0} easier · {selectedProgress.outcomeCounts.steady ?? 0} steady · {selectedProgress.outcomeCounts["needs-work"] ?? 0} needs-work.</p>}
        </div>
        {activeView === "practice" && <SongLibraryVocabulary song={selectedSong} songs={allSongs} familiar={state.preferences.familiarChords} onToggle={toggleFamiliarChord} onSelect={(songId) => { setSelectedId(songId); setActiveView("browse"); }} />}
      </section>}

      <section className="song-library-feature-grid scan-draft-feature" data-song-view-group="manage">
        <div className="library-management-card"><span className="label">Lead-sheet scan</span><h2>Start a song from a scan</h2><p className="muted">Convert a photo or pasted OCR text into a draft, review the proposed sections, then continue editing it in Song Builder.</p><button className="btn" type="button" aria-expanded={songScanOpen} onClick={() => setSongScanOpen((open) => !open)}>{songScanOpen ? "Close scan draft" : "Open scan-to-draft"}</button>{songScanOpen && <SongLibraryScanImport onApply={(title, sections) => { if (!permissions.canEditSongs) { setStatus("Your local role cannot create a song draft."); return; } setManualTitle(title); setManualArtist(""); setManualSections(sections); setManualChords([...new Set(sections.flatMap((section) => section.chords.split(/[\s,]+/).filter(Boolean)))].join(" ")); setManualLyrics(sections.map((section) => section.lyrics).filter(Boolean).join("\n")); setActiveView("manage"); setStatus("Scan draft is now in the editable Song Builder. Review the OCR and rights note before saving."); window.setTimeout(() => document.querySelector("#song-profile-tools")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); }} />}</div>
        <div className="library-management-card"><span className="label">Audio-to-draft</span><h2>Analyze your own recording</h2><p className="muted">Opt-in local analysis of a recording you own or may use. Nothing runs until you open the tool and select a file.</p><button className="btn" type="button" aria-expanded={audioDraftOpen} onClick={() => setAudioDraftOpen((open) => !open)}>{audioDraftOpen ? "Close audio analysis" : "Open audio analysis"}</button>{audioDraftOpen && <SongLibraryAudioDraft onApply={(title, analysis) => { if (!permissions.canEditSongs) { setStatus("Your local role cannot create a song draft."); return; } const chords = analysis.chordCandidates.join(" "); setManualTitle(title); setManualArtist(""); setManualKey(analysis.key); setManualBpm(String(analysis.bpm)); setManualChords(chords); setManualLyrics(""); setManualSections([{ title: "Review audio candidates", chords, lyrics: "", tab: "" }]); setActiveView("manage"); setStatus("A local audio analysis draft is ready. Review every chord/key/tempo estimate and add section structure yourself."); window.setTimeout(() => document.querySelector("#song-profile-tools")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); }} />}</div>
      </section>

      <section className="song-library-bottom-grid" data-song-view-group="practice manage">
        <div className="library-management-card"><span className="label">Calendar interoperability</span><h2>Move rehearsals between apps</h2><p className="muted">Export or import standard .ics events. This is a local file exchange, not a live calendar-account connection.</p><button className="btn" type="button" aria-expanded={calendarToolsOpen} onClick={() => setCalendarToolsOpen((open) => !open)}>{calendarToolsOpen ? "Hide calendar tools" : "Open calendar tools"}</button>{calendarToolsOpen && <SongLibraryCalendarTools events={careForFilters.events} onImport={saveImportedCalendarEvents} onClose={() => setCalendarToolsOpen(false)} />}</div>
        <div className="library-management-card"><span className="label">Practice paths</span><h2>Start with a named goal</h2><p className="muted">Each path keeps stages, eligible songs, and progress local to this device.</p><div className="path-template-grid">{PRACTICE_PATH_TEMPLATES.map((template) => <button className="path-template" type="button" key={template.id} onClick={() => createPath(template.id)} disabled={!permissions.canArrange}><strong>{template.name}</strong><small>{template.description}</small></button>)}</div>{state.practicePaths.map((path) => <div className="path-row" key={path.id}><span><strong>{path.name}</strong><small>{path.stages.filter((stage) => stage.completedSongIds.length >= stage.eligibleSongIds.length && stage.eligibleSongIds.length > 0).length}/{path.stages.length} stages · {path.stages.reduce((sum, stage) => sum + stage.eligibleSongIds.length, 0)} eligible songs</small></span><button className="text-button" type="button" onClick={() => startPathQueue(path)} disabled={!permissions.canArrange}>Start queue</button></div>)}</div>
        <form className="library-management-card" onSubmit={schedulePractice}><span className="label">Local calendar</span><h2>Schedule practice</h2><p className="muted">Reminders are stored locally. The browser Notification API is opt-in and never sends data to a server.</p><div className="two-inputs"><select aria-label="Schedule item type" value={scheduleKind} onChange={(event) => setScheduleKind(event.target.value as "song" | "queue")}><option value="song">Selected song</option><option value="queue">Selected queue</option></select><input aria-label="Due time" type="datetime-local" value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} required /></div><input aria-label="Reminder note" value={scheduleNote} onChange={(event) => setScheduleNote(event.target.value)} placeholder="Reminder note (optional)" /><button className="btn primary" type="submit" disabled={!permissions.canSchedule || (scheduleKind === "song" ? !selectedSong : !selectedQueue)}>Schedule locally</button>{state.scheduledItems.slice(0, 5).map((item) => <p className="schedule-row" key={item.id}>{formatDate(new Date(item.dueAt), { dateStyle: "short", timeStyle: "short" })} · {item.kind} · {item.notificationOptIn ? "notifications on" : "notifications off"}</p>)}</form>
        <div className="library-management-card"><span className="label">Local collaboration role</span><h2>Capabilities on this device</h2><select aria-label="Local collaboration role" value={state.preferences.localRole} onChange={(event) => updateState(setLibraryPreference(state, { localRole: event.target.value as SongLibraryState["preferences"]["localRole"] }), "Changed local collaboration role")}><option value="owner">Owner</option><option value="editor">Editor</option><option value="viewer">Viewer</option><option value="commenter">Commenter</option><option value="arranger">Arranger</option><option value="setlist-manager">Setlist manager</option></select><p className="muted">{permissions.canEditSongs ? "Can edit song data" : "Song data editing disabled"} · {permissions.canComment ? "Can comment" : "Commenting disabled"} · {permissions.canManageSetlists ? "Can manage setlists" : "Setlist management disabled"}</p><p className="muted">{pendingSyncSummary(state)}</p><Link className="text-button" href="/song-library/conflicts">Review offline conflict queue</Link></div>
        <div className="library-management-card"><span className="label">Privacy-preserving benchmark</span><h2>Local aggregate practice summary</h2><label><input type="checkbox" checked={state.preferences.benchmarkOptIn} onChange={() => updateState(setLibraryPreference(state, { benchmarkOptIn: !state.preferences.benchmarkOptIn }), "Changed local benchmark opt-in")} /> Opt in to local-only aggregate benchmarks</label><p className="muted">No personal data, recordings, or uploads are used. {benchmark ? `${benchmark.sessions} sessions · ${benchmark.songsPracticed} songs · ${benchmark.averageMastery}% average mastery · ${benchmark.practiceMinutes} min.` : "Opt in to see your aggregate summary."}</p><span className="privacy-status">{state.preferences.benchmarkOptIn ? "Privacy status: opted in, device-only" : "Privacy status: off"}</span></div>
      </section>

      <section className="song-library-bottom-grid" data-song-view-group="manage setlists" id="song-profile-tools">
        <div className="library-management-card"><div className="card-heading"><div><span className="label">Your collections</span><h2>Practice libraries</h2></div><span><button className="btn" type="button" onClick={createLibrary}><LocalizedCopy id="create" /></button> <button className="btn" type="button" onClick={shareLibrary} disabled={libraryId === "All"}><LocalizedCopy id="share" /></button></span></div>{state.collections.length ? state.collections.map((collection) => <div className="collection-row" key={collection.id}><span><strong>{collection.name}</strong><small>{collection.songIds.length} songs · {state.sharedAccess.filter((access) => access.libraryId === collection.id).length} collaborators</small></span><span><button className="text-button" type="button" onClick={() => { setLibraryId(collection.id); }}>Select</button> <button className="text-button" type="button" onClick={() => exportOfflineCollection(collection)}>Download offline pack</button> <button className="text-button" type="button" onClick={() => renameLibrary(collection.id)}>Rename</button> <button className="text-button" type="button" onClick={() => deleteLibrary(collection.id)}><LocalizedCopy id="delete" /></button></span></div>) : <p className="muted">Create a collection to keep a focused set of songs close at hand.</p>}</div>
        <div className="library-management-card"><span className="label">Instrument setup profiles</span><h2>Check arrangements against your gear</h2><button className="btn" type="button" aria-expanded={setupProfilesOpen} onClick={() => setSetupProfilesOpen((open) => !open)}>{setupProfilesOpen ? "Hide setup profiles" : "Manage setup profiles"}</button>{setupProfilesOpen && <SongLibrarySetupProfiles state={state} song={selectedSong} editable={permissions.canArrange} onChange={(next, description) => updateState(next, description, "practice")} />}</div>
        <form className="library-management-card" onSubmit={saveSourceLink}><div className="card-heading"><div><span className="label">{ultimateGuitarSource.label}</span><h2>Browse and save a source</h2></div><a className="btn" href={ultimateGuitarSource.searchURL(query)} target="_blank" rel="noreferrer">Browse UG ↗</a></div><p className="muted">Search Ultimate Guitar in the original site, then save a link here. No protected tab or lyric content is copied without an authorized provider.</p><input value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="Ultimate Guitar URL" required type="url" /><div className="two-inputs"><input value={sourceTitle} onChange={(event) => setSourceTitle(event.target.value)} placeholder="Song title" /><input value={sourceArtist} onChange={(event) => setSourceArtist(event.target.value)} placeholder="Artist" /></div><textarea value={sourceNotes} onChange={(event) => setSourceNotes(event.target.value)} placeholder="Your practice notes (optional)" rows={3} /><button className="btn primary" type="submit">Save source link</button></form>
        <form className="library-management-card" onSubmit={saveManualSong}><div className="card-heading"><div><span className="label">Custom song</span><h2>Create and edit sections</h2></div></div><div className="two-inputs"><input aria-label="Song title" value={manualTitle} onChange={(event) => setManualTitle(event.target.value)} placeholder="Song title" required /><input aria-label="Artist" value={manualArtist} onChange={(event) => setManualArtist(event.target.value)} placeholder="Artist" /></div><div className="two-inputs"><input aria-label="Key" value={manualKey} onChange={(event) => setManualKey(event.target.value)} placeholder="Key" /><input aria-label="Meter" value={manualMeter} onChange={(event) => setManualMeter(event.target.value)} placeholder="Meter" /><input aria-label="BPM" value={manualBpm} onChange={(event) => setManualBpm(event.target.value)} type="number" min="40" max="240" placeholder="BPM" /></div>
          <div className="arrangement-template-tools"><label>Reusable layout<select aria-label="Reusable arrangement template" value={selectedArrangementTemplateId} onChange={(event) => { setSelectedArrangementTemplateId(event.target.value); const template = arrangementTemplates.find((item) => item.id === event.target.value); if (template) applyManualArrangementTemplate(template); }}><option value="">Choose saved template</option>{arrangementTemplates.map((template) => <option key={template.id} value={template.id}>{template.name} · {template.sections.length} sections</option>)}</select></label><label>Save current layout as<input aria-label="New arrangement template name" value={arrangementTemplateName} onChange={(event) => setArrangementTemplateName(event.target.value)} maxLength={80} placeholder="e.g. Verse / chorus / bridge" /></label><button className="btn" type="button" onClick={saveManualArrangementTemplate} disabled={!permissions.canEditSongs || !arrangementTemplatesLoaded || !arrangementTemplateName.trim()}>Save / replace template</button>{arrangementTemplates.find((template) => template.id === selectedArrangementTemplateId) && <button className="text-button danger-text" type="button" onClick={() => { const template = arrangementTemplates.find((item) => item.id === selectedArrangementTemplateId); if (template && window.confirm(`Delete the browser-local template “${template.name}”?`)) { setArrangementTemplates((items) => removeSongArrangementTemplate(items, template.id)); setSelectedArrangementTemplateId(""); } }}>Delete selected template</button>}<small className="muted">Saving with an existing name replaces that template. Templates stay in this browser and are not included in song exports or share payloads. They can include lyrics/tab, so only save content you are authorized to store.</small></div>
          {manualSections.map((section, index) => <fieldset className="manual-section-editor" key={index}><legend>Section {index + 1}</legend><input aria-label={`Section ${index + 1} title`} value={section.title} onChange={(event) => updateManualSection(index, "title", event.target.value)} placeholder="Section title" /><input aria-label={`Section ${index + 1} chords`} value={section.chords} onChange={(event) => updateManualSection(index, "chords", event.target.value)} placeholder="Chords, e.g. C G Am F" /><textarea aria-label={`Section ${index + 1} lyrics`} value={section.lyrics} onChange={(event) => updateManualSection(index, "lyrics", event.target.value)} placeholder="Lyrics" rows={2} /><textarea aria-label={`Section ${index + 1} tab`} value={section.tab} onChange={(event) => updateManualSection(index, "tab", event.target.value)} placeholder="Tab lines (optional)" rows={2} />{manualSections.length > 1 && <button className="text-button" type="button" onClick={() => setManualSections((sections) => sections.filter((_, sectionIndex) => sectionIndex !== index))}>Remove section</button>}</fieldset>)}<button className="btn" type="button" onClick={() => setManualSections((sections) => sections.length >= 16 ? sections : [...sections, { title: `Section ${sections.length + 1}`, chords: "", lyrics: "", tab: "" }])} disabled={manualSections.length >= 16}>Add section</button><button className="btn" type="button" onClick={reviewManualSongDraft} disabled={!permissions.canEditSongs}>Review current draft</button>{manualAuditIssues && <div className="manual-audit-preview" role="status" aria-live="polite"><strong>{manualAuditIssues.length ? `${manualAuditIssues.length} review item${manualAuditIssues.length === 1 ? "" : "s"}` : "Draft checks passed"}</strong>{manualAuditIssues.length ? <ul>{manualAuditIssues.map((issue) => <li key={issue}>{issue}</li>)}</ul> : <p>Title, key, meter, tempo, section structure, chords, and variations passed local checks.</p>}</div>}<button className="btn primary" type="submit">Save custom song</button></form>
        <div className="library-management-card"><div className="card-heading"><div><span className="label">Practice queues</span><h2>Drag songs into order</h2></div><span><button className="btn" type="button" onClick={addQueue}>New queue</button> <button className="btn" type="button" onClick={makeRecommendedQueue}>Smart plan</button></span></div>{state.practiceQueues.length ? state.practiceQueues.map((queue) => <div className="queue-card" key={queue.id}><strong>{queue.name}</strong><small className="muted">{queue.songIds.length} songs · {queue.targetDurationMinutes ?? 30} min target{queue.name.toLowerCase().includes("smart") ? " · balanced weak/new/review" : ""}</small>{queue.songIds.map((songID, index) => <div className="queue-row" draggable key={songID} onDragStart={(event) => event.dataTransfer.setData("text/song-id", songID)} onDrop={(event) => { event.preventDefault(); const dragged = event.dataTransfer.getData("text/song-id"); if (dragged && dragged !== songID) { const from = queue.songIds.indexOf(dragged); const to = queue.songIds.indexOf(songID); const songIds = [...queue.songIds]; songIds.splice(from, 1); songIds.splice(to, 0, dragged); updateState({ ...state, practiceQueues: state.practiceQueues.map((item) => item.id === queue.id ? { ...item, songIds, updatedAt: new Date().toISOString() } : item) }); } }} onDragOver={(event) => event.preventDefault()}><span>{index + 1}. {allSongs.find((song) => song.id === songID)?.title ?? "Missing song"}</span><span><button className="text-button" type="button" onClick={() => moveQueueSong(queue.id, songID, -1)} aria-label="Move song up">↑</button> <button className="text-button" type="button" onClick={() => moveQueueSong(queue.id, songID, 1)} aria-label="Move song down">↓</button></span></div>)}<button className="text-button" type="button" onClick={() => { setQueueId(queue.id); const first = allSongs.find((song) => song.id === queue.songIds[0]); if (first) { setSelectedId(first.id); setSelectedVariationId(queue.songIds[0] ? first.variations[0]?.id ?? "" : ""); } }}>Launch first song</button></div>) : <p className="muted">Create a queue, then add songs from the detail panel.</p>}</div>
        <form className="library-management-card" onSubmit={createSetlist}><div className="card-heading"><div><span className="label">Setlists</span><h2>Plan a seamless live run</h2></div></div><div className="two-inputs"><input aria-label="Setlist name" value={setlistName} onChange={(event) => setSetlistName(event.target.value)} placeholder="Setlist name" /><input aria-label="Target duration minutes" type="number" min="5" max="360" value={setlistDuration} onChange={(event) => setSetlistDuration(event.target.value)} placeholder="Target minutes" /></div><div className="two-inputs"><input aria-label="Capo and tuning change notes" value={setlistChangeNotes} onChange={(event) => setSetlistChangeNotes(event.target.value)} placeholder="Capo/tuning change notes (optional)" /><input aria-label="Between-song change break seconds" type="number" min="0" max="600" value={setlistBreakSeconds} onChange={(event) => setSetlistBreakSeconds(event.target.value)} placeholder="Change break seconds" /></div><p className="muted">Duration estimates include each song plus configured capo/tuning change breaks. Start the first song from the selected setlist below.</p><button className="btn primary" type="submit" disabled={!permissions.canManageSetlists}>Create from selected queue</button>{state.setlists.filter((setlist) => showArchived || !setlist.archivedAt).map((setlist) => { const timeline = estimateSetlistTimeline(setlist, allSongs); return <div className="setlist-row" key={setlist.id}><span><strong>{setlist.name}{setlist.archivedAt ? " · archived" : ""}</strong><small>{setlist.entries.length} songs · estimated {timeline.totalMinutes} min · {timeline.breakMinutes} min change breaks{setlist.entries[0]?.changeNotes ? ` · ${setlist.entries[0].changeNotes}` : ""}</small></span><span><button className="text-button" type="button" onClick={() => launchSetlist(setlist)}>Launch</button> <button className="text-button" type="button" onClick={() => updateState(archiveSetlist(state, setlist.id, !setlist.archivedAt), `${setlist.archivedAt ? "Restored" : "Archived"} setlist`, "archive")}>{setlist.archivedAt ? "Unarchive" : "Archive"}</button></span></div>; })}{selectedSetlistTimeline && <p className="muted">Selected queue preview: {selectedSetlistTimeline.totalMinutes} min total · {selectedSetlistTimeline.songMinutes} min songs · {selectedSetlistTimeline.breakMinutes} min breaks.</p>}</form>
        <div className="library-management-card"><span className="label">Practice modes</span><h2>Make practice more accessible</h2><label><input type="checkbox" checked={state.preferences.largePrint} onChange={() => updatePreference("largePrint")} /> Large-print Song Coach</label><label><input type="checkbox" checked={state.preferences.handsFree} onChange={() => updatePreference("handsFree")} /> Hands-free controls, voice, and MIDI pedal</label><label><input type="checkbox" checked={state.preferences.simplifyMode} onChange={() => updatePreference("simplifyMode")} /> Simplify mode · easier substitutions, reduced rhythm, 75% BPM</label><p className="muted">Simplify mode is a practice aid; it does not overwrite the source arrangement.</p></div>
      </section>
      <section className="song-library-bottom-grid" data-song-view-group="practice manage">
        <div className="library-management-card"><span className="label">Weekly recap</span><h2>{weeklyRecapData.sessions} sessions · {weeklyRecapData.minutes} min</h2><p className="muted">{weeklyRecapData.completedSongs.length ? `Practiced: ${weeklyRecapData.completedSongs.map((song) => song.title).join(", ")}` : "Complete a practice session to start your recap."}</p><p className="muted">Improving sections: {weeklyRecapData.improvingSections.length ? weeklyRecapData.improvingSections.map((item) => `${allSongs.find((song) => song.id === item.songId)?.title ?? "Song"} · ${item.mastery}%`).join(", ") : "Keep logging mastery to see trends."}</p><strong>Recommended next: {practicePriorities[0]?.title ?? state.practiceQueues.find((queue) => queue.name.toLowerCase().includes("smart"))?.name ?? "Create a smart plan"}</strong>{practicePriorities[0] && <><p className="muted">{practicePriorities[0].reasons.slice(0, 2).join(" · ")}</p><button className="text-button" type="button" onClick={() => { setSelectedId(practicePriorities[0].songId); setActiveView("practice"); }}>Select recommended song</button></>}</div>
        <form className="library-management-card session-wrap-up" onSubmit={savePracticeWrapUp} aria-labelledby="practice-wrap-up-title">
          <span className="label">Practice session wrap-up</span><h2 id="practice-wrap-up-title">Capture what changed</h2>
          <p className="muted">Log the session you just completed. Your self-rated outcome feeds the transparent next-practice ranking; notes stay local.</p>
          <div className="two-inputs"><label>Song<select value={selectedSong?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)} aria-label="Song practiced"><option value="" disabled>Select a song</option>{visibleSongs.map((song) => <option key={song.id} value={song.id}>{song.title} · {song.artist}</option>)}</select></label><label>Minutes<input type="number" min="1" max="240" value={sessionMinutes} onChange={(event) => setSessionMinutes(event.target.value)} aria-label="Practice session minutes" /></label></div>
          <div className="two-inputs"><label>Session result<select value={sessionOutcome} onChange={(event) => setSessionOutcome(event.target.value as SongPracticeOutcome)}><option value="easier">Easier today</option><option value="steady">About the same</option><option value="needs-work">Needs more work</option></select></label><label>Section<select value={sessionSectionId} onChange={(event) => setSessionSectionId(event.target.value)} aria-label="Practiced section"><option value="">Whole song / not specified</option>{selectedSong?.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label></div>
          <label>What improved?<textarea value={sessionImprovement} onChange={(event) => setSessionImprovement(event.target.value)} maxLength={1200} rows={2} /></label>
          <label>Where did it break down?<textarea value={sessionBreakdown} onChange={(event) => setSessionBreakdown(event.target.value)} maxLength={1200} rows={2} /></label>
          <label>Next step<textarea value={sessionNextStep} onChange={(event) => setSessionNextStep(event.target.value)} maxLength={800} rows={2} /></label>
          <button className="btn primary" type="submit" disabled={!selectedSong}>Save session and journal</button>
          {selectedSong && state.journalEntries.filter((entry) => entry.songId === selectedSong.id).slice(0, 2).map((entry) => <article className="journal-recent-entry" key={entry.id}><strong>{formatDate(new Date(entry.createdAt))}{entry.sectionId ? ` · ${selectedSong.sections.find((section) => section.id === entry.sectionId)?.title ?? "section"}` : ""}</strong><span>Improved: {entry.improvement || "Not noted"}</span>{entry.breakdown && <span>Breakdown: {entry.breakdown}</span>}{entry.nextStep && <span>Next: {entry.nextStep}</span>}</article>)}
        </form>
        <div className="library-management-card">
          <div className="card-heading"><div><span className="label">Offline lead sheet</span><h2>Export or import a preset</h2></div><button className="btn" type="button" onClick={() => window.print()}>Print lead sheet</button></div>
          <p className="muted">Review a local round-trip before exporting. MusicXML exchanges licensed, uncompressed score-partwise files (notes, measures, harmony, meter, tuning, and capo); .mxl archives are not supported. App-only lyric/section metadata uses a MusicXML miscellaneous-field extension.</p>
          <div className="two-inputs"><select aria-label="Preset format" value={presetFormat} onChange={(event) => { setPresetFormat(event.target.value as typeof presetFormat); setPresetRoundTrip(null); }}><option value="chordpro">ChordPro</option><option value="plain-tab">Plain-text tab</option><option value="musicxml">MusicXML (licensed only)</option></select><label className="checkbox-label"><input type="checkbox" checked={licensedMusicXml} onChange={(event) => { setLicensedMusicXml(event.target.checked); setPresetRoundTrip(null); }} /> I have rights for MusicXML</label></div>
          <div className="preset-actions"><button className="btn" type="button" onClick={exportPreset} disabled={!selectedSong}>Review export</button><button className="btn primary" type="button" onClick={downloadReviewedPreset} disabled={!selectedSong || presetRoundTrip?.songId !== selectedSong.id || presetRoundTrip.format !== presetFormat || presetRoundTrip.licensed !== licensedMusicXml || !presetRoundTrip.report.allowed}>Download reviewed preset</button><label className="btn">Import preset<input type="file" accept={presetFormat === "musicxml" ? ".musicxml,.xml" : ".txt,.pro,.chopro"} hidden onChange={importPreset} /></label></div>
          {presetRoundTrip?.songId === selectedSong?.id && presetRoundTrip.format === presetFormat && presetRoundTrip.licensed === licensedMusicXml && <div className="export-roundtrip-review" role="status" aria-live="polite"><strong>{presetRoundTrip.report.allowed ? presetRoundTrip.report.faithful ? "Supported content passed round-trip checks" : "Review round-trip differences" : "Export blocked"}</strong>{presetRoundTrip.report.checks.map((item) => <span key={item}>✓ {item}</span>)}{presetRoundTrip.report.warnings.map((item) => <span key={item}>⚠ {item}</span>)}{presetRoundTrip.report.text && <details><summary>Preview exported text</summary><pre>{presetRoundTrip.report.text}</pre></details>}</div>}
        </div>
      </section>
      <section className="song-library-bottom-grid" data-song-view-group="practice">
        <div className="library-management-card"><span className="label">Weekly practice goal</span><h2>{state.weeklyGoal.completedSessions} / {state.weeklyGoal.targetSessions} sessions</h2><div className="goal-bar"><span style={{ width: `${Math.min(100, (state.weeklyGoal.completedSessions / Math.max(1, state.weeklyGoal.targetSessions)) * 100)}%` }} /></div><form className="inline-form" onSubmit={(event) => { event.preventDefault(); updateState(setWeeklyGoal(state, Number(goalInput))); }}><input aria-label="Weekly practice sessions" type="number" min="1" max="30" value={goalInput} onChange={(event) => setGoalInput(event.target.value)} /><button className="btn" type="submit">Set goal</button></form><button className="btn" type="button" onClick={() => selectedSong && updateState(recordPracticeSession(state, selectedSong.id, 15 * 60000, 0))}>Log 15-minute session</button><p className="muted">{weeklyStats.minutes} minutes · {weeklyStats.sessions} sessions · {weeklyStats.streak}-day streak</p></div>
        <div className="library-management-card"><span className="label">Mastery chart</span><h2>Section progress</h2>{selectedProgress?.sectionMastery && Object.entries(selectedProgress.sectionMastery).map(([sectionID, value]) => <div className="mastery-chart-row" key={sectionID}><span>{selectedSong?.sections.find((section) => section.id === sectionID)?.title ?? sectionID}</span><span className="mastery-bar"><i style={{ width: `${value}%` }} /></span><strong>{value}%</strong></div>)}{!selectedProgress?.sectionMastery && <p className="muted">Mark section mastery from the song detail panel.</p>}<p className="muted">Mastery improvement this week: {weeklyStats.averageMasteryDelta}%</p></div>
        <div className="library-management-card"><span className="label">Continue practicing</span><h2>{resumeSong?.title ?? "No queue in progress"}</h2>{resumeSong ? <Link className="btn primary" href={`/songs?songId=${encodeURIComponent(resumeSong.id)}&variationId=${encodeURIComponent(state.resumePoint?.variationId ?? "")}&sectionId=${encodeURIComponent(state.resumePoint?.sectionId ?? "")}&step=${state.resumePoint?.stepIndex ?? 0}&tempo=${state.resumePoint?.tempoBpm ?? resumeSong.bpm}&returnTo=${encodeURIComponent(`/song-library?songId=${encodeURIComponent(resumeSong.id)}&variationId=${encodeURIComponent(state.resumePoint?.variationId ?? "")}&sectionId=${encodeURIComponent(state.resumePoint?.sectionId ?? "")}`)}`}>Resume {state.resumePoint?.sectionId ? `· ${resumeSong.sections.find((section) => section.id === state.resumePoint?.sectionId)?.title ?? "section"}` : "queue"}</Link> : <p className="muted">Open a song from a queue to save your resume point.</p>}{state.queueHistory.length > 0 && <p className="muted">Last completed: {formatDate(new Date(state.queueHistory[0].completedAt))}</p>}<button className="btn" type="button" onClick={completeSelectedQueue} disabled={queueId === "All"}>Complete selected queue</button></div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="practice manage">
        <form className="library-management-card feature-card" onSubmit={saveReadiness}>
          <span className="label">Private learning readiness</span><h2>Check in before you play</h2>
          <p className="muted">A transparent, non-medical self-check. It stays in this browser and is capped at 30 entries; it is not a diagnosis or health claim.</p>
          <div className="three-inputs"><label>Sleep/rest<select value={readinessSleep} onChange={(event) => setReadinessSleep(event.target.value as typeof readinessSleep)}><option value="rested">Rested</option><option value="okay">Okay</option><option value="tired">Tired</option></select></label><label>Workload<select value={readinessWorkload} onChange={(event) => setReadinessWorkload(event.target.value as typeof readinessWorkload)}><option value="light">Light</option><option value="typical">Typical</option><option value="heavy">Heavy</option></select></label><label>Hand fatigue<select value={readinessFatigue} onChange={(event) => setReadinessFatigue(event.target.value as typeof readinessFatigue)}><option value="none">None</option><option value="some">Some</option><option value="high">High</option></select></label></div>
          <textarea value={readinessNote} onChange={(event) => setReadinessNote(event.target.value)} maxLength={240} rows={2} placeholder="Optional private hand-fatigue note (240 characters)" aria-label="Private hand fatigue note" />
          <div className="readiness-score" aria-live="polite"><strong>{readinessPreview.score}/100</strong><span>Suggested {readinessPreview.suggestion} session</span></div><button className="btn primary" type="submit">Save private check-in</button>
          {state.readinessHistory[0] && <p className="muted">Last check-in: {state.readinessHistory[0].score}/100 · {state.readinessHistory[0].suggestion} · {formatDate(new Date(state.readinessHistory[0].createdAt))}</p>}
        </form>
        <form className="library-management-card feature-card" onSubmit={saveDraft}>
          <span className="label">Quick-capture inbox</span><h2>Catch an idea before it disappears</h2><p className="muted">Drafts are lightweight text and chord metadata only. Promote one into a manual song when it is ready.</p>
          <div className="two-inputs"><input value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder="Working title" aria-label="Draft title" /><input value={draftArtist} onChange={(event) => setDraftArtist(event.target.value)} placeholder="Artist (optional)" aria-label="Draft artist" /></div><textarea value={draftIdea} onChange={(event) => setDraftIdea(event.target.value)} maxLength={2000} rows={2} placeholder="Lyric or chord idea" aria-label="Draft idea" /><input value={draftChords} onChange={(event) => setDraftChords(event.target.value)} placeholder="Chord ideas, e.g. C G Am F" aria-label="Draft chord ideas" /><button className="btn primary" type="submit">Capture draft</button>
          <div className="draft-list">{state.drafts.filter((draft) => !draft.archivedAt).slice(0, 5).map((draft) => <article key={draft.id}><strong>{draft.title}</strong><small>{draft.artist || "No artist"} · {draft.chordIdeas.join(" ") || "No chords yet"}</small><p>{draft.idea || "No lyric note yet."}</p><span><button className="text-button" type="button" onClick={() => promoteDraft(draft)} disabled={!permissions.canEditSongs}>Promote to song</button>{permissions.canEditSongs && <button className="text-button" type="button" onClick={() => updateState(archiveDraft(state, draft.id), "Archived a song draft", "archive")}>Move to archive</button>}</span></article>)}{!state.drafts.some((draft) => !draft.archivedAt) && <p className="muted">Your inbox is empty.</p>}</div>
          {state.drafts.some((draft) => draft.archivedAt) && <details className="archived-drafts"><summary>Archived drafts ({state.drafts.filter((draft) => draft.archivedAt).length})</summary>{state.drafts.filter((draft) => draft.archivedAt).slice(0, 20).map((draft) => <article key={draft.id}><strong>{draft.title}</strong><span>{draft.artist || "No artist"} · {draft.chordIdeas.join(" ") || "No chords yet"}</span><button className="text-button" type="button" onClick={() => updateState(archiveDraft(state, draft.id, false), `Restored draft “${draft.title}”`, "archive")} disabled={!permissions.canEditSongs}>Restore to inbox</button></article>)}</details>}
        </form>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="practice">
        <div className="library-management-card feature-card">
          <span className="label">Song-specific fretboard</span><h2>{selectedSong?.title ?? "Select a song"}</h2><p className="muted">Known tuning: {fretboard?.tuningLabel ?? "Select a variation"}. Tones are derived from the stored chord vocabulary; suggested scales are starting points, not claims about the original recording.</p>
          {fretboard && <><div className="fretboard" role="img" aria-label={`Fretboard for ${selectedSong?.title}; chord tones are marked with a dot`}>{fretboard.strings.map((string, stringIndex) => <div className="fretboard-string" key={`${string.name}-${stringIndex}`}><span className="fretboard-label">{string.name}</span>{string.notes.map((note) => <span className={`fret-cell ${note.tone ? "tone" : ""}`} key={`${stringIndex}-${note.fret}`} title={`${note.note}, fret ${note.fret}`}>{note.tone ? note.note : ""}</span>)}</div>)}</div><details className="accessible-fretboard"><summary>Text fretboard fallback</summary><p>Chord tones: {fretboard.chordTones.join(", ") || "No chord tones found"}.</p>{fretboard.strings.map((string, index) => <p key={`${string.name}-text-${index}`}>{string.name}: {string.notes.filter((note) => note.tone).map((note) => `${note.note} fret ${note.fret}`).join(", ") || "no chord tones in first 12 frets"}</p>)}</details><p className="muted">Scale suggestions: {fretboard.scaleSuggestions.join(" · ")}</p></>}
        </div>
        <div className="library-management-card feature-card">
          <span className="label">Intelligent song relationships</span><h2>Keep the next song close</h2><p className="muted">Derived locally from chords, variation feel, meter, tags, and difficulty metadata. No AI or network call.</p><div className="relationship-list">{relationships.map((relationship) => <article key={`${relationship.kind}-${relationship.songId}`}><strong>{relationship.kind}</strong><span>{relationship.title} · {relationship.score}/100</span><small>{relationship.reason}</small></article>)}{!relationships.length && <p className="muted">Add more songs or chord metadata to see relationships.</p>}</div>
        </div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="practice">
        <div className="library-management-card feature-card">
          <span className="label">Transition warm-ups</span><h2>Target the hardest changes</h2><p className="muted">These short drills come from the selected song&apos;s transition heatmap. Adjust repetitions before you start; no audio is generated automatically.</p><div className="warmup-list">{warmups.map((warmup) => <article key={warmup.id}><strong>{warmup.transition}</strong><small>{warmup.instruction}</small><label>Repetitions <input type="number" min="2" max="30" value={warmupRepetitions[warmup.id] ?? warmup.repetitions} onChange={(event) => setWarmupRepetitions({ ...warmupRepetitions, [warmup.id]: Math.max(2, Math.min(30, Number(event.target.value) || warmup.repetitions)) })} /></label><button className="text-button" type="button" onClick={() => setStatus(`${warmup.transition}: ${warmupRepetitions[warmup.id] ?? warmup.repetitions} slow repetitions at ${warmup.tempo} BPM.`)}>Start targeted drill</button></article>)}{!warmups.length && <p className="muted">Practice a song with at least one chord transition to generate drills.</p>}</div>
        </div>
        <div className="library-management-card feature-card">
          <span className="label">Rotation mode</span><h2>Make room for neglected songs</h2><p className="muted">{rotationPreview.explanation}</p><p><strong>Next queue:</strong> {rotationPreview.queue.songIds.map((songId) => allSongs.find((song) => song.id === songId)?.title).filter(Boolean).join(" · ") || "No songs yet"}</p><button className="btn primary" type="button" onClick={createRotationQueue} disabled={!permissions.canArrange}>Create rotation queue</button>
        </div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="practice manage">
        <form className="library-management-card feature-card" onSubmit={saveJournal}>
          <span className="label">Practice journal</span><h2>Notice the useful details</h2><p className="muted">Use the prompts to record improvement and breakdowns without attaching recordings or making medical claims.</p><div className="two-inputs"><select aria-label="Journal song" value={selectedSong?.id ?? ""} disabled><option>{selectedSong?.title ?? "No song selected"}</option></select><select aria-label="Journal section" value={journalSectionId} onChange={(event) => setJournalSectionId(event.target.value)}><option value="">Whole song</option>{selectedSong?.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></div><textarea value={journalImprovement} onChange={(event) => setJournalImprovement(event.target.value)} maxLength={1200} rows={2} placeholder="What improved today?" aria-label="What improved today" /><textarea value={journalBreakdown} onChange={(event) => setJournalBreakdown(event.target.value)} maxLength={1200} rows={2} placeholder="Where did it break down?" aria-label="Where did it break down" /><input value={journalNextStep} onChange={(event) => setJournalNextStep(event.target.value)} maxLength={800} placeholder="Next small step (optional)" aria-label="Next small step" /><button className="btn primary" type="submit">Save journal entry</button><div className="journal-list">{state.journalEntries.slice(0, 4).map((entry) => <article key={entry.id}><strong>{formatDate(new Date(entry.createdAt))} · {allSongs.find((song) => song.id === entry.songId)?.title ?? "General practice"}</strong><p><b>Improved:</b> {entry.improvement || "—"}</p><p><b>Breakdown:</b> {entry.breakdown || "—"}</p>{entry.nextStep && <small>Next: {entry.nextStep}</small>}</article>)}{!state.journalEntries.length && <p className="muted">Your dated entries will appear here.</p>}</div>
        </form>
        <div className="library-management-card feature-card">
          <span className="label">Teacher / student assignments</span><h2>Local handoffs with clear roles</h2><p className="muted">Owner/editor roles can assign and give feedback. Viewer/commenter roles can read shared details and comment, but never receive assignment edit controls.</p>
          {permissions.canManageAssignments && <form className="assignment-form" onSubmit={saveAssignment}><input value={assignmentStudent} onChange={(event) => setAssignmentStudent(event.target.value)} placeholder="Student label or local account ID" aria-label="Student label" /><input type="datetime-local" required value={assignmentDueAt} onChange={(event) => setAssignmentDueAt(event.target.value)} aria-label="Assignment due date" /><textarea value={assignmentFeedback} onChange={(event) => setAssignmentFeedback(event.target.value)} maxLength={1200} rows={2} placeholder="Initial feedback (optional)" aria-label="Initial assignment feedback" /><label>Visibility<select value={assignmentVisibility} onChange={(event) => setAssignmentVisibility(event.target.value as typeof assignmentVisibility)}><option value="shared">Shared with student</option><option value="teacher-only">Teacher only</option></select></label><button className="btn primary" type="submit" disabled={!selectedSong}>Assign selected song</button></form>}
          <div className="assignment-list">{state.assignments.filter((assignment) => !selectedSong || assignment.songId === selectedSong.id).slice(0, 8).map((assignment) => { const comments = visibleAssignmentComments(state, assignment.id, state.preferences.localRole); return <article key={assignment.id}><strong>{allSongs.find((song) => song.id === assignment.songId)?.title ?? "Song"} → {assignment.assigneeId}</strong><small>Due {formatDate(new Date(assignment.dueAt))} · {assignment.visibility}</small>{assignment.feedback && <p>{assignment.feedback}</p>}{comments.map((comment) => <p className="comment-note" key={comment.id}><b>{comment.authorId}</b> · {comment.visibility}: {comment.body}</p>)}{permissions.canCommentAssignments && <div className="inline-form"><input value={assignmentComment} onChange={(event) => setAssignmentComment(event.target.value)} placeholder="Comment in this thread" aria-label="Assignment comment" /><button className="text-button" type="button" onClick={() => saveAssignmentComment(assignment.id, "shared")}>Comment</button>{permissions.canEditAssignmentFeedback && <button className="text-button" type="button" onClick={() => saveAssignmentComment(assignment.id, "teacher-only")}>Teacher note</button>}</div>}</article>; })}{!state.assignments.length && <p className="muted">No assignment is attached to the selected song.</p>}</div>
        </div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="manage setlists">
        <div className="library-management-card feature-card">
          <span className="label">Concert version</span><h2>Resolve a live override without changing the source</h2><p className="muted">Overrides are stored per setlist/song. The original variation remains the source, and Coach opens with the resolved tempo, tuning, capo, and fallback mode.</p><div className="two-inputs"><select aria-label="Concert setlist" value={concertSetlistId} onChange={(event) => setConcertSetlistId(event.target.value)}><option value="">Choose a setlist</option>{state.setlists.filter((setlist) => !setlist.archivedAt).map((setlist) => <option key={setlist.id} value={setlist.id}>{setlist.name}</option>)}</select><select aria-label="Concert song" value={selectedSong?.id ?? ""} disabled><option>{selectedSong?.title ?? "Select a song above"}</option></select></div><div className="three-inputs"><input type="number" min="40" max="240" value={concertTempo} onChange={(event) => setConcertTempo(event.target.value)} placeholder="Tempo override" aria-label="Concert tempo" /><input type="number" min="0" max="12" value={concertCapo} onChange={(event) => setConcertCapo(event.target.value)} placeholder="Capo override" aria-label="Concert capo" /><input value={concertTuning} onChange={(event) => setConcertTuning(event.target.value)} placeholder="Tuning ID" aria-label="Concert tuning" /></div><input value={concertNotes} onChange={(event) => setConcertNotes(event.target.value)} maxLength={400} placeholder="Changeover/performance notes" aria-label="Concert notes" /><label className="checkbox-label"><input type="checkbox" checked={concertSimplified} onChange={(event) => setConcertSimplified(event.target.checked)} /> Use simplified fallback if needed</label><button className="btn primary" type="button" onClick={saveConcertOverride} disabled={!activeConcertSetlist || !selectedSong || !permissions.canManageSetlists}>Save concert override</button>{resolvedConcert && <p className="resolved-version" aria-live="polite">Resolved: {resolvedConcert.tempo} BPM · capo {resolvedConcert.capo} · {resolvedConcert.tuningId}{resolvedConcert.simplifiedFallback ? " · simplified fallback" : ""} · source variation preserved.</p>}
        </div>
        <div className="library-management-card feature-card">
          <span className="label">Data retention</span><h2>See what local storage represents</h2><p className="muted">Estimates are based on bounded metadata and recording durations. Song Library localStorage never stores audio/video blobs; recording files live separately in browser storage.</p><div className="retention-grid"><span><b>Library metadata</b><strong>{formatSongLibraryBytes(retention.metadataBytes)}</strong></span><span><b>Audio references</b><strong>{formatSongLibraryBytes(retention.recordingReferenceBytes)}</strong></span><span><b>Estimated stored audio</b><strong>{formatSongLibraryBytes(retention.estimatedAudioBytes)} · {retention.audioCount} file(s)</strong></span><span><b>Video references</b><strong>{formatSongLibraryBytes(retention.videoReferenceBytes)} · {retention.videoCount}</strong></span><span><b>Archived metadata candidate</b><strong>{formatSongLibraryBytes(retention.archivedMetadataBytes)}</strong></span></div><p className="muted">{retention.suggestion}</p><div className="retention-actions"><button className="btn" type="button" onClick={clearArchivedMetadata} disabled={!permissions.canManageAssignments || !retention.archivedMetadataBytes}>Remove archived metadata only</button><button className="btn danger-button" type="button" onClick={() => void deleteArchivedAudio()} disabled={!permissions.canManageAssignments || !state.recordings.some((recording) => recording.archivedAt)}>Confirm delete archived audio files</button></div></div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="practice">
        <div className="library-management-card feature-card"><span className="label">Section review queue</span><h2>{dueReviews.length} section{dueReviews.length === 1 ? "" : "s"} due</h2><p className="muted">Reviews are scheduled per section with deterministic intervals. Due sections are placed first in new smart queues.</p>{dueReviews.slice(0, 8).map((review) => <button className="queue-row" type="button" key={`${review.songId}:${review.sectionId}`} onClick={() => { setSelectedId(review.songId); setStatus(`Opened ${review.title} for review.`); }}>{allSongs.find((song) => song.id === review.songId)?.title ?? review.songId} · {review.title}</button>)}{!dueReviews.length && <p className="muted">Nothing is due right now.</p>}</div>
        <div className="library-management-card feature-card"><span className="label">Tempo ramp</span><h2>Advance only on success</h2><p className="muted">A ramp increments after the configured number of successful repetitions. Failed repetitions never advance the tempo.</p><div className="three-inputs"><input aria-label="Ramp start BPM" type="number" min="40" max="240" value={rampStart} onChange={(event) => setRampStart(event.target.value)} /><input aria-label="Ramp end BPM" type="number" min="40" max="240" value={rampEnd} onChange={(event) => setRampEnd(event.target.value)} /><input aria-label="Ramp step BPM" type="number" min="1" max="20" value={rampStep} onChange={(event) => setRampStep(event.target.value)} /></div><label>Successful repetitions per advance <input type="number" min="1" max="100" value={rampRepetitions} onChange={(event) => setRampRepetitions(event.target.value)} /></label><button className="btn primary" type="button" onClick={saveTempoRamp} disabled={!selectedSong}>Create ramp for selected variation</button>{selectedRamps.map((ramp) => <div className="goal-row" key={ramp.id}><span>{ramp.currentBpm}/{ramp.endBpm} BPM · {ramp.successfulRepetitions}/{ramp.repetitions} successes</span><span><button className="text-button" type="button" onClick={() => updateState(recordTempoRampRepetition(state, ramp.id, true), "Logged successful tempo-ramp repetition", "practice")}>Success</button> <button className="text-button" type="button" onClick={() => updateState(recordTempoRampRepetition(state, ramp.id, false), "Logged failed tempo-ramp repetition", "practice")}>Failed</button></span></div>)}</div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="setlists">
        <div className="library-management-card feature-card"><span className="label">Transition goals</span><h2>Manual + automatic goals</h2><div className="two-inputs"><input aria-label="From chord" placeholder="From chord" value={manualGoalFrom} onChange={(event) => setManualGoalFrom(event.target.value)} /><input aria-label="To chord" placeholder="To chord" value={manualGoalTo} onChange={(event) => setManualGoalTo(event.target.value)} /></div><div className="inline-form"><input aria-label="Transition repetitions" type="number" min="1" max="1000" value={manualGoalTarget} onChange={(event) => setManualGoalTarget(event.target.value)} /><button className="btn" type="button" onClick={addManualTransitionGoal}>Add manual goal</button><button className="btn" type="button" onClick={generateTransitionGoals}>Generate from heatmap</button></div>{selectedGoals.map((goal) => <div className="goal-row" key={goal.id}><span>{goal.from} → {goal.to} · {goal.completedRepetitions}/{goal.targetRepetitions} · {goal.source}</span><button className="text-button" type="button" disabled={Boolean(goal.completedAt)} onClick={() => updateState(recordTransitionGoalRepetition(state, goal.id, true), "Logged successful transition repetition", "practice")}>{goal.completedAt ? "Complete" : "Log success"}</button></div>)}</div>
        <div className="library-management-card feature-card"><span className="label">Rehearsal checklist</span><h2>Reusable, tracked per setlist</h2><button className="btn" type="button" onClick={createChecklist}>Create default checklist</button>{state.rehearsalChecklists.slice(0, 3).map((checklist) => { const scope = { setlistId: concertSetlistId || undefined }; const checked = state.checklistProgress.find((item) => item.checklistId === checklist.id && item.setlistId === scope.setlistId)?.checkedItemIds ?? []; return <fieldset className="checklist" key={checklist.id}><legend>{checklist.name} {concertSetlistId ? "· selected setlist" : "· local session"}</legend>{checklist.items.map((item) => <label key={item.id}><input type="checkbox" checked={checked.includes(item.id)} onChange={() => updateState(toggleChecklistItem(state, checklist.id, item.id, scope), "Updated rehearsal checklist", "practice")} />{item.label}</label>)}</fieldset>; })}</div>
      </section>
      <section className="song-library-feature-grid" data-song-view-group="manage setlists">
        <div className="library-management-card feature-card"><span className="label">Local sharing</span><h2>Optional lead-sheet / setlist code</h2><p className="muted">Read-only, local payload. It contains titles, arrangement metadata, rights metadata, and source links—not protected lyrics or tabs.</p><select aria-label="Local share type" value={shareKind} onChange={(event) => setShareKind(event.target.value as typeof shareKind)}><option value="lead-sheet">Selected lead-sheet metadata</option><option value="setlist">Selected setlist metadata</option></select><button className="btn" type="button" onClick={shareSelected}>Prepare local share</button>{shareCode && <><div className="share-visual" role="img" aria-label="Deterministic local share visual fallback">{shareVisual.map((row, rowIndex) => row.map((filled, columnIndex) => <i className={filled ? "filled" : ""} key={`${rowIndex}-${columnIndex}`} />))}</div><textarea readOnly rows={3} value={shareCode} aria-label="Local share code" /><small className="muted">This is a visual/payload fallback, not an upload or account share.</small></>}</div>
        <div className="library-management-card feature-card"><span className="label">Import review</span><h2>Review before saving</h2><p className="muted">Paste an authorized ChordPro/plain-text preset. The review shows duplicate risk, rights metadata, parsed chords, and sections. Nothing is saved until you confirm.</p><div className="two-inputs"><select aria-label="Import format" value={importFormat} onChange={(event) => setImportFormat(event.target.value as typeof importFormat)}><option value="chordpro">ChordPro</option><option value="plain-tab">Plain text / tab</option></select><button className="btn" type="button" onClick={reviewImport}>Review pasted preset</button></div><textarea value={importText} onChange={(event) => setImportText(event.target.value)} rows={4} placeholder="Paste content you are authorized to use" aria-label="Preset content" />{importReview && <div className="import-review"><strong>{importReview.title} · {importReview.artist}</strong><span>Rights: {importReview.license}</span><span>Canonical title/artist match: {findCanonicalTitleMatch(allSongs, importReview.title, importReview.artist, state.songAliases)?.title ?? "none found"}</span><span>Parsed sections: {importReview.sections.map((section) => `${section.title} (${section.kind ?? "other"})`).join(" · ") || "none"}</span><span>Parsed chords: {songChords(importReview).join(" ") || "none"}</span><button className="btn primary" type="button" onClick={confirmImportReview}>Confirm and save locally</button><button className="text-button" type="button" onClick={() => setImportReview(null)}>Discard review</button></div>}</div>
      </section>
      <section className="song-library-feature-grid v7-feature-grid" data-song-view-group="setlists manage" aria-label="Rehearsal and live performance tools">
        <div className="library-management-card feature-card v7-panel">
          <span className="label">Bandmate roles · local permissions</span><h2>Claim the rehearsal work</h2>
          <p className="muted">Roles are local metadata. Only owner/editor/arranger/setlist-manager roles can change claims or assignments.</p>
          <form className="v7-inline-form" onSubmit={(event) => { event.preventDefault(); saveRehearsalRole(); }}><input value={roleName} onChange={(event) => setRoleName(event.target.value)} placeholder="Bandmate name" aria-label="Bandmate name" maxLength={80} /><select value={roleKind} onChange={(event) => setRoleKind(event.target.value as SongRehearsalRoleKind)} aria-label="Bandmate role"><option value="vocals">Vocals</option><option value="guitar">Guitar</option><option value="cues">Cues</option><option value="gear">Gear</option><option value="custom">Custom</option></select><button className="btn" type="submit" disabled={!permissions.canArrange}>Add role</button></form>
          <label className="role-assignment-deadline">Optional assignment deadline<input type="datetime-local" value={roleAssignmentDueAt} onChange={event=>setRoleAssignmentDueAt(event.target.value)} aria-label="Optional rehearsal assignment deadline"/></label>
          <div className="v7-role-list">{selectedRoles.map((role) => <article key={role.id}><strong>{role.name} · {role.role === "custom" ? role.customRole || "custom" : role.role}</strong><small>{role.claimedBy ? `Claimed by ${role.claimedBy}` : "Unclaimed"} · assignments: {state.rehearsalAssignments.filter((assignment) => assignment.roleId === role.id).length}</small>{state.rehearsalAssignments.filter(assignment=>assignment.roleId===role.id).map(assignment=><label className="rehearsal-assignment-row" key={assignment.id}><input type="checkbox" checked={Boolean(assignment.completedAt)} disabled={!permissions.canArrange} onChange={event=>updateState(completeRehearsalAssignment(state,assignment.id,event.target.checked),"Updated rehearsal assignment completion","practice")}/><span>{assignment.resourceType==="song"?(allSongs.find(song=>song.id===assignment.resourceId)?.title??"Song"):(state.setlists.find(setlist=>setlist.id===assignment.resourceId)?.name??"Setlist")}</span><small>{assignment.completedAt?"Complete":assignment.dueAt?"Due "+formatDate(new Date(assignment.dueAt)):"No deadline"}</small></label>)}<span className="chip-row"><button className="text-button" type="button" onClick={() => role.claimedBy ? releaseRole(role.id) : claimRole(role.id)} disabled={!permissions.canArrange}>{role.claimedBy ? "Release" : "Claim"}</button>{selectedSong && <button className="text-button" type="button" onClick={() => assignRole(role.id, "song", selectedSong.id)} disabled={!permissions.canArrange}>Assign song</button>}{activeV7Setlist && <button className="text-button" type="button" onClick={() => assignRole(role.id, "setlist", activeV7Setlist.id)} disabled={!permissions.canManageSetlists}>Assign setlist</button>}</span></article>)}{!selectedRoles.length && <p className="muted">Add a bandmate role to start a local handoff.</p>}</div>
          <div className="v7-inline-form"><input value={roleClaimAccount} onChange={(event) => setRoleClaimAccount(event.target.value)} maxLength={80} aria-label="Claim account label" placeholder="Claim as…" /><button className="text-button" type="button" onClick={() => selectedRoles[0] && claimRole(selectedRoles[0].id)} disabled={!permissions.canArrange || !selectedRoles.length}>Claim first role</button></div>
        </div>
        <div className="library-management-card feature-card v7-panel">
          <span className="label">Rehearsal timeline</span><h2>{selectedSong?.title ?? "Selected song"}</h2><p className="muted">Concise events and notes only; raw recordings and media never enter this timeline.</p>
          <div className="v7-inline-form"><input value={timelineNote} onChange={(event) => setTimelineNote(event.target.value)} placeholder="What changed or landed?" aria-label="Rehearsal timeline note" maxLength={240} /><button className="btn" type="button" onClick={logTimelineNote} disabled={!timelineNote.trim()}>Log note</button></div>
          <div className="chip-row"><button className="btn" type="button" aria-expanded={debriefOpen} onClick={() => setDebriefOpen((open) => !open)}>{debriefOpen ? "Close debrief" : "Build a rehearsal debrief"}</button></div>
          {debriefOpen && <SongLibraryDebrief state={state} songs={allSongs} songId={selectedSong?.id} setlistId={activeV7Setlist?.id} onSave={(next) => { if (updateState(next, "Saved rehearsal debrief", "practice")) setStatus("Debrief saved to the rehearsal timeline."); }} />}
          <div className="chip-row"><button className="btn" type="button" aria-expanded={rehearsalOutcomeOpen} onClick={() => setRehearsalOutcomeOpen((open) => !open)}>{rehearsalOutcomeOpen ? "Close outcome log" : "Log a rehearsal / gig outcome"}</button></div>{rehearsalOutcomeOpen && <SongLibraryRehearsalOutcome state={state} songs={allSongs} song={selectedSong} setlist={activeV7Setlist} readinessScore={readinessGate?.score} onChange={(next, description) => updateState(next, description, "practice")} />}
          <div className="v7-timeline">{rehearsalEvents.slice(0, 8).map((event) => <article key={event.id}><strong>{event.kind}</strong><span>{event.summary}</span>{event.note && <small className="rehearsal-event-note">{event.note}</small>}<small>{formatDate(new Date(event.createdAt), { dateStyle: "short", timeStyle: "short" })}</small></article>)}{!rehearsalEvents.length && <p className="muted">No rehearsal events for this song yet.</p>}</div>
        </div>
      </section>
      <section className="song-library-feature-grid v7-feature-grid" data-song-view-group="setlists manage">
        <div className="library-management-card feature-card v7-panel">
          <span className="label">Arrangement snapshots</span><h2>Compare before restoring</h2><p className="muted">Snapshots are immutable. Restore is an explicit action and never silently changes a setlist.</p>
          <div className="v7-inline-form"><input value={snapshotLabel} onChange={(event) => setSnapshotLabel(event.target.value)} placeholder="Snapshot label" aria-label="Snapshot label" maxLength={100} /><input value={snapshotNotes} onChange={(event) => setSnapshotNotes(event.target.value)} placeholder="Notes" aria-label="Snapshot notes" maxLength={400} /><button className="btn" type="button" onClick={saveSnapshot} disabled={!selectedSong || !selectedVariation || !permissions.canArrange}>Save snapshot</button></div>
          <div className="v7-inline-form"><select value={compareSnapshotId} onChange={(event) => setCompareSnapshotId(event.target.value)} aria-label="Snapshot to compare"><option value="">Choose snapshot</option>{selectedSnapshots.map((snapshot) => <option key={snapshot.id} value={snapshot.id}>{snapshot.label}</option>)}</select><button className="btn" type="button" onClick={restoreSnapshot} disabled={!compareSnapshot || !permissions.canArrange}>Restore chosen snapshot</button></div>
          {snapshotDifferences.length ? <div className="v7-diff-list">{snapshotDifferences.map((difference) => <p key={difference.field}><b>{difference.field}</b>: {difference.left} → {difference.right}</p>)}</div> : <p className="muted">Choose a stored snapshot and a current snapshot with the same variation to see differences.</p>}
          <div className="v7-list">{selectedSnapshots.slice(0, 6).map((snapshot) => <span key={snapshot.id}><b>{snapshot.label}</b> · {snapshot.variation.name} · {snapshot.variation.bpm} BPM</span>)}</div>
        </div>
        <div className="library-management-card feature-card v7-panel">
          <span className="label">Setlist previews</span><h2>Group changes, then pace the run</h2><p className="muted">Both suggestions are deterministic previews. The underlying setlist is never mutated.</p>
          <strong>{activeV7Setlist?.name ?? "Choose or create a setlist"}</strong>
          {capoSuggestion && <div className="v7-preview"><b>Capo/tuning grouping</b><span>{capoSuggestion.originalChanges} → {capoSuggestion.changes} setup changes</span><small>{capoSuggestion.explanation}</small><ol>{capoSuggestion.suggestedEntries.slice(0, 8).map((entry, index) => <li key={`${entry.songId}-${index}`}>{allSongs.find((song) => song.id === entry.songId)?.title ?? entry.songId} · capo {entry.capo ?? 0} · {entry.tuningId ?? "standard"}</li>)}</ol></div>}
          {pacingSuggestion && <div className="v7-preview"><b>Pacing preview · {pacingSuggestion.changedPositions} positions differ</b><small>{pacingSuggestion.explanation}</small><ol>{pacingSuggestion.suggestedEntries.slice(0, 8).map((entry, index) => <li key={`${entry.songId}-${index}`}>{allSongs.find((song) => song.id === entry.songId)?.title ?? entry.songId}</li>)}</ol></div>}
          <div className="chip-row"><button className="btn" type="button" aria-expanded={rightsReviewOpen} onClick={() => setRightsReviewOpen((open) => !open)}>{rightsReviewOpen ? "Hide attribution review" : "Review setlist attribution"}</button></div>{rightsReviewOpen && <SongLibraryRightsReview setlist={activeV7Setlist} songs={allSongs} />}
        </div>
      </section>
      <section className="song-library-feature-grid v7-feature-grid" data-song-view-group="setlists">
        <div className="library-management-card feature-card v7-panel">
          <span className="label">Stage cues</span><h2>Make the next move visible</h2><p className="muted">Cues can point to a section or a timestamp and appear in pre-show and timer context.</p>
          <div className="v7-inline-form"><select value={cueKind} onChange={(event) => setCueKind(event.target.value as SongStageCueKind)} aria-label="Cue type"><option value="count-in">Count-in</option><option value="mute">Mute</option><option value="solo">Solo</option><option value="talk">Talk</option><option value="custom">Custom</option></select><select value={cueSectionId} onChange={(event) => setCueSectionId(event.target.value)} aria-label="Cue section"><option value="">Whole song / timestamp</option>{selectedSong?.sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select><input type="number" min="0" max="86400" value={cueSeconds} onChange={(event) => setCueSeconds(event.target.value)} placeholder="Seconds" aria-label="Cue timestamp seconds" /></div><div className="v7-inline-form"><input value={cueText} onChange={(event) => setCueText(event.target.value)} placeholder="Cue text" aria-label="Cue text" maxLength={180} /><button className="btn" type="button" onClick={saveCue} disabled={!selectedSong || !cueText.trim() || !permissions.canArrange}>Save cue</button></div>
          <div className="v7-list">{stageCues.map((cue) => <span key={cue.id}><b>{cue.kind}</b>{cue.sectionId ? ` · ${selectedSong?.sections.find((section) => section.id === cue.sectionId)?.title ?? cue.sectionId}` : ""}{cue.atSeconds !== undefined ? ` · ${cue.atSeconds}s` : ""} · {cue.text}</span>)}{!stageCues.length && <small className="muted">No cues for this song yet.</small>}</div>
        </div>
        <div className="library-management-card feature-card v7-panel v7-print-cards">
          <span className="label">Printable known chord-shape cards</span><h2>Print only authored voicings</h2><p className="muted">Cards use existing known voicing data only. Unknown chords are omitted; no diagrams are invented.</p><div className="v7-shape-grid">{shapeCards.map((chord) => <article key={chord.name}><h3>{chord.name}</h3><ChordDiagram chord={chord} orientation={selectedDisplay.orientation ?? "right"} simplifiedChart /></article>)}{!shapeCards.length && <p className="muted">No known shape for this song and voicing preference.</p>}</div><button className="btn primary" type="button" onClick={printChordCards} disabled={!shapeCards.length}>Print chord-shape cards</button></div>
      </section>
      <section className="song-library-feature-grid v7-feature-grid" data-song-view-group="practice setlists">
        <div className="library-management-card feature-card v7-panel">
          <span className="label">Gig-readiness gate</span><h2>{readinessGate ? `${readinessGate.ready ? "Ready" : "Not ready"} · ${readinessGate.score}/100` : "Select a song"}</h2><p className="muted">{readinessGate?.criteria}</p>{readinessGate && <div className="v7-metric-grid"><span>Mastery <b>{readinessGate.mastery}%</b></span><span>Confidence <b>{readinessGate.confidence}%</b></span><span>Practice debt <b>{readinessGate.practiceDebt}</b></span><span>Checklist <b>{readinessGate.checklistCompletion}%</b></span></div>}{readinessGate?.blockers.length ? <p className="danger-text">Blockers: {readinessGate.blockers.join(" · ")}</p> : <p className="v7-good">All gate criteria are met.</p>}</div>
        <div className="library-management-card feature-card v7-panel"><span className="label">One more pass</span><h2>{oneMorePass?.eligible ? "Worth one focused pass" : "No near-success signal"}</h2><p>{oneMorePass?.reason}</p><small className="muted">{oneMorePass?.heuristic}</small>{oneMorePass?.eligible && <div className="v7-metric-grid"><span>Recording <b>{oneMorePass.recordingScore ?? "—"}</b></span><span>Audition <b>{oneMorePass.auditionScore ?? "—"}</b></span></div>}</div>
      </section>
      <section className="song-library-feature-grid v7-feature-grid" data-song-view-group="setlists manage">
        <div className="library-management-card feature-card v7-panel"><span className="label">Repertoire calendar</span><h2>Scheduled, live, and overdue</h2><p className="muted">Local calendar-like view combining reminders, setlists, and due reviews.</p><div className="v7-calendar">{calendarItems.slice(0, 16).map((item) => <article key={item.id}><time dateTime={item.date}>{formatDate(new Date(item.date))}</time><strong>{item.title}</strong><small>{item.kind}{item.note ? ` · ${item.note}` : ""}</small></article>)}{!calendarItems.length && <p className="muted">No repertoire dates yet.</p>}</div></div>
        <div className="library-management-card feature-card v7-panel"><span className="label">Reference links</span><h2>Save source metadata, not content</h2><form className="v7-stack-form" onSubmit={(event) => { event.preventDefault(); saveReference(); }}><div className="v7-inline-form"><select value={referenceKind} onChange={(event) => setReferenceKind(event.target.value as SongReferenceLinkKind)} aria-label="Reference kind"><option value="performance">Performance</option><option value="tutorial">Tutorial</option><option value="live-arrangement">Live arrangement</option></select><input value={referenceTitle} onChange={(event) => setReferenceTitle(event.target.value)} placeholder="Title" aria-label="Reference title" maxLength={120} /></div><input type="url" value={referenceUrl} onChange={(event) => setReferenceUrl(event.target.value)} placeholder="https://…" aria-label="Reference URL" required /><div className="v7-inline-form"><input value={referenceSource} onChange={(event) => setReferenceSource(event.target.value)} placeholder="Source / publisher" aria-label="Reference source" maxLength={120} /><input value={referenceLicense} onChange={(event) => setReferenceLicense(event.target.value)} placeholder="License / rights note" aria-label="Reference license" maxLength={240} /></div><button className="btn" type="submit" disabled={!selectedSong}>Save metadata link</button></form><div className="v7-list">{state.referenceLinks.filter((link) => link.songId === selectedSong?.id).slice(0, 8).map((link) => <span key={link.id}><b>{link.kind}</b> · {link.title} · <a href={link.url} target="_blank" rel="noreferrer">Open ↗</a><small>{link.source} · {link.license}</small></span>)}</div></div>
      </section>
      <section className="song-library-feature-grid v7-feature-grid" data-song-view-group="setlists">
        <div className="library-management-card feature-card v7-panel"><span className="label">Simplify for tonight</span><h2>Create a reversible emergency override</h2><p className="muted">This creates a named concert override plus a source snapshot. The source arrangement and setlist stay unchanged.</p><button className="btn primary" type="button" onClick={simplifyTonight} disabled={!selectedSong || !permissions.canManageSetlists}>Simplify selected song for tonight</button>{activeOverrides.map((override) => <div className="v7-override" key={override.id}><strong>{override.name}</strong><small>{override.variation.bpm} BPM · capo {override.variation.capo} · {override.variation.tuningId}</small><button className="text-button" type="button" onClick={() => { updateState(removeConcertOverride(state, override.id), `Removed concert override: ${override.name}`); setStatus("Concert override removed; source arrangement remains available."); }}>Remove / restore source</button></div>)}</div>
      </section>
      <section className="song-library-feature-grid print-tools" data-song-view-group="setlists">
        {offlinePackReview && <SongLibraryPortabilityReview pack={offlinePackReview} />}
        <div className="library-management-card feature-card"><span className="label">Rehearsal exports</span><h2>Print the run or carry an offline pack</h2><p className="muted">JSON packs include eligible song sheets and source-link metadata; unverified content stays source-only. A separate, explicit media ZIP can include selected local recordings, backing tracks, and technique videos after rights confirmation. For lyric sheets, review per-song rights before downloading; this is a metadata check, not legal advice.</p><div className="two-inputs"><select aria-label="Export format" value={exportFormat} onChange={(event) => { setExportFormat(event.target.value as typeof exportFormat); setSetlistExportReview(null); }}><option value="setlist">Printable setlist</option><option value="lyrics">Lyric sheet</option><option value="changeover">Changeover checklist</option></select><button className="btn" type="button" onClick={() => window.print()}>Print current page</button></div>{state.setlists.filter((setlist) => !setlist.archivedAt).map((setlist) => <p className="export-row" key={setlist.id}><strong>{setlist.name}</strong><span><button className="text-button" type="button" onClick={() => exportSetlist(setlist)}><LocalizedCopy id="export" />{" "}{exportFormat}</button> <button className="text-button" type="button" onClick={() => exportOfflinePack(setlist)}>Download JSON pack</button> <button className="text-button" type="button" onClick={() => openMediaPackExport(setlist)}>Include selected media…</button></span></p>)}
          {offlineMediaPack && <div className="media-pack-export-review" aria-label="Media pack export review"><h3>Build media ZIP · {offlineMediaPack.setlist.name}</h3><button className="text-button" type="button" onClick={() => setOfflineMediaPack(null)}>Close media selection</button><SongLibraryMediaPackTools pack={offlineMediaPack} candidates={offlineMediaCandidates} loadAsset={loadRecording} onExport={(blob, fileName, mediaCount, totalBytes) => { downloadBlob(blob, fileName); setStatus(`Exported ${fileName} · ${mediaCount} local media file(s) · ${(totalBytes / (1024 * 1024)).toFixed(1)} MB.`); }} /></div>}
          {setlistExportReview && <div className="export-rights-review" role="region" aria-label="Lyric export rights review"><strong>Rights review · {state.setlists.find((item) => item.id === setlistExportReview.setlistId)?.name}</strong><p className="muted">Only songs marked cleared by current rights metadata will include lyrics/chords/tab. Other songs remain listed with their source URL and an omission note.</p>{setlistExportReview.items.map((item) => <div key={item.songId}><span><b>{item.title}</b> · {item.artist} · {item.allowed ? "Content may be included" : "Content will be omitted"}</span><small>{item.reason}{item.sourceUrl ? ` · ${item.sourceUrl}` : ""}</small></div>)}<div className="chip-row"><button className="btn primary" type="button" onClick={confirmReviewedSetlistExport}>Export reviewed lyric sheet</button><button className="text-button" type="button" onClick={() => setSetlistExportReview(null)}>Cancel</button></div></div>}
          <label className="btn">Import offline rehearsal pack<input type="file" accept="application/json,.json,application/zip,.zip" hidden onChange={(event) => void importOfflinePack(event)} /></label>{offlinePackReview && <div className="import-review-panel" aria-live="polite"><h3>Review {offlinePackReview.library ? `library · ${offlinePackReview.library.name}` : offlinePackReview.setlist.name}</h3>{offlinePackReview.library && state.collections.some((collection) => collection.name.trim().toLocaleLowerCase() === offlinePackReview.library?.name.trim().toLocaleLowerCase()) && <p className="muted">A library with this name already exists. The reviewed import will create a clearly named offline copy rather than merge collection membership.</p>}<p>{offlinePackReview.setlist.entries.length} ordered entries · target {offlinePackReview.setlist.targetDurationMinutes} min · {offlinePackReview.setlist.transitionBreakSeconds ?? 30}s default changeover. Repeated songs and per-entry capo, tuning, and performance notes are retained.</p><p>{offlinePackReview.songs.length} song sheets · {offlinePackReview.sourceOnly.length} source-only links · {offlinePackReview.songs.reduce((sum, song) => sum + song.sections.length, 0)} sections · {offlinePackReview.songs.reduce((sum, song) => sum + songChords(song).length, 0)} chord symbols.</p>{offlinePackMedia.length > 0 && <p><strong>{offlinePackMedia.length} selected media file(s) · {(offlinePackMedia.reduce((sum, asset) => sum + asset.blob.size, 0) / (1024 * 1024)).toFixed(1)} MB.</strong> Files passed CRC and SHA-256 validation and will be relinked to new local IDs after review.</p>}<p>Possible duplicates: {offlinePackConflicts.length} sheets. Rights: {offlinePackReview.songs.filter((song) => song.rights?.status === "public-domain" || /public[ -]domain/i.test(song.license)).length} public-domain-marked, {offlinePackReview.songs.filter((song) => song.rights?.status === "user-provided").length} user-provided, {offlinePackReview.songs.filter((song) => song.rights?.status === "unknown").length + offlinePackReview.sourceOnly.filter((source) => source.rights?.status === "unknown").length} unknown. Unknown source rights remain links; media is included only in a validated ZIP.</p>{offlinePackConflicts.map(({ incoming, existing, fields }) => { const choice = offlinePackChoices[incoming.id] ?? { action: "keep-existing" as const, fields: {} }; return <article className="offline-import-conflict" key={incoming.id}><h4>{incoming.title} · {incoming.artist}</h4><p className="muted">Matches existing record “{existing.title}” · {fields.length ? `${fields.length} field(s) differ` : "No arrangement fields differ"}.</p><label>Resolve this match<select value={choice.action} onChange={(event) => updateOfflinePackAction(incoming.id, event.target.value as OfflinePackConflictChoice["action"])}><option value="keep-existing">Keep existing record for this setlist</option><option value="merge-fields">Create a new record using selected fields</option><option value="import-separately">Import as a separate song</option></select></label>{choice.action === "merge-fields" && fields.map((field) => <label className="offline-import-field" key={field}><span>{field}</span><small>Existing: {JSON.stringify(existing[field] ?? null).slice(0, 180)}</small><small>Incoming: {JSON.stringify(incoming[field] ?? null).slice(0, 180)}</small><select aria-label={`Use ${field} from`} value={choice.fields[field] ?? "existing"} onChange={(event) => updateOfflinePackField(incoming.id, field, event.target.value as "existing" | "incoming")}><option value="existing">Keep existing {field}</option><option value="incoming">Use incoming {field}</option></select></label>)}</article>; })}<div className="chip-row"><button className="btn primary" type="button" disabled={mediaPackSaving} onClick={() => void confirmOfflinePackImport(offlinePackReview)}>{mediaPackSaving ? "Saving reviewed pack…" : "Import reviewed pack"}</button><button className="btn" type="button" disabled={mediaPackSaving} onClick={() => { setOfflinePackReview(null); setOfflinePackMedia([]); setOfflinePackChoices({}); }}>Cancel</button></div></div>}<p className="muted">JSON packs contain sheets and metadata only. ZIP media is opt-in and remains local after import; the app never fetches linked media automatically.</p></div>
      </section>
      {restorePreview&&<section className="library-management-card backup-restore-preview" aria-label="Backup restore conflict preview"><span className="label">Restore preview · {restorePreview.integrity==="verified"?"integrity verified":"legacy, no checksum"}</span><h2>Review before merging</h2><p>New songs: {restorePreview.newSongs} · exact matches: {restorePreview.exactSongMatches} · same-ID conflicts: {restorePreview.conflictingIds.length} · title/artist matches with different IDs: {restorePreview.titleArtistMatches.length}.</p>{restorePreview.conflictingIds.length>0&&<p><strong>Same-ID conflicts:</strong> {restorePreview.conflictingIds.slice(0,12).join(", ")}. Your current version will be kept.</p>}{restorePreview.titleArtistMatches.length>0&&<p><strong>Possible duplicate songs:</strong> {restorePreview.titleArtistMatches.slice(0,12).join(", ")}. Existing title/artist records take priority.</p>}<p>Restore merges non-conflicting records. Current device preferences and matching records are retained. This does not replace or delete your current library.</p>{restorePreview.mediaAssets?.length ? <p><strong>{restorePreview.mediaAssets.length} media file(s) · {(restorePreview.mediaAssets.reduce((sum, asset) => sum + asset.blob.size, 0) / 1048576).toFixed(1)} MB</strong> passed archive integrity checks. Existing local media with the same key will not be overwritten.</p> : null}<button className="btn primary" type="button" onClick={confirmBackupRestore}>Merge backup safely</button><button className="btn" type="button" onClick={()=>setRestorePreview(null)}>Cancel restore</button></section>}
      {restorePreview && <div className="library-management-card backup-restore-preview" aria-label="Backup portability review"><span className="label">Portability checks</span><p>Backup version {restorePreview.sourceVersion ?? "unknown"}{restorePreview.sourceVersion !== undefined && restorePreview.sourceVersion < 9 ? " · will be migrated" : ""} · {restorePreview.audioMetadataCount} local audio reference(s) · {restorePreview.localVideoReferenceCount} local video reference(s).</p>{(restorePreview.audioMetadataCount > 0 || restorePreview.localVideoReferenceCount > 0) && !restorePreview.mediaAssets?.length && <p>These media files are device-local and are not embedded in this backup; they will need to be relinked or reattached on this device.</p>}{restorePreview.unsupportedFields.length > 0 && <p><strong>Unrecognized fields:</strong> {restorePreview.unsupportedFields.join(" · ")}. Review before continuing; this app may not understand every custom field.</p>}{restorePreview.unsupportedFields.length === 0 && <p>No unknown library or preference fields were found in the backup.</p>}</div>}
      {status && <div className="toast-message" role="status">{status}{bulkUndo && <button className={featureStyles.toastUndo} type="button" onClick={undoBulkAction}>Undo</button>}</div>}
      <details className="song-data-tools" data-song-view-group="manage" id="song-data-tools">
        <summary>Backup and local storage</summary>
      <p className="library-storage-note">Local library storage is versioned and device-only. <button className="text-button" type="button" onClick={()=>void exportLibrary()}>Export checksummed backup</button> <label className="text-button">Import backup<input type="file" accept="application/json" onChange={importLibrary} hidden /></label> <button className="text-button" type="button" onClick={() => void exportEncryptedLibrary()}>Encrypted backup</button> <label className="text-button">Restore encrypted<input type="file" accept="application/json" onChange={importEncryptedLibrary} hidden /></label> <button className="text-button" type="button" aria-expanded={fullArchiveOpen} onClick={() => setFullArchiveOpen((open) => !open)}>{fullArchiveOpen ? "Close full archive" : "Full archive with selected media…"}</button> <button className="text-button" type="button" onClick={() => { if(window.confirm("Clear local custom songs and practice data? This cannot be undone from this screen.")){updateState(emptySongLibraryState()); setStatus("Local custom libraries cleared.");} }}>Clear custom data</button></p>
      {fullArchiveOpen && <SongLibraryFullArchive state={state} songs={allSongs.map(({ id, title, artist }) => ({ id, title, artist }))} candidates={fullArchiveCandidates} loadAsset={loadRecording} onExport={(blob, fileName) => { downloadBlob(blob, fileName); setStatus(`Exported complete archive ${fileName}.`); }} onImport={reviewFullArchive} />}
      </details>
    </main>
  );
}
