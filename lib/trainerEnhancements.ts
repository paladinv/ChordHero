export type TrainerTuningChoice = { id: string; label: string; notes: string[]; semitoneOffsets: number[]; verified: boolean };

const NOTE_PC: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const CANONICAL_PITCHES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const STANDARD = ["E2", "A2", "D3", "G3", "B3", "E4"];
const BUILT_INS: Record<string, { label: string; notes: string[] }> = {
  standard: { label: "Standard · E A D G B E", notes: STANDARD },
  dropD: { label: "Drop D · D A D G B E", notes: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  dadgad: { label: "DADGAD · D A D G A D", notes: ["D2", "A2", "D3", "G3", "A3", "D4"] },
  openG: { label: "Open G · D G D G B D", notes: ["D2", "G2", "D3", "G3", "B3", "D4"] }
};

export function parseTuningNotes(value: string | readonly string[]): string[] | null {
  const values: string[] = typeof value === "string" ? value.trim().split(/[\s,|/-]+/).filter(Boolean) : [...value];
  if (values.length !== 6) return null;
  const notes = values.map((raw) => raw.trim().replace(/♯/g, "#").replace(/♭/g, "b"));
  return notes.every((note) => /^[A-G](?:#|b)?(?:[0-9])?$/.test(note) && NOTE_PC[note.replace(/[0-9]$/, "")] !== undefined) ? notes : null;
}

export function tuningChoice(id: string, custom?: string): TrainerTuningChoice {
  const built = BUILT_INS[id];
  const notes = built?.notes ?? parseTuningNotes(custom ?? "") ?? STANDARD;
  const offsets = notes.map((note, index) => {
    const name = note.replace(/[0-9]$/, "");
    const octave = Number(note.match(/[0-9]$/)?.[0] ?? (STANDARD[index].match(/[0-9]$/)?.[0] ?? "2"));
    const midi = NOTE_PC[name] + (octave + 1) * 12;
    const standardMidi = NOTE_PC[STANDARD[index].replace(/[0-9]$/, "")] + (Number(STANDARD[index].at(-1)) + 1) * 12;
    return midi - standardMidi;
  });
  return { id, label: built?.label ?? `Custom · ${notes.join(" ")}`, notes, semitoneOffsets: offsets, verified: Boolean(built) || Boolean(parseTuningNotes(custom ?? "")) };
}

export type PreflightInput = { availableShapes: number; requestedShapes?: number; neckRange?: { min: number; max: number; availableMin?: number; availableMax?: number }; exclusions?: number; songMode?: boolean; songShapes?: number; tuning?: TrainerTuningChoice; capo?: number; profile?: { strings: number; label?: string } };
export function countDistinctSupportedShapes(songNames: readonly string[], availableNames: readonly string[]) { const available = new Set(availableNames); return new Set(songNames.filter((name) => available.has(name))).size; }
export type PreflightIssue = { code: string; severity: "warning" | "error"; message: string; fix: string };
export function trainerSetupPreflight(input: PreflightInput): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const requested = Math.max(2, input.requestedShapes ?? 2);
  if (input.availableShapes < requested) issues.push({ code: "shape-count", severity: "error", message: `Only ${input.availableShapes} supported shape${input.availableShapes === 1 ? "" : "s"} remain; ${requested} are requested.`, fix: "Reduce the round or remove exclusions/neck locks." });
  if (input.neckRange && (input.neckRange.min < (input.neckRange.availableMin ?? 0) || input.neckRange.max > (input.neckRange.availableMax ?? 24))) issues.push({ code: "neck-range", severity: "warning", message: "The selected neck range extends beyond catalogued positions.", fix: "Choose a catalogued range or widen the range only after checking the route." });
  if (input.exclusions && input.availableShapes < 2) issues.push({ code: "exclusions", severity: "error", message: "Shape exclusions leave fewer than two verified shapes.", fix: "Restore a shape or loosen the neck range." });
  if (input.songMode && (input.songShapes ?? 0) < 2) issues.push({ code: "song-mode", severity: "error", message: "The selected song has fewer than two supported catalog shapes under this setup.", fix: "Choose another song or use a level/pair drill." });
  if (input.tuning && !input.tuning.verified) issues.push({ code: "tuning", severity: "warning", message: "The custom tuning needs six valid note names/entries before pitch interpretation is verified.", fix: "Enter six notes (for example D A D G A D) or choose a named tuning." });
  if (input.capo !== undefined && (input.capo < 0 || input.capo > 12)) issues.push({ code: "capo", severity: "error", message: "The capo position is outside the supported 0–12 range.", fix: "Choose a capo fret from 0 to 12." });
  if (input.profile && input.profile.strings !== 6) issues.push({ code: "profile", severity: "warning", message: `${input.profile.label ?? "This instrument profile"} is reduced-string and cannot be marked six-string verified.`, fix: "Use a six-string profile for pitch validation, or keep this round labelled unverified." });
  return issues;
}

export type BackupValidation = { accepted: number; rejected: number; validCollections: number; warnings: string[]; payload: Record<string, unknown> | null; compatible: boolean };
export function validateTrainerBackup(raw: unknown): BackupValidation {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { accepted: 0, rejected: 1, validCollections: 0, warnings: ["The file is not a Trainer backup object."], payload: null, compatible: false };
  const source = raw as Record<string, unknown>;
  const warnings: string[] = [];
  const acceptedKeys = ["version", "transitions", "chords", "stats", "history", "notes", "rotation", "reflections", "realWorldGoal", "mistakePatterns", "readiness", "sessions", "performanceReflections", "datedPracticeGoal", "snapshots", "speedLadder", "milestones", "performanceChecklist", "rehearsalNotes", "recoveryHistory", "achievementSettings", "mastery", "recipes", "instrumentProfile", "cloudBackupConsent", "lastSetup", "interruptedRound", "completedRounds", "retentionQueue", "onboardingComplete", "favorites", "shapeExclusions", "ignoredTransitions", "roundEvidence", "timeline", "trainerSessionId", "preferredShapes", "benchmarkRoute", "chartIssues"];
  const payload: Record<string, unknown> = {};
  let accepted = 0;
  let rejected = 0;
  acceptedKeys.forEach((key) => { if (key in source) { payload[key] = source[key]; accepted += 1; } });
  Object.keys(source).forEach((key) => { if (!acceptedKeys.includes(key)) rejected += 1; });
  const versionOk = typeof source.version === "number" && source.version >= 1 && source.version <= 10;
  if (!versionOk) warnings.push("This backup version is outside the supported range.");
  const collectionKeys = ["transitions", "chords", "history", "notes", "sessions", "completedRounds", "roundEvidence", "timeline", "retentionQueue"];
  const strings = (item: Record<string, unknown>, fields: string[]) => fields.every((field) => typeof item[field] === "string");
  const validItem = (key: string, raw: unknown) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
    const item = raw as Record<string, unknown>;
    if (key === "transitions" || key === "chords") return ["clean", "missed", "needsWork"].every((field) => typeof item[field] === "number" && Number.isFinite(item[field]));
    if (key === "history") return typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && typeof item.rounds === "number" && Number.isFinite(item.rounds);
    if (key === "notes") return strings(item, ["id", "date", "drill", "note"]);
    if (key === "sessions") return strings(item, ["id", "date", "tension"]);
    if (key === "completedRounds") {
      const ratings = item.ratings;
      return strings(item, ["id", "date", "drill"]) && Array.isArray(item.sequence) && item.sequence.some((value) => typeof value === "string") && Boolean(ratings && typeof ratings === "object" && !Array.isArray(ratings)) && ["clean", "missed", "needsWork"].every((field) => typeof (ratings as Record<string, unknown>)[field] === "number" && Number.isFinite((ratings as Record<string, unknown>)[field]));
    }
    if (key === "roundEvidence") return strings(item, ["id", "sessionId", "date"]) && typeof item.rated === "number" && Number.isFinite(item.rated);
    if (key === "timeline") return strings(item, ["id"]) && ["practice", "pause", "resume", "recover", "finish"].includes(String(item.kind)) && typeof item.at === "number" && Number.isFinite(item.at);
    if (key === "retentionQueue") return strings(item, ["id", "due", "label"]) && Boolean(item.setup && typeof item.setup === "object" && !Array.isArray(item.setup) && typeof (item.setup as Record<string, unknown>).drill === "string");
    return false;
  };
  const validCollections = collectionKeys.filter((key) => {
    const value = source[key];
    if (Array.isArray(value)) return value.some((item) => validItem(key, item));
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const maxKeyLength = key === "chords" ? 60 : 80;
    return Object.entries(value).some(([entryKey, item]) => entryKey.length <= maxKeyLength && validItem(key, item));
  }).length;
  if (!validCollections) warnings.push("No non-empty Trainer progress collections were found; settings alone cannot replace progress.");
  return { accepted, rejected, validCollections, warnings, payload, compatible: accepted > 0 && versionOk && validCollections > 0 };
}

export type TroubleshootingSymptom = "buzzing" | "muted" | "late" | "fatigue";
export const troubleshootingBranches: Record<TroubleshootingSymptom, { label: string; nextSteps: string[]; action: "drill" | "slow" | "rest" }> = {
  buzzing: { label: "Buzzing string", nextSteps: ["Move just behind the fret and use only enough pressure for a clear note.", "Check one string at a time, then repeat the shape slowly."], action: "drill" },
  muted: { label: "Accidental mute", nextSteps: ["Lift and place each finger separately; keep the thumb relaxed behind the neck.", "Use the shape explorer to compare a verified catalog voicing."], action: "drill" },
  late: { label: "Late movement", nextSteps: ["Drop the pace and rehearse the transition for two relaxed repetitions.", "Use Repeat, then return to the route when the movement feels predictable."], action: "slow" },
  fatigue: { label: "Fatigue or tension", nextSteps: ["Pause, release the grip, and take a short rest before trying a slower round.", "Stop for pain; this is practice guidance, not medical advice."], action: "rest" }
};

export function trainerChoice<T extends object>(choice: "warmup" | "transition" | "calibration" | "full", setup: T, from: string, to: string): Partial<T> | undefined {
  return choice === "full" ? undefined : choice === "warmup" ? { ...setup, drill: "random", length: 5, pace: 8, warmUp: true } as Partial<T> : choice === "calibration" ? trainerCalibrationChoice(setup, from, to) : { ...setup, drill: "pair", pairFrom: from, pairTo: to, length: 5, pace: 6 } as Partial<T>;
}

export function trainerCalibrationChoice<T extends object>(setup: T, from: string, to: string): Partial<T> {
  return { ...setup, drill: "pair", pairFrom: from, pairTo: to, length: 5, pace: 8, warmUp: true } as Partial<T>;
}

export function trainerDrillGuidance(drill: string, hasRatedWeakPair: boolean) {
  if (drill === "pair") return {
    why: hasRatedWeakPair ? "This pair is the lowest-rated tracked transition available in the current level." : "A single pair removes route surprises so you can calibrate one movement at a comfortable pace.",
    mastery: "Aim for three clean, self-rated changes in a row before increasing speed."
  };
  if (drill === "random") return {
    why: hasRatedWeakPair ? "Adaptive selection gives weaker tracked transitions more exposure while keeping other level shapes active." : "There is not enough rated evidence yet, so this route gathers a small local baseline across the level.",
    mastery: "Finish a fully rated round with at least 80% marked clean and no forced pace increase."
  };
  if (drill === "song") return { why: "The route keeps practice tied to a selected song or section.", mastery: "Complete the section without a missed change at the selected pace." };
  if (drill === "progression" || drill === "genre") return { why: "A repeatable musical pattern connects transition work to rhythm and harmonic context.", mastery: "Complete one fully rated clean route before raising tempo." };
  if (drill === "keepFingers") return { why: "The selected shapes share a fretted anchor, so the drill focuses on efficient finger movement.", mastery: "Keep the shared position planted for three clean self-rated changes." };
  if (drill === "barre") return { why: "This round isolates available barre shapes for strength and minimum-pressure practice.", mastery: "Stop before fatigue; progress when a fully rated round is clean and comfortable." };
  return { why: "This specialist drill uses the current setup to focus one defined chord skill.", mastery: "Complete a fully rated route cleanly before adding speed or complexity." };
}

export function trainerStatusText(status: string, benchmarkActive: boolean, benchmarkSeconds: number, pace: number | "manual", countInBeat: number, ready: string) {
  if (status === "running") return benchmarkActive ? `Benchmark ${benchmarkSeconds}s` : pace === "manual" ? "Manual" : "Live";
  if (status === "countIn") return `Count-in ${countInBeat}`;
  if (status === "paused") return "Paused";
  if (status === "preview") return "Preview";
  return ready;
}

export function trainerOnboardingStep(status: string) {
  if (status === "idle") return { label: "Setup", copy: "Choose a level, short length, and comfortable pace.", action: "Use the Start here card below." };
  if (status === "complete") return { label: "Review", copy: "Rate the route, then choose one takeaway for tomorrow.", action: "Use the recap action." };
  return { label: "Play", copy: "Follow the current shape and rate the change when ready.", action: "Keep the pulse; the browser does not measure sound." };
}

export type RetentionQueueAction = "skip" | "postpone" | "pin";
export function prioritizeRetentionQueue<T extends { id: string; pinned?: boolean }>(items: readonly T[], limit = 20): T[] {
  const byId = new Map<string, T>();
  items.forEach((item) => { const existing = byId.get(item.id); if (!existing || !existing.pinned && item.pinned) byId.set(item.id, item); });
  const unique = [...byId.values()];
  return [...unique.filter((item) => item.pinned), ...unique.filter((item) => !item.pinned)].slice(0, limit);
}
export function updateRetentionQueue<T extends { id: string; due: string; pinned?: boolean }>(items: readonly T[], id: string, action: RetentionQueueAction): T[] {
  if (action === "skip") return items.filter((item) => item.id !== id);
  return prioritizeRetentionQueue(items.map((item) => {
    if (item.id !== id) return item;
    if (action === "pin") return { ...item, pinned: !item.pinned };
    const parsed = Date.parse(`${item.due}T12:00:00Z`);
    return Number.isFinite(parsed) ? { ...item, due: new Date(parsed + 86_400_000).toISOString().slice(0, 10) } : item;
  }));
}
