import type { PracticeAssignment, PracticeResult } from "./practicePlatform";

export const RIGHT_HAND_ASSIGNMENT_PACKET_SCHEMA = "chord-hero:right-hand-assignment:v1";
export const RIGHT_HAND_ASSIGNMENT_REPORT_SCHEMA = "chord-hero:right-hand-assignment-report:v1";
export const RIGHT_HAND_TEACHER_EXCHANGE_LIMIT = 64 * 1024;

export type RightHandAssignmentPacket = {
  schema: typeof RIGHT_HAND_ASSIGNMENT_PACKET_SCHEMA;
  version: 1;
  exportedAt: string;
  assignment: {
    id: string;
    title: string;
    instructions: string;
    itemId: string;
    targetMinutes: number;
    targetTempo: number;
    targetScore: number;
    dueAt?: string;
    createdAt: string;
    updatedAt: string;
  };
};

export type RightHandAssignmentReport = {
  schema: typeof RIGHT_HAND_ASSIGNMENT_REPORT_SCHEMA;
  version: 1;
  exportedAt: string;
  assignmentId: string;
  assignmentTitle: string;
  exerciseId: string;
  practiceSeconds: number;
  sessionCount: number;
  acceptedTakes: Array<{
    practisedAt: string;
    seconds: number;
    tempo?: number;
    score: number;
    timingEvidenceCount?: number;
    expectedTimingCount?: number;
    scoreReliability?: "reliable" | "limited" | "insufficient";
  }>;
};

const isDate = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const isId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(value);
const isNumberBetween = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const isExerciseId = (value: unknown, knownExerciseIds?: ReadonlySet<string>): value is string => typeof value === "string" && (knownExerciseIds ? knownExerciseIds.has(value) : /^[a-z0-9][a-z0-9-]{0,119}$/i.test(value));

function packageObject(value: unknown, expectedSchema: string, label: string) {
  if (typeof value !== "string" || new TextEncoder().encode(value).byteLength > RIGHT_HAND_TEACHER_EXCHANGE_LIMIT) throw new Error(`${label} must be a JSON file no larger than 64 KB.`);
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error(`${label} is not valid JSON.`); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || (parsed as { schema?: unknown }).schema !== expectedSchema || (parsed as { version?: unknown }).version !== 1) throw new Error(`${label} has an unsupported format.`);
  return parsed as Record<string, unknown>;
}

export function createRightHandAssignmentPacket(assignment: PracticeAssignment, exportedAt = new Date().toISOString(), knownExerciseIds?: ReadonlySet<string>): RightHandAssignmentPacket {
  if (assignment.area !== "rightHand" || !isExerciseId(assignment.itemId, knownExerciseIds)) throw new Error("Only assignments for a catalog Right Hand drill can be shared.");
  if (!isId(assignment.id) || !assignment.title.trim() || !isDate(assignment.createdAt) || !isNumberBetween(assignment.targetMinutes, 1, 120) || !isNumberBetween(assignment.targetTempo, 40, 180) || !isNumberBetween(assignment.targetScore, 0, 100)) throw new Error("This assignment is missing valid practice goals.");
  if (assignment.dueAt && !isDate(assignment.dueAt)) throw new Error("Assignment due date is invalid.");
  return {
    schema: RIGHT_HAND_ASSIGNMENT_PACKET_SCHEMA,
    version: 1,
    exportedAt: isDate(exportedAt) ? new Date(exportedAt).toISOString() : new Date().toISOString(),
    assignment: {
      id: assignment.id,
      title: assignment.title.trim().slice(0, 120),
      instructions: assignment.instructions.trim().slice(0, 1500),
      itemId: assignment.itemId,
      targetMinutes: assignment.targetMinutes,
      targetTempo: assignment.targetTempo,
      targetScore: assignment.targetScore,
      ...(assignment.dueAt ? { dueAt: new Date(assignment.dueAt).toISOString() } : {}),
      createdAt: new Date(assignment.createdAt).toISOString(),
      updatedAt: isDate(assignment.updatedAt) ? new Date(assignment.updatedAt).toISOString() : new Date(assignment.createdAt).toISOString()
    }
  };
}

export function parseRightHandAssignmentPacket(json: string, knownExerciseIds?: ReadonlySet<string>): PracticeAssignment {
  const packet = packageObject(json, RIGHT_HAND_ASSIGNMENT_PACKET_SCHEMA, "Assignment packet");
  if (!isDate(packet.exportedAt) || !packet.assignment || typeof packet.assignment !== "object" || Array.isArray(packet.assignment)) throw new Error("Assignment packet is incomplete.");
  const assignment = packet.assignment as Record<string, unknown>;
  if (!isId(assignment.id) || typeof assignment.title !== "string" || !assignment.title.trim() || assignment.title.length > 120 || typeof assignment.instructions !== "string" || assignment.instructions.length > 1500 || !isExerciseId(assignment.itemId, knownExerciseIds) || !isNumberBetween(assignment.targetMinutes, 1, 120) || !isNumberBetween(assignment.targetTempo, 40, 180) || !isNumberBetween(assignment.targetScore, 0, 100) || !isDate(assignment.createdAt) || !isDate(assignment.updatedAt) || (assignment.dueAt !== undefined && !isDate(assignment.dueAt))) throw new Error("Assignment packet has invalid or unsupported drill details.");
  return {
    id: assignment.id,
    studentName: "Local learner",
    title: assignment.title.trim(),
    instructions: assignment.instructions.trim(),
    area: "rightHand",
    itemId: assignment.itemId,
    targetMinutes: assignment.targetMinutes,
    targetTempo: assignment.targetTempo,
    targetScore: assignment.targetScore,
    ...(typeof assignment.dueAt === "string" ? { dueAt: new Date(assignment.dueAt).toISOString() } : {}),
    createdAt: new Date(assignment.createdAt).toISOString(),
    updatedAt: new Date(assignment.updatedAt).toISOString(),
    feedbackNotes: []
  };
}

function isInAssignmentWindow(event: PracticeResult, assignment: PracticeAssignment) {
  const time = Date.parse(event.practisedAt);
  return event.area === "rightHand" && event.itemId === assignment.itemId && Number.isFinite(time) && Number.isFinite(event.seconds) && event.seconds >= 0 && time >= Date.parse(assignment.createdAt) && (!assignment.dueAt || time <= Date.parse(assignment.dueAt));
}

export function createRightHandAssignmentReport(assignment: PracticeAssignment, events: readonly PracticeResult[], exportedAt = new Date().toISOString(), knownExerciseIds?: ReadonlySet<string>): RightHandAssignmentReport {
  if (assignment.area !== "rightHand" || !isExerciseId(assignment.itemId, knownExerciseIds) || !isId(assignment.id) || !isDate(assignment.createdAt)) throw new Error("Select a valid Right Hand assignment before exporting progress.");
  const results = events.filter((event) => isInAssignmentWindow(event, assignment) && event.reviewAccepted !== false).slice(-500);
  const acceptedTakes = results.filter((event) => Boolean(event.recordingId) && event.reviewAccepted === true && isNumberBetween(event.score, 0, 100)).slice(-100).map((event) => ({
    practisedAt: new Date(event.practisedAt).toISOString(),
    seconds: Math.max(0, Math.min(86_400, event.seconds)),
    ...(isNumberBetween(event.tempo, 20, 300) ? { tempo: event.tempo } : {}),
    score: event.score!,
    ...(isNumberBetween(event.timingEvidenceCount, 0, 256) ? { timingEvidenceCount: event.timingEvidenceCount } : {}),
    ...(isNumberBetween(event.expectedTimingCount, 0, 256) ? { expectedTimingCount: event.expectedTimingCount } : {}),
    ...(event.scoreReliability ? { scoreReliability: event.scoreReliability } : {})
  }));
  return {
    schema: RIGHT_HAND_ASSIGNMENT_REPORT_SCHEMA,
    version: 1,
    exportedAt: isDate(exportedAt) ? new Date(exportedAt).toISOString() : new Date().toISOString(),
    assignmentId: assignment.id,
    assignmentTitle: assignment.title.slice(0, 120),
    exerciseId: assignment.itemId,
    practiceSeconds: results.reduce((sum, event) => sum + Math.max(0, Math.min(86_400, event.seconds)), 0),
    sessionCount: results.length,
    acceptedTakes
  };
}

export function parseRightHandAssignmentReport(json: string, knownExerciseIds?: ReadonlySet<string>): RightHandAssignmentReport {
  const report = packageObject(json, RIGHT_HAND_ASSIGNMENT_REPORT_SCHEMA, "Progress report");
  if (!isDate(report.exportedAt) || !isId(report.assignmentId) || typeof report.assignmentTitle !== "string" || report.assignmentTitle.length > 120 || !isExerciseId(report.exerciseId, knownExerciseIds) || !isNumberBetween(report.practiceSeconds, 0, 500 * 86_400) || !isNumberBetween(report.sessionCount, 0, 500) || !Number.isInteger(report.sessionCount) || !Array.isArray(report.acceptedTakes) || report.acceptedTakes.length > 100 || report.acceptedTakes.length > report.sessionCount) throw new Error("Progress report has invalid or unsupported fields.");
  const acceptedTakes = report.acceptedTakes.map((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Progress report contains an invalid take.");
    const take = value as Record<string, unknown>;
    if (!isDate(take.practisedAt) || !isNumberBetween(take.seconds, 0, 86_400) || !isNumberBetween(take.score, 0, 100) || (take.tempo !== undefined && !isNumberBetween(take.tempo, 20, 300)) || (take.timingEvidenceCount !== undefined && !isNumberBetween(take.timingEvidenceCount, 0, 256)) || (take.expectedTimingCount !== undefined && !isNumberBetween(take.expectedTimingCount, 0, 256)) || (take.scoreReliability !== undefined && !["reliable", "limited", "insufficient"].includes(String(take.scoreReliability)))) throw new Error("Progress report contains invalid take measurements.");
    return {
      practisedAt: new Date(take.practisedAt).toISOString(), seconds: take.seconds,
      ...(typeof take.tempo === "number" ? { tempo: take.tempo } : {}), score: take.score,
      ...(typeof take.timingEvidenceCount === "number" ? { timingEvidenceCount: take.timingEvidenceCount } : {}),
      ...(typeof take.expectedTimingCount === "number" ? { expectedTimingCount: take.expectedTimingCount } : {}),
      ...(typeof take.scoreReliability === "string" ? { scoreReliability: take.scoreReliability as RightHandAssignmentReport["acceptedTakes"][number]["scoreReliability"] } : {})
    };
  });
  return {
    schema: RIGHT_HAND_ASSIGNMENT_REPORT_SCHEMA, version: 1, exportedAt: new Date(report.exportedAt).toISOString(),
    assignmentId: report.assignmentId, assignmentTitle: report.assignmentTitle, exerciseId: report.exerciseId,
    practiceSeconds: report.practiceSeconds, sessionCount: report.sessionCount, acceptedTakes
  };
}
