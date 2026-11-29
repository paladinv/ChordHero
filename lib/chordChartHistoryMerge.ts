type ObjectRecord = Record<string, unknown>;
export type HistoryMergeResolution = "current" | "historical";
export type HistoryMergeConflict = { path: string; label: string; current: unknown; historical: unknown };
export type HistoryMergeOptions = { resolutions?: Readonly<Record<string, HistoryMergeResolution>> };

const object = (value: unknown): ObjectRecord => value && typeof value === "object" && !Array.isArray(value) ? value as ObjectRecord : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === "string" ? value : "";
const isBlank = (value: unknown) => value === undefined || value === null || value === "";
const same = (left: unknown, right: unknown) => {
  if (left === right) return true;
  try { return JSON.stringify(left) === JSON.stringify(right); } catch { return false; }
};

type MergeContext = { resolutions: Readonly<Record<string, HistoryMergeResolution>>; conflicts: HistoryMergeConflict[] };

function mergeFields(current: unknown, historical: unknown, prefix: string, context: MergeContext) {
  const left = object(current);
  const right = object(historical);
  const merged: ObjectRecord = { ...left };
  let added = 0;
  Object.entries(right).forEach(([key, value]) => {
    const oldValue = left[key];
    const path = prefix ? `${prefix}.${key}` : key;
    if (isBlank(oldValue) && !isBlank(value)) { merged[key] = value; added += 1; return; }
    if (isBlank(value) || same(oldValue, value)) return;
    if (!context.conflicts.some((item) => item.path === path)) context.conflicts.push({ path, label: path.replace(/[._]/g, " · "), current: oldValue, historical: value });
    if (context.resolutions[path] === "historical") { merged[key] = value; added += 1; }
  });
  return { value: merged, added };
}

function mergeObjectMap(current: unknown, historical: unknown, prefix: string, context: MergeContext) {
  const left = object(current);
  const right = object(historical);
  const merged: ObjectRecord = { ...left };
  let added = 0;
  Object.entries(right).slice(0, 346).forEach(([key, value]) => {
    if (!(key in left)) { merged[key] = value; added += 1; return; }
    const result = mergeFields(left[key], value, `${prefix}.${key}`, context);
    if (result.added) { merged[key] = result.value; added += result.added; }
  });
  return { value: merged, added };
}

function keyOf(item: unknown, index: number) {
  const source = object(item);
  return text(source.id).trim() || text(source.title).trim().toLowerCase() || text(source.name).trim().toLowerCase() || `item-${index}`;
}

function mergeListByKey(current: unknown, historical: unknown, key: (item: unknown, index: number) => string, limit: number, prefix: string, context: MergeContext) {
  const left = array(current).slice(0, limit);
  const right = array(historical).slice(0, limit);
  const indexByKey = new Map(left.map((item, index) => [key(item, index), index] as const));
  const merged = [...left];
  let added = 0;
  right.forEach((item, index) => {
    const itemKey = key(item, index);
    const currentIndex = indexByKey.get(itemKey);
    if (currentIndex === undefined) { if (itemKey) { indexByKey.set(itemKey, merged.length); merged.push(item); added += 1; } return; }
    const fields = mergeFields(merged[currentIndex], item, `${prefix}.${itemKey}`, context);
    if (fields.added) { merged[currentIndex] = fields.value; added += fields.added; }
  });
  return { value: merged.slice(0, limit), added };
}

function sectionKey(item: unknown, index: number) {
  const source = object(item);
  return text(source.id).trim() || text(source.title).trim().toLowerCase() || `section-${index}`;
}

function mergeArrangement(current: unknown, historical: unknown, context: MergeContext) {
  if (!current && historical) {
    const incoming = object(historical);
    const sections = array(incoming.sections).slice(0, 40);
    return { value: { ...incoming, sections }, added: sections.length };
  }
  if (!current || !historical) return { value: current ?? historical ?? null, added: 0 };
  const left = object(current);
  const right = object(historical);
  const top = mergeFields({ ...left, sections: undefined }, { ...right, sections: undefined }, "arrangement", context);
  const sections = mergeListByKey(left.sections, right.sections, sectionKey, 40, "arrangement.sections", context);
  return { value: { ...top.value, sections: sections.value }, added: top.added + sections.added };
}

function mergeTags(current: unknown, historical: unknown) {
  const left = array(current).slice(0, 32).map((item) => text(item).trim()).filter(Boolean);
  const seen = new Set(left.map((item) => item.toLowerCase()));
  const added = array(historical).slice(0, 32).map((item) => text(item).trim()).filter((item) => {
    const key = item.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
  return { value: [...left, ...added].slice(0, 32), added: added.length };
}

function mergeSelectedIds(current: unknown, historical: unknown) {
  const left = array(current).slice(0, 346).map((item) => text(item).trim()).filter(Boolean);
  const seen = new Set(left);
  const added = array(historical).slice(0, 346).map((item) => text(item).trim()).filter((item) => {
    if (!item || seen.has(item)) return false;
    seen.add(item); return true;
  });
  return { value: [...left, ...added].slice(0, 346), added: added.length };
}

function uniqueKey(item: unknown, _index: number) {
  const source = object(item);
  const id = text(source.id);
  if (id) return id;
  const anchorKey = [text(source.sectionId ?? source.section), Number(source.bar) || 0, Number(source.occurrence) || 0].join(":");
  return anchorKey !== ":0:0" ? anchorKey : JSON.stringify(item);
}

export type HistoryMergeCounts = { cards: number; annotations: number; sections: number; parts: number; tags: number; cues: number; anchors: number; rhythms: number; customShape: number; preferences: number };

function mergeStringSet(current: unknown, historical: unknown, limit = 256) {
  const left = array(current).slice(0, limit).map((item) => text(item).trim()).filter(Boolean);
  const seen = new Set(left);
  const additions = array(historical).slice(0, limit).map((item) => text(item).trim()).filter((item) => {
    if (!item || seen.has(item)) return false;
    seen.add(item);
    return true;
  });
  return { value: [...left, ...additions].slice(0, limit), added: additions.length };
}

/** Adds missing details while preserving the working draft unless a specific conflict resolves to its historical value. */
export function mergeHistoryAdditions<T extends object>(currentValue: T, historyValue: unknown, options: HistoryMergeOptions = {}) {
  const current = object(currentValue);
  const history = object(historyValue);
  const context: MergeContext = { resolutions: options.resolutions ?? {}, conflicts: [] };
  const selected = mergeSelectedIds(current.selectedIds, history.selectedIds);
  const annotations = mergeFields(current.annotations, history.annotations, "annotations", context);
  const cardAnnotations = mergeObjectMap(current.cardAnnotations, history.cardAnnotations, "cardAnnotations", context);
  const arrangement = mergeArrangement(current.arrangement, history.arrangement, context);
  const parts = mergeListByKey(current.instrumentParts, history.instrumentParts, (item) => text(object(item).id), 8, "instrumentParts", context);
  const tags = mergeTags(current.chartTags ?? current.tags, history.tags ?? history.chartTags);
  const cues = mergeObjectMap(current.sectionCues, history.sectionCues, "sectionCues", context);
  const anchors = mergeListByKey(current.timingAnchors, history.timingAnchors, uniqueKey, 160, "timingAnchors", context);
  const rhythms = mergeListByKey(current.occurrenceRhythm, history.occurrenceRhythm, uniqueKey, 160, "occurrenceRhythm", context);
  const customShape = mergeFields(current.customShape, history.customShape, "customShape", context);
  const shapePreferences = mergeFields(current.shapePreferences, history.shapePreferences, "shapePreferences", context);
  const sectionTiming = mergeObjectMap(current.sectionTiming, history.sectionTiming, "sectionTiming", context);
  const occurrenceBeats = mergeObjectMap(current.occurrenceBeats, history.occurrenceBeats, "occurrenceBeats", context);
  const practice = mergeFields(
    { practiceBpm: current.practiceBpm, rhythmPattern: current.rhythmPattern, flashcards: current.flashcards },
    { practiceBpm: history.practiceBpm, rhythmPattern: history.rhythmPattern, flashcards: history.flashcards },
    "practice", context,
  );
  const rubric = mergeFields(current.teacherRubric, history.teacherRubric, "teacherRubric", context);
  const intentionalHarmonyKeys = mergeStringSet(current.intentionalHarmonyKeys, history.intentionalHarmonyKeys);
  const value = {
    ...current,
    selectedIds: selected.value,
    annotations: annotations.value,
    cardAnnotations: cardAnnotations.value,
    arrangement: arrangement.value,
    instrumentParts: parts.value,
    chartTags: tags.value,
    sectionCues: cues.value,
    timingAnchors: anchors.value,
    occurrenceRhythm: rhythms.value,
    customShape: customShape.value,
    shapePreferences: shapePreferences.value,
    sectionTiming: sectionTiming.value,
    occurrenceBeats: occurrenceBeats.value,
    practiceBpm: practice.value.practiceBpm,
    rhythmPattern: practice.value.rhythmPattern,
    flashcards: practice.value.flashcards,
    teacherRubric: rubric.value,
    intentionalHarmonyKeys: intentionalHarmonyKeys.value,
  } as T;
  const counts: HistoryMergeCounts = {
    cards: selected.added,
    annotations: annotations.added + cardAnnotations.added,
    sections: arrangement.added,
    parts: parts.added,
    tags: tags.added,
    cues: cues.added,
    anchors: anchors.added,
    rhythms: rhythms.added,
    customShape: customShape.added,
    preferences: shapePreferences.added + sectionTiming.added + occurrenceBeats.added + practice.added + rubric.added + intentionalHarmonyKeys.added,
  };
  return { value, counts, conflicts: context.conflicts.slice(0, 128), total: Object.values(counts).reduce((sum, count) => sum + count, 0) };
}
