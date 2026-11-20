export type RightHandDemoTechnique = "strumming" | "plectrum" | "fingerpicking";
export type RightHandDemoSource = {
  id: string;
  technique: RightHandDemoTechnique;
  src: string;
  title: string;
  creator: string;
  licence: string;
  attributionURL: string;
  captionsURL?: string;
  transcript?: string;
  leftHandedSrc?: string;
  /** User attestation only; this app does not verify rights or source ownership. */
  rightsReviewed?: boolean;
};

export const RIGHT_HAND_DEMO_BUNDLE_SCHEMA = "chord-hero:right-hand-demo-metadata:v1";
export const RIGHT_HAND_DEMO_BUNDLE_LIMIT = 64 * 1024;
const techniques = new Set<RightHandDemoTechnique>(["strumming", "plectrum", "fingerpicking"]);

function cleanText(value: unknown, max: number, required = false): string | undefined {
  if (typeof value !== "string") return required ? undefined : undefined;
  const text = value.trim();
  if ((required && !text) || text.length > max) return undefined;
  return text;
}

function httpsURL(value: unknown, required = false): string | undefined {
  if (typeof value !== "string" || !value.trim()) return required ? undefined : "";
  if (value.trim().length > 2000) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return undefined;
    const normalized = url.toString();
    return normalized.length <= 2000 ? normalized : undefined;
  } catch { return undefined; }
}

export function normalizeRightHandDemoSource(value: unknown): RightHandDemoSource | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Partial<RightHandDemoSource>;
  const id = cleanText(item.id, 120, true);
  const src = httpsURL(item.src, true);
  const title = cleanText(item.title, 160, true);
  const creator = cleanText(item.creator, 120, true);
  const licence = cleanText(item.licence, 200, true);
  const attributionURL = httpsURL(item.attributionURL, true);
  const captionsURL = item.captionsURL ? httpsURL(item.captionsURL, true) : undefined;
  const leftHandedSrc = item.leftHandedSrc ? httpsURL(item.leftHandedSrc, true) : undefined;
  const transcript = cleanText(item.transcript, 12_000);
  if (!id || !techniques.has(item.technique as RightHandDemoTechnique) || !src || !title || !creator || !licence || !attributionURL || (item.captionsURL && !captionsURL) || (item.leftHandedSrc && !leftHandedSrc) || (item.transcript && transcript === undefined)) return null;
  return { id, technique: item.technique as RightHandDemoTechnique, src, title, creator, licence, attributionURL, ...(captionsURL ? { captionsURL } : {}), ...(transcript ? { transcript } : {}), ...(leftHandedSrc ? { leftHandedSrc } : {}), rightsReviewed: item.rightsReviewed === true };
}

export function createRightHandDemoBundle(sources: readonly RightHandDemoSource[], exportedAt = new Date().toISOString()) {
  const approved = sources.map(normalizeRightHandDemoSource).filter((source): source is RightHandDemoSource => Boolean(source?.rightsReviewed)).slice(0, 24);
  if (!approved.length) throw new Error("Review at least one source's permissions before exporting demo metadata.");
  const bundle = { schema: RIGHT_HAND_DEMO_BUNDLE_SCHEMA, version: 1, exportedAt: Number.isFinite(Date.parse(exportedAt)) ? new Date(exportedAt).toISOString() : new Date().toISOString(), sources: approved };
  if (new TextEncoder().encode(JSON.stringify(bundle)).byteLength > RIGHT_HAND_DEMO_BUNDLE_LIMIT) throw new Error("Demo metadata bundle is larger than 64 KB.");
  return bundle;
}

export function parseRightHandDemoBundle(json: string): RightHandDemoSource[] {
  if (new TextEncoder().encode(json).byteLength > RIGHT_HAND_DEMO_BUNDLE_LIMIT) throw new Error("Demo metadata bundle must be no larger than 64 KB.");
  let parsed: unknown;
  try { parsed = JSON.parse(json); } catch { throw new Error("Demo metadata bundle is not valid JSON."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Demo metadata bundle is invalid.");
  const input = parsed as { schema?: unknown; version?: unknown; exportedAt?: unknown; sources?: unknown };
  if (input.schema !== RIGHT_HAND_DEMO_BUNDLE_SCHEMA || input.version !== 1 || typeof input.exportedAt !== "string" || !Number.isFinite(Date.parse(input.exportedAt)) || !Array.isArray(input.sources) || !input.sources.length || input.sources.length > 24) throw new Error("Demo metadata bundle has an unsupported format.");
  const sources = input.sources.map(normalizeRightHandDemoSource);
  if (sources.some((source) => !source || !source.rightsReviewed)) throw new Error("Every shared video source needs complete attribution and an explicit local rights-review attestation.");
  if (new Set(sources.map((source) => source!.id)).size !== sources.length) throw new Error("Demo metadata contains duplicate IDs.");
  return sources as RightHandDemoSource[];
}
