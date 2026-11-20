export const CHORD_TEACHER_ANNOTATIONS_KEY = "chord-hero-teacher-annotations-v1";
const safeText = (value: unknown, limit: number) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, limit) : "";

export type ChordTeacherAnnotation = { id: string; chartId: string; revision: string; author: string; body: string; string?: number; fret?: number; referenceUrl?: string; referenceTime?: string; createdAt: string };

export function chordChartRevisionKey(entry: { id: string; root: string; quality: string; chord: { frets: readonly number[]; fingers?: readonly (number | null)[] } }) {
  return `${safeText(entry.id, 120)}:${safeText(entry.root, 4)}:${safeText(entry.quality, 48)}:${entry.chord.frets.join(",")}:${(entry.chord.fingers ?? []).map((finger) => finger ?? "-").join("")}`.slice(0, 360);
}

export function normalizeChordTeacherAnnotations(value: unknown): ChordTeacherAnnotation[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.slice(-1000).flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const id = safeText(item.id, 120), chartId = safeText(item.chartId, 120), revision = safeText(item.revision, 360), body = safeText(item.body, 600);
    const author = safeText(item.author, 80) || "Teacher";
    const createdAt = typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt)) ? new Date(item.createdAt).toISOString() : "";
    const string = Number.isInteger(item.string) && Number(item.string) >= 1 && Number(item.string) <= 7 ? Number(item.string) : undefined;
    const fret = Number.isInteger(item.fret) && Number(item.fret) >= -1 && Number(item.fret) <= 24 ? Number(item.fret) : undefined;
    let referenceUrl = "";
    if (typeof item.referenceUrl === "string") {
      try { const url = new URL(item.referenceUrl); if (["https:", "http:"].includes(url.protocol)) referenceUrl = url.href.slice(0, 300); } catch { /* invalid media reference is omitted */ }
    }
    const referenceTime = typeof item.referenceTime === "string" && /^(?:\d{1,2}:)?\d{1,2}:\d{2}$/.test(item.referenceTime) ? item.referenceTime.slice(0, 8) : "";
    if (!id || ids.has(id) || !chartId || !revision || !body || !createdAt) return [];
    ids.add(id);
    return [{ id, chartId, revision, author, body, ...(string ? { string } : {}), ...(fret !== undefined ? { fret } : {}), ...(referenceUrl ? { referenceUrl } : {}), ...(referenceTime ? { referenceTime } : {}), createdAt }];
  });
}

export function addChordTeacherAnnotation(value: unknown, input: Omit<ChordTeacherAnnotation, "id" | "createdAt">, createdAt = new Date().toISOString()) {
  const current = normalizeChordTeacherAnnotations(value);
  const record = normalizeChordTeacherAnnotations([{ ...input, id: `annotation-${Date.parse(createdAt).toString(36)}-${current.length.toString(36)}`, createdAt }])[0];
  return record ? [...current.filter((item) => !(item.chartId === record.chartId && item.revision === record.revision && item.body === record.body && item.string === record.string && item.fret === record.fret)), record].slice(-1000) : current;
}

export function annotationsForChartRevision(value: unknown, chartId: string, revision: string) {
  return normalizeChordTeacherAnnotations(value).filter((item) => item.chartId === chartId && item.revision === revision).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
