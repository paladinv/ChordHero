import type { LibrarySong } from "./songLibrary";

export function libraryHealth(songs: LibrarySong[], knownChords: Set<string>, now = Date.now()) {
  const validMeter = (meter: string) => { const match = /^(\d+)\/(\d+)$/.exec(meter); if (!match) return false; const numerator = Number(match[1]); const denominator = Number(match[2]); return numerator > 0 && numerator <= 64 && [1, 2, 4, 8, 16, 32, 64].includes(denominator); };
  return songs.map(s => {
    const chordBlocks = s.sections.flatMap((section) => section.blocks.flatMap((block) => block.chords ?? (block.type === "chords" ? block.text?.split(/[\s|]+/) ?? [] : [])));
    const compositionChords = s.composition?.sections.flatMap((section) => Object.values(section.measuresByTrack).flatMap((measures) => measures.flatMap((measure) => measure.events.flatMap((event) => event.kind === "chord" && event.chord ? [event.chord] : [])))) ?? [];
    const chords = [...chordBlocks, ...compositionChords].map((chord) => chord.trim()).filter(Boolean);
    return { songId: s.id, title: s.title, issues: [s.origin === "imported" && !s.sourceUrl ? "Missing source link" : "", !s.source?.trim() || !s.license?.trim() ? "Missing source or license attribution" : "", !s.sections.length || s.sections.some(section => !section.blocks.length) ? "Empty or missing section" : "", !validMeter(s.timeSignature) || s.variations.some(variation => !validMeter(variation.timeSignature)) ? "Invalid time signature" : "", !s.variations.length || s.variations.some(variation => !variation.tuningId?.trim()) ? "Missing variation or tuning" : "", !s.sections.some(sec => sec.blocks.some(b => b.type === "lyrics" && Boolean(b.text?.trim() || b.lines?.some((line) => line.trim())))) ? "No lyrics" : "", chords.some((chord) => !knownChords.has(chord)) ? "Unresolved chord" : "", s.updatedAt && now - Date.parse(s.updatedAt) > 180 * 86400000 ? "Arrangement needs review" : ""].filter(Boolean) };
  }).filter(s => s.issues.length);
}
