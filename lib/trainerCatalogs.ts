export const INTENSITY_PRESETS = {
  1: { label: "Gentle", pace: 8, length: 5, feedback: "Pause and notice one comfortable movement." },
  2: { label: "Steady", pace: 6, length: 5, feedback: "Rate each change when you are ready." },
  3: { label: "Focused", pace: 4, length: 10, feedback: "Rate every change to sharpen the next round." },
  4: { label: "Challenging", pace: 3, length: 20, feedback: "Use quick, honest ratings without overcorrecting." },
  5: { label: "Performance", pace: 2, length: 20, feedback: "Keep moving; recover after the phrase, not inside it." }
} as const;

export const TUNINGS: Record<"standard" | "dropD" | "dadgad" | "openG", { label: string; notes: string[] }> = {
  standard: { label: "Standard · E A D G B E", notes: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  dropD: { label: "Drop D · D A D G B E", notes: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  dadgad: { label: "DADGAD · D A D G A D", notes: ["D2", "A2", "D3", "G3", "A3", "D4"] },
  openG: { label: "Open G · D G D G B D", notes: ["D2", "G2", "D3", "G3", "B3", "D4"] }
};

export const SESSION_INTENT_RECOMMENDATIONS: Record<"rehearsal" | "song" | "barre", string> = {
  rehearsal: "Use rehearsal count-in, stage mode, and a familiar song set before adding speed.",
  song: "Import the song, isolate its weakest transition, then finish with one full progression.",
  barre: "Start with the relaxation motion, keep the thumb light, and stop before fatigue changes your form."
};

export const MILESTONE_LABELS: Record<"firstCleanBarre" | "sevenDayStreak" | "songReady", { title: string; detail: string }> = {
  firstCleanBarre: { title: "First clean barre round", detail: "A fully clean round containing a barre shape." },
  sevenDayStreak: { title: "Seven-day practice streak", detail: "Seven consecutive local practice dates." },
  songReady: { title: "First song ready", detail: "Every item on the song-readiness checklist completed." }
};

export const REFERENCE_WAVEFORM = [28, 52, 36, 74, 46, 88, 42, 66, 34, 82, 48, 92, 44, 70, 30, 62, 38, 78, 50, 86, 40, 68, 32, 76];
export const SPEED_LADDER = [8, 6, 5, 4, 3, 2] as const;
export const MISTAKE_LABELS: Record<"late" | "muted" | "barreFatigue" | "tension", string> = {
  late: "Late changes",
  muted: "Unintended muted strings",
  barreFatigue: "Barre-hand fatigue",
  tension: "Hand or shoulder tension"
};
export const GENRE_PACKS: Record<"acousticPop" | "blues" | "rock" | "jazz" | "worship", { label: string; names: string[]; strum: "none" | "down" | "downUp" | "island" | "shuffle" }> = {
  acousticPop: { label: "Acoustic pop", names: ["G", "D", "Em", "C"], strum: "island" },
  blues: { label: "Blues rhythm", names: ["A7", "D7", "E7", "A", "D", "E"], strum: "shuffle" },
  rock: { label: "Rock power chords", names: ["E5", "G5", "A5", "C5", "D5"], strum: "down" },
  jazz: { label: "Jazz comping", names: ["Dm7", "G7", "Cmaj7", "Am7", "D", "G", "C"], strum: "downUp" },
  worship: { label: "Worship", names: ["G", "D", "Em", "C", "A", "E", "F#m"], strum: "island" }
};
export const RATING_SCORE: Record<"clean" | "needsWork" | "missed", number> = { clean: 1, needsWork: 0.45, missed: 0 };
export const RATING_LABEL: Record<"clean" | "missed" | "needsWork", string> = { clean: "Clean", missed: "Missed", needsWork: "Needs work" };
export const TICK_MS = 120;
export const DAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const FAMILY_LABELS: Record<"majorMinor" | "seventh" | "suspended" | "power", string> = {
  majorMinor: "Major / minor pairs", seventh: "Seventh chords", suspended: "Suspended chords", power: "Power chords"
};
export const STRUMMING_PROMPTS: Record<"none" | "down" | "downUp" | "island" | "shuffle", string> = {
  none: "No strumming prompt", down: "↓  ↓  ↓  ↓", downUp: "↓ ↑ ↓ ↑ ↓ ↑ ↓ ↑", island: "↓  ↓↑  ↑↓↑", shuffle: "↓ · ↑  ↓ · ↑"
};
export const PROGRESSIONS: Record<"oneFiveSixFour" | "blues" | "folk" | "pop" | "jazz", { label: string; roles: number[] }> = {
  oneFiveSixFour: { label: "I–V–vi–IV", roles: [0, 1, 4, 2] },
  blues: { label: "12-bar blues", roles: [0, 0, 0, 0, 2, 2, 0, 0, 1, 2, 0, 1] },
  folk: { label: "Folk · I–IV–V–I", roles: [0, 2, 1, 0] },
  pop: { label: "Pop · vi–IV–I–V", roles: [4, 2, 0, 1] },
  jazz: { label: "Jazz · ii–V–I", roles: [3, 1, 0] }
};
