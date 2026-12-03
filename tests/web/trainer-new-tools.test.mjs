import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeTrainerDamping, analyzeTrainerStringBalance, analyzeTrainerSwingFeel, analyzeTrainerTempoDrift } from "../../lib/trainerSoundChecks.ts";
import { analyzeTrainerVoiceLeading } from "../../lib/trainerVoiceLeading.ts";
import { formatTrainerChordName } from "../../lib/trainerNotation.ts";
import { compareTrainerContextTransfer, trainerSongContextForRound } from "../../lib/trainerEvidence.ts";
import { buildTrainerContextTransitions } from "../../lib/trainerContextMastery.ts";
import { buildTrainerPracticePath } from "../../lib/trainerPracticePath.ts";
import { moveTrainerPlaylistStage, normalizeTrainerPlaylistStages, normalizeTrainerPlaylistTemplates } from "../../lib/trainerPlaylistTemplates.ts";
import { buildTrainerPlaylistSession } from "../../lib/trainerPlaylistSession.ts";
import { compareTrainerOnsetsToBeatGrid, summarizeTrainerWaveform } from "../../lib/trainerTakeWaveform.ts";
import { compareTrainerVoicingTrial } from "../../lib/trainerVoicingTrial.ts";
import { isTrainerMeter, trainerMeterDescription, trainerMeterUnits, TRAINER_METERS } from "../../lib/trainerRhythm.ts";
import { estimateTrainerStringPitch, trainerMidiToNote, trainerNoteToMidi } from "../../lib/trainerStringAudit.ts";
import { trainerGuidanceCopy } from "../../lib/trainerGuidanceCopy.ts";

const driftingOffsets = Array.from({ length: 16 }, (_, beat) => beat * 10);
assert.equal(analyzeTrainerTempoDrift(driftingOffsets)?.direction, "dragging");
assert.ok(analyzeTrainerTempoDrift(driftingOffsets)?.driftMsPerBeat > 0);
assert.equal(analyzeTrainerTempoDrift(driftingOffsets.map((value) => -value))?.direction, "rushing");
assert.equal(analyzeTrainerTempoDrift([0, 1, 2, 3]), null, "short recordings do not claim a drift trend");

const beatMs = 600;
const swung = Array.from({ length: 8 }, (_, beat) => [beat * beatMs, beat * beatMs + beatMs * 2 / 3]).flat();
const swing = analyzeTrainerSwingFeel(swung, 100, 8, 2);
assert.equal(swing.detectedOffbeats, 8);
assert.ok(Math.abs((swing.measuredRatio ?? 0) - 2) < 0.02);
const straight = Array.from({ length: 8 }, (_, beat) => [beat * beatMs, beat * beatMs + beatMs / 2]).flat();
assert.ok(Math.abs((analyzeTrainerSwingFeel(straight, 100, 8, 1).measuredRatio ?? 0) - 1) < 0.02);
assert.equal(analyzeTrainerSwingFeel(Array.from({ length: 8 }, (_, beat) => beat * beatMs), 100, 8, 2).detectedOffbeats, 0, "beat onsets are not misclassified as offbeats");
assert.equal(analyzeTrainerSwingFeel([400], 100, 8, 2).measuredRatio, null, "swing estimate needs several detected offbeats");

const balance = analyzeTrainerStringBalance([0.2, 0.2, 0.2, 0.05, 0.2, 0.2]);
assert.deepEqual(balance?.quietStrings, [4]);
assert.equal(balance?.levelsDb.length, 6);
assert.equal(analyzeTrainerStringBalance([0.1, 0.2]), null);
assert.equal(analyzeTrainerStringBalance([0, 0, 0, 0, 0, 0]), null, "silence is not reported as balanced strings");
assert.equal(analyzeTrainerDamping(0.2, 0.001, 0.002)?.label, "muted");
assert.equal(analyzeTrainerDamping(0.2, 0.1, 0.002)?.label, "lingering");
assert.equal(analyzeTrainerDamping(0.001, 0.001, 0.002), null);

const chord = (name, frets) => ({ name, frets });
const cToAm = analyzeTrainerVoiceLeading(
  chord("C", [-1, 3, 2, 0, 1, 0]),
  chord("Am", [-1, 0, 2, 2, 1, 0]),
  ["E2", "A2", "D3", "G3", "B3", "E4"],
);
assert.deepEqual(cToAm?.sharedMidi.length, 3);
assert.equal(cToAm?.movingFromMidi.length, 2);
assert.equal(cToAm?.movingToMidi.length, 2);
assert.equal(analyzeTrainerVoiceLeading(chord("C", [0]), chord("G", [0]), ["E2"]), null);

assert.equal(formatTrainerChordName("C#7", "flats"), "Db7");
assert.equal(formatTrainerChordName("Bbmaj7", "sharps"), "A#maj7");
assert.equal(formatTrainerChordName("G", "nashville", "G"), "1");
assert.equal(formatTrainerChordName("Em", "nashville", "G"), "6m");
assert.equal(formatTrainerChordName("C/E", "nashville", "C"), "1/3");
assert.equal(trainerSongContextForRound("Am · Verse chunk", "Am"), "Am");
assert.equal(trainerSongContextForRound("Am → F", "Am"), "", "a loaded song set does not turn isolated pair drills into song rounds");

const clarity = { tuning: "standard", capo: 0, challenge: "standard", rhythm: false, bpm: null, instrumentProfile: "acoustic", position: "off", setupKnown: true };
const transferRound = (id, song, rating, overrides = {}) => ({
  id, song, pace: 4, sequence: ["C", "G"], shapeIds: ["c-shape", "g-shape"],
  clarity, transitionResults: [{ key: "C → G", rating, shapeKey: "c-shape→g-shape" }], ...overrides,
});
const transfer = compareTrainerContextTransfer([
  transferRound("a1", "", "clean"), transferRound("a2", "", "clean"), transferRound("a3", "", "needsWork"),
  transferRound("s1", "Song A", "missed"), transferRound("s2", "Song A", "clean"), transferRound("s3", "Song A", "missed"),
  transferRound("other-shape", "Song A", "clean", { transitionResults: [{ key: "C → G", rating: "clean", shapeKey: "c-other→g-other" }] }),
], "C → G");
assert.equal(transfer?.isolatedAttempts, 3);
assert.equal(transfer?.songAttempts, 3);
assert.equal(transfer?.differencePoints, -33);
assert.equal(transfer?.provisional, true);
assert.equal(compareTrainerContextTransfer([transferRound("old", "", "clean", { clarity: { setupKnown: false } })], "C → G"), null);

const masteryContext = { tuning: "standard", capo: 0, challenge: "standard", rhythm: false, bpm: null, instrumentProfile: "acoustic", position: "off" };
const masteryRound = (id, rating, overrides = {}) => ({
  id, drill: "Pair drill", clarity: { ...masteryContext, setupKnown: true },
  transitionResults: [{ key: "C → G", rating, shapeKey: "c-shape→g-shape" }], ...overrides,
});
const contextual = buildTrainerContextTransitions([
  masteryRound("same", "clean"),
  masteryRound("other-shape", "missed", { transitionResults: [{ key: "C → G", rating: "missed", shapeKey: "other-c→other-g" }] }),
  masteryRound("other-tuning", "missed", { clarity: { ...masteryContext, tuning: "dropD", setupKnown: true } }),
  masteryRound("voicing-ab", "missed", { drill: "Voicing A/B · C → G" }),
], masteryContext, { "C → G": "c-shape→g-shape" });
assert.equal(contextual.matchingRounds, 2, "only exact setup history and non-trial rounds are eligible");
assert.equal(contextual.ratedAttempts, 1, "the matching physical transition shape is required");
assert.equal(contextual.records["C → G"].clean, 1);

assert.deepEqual(normalizeTrainerPlaylistStages(["focus", "focus", "invalid", "finish"]), ["focus", "finish"]);
assert.equal(normalizeTrainerPlaylistTemplates(Array.from({ length: 10 }, (_, index) => ({ name: ` Set ${index} `, stages: ["rhythm"] }))).length, 8);
assert.deepEqual(moveTrainerPlaylistStage(["warmup", "focus", "finish"], 1, -1), ["focus", "warmup", "finish"]);
assert.deepEqual(moveTrainerPlaylistStage(["warmup", "focus"], 0, -1), ["warmup", "focus"], "moving a first stage earlier is a safe no-op");
const playlistSetup = { level: 0, drill: "random", length: 10, pace: 4, bpm: 60, warmUp: false, rhythm: false, landingCheckpoint: false, strum: "none", songId: "" };
const playlistChords = ["C", "G", "Am", "F", "C", "G", "Am", "F"].map((name) => ({ name, frets: [0, 0, 0, 0, 0, 0] }));
const builtPlaylist = buildTrainerPlaylistSession(["finish", "warmup", "rhythm", "focus"], playlistSetup, ["C", "G"], playlistChords, { id: "song-1", title: "Practice Song", chords: playlistChords });
assert.deepEqual(builtPlaylist.map((stage) => stage.label.split(" · ")[0]), ["Practice Song", "Gentle warm-up", "Rhythm-only", "Focus C → G"]);
assert.equal(builtPlaylist[0].value.setup.drill, "song");
assert.equal(builtPlaylist[1].value.setup.warmUp, true);
assert.equal(builtPlaylist[2].value.setup.strum, "downUp");
assert.equal(builtPlaylist[3].value.setup.pairTo, "G");
assert.equal(buildTrainerPlaylistSession(["finish"], playlistSetup, ["C", "G"], [], null)[0].value.setup.drill, "progression");

const planDays = Array.from({ length: 7 }, (_, index) => {
  const date = new Date(2026, 1, 2 + index, 12);
  return { date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`, weekday: date.getDay(), completed: index === 0 };
});
const plannedRotation = buildTrainerPracticePath({
  days: planDays, rotation: { [planDays[2].weekday]: { label: "Barre day", drill: "barre" } },
  targetPair: ["C", "G"], fatigue: false, recentAccuracy: 48, songTitle: "Practice song", rehearsalDaysLeft: 4,
});
assert.equal(plannedRotation[0].completed, true);
assert.equal(plannedRotation[2].drill, "barre", "the date's scheduled rotation becomes a loadable drill");
assert.equal(plannedRotation[4].label, "Rehearsal", "the rehearsal date takes priority over ordinary drills");
assert.equal(plannedRotation[5].drill, null, "days after the rehearsal date become recovery, not stale assignments");
const gentlePath = buildTrainerPracticePath({ days: planDays, rotation: { [planDays[0].weekday]: { label: "Barre day", drill: "barre" } }, targetPair: ["C", "G"], fatigue: true, recentAccuracy: 40, songTitle: "", rehearsalDaysLeft: null });
assert.equal(gentlePath[0].drill, null, "fatigue takes priority over a heavy scheduled rotation");

const audioSamples = new Float32Array(1000);
for (let index = 200; index < 250; index += 1) audioSamples[index] = 0.8;
for (let index = 700; index < 750; index += 1) audioSamples[index] = 0.8;
const waveform = summarizeTrainerWaveform(audioSamples, 1000, 40);
assert.equal(waveform?.bars.length, 40);
assert.deepEqual(waveform?.onsetSeconds, [0.2, 0.7]);
const aligned = compareTrainerOnsetsToBeatGrid(waveform?.onsetSeconds ?? [], 120, 0.2);
assert.equal(aligned.matchedAttacks, 2);
assert.equal(aligned.meanAbsoluteOffsetMs, 0);
assert.equal(summarizeTrainerWaveform(new Float32Array(), 1000), null);

assert.deepEqual(TRAINER_METERS, ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8"]);
assert.equal(isTrainerMeter("7/8"), true);
assert.equal(isTrainerMeter("9/8"), false);
assert.equal(trainerMeterUnits("6/8"), 6);
assert.match(trainerMeterDescription("7/8"), /2 \+ 2 \+ 3/);
assert.equal(trainerNoteToMidi("Bb2"), 46);
assert.equal(trainerMidiToNote(46), "A♯2");
assert.match(trainerGuidanceCopy("es").voiceTitle, /voz/i);
assert.match(trainerGuidanceCopy("fr").stepPivot, /doigt/i);
assert.match(trainerGuidanceCopy("ja").voiceTitle, /spoken/i, "unsupported guidance languages keep an English fallback while command tokens use the app catalog");
const spectrum = new Float32Array(4097).fill(-120);
for (const [midi, level] of [[40, -25], [52, -34], [59, -42]]) {
  const bin = Math.round(440 * 2 ** ((midi - 69) / 12) * 8192 / 48000);
  spectrum[bin] = level;
}
assert.equal(estimateTrainerStringPitch(spectrum, 48000, 8192, 40)?.status, "target");
assert.equal(estimateTrainerStringPitch(new Float32Array(20), 0, 8192, 40), null);

const trialRounds = Array.from({ length: 4 }, (_, index) => ({
  drill: "Voicing A/B · C → G",
  transitionResults: [
    { key: "C → G", shapeKey: "c→g-current", rating: index < 3 ? "clean" : "needsWork" },
    { key: "C → G", shapeKey: "c→g-alt", rating: index === 0 ? "missed" : "clean" },
    { key: "G → C", shapeKey: "g→c", rating: "clean" },
  ],
}));
const trialScores = compareTrainerVoicingTrial(trialRounds, "C → G", "c→g-current", "c→g-alt");
assert.equal(trialScores.a.attempts, 4);
assert.equal(trialScores.a.cleanRate, 0.75);
assert.equal(trialScores.b.attempts, 4);
assert.equal(trialScores.b.cleanRate, 0.75);
assert.equal(trialScores.provisional, false);
const scopedTrials = [
  ...trialRounds.map((round) => ({ ...round, pace: 6, clarity: { ...masteryContext, setupKnown: true } })),
  { ...trialRounds[0], pace: 6, clarity: { ...masteryContext, tuning: "dropD", setupKnown: true } },
  { ...trialRounds[0], pace: 6, experimentArm: "A", clarity: { ...masteryContext, setupKnown: true } },
];
const scopedTrialScores = compareTrainerVoicingTrial(scopedTrials, "C → G", "c→g-current", "c→g-alt", { ...masteryContext, pace: 6 });
assert.equal(scopedTrialScores.a.attempts, 4, "A/B samples only compare when practice setup and pace match");
assert.equal(scopedTrialScores.b.attempts, 4);

const page = readFileSync(new URL("../../app/trainer/page.tsx", import.meta.url), "utf8");
const companion = readFileSync(new URL("../../components/TrainerCompanionPanel.tsx", import.meta.url), "utf8");
const waveformUI = readFileSync(new URL("../../components/TrainerTakeWaveform.tsx", import.meta.url), "utf8");
const chordInput = readFileSync(new URL("../../components/TrainerChordInputCheck.tsx", import.meta.url), "utf8");
const stringAudit = readFileSync(new URL("../../components/TrainerStringAudit.tsx", import.meta.url), "utf8");
const posture = readFileSync(new URL("../../components/TrainerPostureGuide.tsx", import.meta.url), "utf8");
const liveCoach = readFileSync(new URL("../../components/TrainerLiveCoachRoom.tsx", import.meta.url), "utf8");
const voiceControls = readFileSync(new URL("../../components/TrainerVoiceControls.tsx", import.meta.url), "utf8");
const storyboard = readFileSync(new URL("../../components/TrainerTransitionStoryboard.tsx", import.meta.url), "utf8");
assert.match(page, /const fromShapeId = from \? libraryItemForChord/);
assert.match(page, /trainerSongContextForRound\(roundConfig\.drillLabel, selectedSongSet\?\.title/);
assert.match(page, /TRAINER_NOTATION_KEY/);
assert.match(companion, /LazySoundQualityLab = dynamic/);
assert.match(companion, /Strum timing check/);
assert.match(companion, /Acoustic quality checks/);
assert.match(page, /Mastery evidence/);
assert.match(page, /LazyTrainerPlaylistBuilder/);
assert.match(page, /LazyTrainerTakeWaveform take=\{takes\[0\]\}/);
assert.match(page, /startVoicingTrial/);
assert.doesNotMatch(page, /REFERENCE_WAVEFORM|latestTakeBars/);
assert.match(companion, /onStartVoicingTrial=\{a\.startVoicingTrial\}/);
assert.match(waveformUI, /take\.blob\.size > 8_000_000/);
assert.match(waveformUI, /take\.durationSeconds > 120/);
assert.match(waveformUI, /onClick=\{\(\) => void analyze\(\)\}/, "audio decoding remains explicitly opt-in");
assert.match(page, /<LazyTrainerRhythmStudio/);
assert.match(page, /<LazyTrainerPostureGuide/);
assert.match(page, /<LazyTrainerLiveCoachRoom/);
assert.match(page, /meter: timeSignature/);
assert.match(page, /LazyTrainerRhythmStudio[\s\S]*roundActive=\{settingsLocked\}/);
assert.match(chordInput, /LazyTrainerStringAudit = dynamic/);
assert.match(stringAudit, /getUserMedia/);
assert.match(stringAudit, /track\.stop\(\)/);
assert.match(stringAudit, /context\.resume\(\)/);
assert.match(posture, /onClick=\{\(\) => void start\(\)\}/, "camera permission starts only on explicit action");
assert.match(posture, /operationRef\.current/);
assert.match(liveCoach, /new BroadcastChannel/);
assert.doesNotMatch(liveCoach, /getUserMedia|fetch\(/);
assert.match(liveCoach, /isPlayerSnapshot/);
assert.match(liveCoach, /isCoachCue/);
assert.match(voiceControls, /recognition\.lang = language/);
assert.match(voiceControls, /t\("markClean"\)/);
assert.match(voiceControls, /trainerGuidanceCopy\(language\)/);
assert.match(storyboard, /copy\.stepPivot/);
assert.match(storyboard, /trainerGuidanceCopy\(language\)/);

console.log("Trainer meter, fingerstyle, string-audit, localized-cue, posture, coach-room, adaptive, and progress checks passed.");
