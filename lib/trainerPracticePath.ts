export type TrainerPathDrill = "random" | "barre" | "pair" | "progression" | "song" | "family" | "keepFingers" | "genre" | "surprise" | "rhythmOnly" | "neckLadder";
export type TrainerPracticePathDay = { date: string; label: string; focus: string; drill: TrainerPathDrill | null; pair?: [string, string]; pace: number; length: number; completed: boolean; rotation: boolean };
export type TrainerPathRotation = Partial<Record<number, { label: string; drill: string }>>;

/** Build an actionable next-seven-days plan from local practice results and fatigue signals. */
export function buildTrainerPracticePath(input: {
  days: Array<{ date: string; weekday: number; completed: boolean }>;
  rotation: TrainerPathRotation;
  targetPair: [string, string];
  fatigue: boolean;
  recentAccuracy: number | null;
  songTitle: string;
  rehearsalDaysLeft: number | null;
}) {
  return input.days.slice(0, 7).map((day, index): TrainerPracticePathDay => {
    if (input.rehearsalDaysLeft !== null && input.rehearsalDaysLeft >= 0 && index === input.rehearsalDaysLeft) {
      return { ...day, label: "Rehearsal", focus: "Use the pre-performance checklist; keep practice light and trust the work already done.", drill: null, pace: 6, length: 5, rotation: false };
    }
    if (input.rehearsalDaysLeft !== null && input.rehearsalDaysLeft >= 0 && index > input.rehearsalDaysLeft) {
      return { ...day, label: "Recovery", focus: "Rehearsal is complete · rest or capture a short reflection before choosing a new goal.", drill: null, pace: 8, length: 5, rotation: false };
    }
    if (input.fatigue && index < 2) return { ...day, label: "Recovery", focus: "Take a rest day; resume timed practice only if your hand feels comfortable.", drill: null, pace: 8, length: 5, rotation: false };
    const scheduled = input.rotation[day.weekday];
    if (scheduled) {
      const allowed: TrainerPathDrill[] = ["random", "barre", "pair", "progression", "song", "family", "keepFingers", "genre", "surprise", "rhythmOnly", "neckLadder"];
      const drill = allowed.includes(scheduled.drill as TrainerPathDrill) ? scheduled.drill as TrainerPathDrill : "random";
      return { ...day, label: scheduled.label, focus: "Scheduled · " + scheduled.label, drill, pair: drill === "pair" ? input.targetPair : undefined, pace: input.fatigue || (input.rehearsalDaysLeft !== null && input.rehearsalDaysLeft - index <= 2) ? 8 : 6, length: 5, rotation: true };
    }
    if (index === 0) return { ...day, label: "Reset", focus: input.fatigue ? "Easy warm-up · stop if tension returns" : "Warm-up · check relaxed hand position", drill: "random", pace: input.fatigue || (input.rehearsalDaysLeft !== null && input.rehearsalDaysLeft <= 2) ? 8 : 6, length: 5, rotation: false };
    if (index === 1 || (input.recentAccuracy !== null && input.recentAccuracy < 60 && index === 3)) return { ...day, label: "Focus", focus: input.targetPair[0] + " → " + input.targetPair[1] + " · " + (input.recentAccuracy !== null && input.recentAccuracy < 60 ? "slower, short set" : "targeted transition"), drill: "pair", pair: input.targetPair, pace: input.recentAccuracy !== null && input.recentAccuracy < 60 ? 8 : 6, length: 5, rotation: false };
    if (index === 2) return { ...day, label: "Rhythm", focus: "Keep one familiar chord change on the beat", drill: "rhythmOnly", pace: 6, length: 5, rotation: false };
    if (index === 3) return { ...day, label: "Build", focus: input.recentAccuracy !== null && input.recentAccuracy >= 85 ? "Try a faster progression round" : "Repeat the weak change with a calm count-in", drill: input.recentAccuracy !== null && input.recentAccuracy >= 85 ? "progression" : "pair", pair: input.recentAccuracy !== null && input.recentAccuracy >= 85 ? undefined : input.targetPair, pace: input.recentAccuracy !== null && input.recentAccuracy >= 85 ? 4 : 7, length: 5, rotation: false };
    if (index === 4) return { ...day, label: "Song", focus: input.songTitle ? "Transfer the change into " + input.songTitle : "Apply the change inside a common progression", drill: input.songTitle ? "song" : "progression", pair: input.targetPair, pace: 6, length: 5, rotation: false };
    if (index === 5) return { ...day, label: "Recall", focus: "Try a short no-prompt round, then review one miss", drill: "surprise", pace: input.rehearsalDaysLeft !== null && input.rehearsalDaysLeft <= 3 ? 4 : 5, length: 5, rotation: false };
    return { ...day, label: "Review", focus: "Review the week’s cleanest gain and set one next priority", drill: "pair", pair: input.targetPair, pace: 6, length: 5, rotation: false };
  });
}
