export type ManualArrangementSection = { title: string; chords: string; lyrics: string; tab: string };
export type SongArrangementTemplate = {
  id: string;
  name: string;
  key: string;
  timeSignature: string;
  bpm: number;
  sections: ManualArrangementSection[];
  createdAt: string;
  updatedAt: string;
};

export const SONG_ARRANGEMENT_TEMPLATE_STORAGE_KEY = "chord-hero:song-library:arrangement-templates:v1";
const MAX_TEMPLATES = 12;
const MAX_SECTIONS = 16;
const text = (value: unknown, limit: number) => typeof value === "string" ? value.slice(0, limit) : "";

/** Validate the small, device-local template store before it reaches editable UI state. */
export function normalizeSongArrangementTemplateStore(input: unknown): SongArrangementTemplate[] {
  if (!input || typeof input !== "object") return [];
  const store = input as { version?: unknown; templates?: unknown };
  if (store.version !== 1 || !Array.isArray(store.templates)) return [];
  return store.templates.slice(0, MAX_TEMPLATES).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<SongArrangementTemplate>;
    if (!Array.isArray(item.sections)) return [];
    const sections = item.sections.slice(0, MAX_SECTIONS).map((section, sectionIndex) => ({
      title: text(section?.title, 80) || `Section ${sectionIndex + 1}`,
      chords: text(section?.chords, 400),
      lyrics: text(section?.lyrics, 1200),
      tab: text(section?.tab, 800),
    }));
    const bpm = Number(item.bpm);
    return [{
      id: text(item.id, 100) || `arrangement-template-${index + 1}`,
      name: text(item.name, 80).trim() || `Arrangement template ${index + 1}`,
      key: text(item.key, 12) || "C",
      timeSignature: text(item.timeSignature, 12) || "4/4",
      bpm: Number.isFinite(bpm) ? Math.max(40, Math.min(240, Math.round(bpm))) : 90,
      sections: sections.length ? sections : [{ title: "Verse", chords: "", lyrics: "", tab: "" }],
      createdAt: text(item.createdAt, 40),
      updatedAt: text(item.updatedAt, 40),
    }];
  });
}

export function saveSongArrangementTemplate(
  current: SongArrangementTemplate[],
  input: Omit<SongArrangementTemplate, "id" | "createdAt" | "updatedAt">,
  now = new Date().toISOString(),
): SongArrangementTemplate[] {
  const name = input.name.trim().slice(0, 80);
  if (!name) return current;
  const existing = current.find((template) => template.name.toLocaleLowerCase() === name.toLocaleLowerCase());
  const template: SongArrangementTemplate = {
    id: existing?.id ?? `arrangement-template-${crypto.randomUUID()}`,
    name,
    key: text(input.key, 12) || "C",
    timeSignature: text(input.timeSignature, 12) || "4/4",
    bpm: Math.max(40, Math.min(240, Math.round(Number(input.bpm) || 90))),
    sections: normalizeSongArrangementTemplateStore({ version: 1, templates: [{ ...input, id: "draft", name }] })[0]?.sections ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  return [template, ...current.filter((item) => item.id !== existing?.id)].slice(0, MAX_TEMPLATES);
}

export function removeSongArrangementTemplate(current: SongArrangementTemplate[], id: string): SongArrangementTemplate[] {
  return current.filter((template) => template.id !== id);
}
