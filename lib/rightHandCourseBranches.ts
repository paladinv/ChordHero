export type BranchCourse = { id: string; title: string; description: string; exercises: readonly string[] };
export type BranchExercise = { id: string; title: string; technique: "strumming" | "plectrum" | "fingerpicking"; difficulty: "beginner" | "intermediate" | "expert"; bpm: number; subdivision: "Quarter notes" | "Eighth notes" | "Triplets" | "Sixteenth notes"; pattern: string[]; focus: string; coaching: string };
export type BranchEvidence = { area: string; itemId: string; practisedAt: string; score?: number; recordingId?: string; reviewAccepted?: boolean; scoreReliability?: string; timingEvidenceCount?: number; expectedTimingCount?: number; rightHandContext?: { tempo: number; pattern: string[]; chordProgression: string[]; scoringMode: string; instrumentProfile: string; retained: boolean } };
export type RightHandCourseBranch = { exerciseId: string; kind: "remedial" | "extension"; reason: string; evidenceCount: number };

function isReliableCourseEvidence(event: BranchEvidence, now: number, start: number) {
  const at = Date.parse(event.practisedAt);
  const context = event.rightHandContext;
  return event.area === "rightHand" && Boolean(event.recordingId) && event.reviewAccepted === true && event.scoreReliability === "reliable"
    && typeof event.score === "number" && Number.isFinite(event.score) && event.score >= 0 && event.score <= 100
    && Number.isInteger(event.timingEvidenceCount) && event.timingEvidenceCount! > 0 && event.timingEvidenceCount === event.expectedTimingCount
    && Boolean(context && context.retained && Number.isFinite(context.tempo) && context.tempo >= 20 && context.tempo <= 300
      && Array.isArray(context.pattern) && context.pattern.length > 0 && context.pattern.every((token) => typeof token === "string")
      && Array.isArray(context.chordProgression) && context.chordProgression.every((chord) => typeof chord === "string")
      && ["timing", "root", "quality"].includes(context.scoringMode) && ["acoustic", "electric"].includes(context.instrumentProfile))
    && Number.isFinite(at) && at >= start && at <= now;
}

/** Optional side lessons require repeated accepted full-take evidence; the course path is never gated. */
export function recommendRightHandCourseBranch(course: BranchCourse, events: readonly BranchEvidence[], exercises: readonly BranchExercise[], now = Date.now()): RightHandCourseBranch | null {
  const start = now - 28 * 86_400_000;
  const samples = new Map<string, number[]>();
  for (const event of events) {
    if (!isReliableCourseEvidence(event, now, start) || !course.exercises.includes(event.itemId)) continue;
    const values = samples.get(event.itemId) ?? [];
    values.push(event.score!);
    samples.set(event.itemId, values);
  }
  const repeated = [...samples].filter(([, scores]) => scores.length >= 2).map(([exerciseId, scores]) => ({ exerciseId, scores, mean: scores.reduce((sum, score) => sum + score, 0) / scores.length }));
  const weakest = repeated.sort((a, b) => a.mean - b.mean)[0];
  const included = new Set(course.exercises);
  const difficultyRank = { beginner: 0, intermediate: 1, expert: 2 } as const;
  if (weakest && weakest.mean < 75) {
    const source = exercises.find((exercise) => exercise.id === weakest.exerciseId);
    if (!source) return null;
    const easier = exercises.filter((exercise) => exercise.technique === source.technique && !included.has(exercise.id) && difficultyRank[exercise.difficulty] < difficultyRank[source.difficulty]).sort((a, b) => difficultyRank[b.difficulty] - difficultyRank[a.difficulty])[0];
    const bridge = easier ?? exercises.find((exercise) => exercise.technique === source.technique && exercise.difficulty === source.difficulty && !included.has(exercise.id));
    if (bridge) return { exerciseId: bridge.id, kind: "remedial", reason: `${source.title} averaged ${Math.round(weakest.mean)}% across ${weakest.scores.length} accepted full takes. Try this optional ${easier ? "easier " : "alternate "}bridge, then return to the course.`, evidenceCount: weakest.scores.length };
  }
  const allStrong = course.exercises.length > 0 && course.exercises.every((id) => { const scores = samples.get(id) ?? []; return scores.length >= 2 && scores.reduce((sum, score) => sum + score, 0) / scores.length >= 90; });
  if (!allStrong) return null;
  const source = exercises.find((exercise) => course.exercises.includes(exercise.id));
  const extension = source && exercises.find((exercise) => exercise.technique === source.technique && exercise.difficulty !== "beginner" && !included.has(exercise.id));
  return extension ? { exerciseId: extension.id, kind: "extension", reason: "Every course exercise has at least two recent accepted full takes averaging 90% or higher. Try this optional next-step drill.", evidenceCount: course.exercises.reduce((sum, id) => sum + (samples.get(id)?.length ?? 0), 0) } : null;
}
