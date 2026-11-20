import type { HarmonyMode } from "./harmony";

export type LocalChartPrompt = {
  key?: string;
  mode?: HarmonyMode;
  genre?: string;
  skill?: "beginner" | "intermediate" | "advanced";
  minutes?: number;
  song?: string;
  recognized: Array<"key" | "mode" | "genre" | "skill" | "minutes" | "song">;
};

const KEY_NAMES = new Set(["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B"]);
const GENRES = ["folk", "blues", "pop", "jazz", "worship"] as const;

/**
 * Interprets a few explicit chart-builder phrases locally. This deliberately
 * avoids fuzzy or network-backed inference; unrecognized text is ignored.
 */
export function parseLocalChartPrompt(value: string): LocalChartPrompt {
  const text = value.slice(0, 1000);
  const result: LocalChartPrompt = { recognized: [] };
  const add = (field: LocalChartPrompt["recognized"][number]) => result.recognized.push(field);

  const keyMatch = text.match(/\bkey\s*(?:of|is|:)?\s*([A-G](?:#|b)?)(?:\s+(major|minor))?(?![A-Za-z0-9])/i);
  if (keyMatch) {
    const rawRoot = `${keyMatch[1][0].toUpperCase()}${keyMatch[1].slice(1)}`;
    if (KEY_NAMES.has(rawRoot)) {
      result.key = rawRoot;
      add("key");
      if (keyMatch[2]) { result.mode = keyMatch[2].toLowerCase() === "minor" ? "minor" : "major"; add("mode"); }
    }
  }
  if (!result.mode) {
    const modeMatch = text.match(/\b(natural\s+minor|minor\s+key|major\s+key)\b/i);
    if (modeMatch) { result.mode = /minor/i.test(modeMatch[1]) ? "minor" : "major"; add("mode"); }
  }

  const normalized = text.toLowerCase();
  const genre = GENRES.find((item) => new RegExp(`\\b${item}\\b`, "i").test(normalized));
  if (genre) { result.genre = genre[0].toUpperCase() + genre.slice(1); add("genre"); }
  const skill = normalized.match(/\b(beginner|intermediate|advanced)\b/);
  if (skill) { result.skill = skill[1] as LocalChartPrompt["skill"]; add("skill"); }
  const minutes = normalized.match(/\b(\d{1,2})\s*(?:minutes?|mins?)\b/);
  if (minutes) { result.minutes = Math.max(5, Math.min(60, Number(minutes[1]))); add("minutes"); }
  const quotedSong = text.match(/\b(?:song|title)\s*(?:is|:)?\s*["“]([^"”\n]{1,80})["”]/i);
  if (quotedSong) { result.song = quotedSong[1].trim(); add("song"); }
  return result;
}
