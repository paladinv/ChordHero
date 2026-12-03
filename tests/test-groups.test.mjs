import test from "node:test";
import assert from "node:assert/strict";
import { allGroups, selectGroupsForPaths } from "../scripts/test-groups.mjs";

test("shared content runs web validation and both native content loaders", () => {
  assert.deepEqual(
    selectGroupsForPaths(["shared/content/v1/settings.json"]),
    ["web:content", "web:build-performance", "android:instrumented", "ios:unit"],
  );
  assert.deepEqual(
    selectGroupsForPaths(["shared/content/v1/chords.json"]),
    ["web:content", "web:library-search", "web:build-performance", "android:instrumented", "ios:unit"],
  );
});

test("domain source files select focused web checks", () => {
  assert.deepEqual(selectGroupsForPaths(["lib/harmony.ts"]), ["web:harmony", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/librarySearchSafety.ts"]), ["web:library-search", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordLab.ts"]), ["web:chord-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordLibraryInsights.ts"]), ["web:chord-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordLibraryEnhancements.ts"]), ["web:chord-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordLibraryWorkflow.ts"]), ["web:chord-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["server/communityCatalog.mjs"]), ["web:chord-library"]);
    assert.deepEqual(selectGroupsForPaths(["server/syncServer.mjs"]), ["web:chord-library", "web:song-library"]);
    assert.deepEqual(selectGroupsForPaths(["components/ChordCommunityPanel.tsx"]), ["web:chord-library", "web:types"]);
    assert.deepEqual(selectGroupsForPaths(["lib/chordTeacherAnnotations.ts"]), ["web:chord-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-community-catalog.test.mjs"]), ["web:chord-library"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-library-portability.test.mjs"]), ["web:chord-library"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordMidiExport.ts"]), ["web:chord-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/appearance.ts"]), ["web:types", "web:appearance"]);
  assert.deepEqual(selectGroupsForPaths(["lib/songLibrarySearch.ts"]), ["web:song-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/songLibraryOffline.ts"]), ["web:song-library", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordChartPracticeTools.ts"]), ["web:chord-chart-workflow", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordChartParts.ts"]), ["web:chord-chart-workflow", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordChartDeepTools.ts"]), ["web:chord-chart-deep-tools", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordLibraryNewTools.ts"]), ["web:chord-chart-deep-tools", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordAcousticAnalysis.ts"]), ["web:chord-chart-deep-tools", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordAccessibility.ts"]), ["web:chord-chart-deep-tools", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/chordChartAudioAnalysis.ts"]), ["web:chord-chart-deep-tools", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/validate-song-library-search.mjs"]), ["web:song-library"]);
});

test("Android unit, feature, and acceptance test paths select their matching groups", () => {
  assert.deepEqual(selectGroupsForPaths(["android/app/src/test/java/com/example/RulesTest.kt"]), ["android:unit"]);
  assert.deepEqual(selectGroupsForPaths(["android/app/src/main/java/com/example/features/LibraryScreen.kt"]), ["android:unit", "android:instrumented"]);
  assert.deepEqual(
    selectGroupsForPaths(["android/app/src/main/java/com/codingmonkey/chordhero/data/ContentRepository.kt"]),
    ["android:unit", "android:instrumented"],
  );
  assert.deepEqual(selectGroupsForPaths(["android/app/src/androidTest/java/com/example/ContentTest.kt"]), ["android:instrumented"]);
});

test("iOS unit and UI test paths remain separate", () => {
  assert.deepEqual(selectGroupsForPaths(["ios/ChordHero/Tests/ContentAndRulesTests.swift"]), ["ios:unit"]);
  assert.deepEqual(selectGroupsForPaths(["ios/ChordHero/UITests/ChordHeroUITests.swift"]), ["ios:ui"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/run-ios-tests.mjs"]), ["ios:unit", "ios:ui"]);
});

test("deleted paths are classified by path and documentation-only edits select no tests", () => {
  assert.deepEqual(selectGroupsForPaths(["lib/harmony.ts"]), ["web:harmony", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["docs/mobile-use-cases.md", "README.md"]), []);
});

test("unrecognized paths safely select the complete suite", () => {
  assert.deepEqual(selectGroupsForPaths(["scripts/new-validator.mjs"]), allGroups);
  assert.deepEqual(selectGroupsForPaths(["some/new/source.file"]), allGroups);
});

test("tracked and untracked paths can be passed through the same selector", () => {
  assert.deepEqual(selectGroupsForPaths(["tests/web/appearance-preferences.test.mjs"]), ["web:appearance"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/library-search.test.mjs"]), ["web:library-search"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/song-library.test.mjs"]), ["web:song-library"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/trainer-adaptive.test.mjs"]), ["web:trainer-adaptive"]);
  for (const file of ["tests/web/trainer-strum-timing.test.mjs", "tests/web/trainer-triads.test.mjs", "tests/web/trainer-geography-review.test.mjs", "tests/web/trainer-further-practice.test.mjs", "tests/web/trainer-optional-tools.test.mjs"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:trainer-adaptive"]);
  }
  assert.deepEqual(selectGroupsForPaths(["tests/web/trainer-enhancements.test.mjs"]), ["web:trainer-enhancements"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/trainer-tuning-catalog.test.mjs"]), ["web:trainer-enhancements"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/trainer-feedback-quality.test.mjs"]), ["web:trainer-enhancements"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/trainer-new-tools.test.mjs"]), ["web:trainer-adaptive"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-library-insights.test.mjs"]), ["web:chord-library"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-library-workflow.test.mjs"]), ["web:chord-library"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-library-regression.test.mjs"]), ["web:content"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-chart-practice-tools.test.mjs"]), ["web:chord-chart-workflow"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-chart-parts.test.mjs"]), ["web:chord-chart-workflow"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-chart-deep-tools.test.mjs"]), ["web:chord-chart-deep-tools"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/chord-chart-audio-analysis.test.mjs"]), ["web:chord-chart-deep-tools"]);
});

test("chord-library regression and runner infrastructure select focused checks", () => {
  assert.deepEqual(selectGroupsForPaths(["scripts/chord-library-regression.mjs"]), ["web:content"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/refresh-chord-library-regression-baseline.mjs"]), ["web:content"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/test-groups.mjs"]), ["web:runner"]);
  assert.deepEqual(selectGroupsForPaths(["tests/test-groups.test.mjs"]), ["web:runner"]);
});

test("Trainer adaptive pacing changes select rule and type checks", () => {
  assert.deepEqual(selectGroupsForPaths(["lib/trainerAdaptive.ts"]), ["web:trainer-adaptive", "web:types"]);
});

test("Trainer enhancement logic selects its focused test and type checks", () => {
  assert.deepEqual(selectGroupsForPaths(["lib/trainerEnhancements.ts"]), ["web:trainer-enhancements", "web:types"]);
});

test("Trainer's optional timing, triad, and spaced-review tools select focused checks", () => {
  for (const file of ["lib/trainerStrumTiming.ts", "lib/trainerTriads.ts", "lib/trainerGeographyReview.ts", "components/TrainerFurtherPractice.tsx", "components/TrainerGeographyDrills.tsx", "components/TrainerStrumTimingLab.tsx", "components/TrainerTriadNavigator.tsx", "components/TrainerStorageControls.tsx", "app/trainer/page.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:trainer-adaptive", "web:types"]);
  }
  for (const file of ["lib/trainerTuningCatalog.ts", "components/TrainerTuningVoicingCatalog.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:trainer-enhancements", "web:types"]);
  }
  assert.deepEqual(selectGroupsForPaths(["components/TrainerCompanionPanel.tsx"]), ["web:trainer-adaptive", "web:trainer-enhancements", "web:types"]);
});

test("Trainer sound, voice-leading, and notation tools select focused checks", () => {
  for (const file of ["lib/trainerSoundChecks.ts", "lib/trainerVoiceLeading.ts", "lib/trainerNotation.ts", "lib/trainerEvidence.ts", "lib/trainerGrowth.ts", "components/TrainerSoundQualityLab.tsx", "components/TrainerEvidenceComparisons.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:trainer-adaptive", "web:types"]);
  }
});

test("Trainer context mastery, playlist, waveform, and voicing tools select focused checks", () => {
  for (const file of ["lib/trainerContextMastery.ts", "lib/trainerPracticePath.ts", "lib/trainerPlaylistTemplates.ts", "lib/trainerPlaylistSession.ts", "lib/trainerTakeWaveform.ts", "lib/trainerVoicingTrial.ts", "lib/trainerRhythm.ts", "lib/trainerStringAudit.ts", "components/TrainerPlaylistBuilder.tsx", "components/TrainerTakeWaveform.tsx", "components/TrainerRhythmStudio.tsx", "components/TrainerPostureGuide.tsx", "components/TrainerLiveCoachRoom.tsx", "components/TrainerStringAudit.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:trainer-adaptive", "web:types"]);
  }
  for (const file of ["components/TrainerPlaylistBuilder.module.css", "components/TrainerTakeWaveform.module.css", "components/TrainerRhythmStudio.module.css", "components/TrainerPostureGuide.module.css", "components/TrainerLiveCoachRoom.module.css", "components/TrainerStringAudit.module.css"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:trainer-adaptive", "web:types", "web:build-performance"]);
  }
});


test("Song Builder edits select composition regression and type checks", () => {
  assert.deepEqual(selectGroupsForPaths(["lib/songBuilderExchange.ts"]), ["web:song-builder", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/validate-song-builder.mjs"]), ["web:song-builder"]);
});

test("right-hand learning and audio changes select focused validators", () => {
  for (const file of ["lib/rightHandExercises.ts", "lib/rightHandLearning.ts", "lib/rightHandPracticeRefinement.ts", "lib/rightHandSessionContinuity.ts", "lib/rightHandTeacherExchange.ts", "lib/rightHandDemoLibrary.ts", "lib/useRightHandLearningPreferences.ts", "lib/useRightHandPageHydration.ts", "components/RightHandLearningJourney.tsx", "components/RightHandLocalTools.tsx", "components/RightHandAssignmentExchange.tsx", "components/RightHandTransferCheck.tsx", "components/RightHandRoutineBuilder.tsx", "components/RightHandResumeCard.tsx", "components/RightHandSessionRecap.tsx", "components/RightHandTechniqueClinic.tsx", "components/LicensedDemo.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:right-hand-learning", "web:types"]);
  }
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandRecordingReference.ts"]), ["web:right-hand-learning", "web:types"]);
  for (const file of ["lib/rightHandMeter.ts", "lib/rightHandNotationImport.ts", "lib/useRightHandPlaybackScheduler.ts", "components/RightHandMeterControls.tsx", "components/RightHandCameraReview.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:right-hand-learning", "web:types"]);
  }
  for (const file of ["lib/rightHandAudioEvidence.ts", "lib/rightHandAudioEvaluation.ts", "lib/rightHandTimingReview.ts", "lib/songRecordingAnalysis.ts", "lib/rightHandTakeLibrary.ts", "components/RightHandRecordingResults.tsx", "components/RightHandAudioEvaluation.tsx"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:right-hand-audio", "web:types"]);
  }
  assert.deepEqual(selectGroupsForPaths(["scripts/validate-right-hand-learning.mjs"]), ["web:right-hand-learning"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/validate-right-hand-audio-evidence.mjs"]), ["web:right-hand-audio"]);
  assert.deepEqual(selectGroupsForPaths(["scripts/validate-right-hand-review-controls.mjs"]), ["web:right-hand-audio"]);
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandCalibrationProfiles.ts"]), ["web:right-hand-learning", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandBackupCrypto.ts"]), ["web:right-hand-audio", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandBackup.ts"]), ["web:right-hand-audio", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandCloudSync.ts"]), ["web:right-hand-audio", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandCloudSyncValidation.ts"]), ["web:right-hand-audio", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["lib/rightHandMicrophonePreflight.ts"]), ["web:right-hand-audio", "web:types"]);
  for (const file of ["lib/rightHandMicrophonePreferences.ts", "lib/rightHandCapture.ts", "lib/rightHandRecordingContext.ts", "lib/rightHandPitchAnalysis.ts"]) {
    assert.deepEqual(selectGroupsForPaths([file]), ["web:right-hand-audio", "web:types"]);
  }
  assert.deepEqual(selectGroupsForPaths(["components/RightHandBackupTools.tsx"]), ["web:right-hand-audio", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["components/RightHandMicrophonePreflight.tsx"]), ["web:right-hand-audio", "web:types"]);
  for (const file of ["components/RightHandChordCalibration.tsx", "components/RightHandChordSetup.tsx"]) assert.deepEqual(selectGroupsForPaths([file]), ["web:right-hand-audio", "web:types"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/right-hand-calibration-profiles.test.mjs"]), ["web:right-hand-learning"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/right-hand-new-practice-tools.test.mjs"]), ["web:right-hand-learning"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/right-hand-teacher-exchange.test.mjs"]), ["web:right-hand-learning"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/right-hand-demo-library.test.mjs"]), ["web:right-hand-learning"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/right-hand-session-comparison.test.mjs"]), ["web:right-hand-audio"]);
  assert.deepEqual(selectGroupsForPaths(["tests/web/right-hand-microphone-and-cloud.test.mjs"]), ["web:right-hand-audio"]);
});
