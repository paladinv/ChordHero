import type { LibrarySong, SongInstrumentSetupProfile, SongSetlist, SongVariation } from "./songLibrary";

export type SetlistRightsRow = { songId: string; title: string; status: "reviewed-public-domain" | "user-provided" | "verify-license" | "missing-metadata"; detail: string; containsLyricsOrTab: boolean };
export function assessSetlistRights(setlist: SongSetlist, songs: LibrarySong[]): { rows: SetlistRightsRow[]; reviewCount: number; sharingNote: string } {
  const byId = new Map(songs.map((song) => [song.id, song]));
  const seen = new Set<string>();
  const rows: SetlistRightsRow[] = [];
  for (const entry of setlist.entries) {
    if (seen.has(entry.songId)) continue;
    seen.add(entry.songId);
    const song = byId.get(entry.songId);
    if (!song) { rows.push({ songId: entry.songId, title: "Missing song", status: "missing-metadata", detail: "The setlist references a song not present in this library.", containsLyricsOrTab: false }); continue; }
    const containsLyricsOrTab = song.sections.some((section) => section.blocks.some((block) => block.type === "lyrics" || block.type === "tab"));
    const rights = song.rights;
    if (rights?.status === "public-domain" && (rights.evidence || song.license) && song.source) { rows.push({ songId: song.id, title: song.title, status: "reviewed-public-domain", detail: `Public-domain attribution recorded: ${song.source}.`, containsLyricsOrTab }); continue; }
    if (rights?.status === "user-provided") { rows.push({ songId: song.id, title: song.title, status: "user-provided", detail: "Confirm you have permission to distribute the material you supplied.", containsLyricsOrTab }); continue; }
    if (song.source && song.license && rights?.status && rights.status !== "unknown") { rows.push({ songId: song.id, title: song.title, status: "verify-license", detail: `${rights.status} metadata is present; verify that the terms allow this export or share.`, containsLyricsOrTab }); continue; }
    rows.push({ songId: song.id, title: song.title, status: "missing-metadata", detail: "Source, license, or rights evidence is incomplete.", containsLyricsOrTab });
  }
  const reviewCount = rows.filter((row) => row.status !== "reviewed-public-domain").length;
  return { rows, reviewCount, sharingNote: "This is an attribution and metadata checklist, not a legal determination. Sharing rights depend on the actual source terms." };
}

export type VocalFitReport = { melodyRange?: { low: number; high: number }; comfortableRange: { low: number; high: number }; suggestedSemitones?: number; fitsAtCurrentKey?: boolean; outOfRangeNotes: number };
/** Uses written MIDI notes on vocal tracks; it never infers melody from lyrics or chord symbols. */
export function analyzeSongVocalFit(song: LibrarySong, comfortableRange: { low: number; high: number }, shift = 0): VocalFitReport {
  const pitches: number[] = [];
  scan: for (const track of (song.composition?.tracks ?? []).slice(0, 16)) {
    if (track.instrument !== "vocals" && !/vocal|melody|voice/i.test(track.name)) continue;
    for (const section of (song.composition?.sections ?? []).slice(0, 64)) for (const measure of (section.measuresByTrack[track.id] ?? []).slice(0, 512)) for (const event of measure.events.slice(0, 128)) {
      if (event.kind === "note" && event.midiPitches) for (const pitch of event.midiPitches.slice(0, 12)) { pitches.push(pitch); if (pitches.length >= 8192) break scan; }
    }
  }
  let low = Infinity; let high = -Infinity; let outside = 0;
  for (const pitch of pitches) { low = Math.min(low, pitch); high = Math.max(high, pitch); if (pitch + shift < comfortableRange.low || pitch + shift > comfortableRange.high) outside += 1; }
  const melodyRange = pitches.length ? { low, high } : undefined;
  let suggestedSemitones: number | undefined;
  if (melodyRange) {
    const candidates = Array.from({ length: 25 }, (_, index) => index - 12).map((semitones) => {
      const below = Math.max(0, comfortableRange.low - (melodyRange.low + semitones));
      const above = Math.max(0, melodyRange.high + semitones - comfortableRange.high);
      return { semitones, overflow: below + above, distance: Math.abs(semitones) };
    }).sort((a, b) => a.overflow - b.overflow || a.distance - b.distance);
    if (candidates[0]?.overflow === 0) suggestedSemitones = candidates[0].semitones;
  }
  return { melodyRange, comfortableRange, suggestedSemitones, fitsAtCurrentKey: melodyRange ? outside === 0 : undefined, outOfRangeNotes: outside };
}

export function assessInstrumentSetup(variation: SongVariation, setup: SongInstrumentSetupProfile): { compatible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (variation.instrument && variation.instrument !== setup.instrument) reasons.push(`Arrangement is for ${variation.instrument}; setup is ${setup.instrument}.`);
  if (variation.tuningId && setup.tuningId !== "any" && variation.tuningId !== setup.tuningId) reasons.push(`Tuning is ${variation.tuningId}; setup prefers ${setup.tuningId}.`);
  if (variation.capo > setup.maxCapo) reasons.push(`Capo ${variation.capo} exceeds this setup's ${setup.maxCapo}-fret limit.`);
  return { compatible: reasons.length === 0, reasons };
}

export function summarizeRehearsalOutcomes(outcomes: Array<{ result: "smooth" | "mixed" | "rough"; readinessAtStart?: number; missedCues: number }>) {
  const recent = outcomes.slice(0, 50);
  if (!recent.length) return undefined;
  const readyScores = recent.flatMap((outcome) => Number.isFinite(outcome.readinessAtStart) ? [outcome.readinessAtStart!] : []);
  const smooth = recent.filter((outcome) => outcome.result === "smooth").length;
  const missedCues = recent.reduce((sum, outcome) => sum + outcome.missedCues, 0);
  return { count: recent.length, smoothRate: Math.round(100 * smooth / recent.length), averageStartingReadiness: readyScores.length ? Math.round(readyScores.reduce((sum, value) => sum + value, 0) / readyScores.length) : undefined, missedCues, calibration: smooth === recent.length && readyScores.length && readyScores.reduce((sum, value) => sum + value, 0) / readyScores.length < 70 ? "Recent outcomes were smoother than readiness scores predicted." : recent.some((outcome) => outcome.result === "rough") && readyScores.length && readyScores.reduce((sum, value) => sum + value, 0) / readyScores.length >= 80 ? "Recent rough outcomes suggest reviewing the readiness criteria." : "Keep logging outcomes to compare predictions with performances." };
}
