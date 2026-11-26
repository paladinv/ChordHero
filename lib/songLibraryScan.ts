import { chordOcrTextToChordPro } from "./chordChartScan";

export type ScannedSongSection = { title: string; chords: string; lyrics: string; tab: string };
const SECTION_TITLE = /^(intro|verse(?:\s+\d+)?|pre[- ]?chorus|chorus|refrain|bridge|solo|instrumental|outro|ending|coda)(?:\s*:?\s*)$/i;
const CHORD_TOKEN = /\[([A-G](?:#|b)?(?:m(?:aj)?|maj|min|dim|aug|sus2|sus4|sus|add\d+)?(?:6|7|9|11|13)?(?:\/[A-G](?:#|b)?)?)\]/g;
const TAB_LINE = /^[eBGDAE]\s*\|[-0-9hpb/\\|~x. ]+$/i;

export function parseScannedSongText(source: string): { sections: ScannedSongSection[]; chordCount: number; warnings: string[] } {
  const converted = chordOcrTextToChordPro(source.slice(0, 40_000));
  const sections: ScannedSongSection[] = [];
  const addSection = (title: string) => sections.push({ title: title.slice(0, 80), chords: "", lyrics: "", tab: "" });
  addSection("Verse");
  for (const rawLine of converted.text.split(/\r?\n/).slice(0, 1000)) {
    const line = rawLine.trim().slice(0, 500);
    if (!line) { if (sections.at(-1)?.chords || sections.at(-1)?.lyrics) addSection(`Section ${sections.length + 1}`); continue; }
    if (SECTION_TITLE.test(line)) { if (!sections.at(-1)?.chords && !sections.at(-1)?.lyrics) sections.pop(); addSection(line.replace(/:$/, "")); continue; }
    if (TAB_LINE.test(line)) { const section = sections.at(-1)!; section.tab = [section.tab, line].filter(Boolean).join("\n").slice(0, 4_000); continue; }
    const chords = Array.from(line.matchAll(CHORD_TOKEN), (match) => match[1]);
    const lyric = line.replace(CHORD_TOKEN, " ").replace(/\s+/g, " ").trim();
    const section = sections.at(-1)!;
    if (chords.length) section.chords = [...section.chords.split(/\s+/).filter(Boolean), ...chords].slice(0, 64).join(" ");
    if (lyric) section.lyrics = [section.lyrics, lyric].filter(Boolean).join("\n").slice(0, 4000);
  }
  const cleaned = sections.filter((section) => section.chords || section.lyrics || section.tab).slice(0, 16);
  const warnings = converted.chordCount === 0 ? ["No chord symbols were confidently recognized; inspect and edit the text before saving."] : [];
  if (cleaned.length > 0 && cleaned.some((section) => !section.chords)) warnings.push("Some sections have no recognized chords; they may be instrumental, lyric-only, or need correction.");
  return { sections: cleaned.length ? cleaned : [{ title: "Verse", chords: "", lyrics: converted.text.slice(0, 4000), tab: "" }], chordCount: converted.chordCount, warnings };
}
