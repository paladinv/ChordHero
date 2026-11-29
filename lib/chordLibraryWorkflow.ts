import type { Chord } from "../components/ChordDiagram";
import type { ChordLibraryItem } from "./chords";
import { completenessAudit, type ChordLabTuning } from "./chordLab";
import { chordQuality, chordQualityFromAlias, CHORD_QUALITIES } from "./chordQualities";

export const LOCAL_CHORDS_KEY = "chord-hero-local-shapes-v1";
export const TRANSITION_LOG_KEY = "chord-hero-transition-log-v1";
export const PENDING_SHAPE_REVIEWS_KEY = "chord-hero-pending-shape-reviews-v1";
export const LIBRARY_BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 256_000;
export const MAX_PERSONAL_CHORD_ALIASES = 500;
export type LocalChordShape = { id: string; chord: Chord; root: string; quality: string; inversion: "standard" | "inverted"; provenance: "generated" | "manual"; reviewStatus?: "unreviewed" | "user-verified"; fingeringStatus?: "solved" | "manual-check"; fingeringScore?: number; reviewedAt?: string; createdAt: string; contributor?: string; source?: string; sourceUrl?: string; license?: string; tuningNotes?: string[]; capo?: number };
/** Local display aliases are keyed by canonical library id and never alter
 * chart selection, backup, search, or export semantics. */
export type PersonalChordAliases = Record<string, string>;
export type TransitionEvent = { id: string; fromId: string; toId: string; outcome: "clean" | "missed"; tempo: number; timestamp: string };
export type HumanReviewDecision = "approved" | "changes-requested" | "rejected";
export type HumanReviewRecord = { reviewer: string; decision: HumanReviewDecision; note: string; timestamp: string; source: "human" };
export type PendingShapeReview = { id: string; shape: LocalChordShape; attributedBy: string; sourceGeneratedAt: string; importedAt: string; history: HumanReviewRecord[] };
const ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const PITCH_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const ROOT_PC: Record<string, number> = Object.fromEntries(ROOTS.map((n, i) => [n, i]));
const FORMULAS = Object.fromEntries(CHORD_QUALITIES.map((quality) => [quality.id, [...quality.intervals]])) as Record<string, number[]>;
const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const SEVEN_STRING_OPEN_MIDI = [35, 40, 45, 50, 55, 59, 64];
const OPEN_PITCH = [4, 9, 2, 7, 11, 4];
const SEVEN_STRING_OPEN_PITCH = [11, 4, 9, 2, 7, 11, 4];
const openMidiFor = (tuning: ChordLabTuning, count: number) => tuning.openMidi && tuning.openMidi.length >= count
  ? tuning.openMidi.slice(-count)
  : count === 7 ? SEVEN_STRING_OPEN_MIDI : count >= 4 && count <= 6 ? OPEN_MIDI.slice(-count) : [];
const offsetsFor = (tuning: ChordLabTuning, count: number) => tuning.semitoneOffsets.length >= count ? tuning.semitoneOffsets.slice(-count) : [];
const normalizeRoot = (root: string) => ({ Cb: "B", Db: "C#", "D#": "Eb", "E#": "F", Fb: "E", Gb: "F#", "G#": "Ab", "A#": "Bb", "B#": "C" } as Record<string, string>)[root] ?? root;
const cleanPersonalAlias = (value: unknown) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 80) : "";

export function normalizePersonalChordAliases(value: unknown, knownIds: ReadonlySet<string>): PersonalChordAliases {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value as Record<string, unknown>)
    .filter(([id, alias]) => knownIds.has(id) && cleanPersonalAlias(alias).length > 0)
    .slice(0, MAX_PERSONAL_CHORD_ALIASES)
    .reduce<PersonalChordAliases>((result, [id, alias]) => { result[id] = cleanPersonalAlias(alias); return result; }, {});
}

export function setPersonalChordAlias(value: unknown, canonicalId: string, alias: unknown, knownIds: ReadonlySet<string>): PersonalChordAliases {
  const current = normalizePersonalChordAliases(value, knownIds);
  if (!knownIds.has(canonicalId)) return current;
  const clean = cleanPersonalAlias(alias);
  if (!clean) { delete current[canonicalId]; return current; }
  current[canonicalId] = clean;
  const entries = Object.entries(current);
  return Object.fromEntries(entries.slice(Math.max(0, entries.length - MAX_PERSONAL_CHORD_ALIASES)));
}

export function personalChordLabel(canonicalName: string, canonicalId: string, aliases: unknown, knownIds: ReadonlySet<string>) {
  const alias = normalizePersonalChordAliases(aliases, knownIds)[canonicalId];
  return alias ? `${alias} · ${canonicalName}` : canonicalName;
}

/** Resolve a local alias to its canonical id. The alias is display-only and
 * should never be written into exported chart symbols. */
export function resolvePersonalChordAlias(alias: unknown, aliases: unknown, knownIds: ReadonlySet<string>) {
  const query = cleanPersonalAlias(alias).toLocaleLowerCase();
  if (!query) return null;
  const normalized = normalizePersonalChordAliases(aliases, knownIds);
  return Object.entries(normalized).find(([, value]) => value.toLocaleLowerCase() === query)?.[0] ?? null;
}

export function parseChordIdentity(text: string) {
  if (typeof text !== "string" || text.length > 48) return null;
  const normalized = text.replace(/♯/g, "#").replace(/♭/g, "b");
  const match = /^\s*([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?\s*$/.exec(normalized);
  if (!match) return null;
  const root = normalizeRoot(match[1]);
  const bass = match[3] ? normalizeRoot(match[3]) : null;
  if (!(root in ROOT_PC) || (bass && !(bass in ROOT_PC))) return null;
  const rawQuality = match[2].replace(/[\s_]/g, "").toLowerCase();
  let quality: string | undefined;
  if (rawQuality === "") quality = "major";
  else quality = chordQualityFromAlias(rawQuality)?.id;
  if (!quality || !FORMULAS[quality]) return null;
  return { root, quality, bass, name: `${root}${chordQuality(quality)?.suffix ?? ""}${bass ? `/${bass}` : ""}` };
}

/** Bounded four-to-seven-string search; returns at most six playable shapes in frets 0-7. */
export function generatePlayableVoicings(identity: NonNullable<ReturnType<typeof parseChordIdentity>>, tuning: ChordLabTuning, capo = 0): LocalChordShape[] {
  const stringCount = tuning.semitoneOffsets.length;
  const opens = openMidiFor(tuning, stringCount);
  if (stringCount < 4 || stringCount > 7 || tuning.strings.length !== stringCount || opens.length !== stringCount || opens.some(n => !Number.isInteger(n) || n < 24 || n > 88) || tuning.semitoneOffsets.some(n => !Number.isInteger(n) || n < -24 || n > 24)) return [];
  const quality = chordQuality(identity.quality);
  if (!quality || !Number.isInteger(capo) || capo < 0 || capo > 24) return [];
  const soundedRoot = (ROOT_PC[identity.root] + capo) % 12;
  const target = new Set(quality.intervals.map(interval => (soundedRoot + interval) % 12));
  const essential = new Set(quality.essential.map(interval => (soundedRoot + interval) % 12));
  const bassPc = identity.bass ? (ROOT_PC[identity.bass] + capo) % 12 : null;
  const choices = opens.map((open, string) => {
    const frets = Array.from({ length: 8 }, (_, fret) => fret).filter(fret => {
      const pitch = ((open + tuning.semitoneOffsets[string] + capo + fret) % 12 + 12) % 12;
      return target.has(pitch) || (bassPc !== null && pitch === bassPc);
    });
    return [-1, ...frets];
  });
  const futureLowestBassMidi = Array<number>(stringCount + 1).fill(Number.POSITIVE_INFINITY);
  if (bassPc !== null) {
    for (let string = stringCount - 1; string >= 0; string--) {
      const lowestOnString = choices[string].reduce((lowest, fret) => {
        if (fret < 0) return lowest;
        const midi = opens[string] + tuning.semitoneOffsets[string] + capo + fret;
        return ((midi % 12) + 12) % 12 === bassPc ? Math.min(lowest, midi) : lowest;
      }, Number.POSITIVE_INFINITY);
      futureLowestBassMidi[string] = Math.min(lowestOnString, futureLowestBassMidi[string + 1]);
    }
  }
  let beam: Array<{ frets: number[]; notes: Array<number | null>; coverage: number; minFret: number; maxFret: number; lowestMidi: number; lowestPitch: number | null }> = [{ frets: [], notes: [], coverage: 0, minFret: 99, maxFret: 0, lowestMidi: Number.POSITIVE_INFINITY, lowestPitch: null }];
  const BEAM_WIDTH = 256;
  for (let string = 0; string < stringCount; string++) {
    const next = beam.flatMap(state => choices[string].flatMap(fret => {
      if (fret > 0 && state.minFret !== 99 && Math.max(state.maxFret, fret) - Math.min(state.minFret, fret) > 4) return [];
      const note = fret < 0 ? null : ((opens[string] + tuning.semitoneOffsets[string] + capo + fret) % 12 + 12) % 12;
      const notes = [...state.notes, note], coverage = new Set(notes.filter((n): n is number => n !== null)).size;
      const minFret = fret > 0 ? Math.min(state.minFret, fret) : state.minFret;
      const maxFret = fret > 0 ? Math.max(state.maxFret, fret) : state.maxFret;
      const midi = fret < 0 ? Number.POSITIVE_INFINITY : opens[string] + tuning.semitoneOffsets[string] + capo + fret;
      const isNewLowest = midi < state.lowestMidi;
      return [{ frets: [...state.frets, fret], notes, coverage, minFret, maxFret, lowestMidi: isNewLowest ? midi : state.lowestMidi, lowestPitch: isNewLowest ? note : state.lowestPitch }];
    }));
    const bassRank = (state: (typeof next)[number]) => bassPc === null || state.lowestPitch === null || state.lowestPitch === bassPc || futureLowestBassMidi[string + 1] < state.lowestMidi ? 0 : 1;
    beam = next.sort((a, b) => bassRank(a) - bassRank(b) || b.coverage - a.coverage || a.frets.filter(f => f < 0).length - b.frets.filter(f => f < 0).length || a.frets.reduce((sum, f) => sum + Math.max(0, f), 0) - b.frets.reduce((sum, f) => sum + Math.max(0, f), 0)).slice(0, BEAM_WIDTH);
  }
  const candidates = beam.flatMap(state => {
    const notes = state.notes.filter((note): note is number => note !== null);
    const bass = state.lowestPitch;
    if (notes.length < 3 || (bassPc !== null && bass !== bassPc) || state.notes.some(note => note !== null && !target.has(note) && !(bassPc !== null && note === bassPc)) || [...essential].some(note => !notes.includes(note))) return [];
    return [{ frets: state.frets, coverage: state.coverage, span: state.minFret === 99 ? 0 : state.maxFret - state.minFret, bass }];
  });
  const seen = new Set<string>();
  return candidates.sort((a, b) => b.coverage - a.coverage || a.span - b.span || a.frets.reduce((s, n) => s + Math.max(0, n), 0) - b.frets.reduce((s, n) => s + Math.max(0, n), 0))
    .filter(item => { const key = item.frets.join(","); if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 6)
    .map((item, index) => {
      const bassPcActual = item.bass ?? -1;
      const isChordInversion = bassPcActual !== soundedRoot && target.has(bassPcActual);
      const fingering = solveGeneratedFingering(item.frets);
      return { id: `local-generated-${identity.root}-${identity.quality}-${identity.bass ?? "root"}-${item.frets.join("")}`, root: identity.root, quality: identity.quality, inversion: isChordInversion ? "inverted" as const : "standard" as const, provenance: "generated" as const, fingeringStatus: fingering ? "solved" as const : "manual-check" as const, fingeringScore: fingering?.score ?? 0, createdAt: new Date(0).toISOString(), chord: { name: `${identity.name} · generated ${index + 1}`, frets: item.frets, fingers: fingering?.fingers ?? Array(stringCount).fill(null), ...(fingering?.barre ? { barre: fingering.barre } : {}) } };
    });
}

/** Assigns fingers only when a monotone, non-colliding four-finger solution exists. */
export function solveGeneratedFingering(frets: readonly number[]) {
  if (frets.length < 4 || frets.length > 7 || frets.some((fret) => !Number.isInteger(fret) || fret < -1 || fret > 24)) return null;
  const blocks: Array<{ fret: number; from: number; to: number }> = [];
  for (let string = 0; string < frets.length; string += 1) {
    const fret = frets[string];
    if (fret <= 0) continue;
    const previous = blocks[blocks.length - 1];
    if (previous && previous.fret === fret && previous.to === string - 1) previous.to = string;
    else blocks.push({ fret, from: string, to: string });
  }
  const ordered = [...blocks].sort((a, b) => a.fret - b.fret || a.from - b.from);
  const fingers = Array<number | null>(frets.length).fill(null);
  let finger = 0;
  for (const block of ordered) {
    finger += 1;
    if (finger > 4) return null;
    for (let string = block.from; string <= block.to; string += 1) fingers[string] = finger;
  }
  const barreBlocks = blocks.filter((block) => block.to > block.from).sort((a, b) => (b.to - b.from) - (a.to - a.from));
  const widest = barreBlocks[0];
  const positive = frets.filter((fret) => fret > 0);
  const span = positive.length ? Math.max(...positive) - Math.min(...positive) : 0;
  const barre = widest ? { fret: widest.fret, from: widest.from, to: widest.to } : undefined;
  const score = Math.max(35, Math.min(100, Math.round(100 - span * 12 - Math.max(0, ordered.length - 2) * 6 + (barre ? 4 : 0))));
  return { fingers: fingers as Array<1 | 2 | 3 | 4 | null>, barre, score };
}

export function validateLocalChordShapes(value: unknown): LocalChordShape[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.slice(0, 200).flatMap(raw => {
    if (!raw || typeof raw !== "object") return [];
    const x = raw as Record<string, unknown>, c = x.chord as Record<string, unknown> | undefined;
    if (typeof x.id !== "string" || !/^local-(generated|manual)-[A-Za-z0-9#_-]{1,120}$/.test(x.id) || ids.has(x.id) || typeof x.root !== "string" || !(normalizeRoot(x.root) in ROOT_PC) || typeof x.quality !== "string" || !FORMULAS[x.quality] || !c || typeof c.name !== "string" || c.name.length > 100 || !Array.isArray(c.frets) || c.frets.length < 4 || c.frets.length > 7 || !c.frets.every(f => Number.isInteger(f) && (f as number) >= -1 && (f as number) <= 24)) return [];
    ids.add(x.id);
    const frets = c.frets as number[];
    const source = typeof x.source === "string" ? x.source.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200) : undefined;
    const sourceUrl = typeof x.sourceUrl === "string" && /^https?:\/\//i.test(x.sourceUrl) ? x.sourceUrl.trim().slice(0, 200) : undefined;
    const tuningNotes = Array.isArray(x.tuningNotes) && x.tuningNotes.length === frets.length && x.tuningNotes.every(note => typeof note === "string" && normalizeRoot(note) in ROOT_PC) ? x.tuningNotes.map(note => normalizeRoot(note as string)) : undefined;
    const capo = Number.isInteger(x.capo) && (x.capo as number) >= 0 && (x.capo as number) <= 24 ? x.capo as number : undefined;
    const fingers = Array.isArray(c.fingers) && c.fingers.length === frets.length && c.fingers.every(f => f === null || [1, 2, 3, 4].includes(f as number)) ? c.fingers as Chord["fingers"] : Array(frets.length).fill(null);
    const barreValue = c.barre && typeof c.barre === "object" ? c.barre as Record<string, unknown> : null;
    const barre = barreValue && Number.isInteger(barreValue.fret) && Number.isInteger(barreValue.from) && Number.isInteger(barreValue.to) && (barreValue.fret as number) >= 1 && (barreValue.fret as number) <= 24 && (barreValue.from as number) >= 0 && (barreValue.to as number) < frets.length && (barreValue.to as number) > (barreValue.from as number) ? { fret: barreValue.fret as number, from: barreValue.from as number, to: barreValue.to as number } : undefined;
    return [{ id: x.id, root: normalizeRoot(x.root), quality: x.quality, inversion: x.inversion === "inverted" ? "inverted" as const : "standard" as const, provenance: x.provenance === "manual" ? "manual" as const : "generated" as const, reviewStatus: x.reviewStatus === "user-verified" ? "user-verified" as const : "unreviewed" as const, ...(x.fingeringStatus === "solved" || x.fingeringStatus === "manual-check" ? { fingeringStatus: x.fingeringStatus } : {}), ...(Number.isInteger(x.fingeringScore) ? { fingeringScore: Math.max(0, Math.min(100, x.fingeringScore as number)) } : {}), ...(typeof x.reviewedAt === "string" ? { reviewedAt: x.reviewedAt.slice(0, 32) } : {}), createdAt: typeof x.createdAt === "string" ? x.createdAt.slice(0, 32) : "", ...(typeof x.contributor === "string" ? { contributor: x.contributor.trim().slice(0, 80) } : {}), ...(source ? { source } : {}), ...(sourceUrl ? { sourceUrl } : {}), ...(typeof x.license === "string" ? { license: x.license.trim().slice(0, 80) } : {}), ...(tuningNotes ? { tuningNotes } : {}), ...(capo !== undefined ? { capo } : {}), chord: { name: c.name, frets, fingers, ...(barre ? { barre } : {}) } }];
  });
}

export function validateTransitionLog(value: unknown): TransitionEvent[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-500).flatMap(raw => {
    if (!raw || typeof raw !== "object") return [];
    const x = raw as Record<string, unknown>, time = typeof x.timestamp === "string" ? Date.parse(x.timestamp) : NaN;
    if (typeof x.id !== "string" || x.id.length > 80 || typeof x.fromId !== "string" || x.fromId.length > 150 || typeof x.toId !== "string" || x.toId.length > 150 || (x.outcome !== "clean" && x.outcome !== "missed") || !Number.isFinite(x.tempo) || (x.tempo as number) < 30 || (x.tempo as number) > 300 || !Number.isFinite(time)) return [];
    return [{ id: x.id, fromId: x.fromId, toId: x.toId, outcome: x.outcome, tempo: Math.round(x.tempo as number), timestamp: new Date(time).toISOString() }];
  });
}

const cleanReviewText = (value: unknown, limit: number) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, limit) : "";
const cleanReviewDate = (value: unknown, fallback = "") => typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(Date.parse(value)).toISOString() : fallback;

export function validatePendingShapeReviews(value: unknown): PendingShapeReview[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.slice(-200).flatMap(raw => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    const shape = validateLocalChordShapes([item.shape])[0];
    const id = cleanReviewText(item.id, 180);
    const attributedBy = cleanReviewText(item.attributedBy, 80);
    const sourceGeneratedAt = cleanReviewDate(item.sourceGeneratedAt);
    const importedAt = cleanReviewDate(item.importedAt);
    if (!shape || !/^review-[A-Za-z0-9#_-]{1,170}$/.test(id) || ids.has(id) || !sourceGeneratedAt || !importedAt) return [];
    ids.add(id);
    const history = Array.isArray(item.history) ? item.history.slice(-20).flatMap(rawRecord => {
      if (!rawRecord || typeof rawRecord !== "object") return [];
      const record = rawRecord as Record<string, unknown>;
      const reviewer = cleanReviewText(record.reviewer, 80), note = cleanReviewText(record.note, 500), timestamp = cleanReviewDate(record.timestamp);
      if (!reviewer || !timestamp || (record.decision !== "approved" && record.decision !== "changes-requested" && record.decision !== "rejected")) return [];
      const decision: HumanReviewDecision = record.decision;
      return [{ reviewer, decision, note, timestamp, source: "human" as const }];
    }) : [];
    return [{ id, shape, attributedBy: attributedBy || "Unattributed submission", sourceGeneratedAt, importedAt, history }];
  });
}

export function validateLocalShapeReviewPacket(value: unknown) {
  let json = "";
  try { json = JSON.stringify(value) ?? ""; } catch { return { ok: false as const, error: "Review packet is not valid JSON data." }; }
  if (!json || json.length > MAX_BACKUP_BYTES) return { ok: false as const, error: "Review packet is empty or exceeds the 256 KB limit." };
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false as const, error: "Invalid review packet object." };
  const packet = value as Record<string, unknown>;
  if (packet.kind !== "local-chord-shape-review-packet" || packet.canonicalPromotion !== false || (packet.schemaVersion !== 1 && packet.schemaVersion !== 2) || !Array.isArray(packet.entries)) return { ok: false as const, error: "Unsupported review packet or unsafe promotion flag." };
  if (packet.entries.length > 200) return { ok: false as const, error: "Review packet exceeds the 200-shape limit." };
  const shapes = validateLocalChordShapes(packet.entries.map(raw => raw && typeof raw === "object" ? (raw as Record<string, unknown>).shape : null));
  if (!shapes.length || shapes.length !== packet.entries.length) return { ok: false as const, error: "Review packet contains malformed or duplicate local shapes." };
  const attribution = packet.attribution && typeof packet.attribution === "object" && !Array.isArray(packet.attribution) ? packet.attribution as Record<string, unknown> : {};
  const generatedAt = cleanReviewDate(packet.generatedAt);
  if (!generatedAt) return { ok: false as const, error: "Review packet has no valid generation timestamp." };
  return { ok: true as const, data: { shapes, generatedAt, submittedBy: cleanReviewText(attribution.submittedBy, 80) || "Unattributed submission", note: cleanReviewText(attribution.note, 500) } };
}

export function importLocalShapeReviewPacket(value: unknown, existing: unknown, receivedAt = new Date().toISOString()) {
  const packet = validateLocalShapeReviewPacket(value);
  if (!packet.ok) return packet;
  const importedAt = cleanReviewDate(receivedAt);
  if (!importedAt) return { ok: false as const, error: "Review import time is invalid." };
  const current = validatePendingShapeReviews(existing);
  const keys = new Set(current.map(item => `${item.shape.id}\0${item.sourceGeneratedAt}`));
  const additions = packet.data.shapes.flatMap((shape, index) => {
    const key = `${shape.id}\0${packet.data.generatedAt}`;
    if (keys.has(key)) return [];
    keys.add(key);
    const stamp = String(Date.parse(packet.data.generatedAt));
    return [{ id: `review-${shape.id}-${stamp}-${index}`.slice(0, 180), shape, attributedBy: packet.data.submittedBy, sourceGeneratedAt: packet.data.generatedAt, importedAt, history: [] }];
  });
  return { ok: true as const, data: validatePendingShapeReviews([...current, ...additions]), importedCount: additions.length, attributionNote: packet.data.note };
}

export function recordHumanShapeReview(value: unknown, reviewId: string, decision: HumanReviewDecision, reviewer: string, note = "", timestamp = new Date().toISOString()) {
  const queue = validatePendingShapeReviews(value);
  const cleanReviewer = cleanReviewText(reviewer, 80), cleanNote = cleanReviewText(note, 500), cleanTimestamp = cleanReviewDate(timestamp);
  if (!queue.some(item => item.id === reviewId) || !cleanReviewer || !cleanTimestamp || !["approved", "changes-requested", "rejected"].includes(decision)) return queue;
  return validatePendingShapeReviews(queue.map(item => item.id === reviewId ? { ...item, history: [...item.history, { reviewer: cleanReviewer, decision, note: cleanNote, timestamp: cleanTimestamp, source: "human" as const }].slice(-20) } : item));
}

export function classifyFingerMovements(from: Chord, to: Chord) {
  const stringCount = Math.max(from.frets.length, to.frets.length);
  return Array.from({ length: stringCount }, (_, string) => {
    const a = from.frets[string] ?? -1, b = to.frets[string] ?? -1, fa = from.fingers?.[string] ?? null, fb = to.fingers?.[string] ?? null;
    const state = a < 0 && b < 0 ? "muted both" : a < 0 ? "fret" : b < 0 ? "lift" : a === b && fa === fb ? "held" : fa !== null && fb !== null && fa !== fb ? "re-finger" : "move";
    return { string: stringCount - string, fromFret: a, toFret: b, fromFinger: fa, toFinger: fb, state };
  });
}

export function identifyChordFromPitchClasses(pitches: readonly number[]) {
  const actual = new Set(pitches.filter(n => Number.isInteger(n) && n >= 0 && n < 12));
  if (!actual.size) return null;
  const matches = Object.entries(FORMULAS).flatMap(([quality, intervals]) => ROOTS.flatMap(root => {
    const expected = new Set(intervals.map(i => (ROOT_PC[root] + i) % 12));
    const definition = chordQuality(quality)!;
    const essential = new Set(definition.essential.map(i => (ROOT_PC[root] + i) % 12));
    return [...essential].every(n => actual.has(n)) && [...actual].every(n => expected.has(n)) ? [{ root, quality, specificity: expected.size - actual.size }] : [];
  }));
  if (!matches.length) return null;
  const best = Math.min(...matches.map(match => match.specificity));
  const ranked = matches.filter(match => match.specificity === best);
  return ranked.length === 1 ? { root: ranked[0].root, quality: ranked[0].quality } : null;
}

export type CatalogChordMatch = {
  entry: ChordLibraryItem;
  match: "exact" | "close";
  sharedTones: number;
  missingTones: number;
  extraTones: number;
};

/**
 * Compares one sounding pitch set with stored charts under the same tuning/capo.
 * The scan and result size are capped because this is intended for an opt-in editor panel.
 */
export function findCatalogChordMatches(
  pitches: readonly number[],
  entries: readonly ChordLibraryItem[],
  tuning: ChordLabTuning,
  capo = 0,
  limit = 5,
): CatalogChordMatch[] {
  const target = new Set(pitches.filter(n => Number.isInteger(n) && n >= 0 && n < 12));
  if (target.size < 2 || tuning.semitoneOffsets.length < 6 || tuning.semitoneOffsets.length > 7 || tuning.semitoneOffsets.some(n => !Number.isInteger(n) || Math.abs(n) > 24) || !Number.isInteger(capo) || capo < 0 || capo > 24) return [];
  const offsets = offsetsFor(tuning, 6), opens = openMidiFor(tuning, 6);
  if (offsets.length !== 6 || opens.length !== 6) return [];
  const boundedLimit = Math.max(1, Math.min(8, Math.floor(limit)));
  const primaryIdentity = identifyChordFromPitchClasses([...target]);
  return entries.slice(0, 1000).flatMap((entry) => {
    if (!Array.isArray(entry.chord?.frets) || entry.chord.frets.length !== 6) return [];
    const sounding = new Set(entry.chord.frets.flatMap((fret, string) => fret < 0 ? [] : [((opens[string] + offsets[string] + capo + fret) % 12 + 12) % 12]));
    if (sounding.size < 2) return [];
    const sharedTones = [...target].filter(note => sounding.has(note)).length;
    const missingTones = target.size - sharedTones;
    const extraTones = [...sounding].filter(note => !target.has(note)).length;
    const exact = missingTones === 0 && extraTones === 0;
    const entryRoot = ROOT_PC[normalizeRoot(entry.root)];
    const soundingEntryRoot = entryRoot === undefined ? undefined : (entryRoot + capo) % 12;
    const sameIdentity = primaryIdentity !== null && soundingEntryRoot === ROOT_PC[primaryIdentity.root] && chordQuality(entry.quality)?.id === primaryIdentity.quality;
    if (!exact && !sameIdentity && (sharedTones < Math.min(3, target.size) || missingTones > 1 || extraTones > 1)) return [];
    return [{ entry, match: exact ? "exact" as const : "close" as const, sharedTones, missingTones, extraTones }];
  }).sort((left, right) => {
    if (left.match !== right.match) return left.match === "exact" ? -1 : 1;
    const leftDistance = left.missingTones + left.extraTones;
    const rightDistance = right.missingTones + right.extraTones;
    return leftDistance - rightDistance || right.sharedTones - left.sharedTones || left.entry.id.localeCompare(right.entry.id);
  }).slice(0, boundedLimit);
}

export function validateLibraryBackup(value: unknown) {
  let json: string;
  try { json = JSON.stringify(value) ?? ""; } catch { return { ok: false as const, error: "Backup is not valid JSON data." }; }
  if (!json || json.length > MAX_BACKUP_BYTES) return { ok: false as const, error: "Backup is empty or exceeds the 256 KB limit." };
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false as const, error: "Invalid backup object." };
  const x = value as Record<string, unknown>;
  if (x.version !== LIBRARY_BACKUP_VERSION || !x.data || typeof x.data !== "object" || Array.isArray(x.data)) return { ok: false as const, error: "Unsupported backup version or missing data." };
  const data = x.data as Record<string, unknown>;
  if (!data.overrides || typeof data.overrides !== "object" || Array.isArray(data.overrides) || !data.history || typeof data.history !== "object" || Array.isArray(data.history) || !Array.isArray(data.collections) || !Array.isArray(data.shapes) || !Array.isArray(data.transitions)) return { ok: false as const, error: "Backup is missing required local-data sections." };
  return { ok: true as const, data: { overrides: data.overrides, history: data.history, collections: data.collections, shapes: validateLocalChordShapes(data.shapes), transitions: validateTransitionLog(data.transitions) } };
}

export function validateSoundingHarmony(entry: ChordLibraryItem, tuning: ChordLabTuning, capo = 0) {
  const result = completenessAudit(entry, tuning, capo);
  if (!result.supported) return { status: "unverified" as const, message: `No supported formula for ${entry.quality}; no correctness claim made.`, notes: result.actual };
  const expected = new Set(result.expected), actual = new Set(result.actual);
  const stringCount = entry.chord.frets.length;
  const opens = openMidiFor(tuning, stringCount);
  const offsets = offsetsFor(tuning, stringCount);
  if (opens.length !== stringCount || offsets.length !== stringCount) return { status: "unverified" as const, message: "The selected tuning does not provide validated pitches for every chart string.", notes: result.actual };
  const soundingByString = entry.chord.frets.flatMap((fret, string) => fret < 0 ? [] : [{ string, midi: opens[string] + offsets[string] + fret + capo }]);
  const bassNote = soundingByString.reduce<{string:number;midi:number}|null>((lowest, note) => !lowest || note.midi < lowest.midi ? note : lowest, null);
  const rootPc = ROOT_PC[normalizeRoot(entry.root)];
  const quality = chordQuality(entry.quality);
  const expectedPitchClasses = new Set(rootPc === undefined ? [] : (quality?.intervals ?? []).map(interval => ((rootPc + interval + capo) % 12 + 12) % 12));
  const bassMidi = bassNote?.midi ?? null;
  const bassPitch = bassMidi === null ? null : ((bassMidi % 12) + 12) % 12;
  const slashBass = /\/([A-G](?:#|b)?)/.exec(entry.chord.name)?.[1];
  const expectedBass = slashBass && ROOT_PC[normalizeRoot(slashBass)] !== undefined ? (ROOT_PC[normalizeRoot(slashBass)] + capo) % 12 : rootPc === undefined ? null : (rootPc + capo) % 12;
  const bassIsChordTone = bassPitch !== null && expectedPitchClasses.has(bassPitch);
  const bassMatches = bassPitch !== null && (slashBass ? bassPitch === expectedBass : entry.inversion === "inverted" ? rootPc !== undefined && bassIsChordTone && bassPitch !== (rootPc + capo) % 12 : bassPitch === expectedBass);
  const allowedPitches = new Set(rootPc === undefined ? [] : (quality?.intervals ?? []).map(interval => PITCH_NAMES[(rootPc + interval + capo) % 12]));
  if (slashBass && expectedBass !== null && bassPitch === expectedBass) allowedPitches.add(PITCH_NAMES[expectedBass]);
  const unexpected = [...actual].filter(note => !allowedPitches.has(note));
  const valid = result.missing.length === 0 && unexpected.length === 0 && bassMatches;
  const bassIssue = !bassMatches ? slashBass ? `; lowest sounding bass does not match requested slash tone ${slashBass}` : entry.inversion === "inverted" ? "; lowest sounding bass does not match a non-root chord tone for the declared inversion" : "; lowest sounding bass does not match the written root (check inversion label)" : "";
  const stringIssues = entry.chord.frets.flatMap((fret, string) => {
    if (fret < 0) return [];
    const pitch = ((opens[string] + offsets[string] + fret + capo) % 12 + 12) % 12;
    return expectedPitchClasses.has(pitch) || (slashBass && pitch === expectedBass) ? [] : [{ string: stringCount - string, fret, note: PITCH_NAMES[pitch], issue: "Unexpected sounding tone" }];
  });
  return { status: valid ? "pass" as const : "invalid" as const, message: valid ? slashBass ? "Essential formula tones match; the requested slash bass is present as the lowest sounding note." : "Essential formula tones and declared bass/inversion match the supported chord formula." : `Formula mismatch${result.missing.length ? `; missing essential tone(s) ${result.missing.join(", ")}` : ""}${result.optionalMissing.length ? `; optional color omitted ${result.optionalMissing.join(", ")}` : ""}${unexpected.length ? `; contains unexpected tone(s) ${unexpected.join(", ")}` : ""}${bassIssue}.`, notes: result.actual, missing: result.missing, optionalMissing: result.optionalMissing, bassMidi, bassPitch, stringIssues };
}

export function buildLocalShapeReviewPacket(value: unknown, tuning: ChordLabTuning, capo = 0, attribution?: { submittedBy?: string; note?: string }) {
  const inputCount = Array.isArray(value) ? value.length : 0;
  const shapes = validateLocalChordShapes(value);
  const entries = shapes.map((shape) => {
    const candidate = shape as unknown as ChordLibraryItem;
    const quality = chordQuality(shape.quality);
    const reviewTuning = shape.tuningNotes ? { label: shape.tuningNotes.join(" "), strings: shape.tuningNotes, semitoneOffsets: shape.tuningNotes.map((note, index) => { const reference = shape.tuningNotes!.length === 7 ? SEVEN_STRING_OPEN_PITCH : OPEN_PITCH.slice(-shape.tuningNotes!.length); const pitch = ROOT_PC[note] ?? reference[index]; let delta = (pitch - reference[index] + 12) % 12; if (delta > 6) delta -= 12; return delta; }) } : tuning;
    const reviewCapo = shape.capo ?? capo;
    const validation = validateSoundingHarmony(candidate, reviewTuning, reviewCapo);
    return {
      shape,
      provenance: shape.provenance,
      reviewStatus: shape.reviewStatus ?? "unreviewed",
      formula: quality ? { qualityId: quality.id, intervals: [...quality.intervals], essential: [...quality.essential], optional: [...quality.optional] } : null,
      pitchValidation: { status: validation.status, message: validation.message, expectedEssential: validation.status === "unverified" ? [] : completenessAudit(candidate, reviewTuning, reviewCapo).expected, soundingNotes: validation.notes, missingEssential: validation.status === "unverified" ? [] : validation.missing, missingOptional: validation.status === "unverified" ? [] : validation.optionalMissing, bassPitch: validation.status === "unverified" ? null : validation.bassPitch }
    };
  });
  return {
    schemaVersion: 2,
    kind: "local-chord-shape-review-packet",
    generatedAt: new Date().toISOString(),
    canonicalPromotion: false,
    notice: "Formula and pitch checks are automated estimates; review status is local user metadata. This packet is not teacher endorsement and does not add shapes to the canonical library.",
    attribution: { submittedBy: cleanReviewText(attribution?.submittedBy, 80) || "Unattributed submission", note: cleanReviewText(attribution?.note, 500) },
    scope: { tuning: tuning.label, capo, limit: 200, inputCount, includedCount: entries.length, excludedCount: Math.max(0, inputCount - entries.length), capped: inputCount > 200 },
    entries
  };
}

/** Deterministic, bounded single-string edits for the selected invalid chart only. */
export function suggestVoicingCorrections(entry: ChordLibraryItem, tuning: ChordLabTuning, capo = 0, limit = 5) {
  const original = validateSoundingHarmony(entry, tuning, capo);
  if (original.status !== "invalid" || entry.chord.frets.length !== 6) return [];
  const suggestions: Array<{ frets: number[]; change: string; status: string }> = [];
  const tried = new Set<string>();
  for (let string = 0; string < 6; string++) {
    const current = entry.chord.frets[string];
    const candidates = [...new Set([...(current < 0 ? [] : [-1]), ...Array.from({ length: 13 }, (_, fret) => fret).filter(fret => fret !== current)])].sort((a, b) => a - b);
    for (const fret of candidates) {
      const frets = [...entry.chord.frets]; frets[string] = fret;
      const key = frets.join(","); if (tried.has(key)) continue; tried.add(key);
      const test = validateSoundingHarmony({ ...entry, chord: { ...entry.chord, frets } }, tuning, capo);
      if (test.status === "pass") suggestions.push({ frets, change: `String ${6 - string}: ${current < 0 ? "muted" : `fret ${current}`} → ${fret < 0 ? "mute" : `fret ${fret}`}`, status: test.status });
      if (suggestions.length >= Math.max(1, Math.min(5, limit))) return suggestions;
    }
  }
  return suggestions;
}

export function provenanceConfidence(entry: ChordLibraryItem, source: "curated" | "generated" | "local override" | "unknown", validation: ReturnType<typeof validateSoundingHarmony>) {
  if (source === "unknown") return {
    label: "Source metadata unavailable",
    score: null,
    explanation: validation.status === "unverified" ? "Theory validation is unavailable for this quality; source history is not recorded." : validation.status === "pass" ? "The local pitch check passes; no human play-test or editorial provenance is recorded." : `The local pitch check found a possible mismatch for ${entry.chord.name}; no source history is recorded.`
  };
  const score = source === "curated" ? 72 : source === "generated" ? 45 : 60;
  return { label: source === "curated" ? "Curated library" : source === "generated" ? "Generated candidate" : "Local edit", score: validation.status === "pass" ? Math.min(95, score + 18) : validation.status === "invalid" ? Math.max(10, score - 30) : score, explanation: validation.status === "unverified" ? "Theory validation is unavailable for this quality." : validation.status === "pass" ? "Source category plus a passing local pitch check; not a peer-reviewed guarantee." : `Local pitch check found a possible mismatch for ${entry.chord.name}.` };
}
