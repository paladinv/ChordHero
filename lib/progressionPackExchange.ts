import type { ChordLibraryItem, ProgressionPack } from "./chords";
import { normalizeProgressionTimeline } from "./progressionArrangement";

export const PROGRESSION_PACK_SCHEMA_VERSION = 2;
export const CHORD_CATALOG_VERSION = 1;
const MAX_PACKS = 50;
const MAX_REFS = 40;

export type UnresolvedChordReference = { id: string; name: string; root?: string; quality?: string; reason: string };
export type PackChordReference = { id: string; name: string; root?: string; quality?: string; position?: string };
export type PortableProgressionPack = ProgressionPack & { custom: true; unresolvedChordReferences?: UnresolvedChordReference[]; progressionReferences?: PackChordReference[] };
export type ProgressionPackExport = {
  schemaVersion: typeof PROGRESSION_PACK_SCHEMA_VERSION;
  catalogVersion: number;
  exportedAt: string;
  packs: Array<ProgressionPack & { chordReferences: Array<{ id: string; name: string; root: string; quality: string; position: string }>; progressionReferences: PackChordReference[]; unresolvedChordReferences?: UnresolvedChordReference[] }>;
};

const cleanText = (value: unknown, maximum: number) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, maximum) : "";
const unique = (values: string[]) => [...new Set(values)];

const normalizeUnresolved = (value: unknown): UnresolvedChordReference[] => Array.isArray(value) ? value.slice(0, MAX_REFS).flatMap(raw => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const item = raw as Record<string, unknown>;
  const id = cleanText(item.id, 180), name = cleanText(item.name, 80);
  if (!id && !name) return [];
  return [{ id, name, root: cleanText(item.root, 8) || undefined, quality: cleanText(item.quality, 48) || undefined, reason: cleanText(item.reason, 160) || "No matching chord exists in this catalog." }];
}) : [];

export function createProgressionPackExport(packs: readonly PortableProgressionPack[], catalog: readonly ChordLibraryItem[], now = new Date().toISOString()): ProgressionPackExport {
  const lookup = new Map(catalog.map(entry => [entry.id, entry]));
  return {
    schemaVersion: PROGRESSION_PACK_SCHEMA_VERSION,
    catalogVersion: CHORD_CATALOG_VERSION,
    exportedAt: now,
    packs: packs.slice(0, MAX_PACKS).map(pack => ({
      ...pack,
      chordIds: pack.chordIds.filter(id => typeof id === "string").slice(0, MAX_REFS),
      chordReferences: unique(pack.chordIds).slice(0, MAX_REFS).flatMap(id => {
        const entry = lookup.get(id);
        return entry ? [{ id: entry.id, name: entry.chord.name, root: entry.root, quality: entry.quality, position: entry.position }] : [];
      }),
      progressionReferences: pack.progression.slice(0, MAX_REFS).map((name, index) => {
        const id = pack.chordIds[index] ?? "";
        const entry = lookup.get(id);
        return entry ? { id: entry.id, name: cleanText(name, 80) || entry.chord.name, root: entry.root, quality: entry.quality, position: entry.position } : { id, name: cleanText(name, 80) };
      }),
      unresolvedChordReferences: normalizeUnresolved(pack.unresolvedChordReferences)
    }))
  };
}

export function importProgressionPacks(value: unknown, catalog: readonly ChordLibraryItem[], idPrefix = "imported"): { packs: PortableProgressionPack[]; unresolvedCount: number; migratedLegacy: boolean; error?: string } {
  const legacy = Array.isArray(value);
  const sourcePacks = legacy ? value : value && typeof value === "object" && !Array.isArray(value) && (value as Record<string, unknown>).schemaVersion === PROGRESSION_PACK_SCHEMA_VERSION && Array.isArray((value as Record<string, unknown>).packs) ? (value as Record<string, unknown>).packs as unknown[] : null;
  if (!sourcePacks) return { packs: [], unresolvedCount: 0, migratedLegacy: false, error: "Unsupported progression-pack file." };
  const byId = new Map(catalog.map(entry => [entry.id, entry]));
  const byName = new Map<string, ChordLibraryItem[]>();
  catalog.forEach(entry => { const key = entry.chord.name.toLocaleLowerCase(); byName.set(key, [...(byName.get(key) ?? []), entry]); });
  let unresolvedCount = 0;
  const packs = sourcePacks.slice(0, MAX_PACKS).flatMap((raw, packIndex): PortableProgressionPack[] => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const title = cleanText(item.title, 80);
    if (!title) return [];
    const chordIds = Array.isArray(item.chordIds) ? item.chordIds.slice(0, MAX_REFS).map(id => cleanText(id, 180)).filter(Boolean) : [];
    const progression = Array.isArray(item.progression) ? item.progression.slice(0, MAX_REFS).map(name => cleanText(name, 80)).filter(Boolean) : [];
    const references = Array.isArray(item.chordReferences) ? item.chordReferences.slice(0, MAX_REFS) : [];
    const progressionReferences = Array.isArray(item.progressionReferences) ? item.progressionReferences.slice(0, MAX_REFS) : null;
    const resolved: string[] = [];
    const resolvedByStep: string[] = [];
    const unresolved: UnresolvedChordReference[] = normalizeUnresolved(item.unresolvedChordReferences);
    const sourceReferences = progressionReferences ?? references;
    const count = progressionReferences ? progressionReferences.length : Math.max(chordIds.length, references.length);
    for (let index = 0; index < count; index++) {
      const reference = sourceReferences[index] && typeof sourceReferences[index] === "object" && !Array.isArray(sourceReferences[index]) ? sourceReferences[index] as Record<string, unknown> : {};
      const originalId = cleanText(reference.id, 180) || (progressionReferences ? "" : chordIds[index] || "");
      const name = cleanText(reference.name, 80) || progression[index] || "";
      const root = cleanText(reference.root, 8), quality = cleanText(reference.quality, 48);
      let match = byId.get(originalId);
      if (!match && name) {
        const candidates = byName.get(name.toLocaleLowerCase()) ?? [];
        match = candidates.find(entry => (!root || entry.root === root) && (!quality || entry.quality === quality)) ?? (candidates.length === 1 ? candidates[0] : undefined);
      }
      if (match) { resolved.push(match.id); resolvedByStep.push(match.id); }
      else {
        unresolved.push({ id: originalId, name, root: root || undefined, quality: quality || undefined, reason: "No unambiguous chord match exists in this catalog version." });
        resolvedByStep.push("");
      }
    }
    const uniqueUnresolved = [...new Map(unresolved.map((item) => [`${item.id}|${item.name}`, item])).values()].slice(0, MAX_REFS);
    unresolvedCount += uniqueUnresolved.length;
    const sourceId = cleanText(item.id, 80);
    const timeline = normalizeProgressionTimeline(item.timeline, { chordIds: resolvedByStep, progression });
    if (Array.isArray((item.timeline as Record<string, unknown> | undefined)?.steps)) {
      timeline.steps = timeline.steps.map((step, index) => ({ ...step, chordId: resolvedByStep[index] ?? "" }));
    }
    return [{
      id: idPrefix === "stored" && sourceId ? sourceId : `${idPrefix}-${Date.now()}-${packIndex}-${sourceId || "pack"}`,
      title,
      description: cleanText(item.description, 300) || "Imported practice set.",
      keyCenter: cleanText(item.keyCenter, 12) || "any",
      focus: cleanText(item.focus, 300) || "Imported chord practice.",
      chordIds: resolved.slice(0, MAX_REFS),
      progression,
      rightHandPattern: cleanText(item.rightHandPattern, 120) || "Down strums",
      timeline,
      custom: true,
      unresolvedChordReferences: uniqueUnresolved
    }];
  });
  return { packs, unresolvedCount, migratedLegacy: legacy };
}
