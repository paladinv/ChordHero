import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const ROOTS = new Set(["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B"]);
const PITCH = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const INSTRUMENTS = new Set(["guitar", "ukulele", "baritone-guitar", "seven-string", "mandolin", "banjo", "bass", "five-string-bass"]);
const MAX_RECORDS = 20_000;
const clean = (value, limit) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, limit) : "";

function safeUrl(value) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href.slice(0, 300) : "";
  } catch { return ""; }
}

function publicRecord(record, accountId, reviewer) {
  const approvals = record.reviews.filter((review) => review.decision === "approve").length;
  const latestReview = record.reviews.at(-1);
  return {
    id: record.id,
    entry: record.entry,
    instrument: record.instrument,
    contributor: record.contributor,
    source: record.source,
    sourceUrl: record.sourceUrl,
    license: record.license,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    version: record.version,
    supersedesId: record.supersedesId,
    supersededBy: record.supersededBy,
    isMine: record.submitterAccountId === accountId,
    canReview: reviewer && record.submitterAccountId !== accountId && ["pending", "changes-requested"].includes(record.status),
    reviewSummary: { approvals, requiredApprovals: record.requiredApprovals, latestDecision: latestReview?.decision ?? "", latestNote: reviewer ? latestReview?.note ?? "" : "" },
  };
}

function sanitizeEntry(value, qualities) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const name = clean(value.name, 80), root = clean(value.root, 4), quality = clean(value.quality, 48);
  const tuning = value.tuning, frets = value.frets, fingers = value.fingers;
  if (!name || !ROOTS.has(root) || !qualities.has(quality) || !Array.isArray(tuning) || tuning.length < 4 || tuning.length > 7 || !tuning.every((note) => ROOTS.has(note)) || !Array.isArray(frets) || frets.length !== tuning.length || !frets.every((fret) => Number.isInteger(fret) && fret >= -1 && fret <= 24) || !Array.isArray(fingers) || fingers.length !== frets.length || !fingers.every((finger) => finger === null || [1, 2, 3, 4].includes(finger))) return null;
  const capo = Number(value.capo);
  if (!Number.isInteger(capo) || capo < 0 || capo > 24) return null;
  return { name, root, quality, qualityLabel: clean(value.qualityLabel, 48) || quality, frets: [...frets], fingers: [...fingers], tuning: [...tuning], capo, ...(INSTRUMENTS.has(value.instrument) ? { instrument: value.instrument } : {}) };
}

function validateContributorPayload(payload, qualities) {
  const entry = sanitizeEntry(payload?.entry, qualities);
  const instrument = INSTRUMENTS.has(payload?.instrument) ? payload.instrument : entry?.instrument;
  const contributor = clean(payload?.contributor, 80);
  const license = clean(payload?.license, 120);
  const source = clean(payload?.source, 200);
  const sourceUrl = safeUrl(payload?.sourceUrl);
  if (!entry || !instrument || !contributor || !license) return { error: "A valid chart, instrument, contributor name, and license or permission statement are required." };
  if (entry.instrument && entry.instrument !== instrument) return { error: "Chart instrument does not match its catalog instrument." };
  return { entry: { ...entry, instrument }, instrument, contributor, license, source, sourceUrl };
}

export function createCommunityCatalog({ storePath, reviewerIds = [], approvalsRequired = 2, readBody, json }) {
  const reviewers = new Set(reviewerIds);
  const requestedApprovals = Math.max(1, Math.min(5, Math.floor(approvalsRequired) || 2));
  const requiredApprovals = reviewers.size ? Math.min(requestedApprovals, reviewers.size) : requestedApprovals;
  const qualitiesPromise = readFile(new URL("../shared/content/v1/chord-qualities.json", import.meta.url), "utf8").then((text) => new Map(JSON.parse(text).map((item) => [item.id, item])));
  let records = [];
  let follows = {};
  let persistQueue = Promise.resolve();

  async function load() {
    try {
      const value = JSON.parse(await readFile(storePath, "utf8"));
      records = Array.isArray(value.records) ? value.records.slice(-MAX_RECORDS) : [];
      follows = value.follows && typeof value.follows === "object" && !Array.isArray(value.follows) ? value.follows : {};
    } catch (error) { if (error?.code !== "ENOENT") throw error; }
  }

  function persist() {
    const snapshot = JSON.stringify({ schemaVersion: 1, records: records.slice(-MAX_RECORDS), follows }, null, 2);
    const task = persistQueue.catch(() => undefined).then(async () => {
      const temporary = `${storePath}.${randomUUID()}.tmp`;
      await mkdir(dirname(storePath), { recursive: true, mode: 0o700 });
      await writeFile(temporary, snapshot, { mode: 0o600, flag: "wx" });
      await rename(temporary, storePath);
    });
    persistQueue = task;
    return task;
  }

  async function handle(request, response, url, accountId) {
    if (url.pathname !== "/community/chords" && !url.pathname.startsWith("/community/chords/")) return false;
    if (!accountId) { json(response, 401, { error: "Valid account ID and access token required" }); return true; }
    const parts = url.pathname.split("/").filter(Boolean).slice(2);
    const reviewer = reviewers.has(accountId);
    const now = () => new Date().toISOString();
    const sendRecord = (record) => publicRecord(record, accountId, reviewer);

    if (!parts.length && request.method === "GET") {
      const query = clean(url.searchParams.get("q"), 100).toLowerCase();
      const root = clean(url.searchParams.get("root"), 4);
      const instrument = clean(url.searchParams.get("instrument"), 32);
      const quality = clean(url.searchParams.get("quality"), 48);
      const requestedStatus = url.searchParams.get("status");
      const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit")) || 40));
      const visible = records.filter((record) => {
        if (record.status === "published") return true;
        if (record.submitterAccountId === accountId) return true;
        return reviewer && requestedStatus === "pending" && ["pending", "changes-requested"].includes(record.status);
      }).filter((record) => requestedStatus !== "pending" || (reviewer && ["pending", "changes-requested"].includes(record.status) || record.submitterAccountId === accountId && ["pending", "changes-requested"].includes(record.status)))
        .filter((record) => !root || record.entry.root === root)
        .filter((record) => !instrument || record.instrument === instrument)
        .filter((record) => !quality || record.entry.quality === quality)
        .filter((record) => !query || `${record.entry.name} ${record.entry.qualityLabel} ${record.contributor} ${record.source}`.toLowerCase().includes(query))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return json(response, 200, { entries: visible.slice(0, limit).map(sendRecord), total: visible.length, reviewer, requiredApprovals, reviewersConfigured: reviewers.size });
    }

    if (parts[0] === "follows" && parts.length === 1 && request.method === "GET") {
      return json(response, 200, { ids: Array.isArray(follows[accountId]) ? follows[accountId] : [] });
    }

    if (parts[0] === "updates" && parts.length === 1 && request.method === "GET") {
      const sinceValue = url.searchParams.get("since") ?? "1970-01-01T00:00:00.000Z";
      const sinceMs = Date.parse(sinceValue);
      if (!Number.isFinite(sinceMs)) return json(response, 400, { error: "A valid since timestamp is required." });
      const followed = new Set(Array.isArray(follows[accountId]) ? follows[accountId] : []);
      const byId = new Map(records.map((item) => [item.id, item]));
      const roots = new Map();
      const rootFor = (item) => {
        if (roots.has(item.id)) return roots.get(item.id);
        const path = [];
        let current = item;
        while (current && !roots.has(current.id) && current.supersedesId && path.length < 1000) {
          path.push(current.id);
          current = byId.get(current.supersedesId);
        }
        const rootId = current && roots.get(current.id) || current?.id || item.id;
        roots.set(item.id, rootId);
        path.forEach((id) => roots.set(id, rootId));
        return rootId;
      };
      const followedRoots = new Set([...followed].map((id) => byId.get(id)).filter(Boolean).map(rootFor));
      const updates = records.filter((item) => item.status === "published" && Date.parse(item.updatedAt) > sinceMs && followedRoots.has(rootFor(item))).sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
      return json(response, 200, { checkedAt: now(), entries: updates.map(sendRecord) });
    }

    if (!parts.length && request.method === "POST") {
      if (reviewers.size < requiredApprovals) return json(response, 503, { error: "The shared catalog is not accepting contributions until its required reviewer quorum is configured." });
      const payload = await readBody(request);
      const safe = validateContributorPayload(payload, await qualitiesPromise);
      if (safe.error) return json(response, 400, { error: safe.error });
      const timestamp = now();
      const record = { id: `cc-${randomUUID()}`, ...safe, submitterAccountId: accountId, status: "pending", createdAt: timestamp, updatedAt: timestamp, version: 1, requiredApprovals, supersedesId: "", supersededBy: "", reviews: [] };
      records = [...records, record].slice(-MAX_RECORDS);
      await persist();
      return json(response, 201, { entry: sendRecord(record) });
    }

    const id = parts[0];
    const record = records.find((item) => item.id === id);
    if (!record) return json(response, 404, { error: "Community chart not found." });

    if (parts.length === 1 && request.method === "GET") {
      if (record.status !== "published" && record.submitterAccountId !== accountId && !reviewer) return json(response, 404, { error: "Community chart not found." });
      return json(response, 200, { entry: sendRecord(record) });
    }

    if (parts[1] === "versions" && parts.length === 2 && request.method === "GET") {
      const byId = new Map(records.map((item) => [item.id, item]));
      const rootIds = new Set([record.id]);
      let cursor = record;
      for (let depth = 0; cursor.supersedesId && depth < 1000; depth += 1) {
        cursor = byId.get(cursor.supersedesId);
        if (!cursor || rootIds.has(cursor.id)) break;
        rootIds.add(cursor.id);
      }
      const children = new Map();
      records.forEach((item) => {
        if (!item.supersedesId) return;
        const list = children.get(item.supersedesId) ?? [];
        list.push(item);
        children.set(item.supersedesId, list);
      });
      const relatedIds = new Set(rootIds);
      const queue = [...rootIds];
      while (queue.length) {
        for (const child of children.get(queue.shift()) ?? []) if (!relatedIds.has(child.id)) { relatedIds.add(child.id); queue.push(child.id); }
      }
      const visibleVersions = records.filter((item) => relatedIds.has(item.id) && (item.status === "published" || item.status === "superseded" || item.submitterAccountId === accountId || reviewer)).sort((a, b) => a.version - b.version || a.createdAt.localeCompare(b.createdAt));
      return json(response, 200, { entries: visibleVersions.map(sendRecord) });
    }

    if (parts[1] === "follow" && parts.length === 2 && request.method === "POST") {
      const payload = await readBody(request);
      if (typeof payload.following !== "boolean") return json(response, 400, { error: "Following must be true or false." });
      if (record.status !== "published" && (payload.following || record.status !== "superseded")) return json(response, 404, { error: "Only current charts can be followed; existing follows can be removed from superseded versions." });
      const current = new Set(Array.isArray(follows[accountId]) ? follows[accountId] : []);
      if (payload.following) current.add(id); else current.delete(id);
      follows = { ...follows, [accountId]: [...current].slice(-500) };
      await persist();
      return json(response, 200, { ids: follows[accountId] });
    }

    if (parts[1] === "versions" && parts.length === 2 && request.method === "POST") {
      const canResubmit = record.status === "changes-requested" && record.submitterAccountId === accountId;
      if (record.status !== "published" && !canResubmit) return json(response, 409, { error: "Corrections can only target a published chart or revise your own changes-requested submission." });
      const payload = await readBody(request);
      const safe = validateContributorPayload(payload, await qualitiesPromise);
      if (safe.error) return json(response, 400, { error: safe.error });
      if (safe.instrument !== record.instrument || safe.entry.root !== record.entry.root || safe.entry.quality !== record.entry.quality) return json(response, 400, { error: "A correction must keep the same instrument, root, and chord quality." });
      const timestamp = now();
      const version = canResubmit
        ? { ...record, ...safe, status: "pending", updatedAt: timestamp, reviews: [] }
        : { id: `cc-${randomUUID()}`, ...safe, submitterAccountId: accountId, status: "pending", createdAt: timestamp, updatedAt: timestamp, version: record.version + 1, requiredApprovals, supersedesId: record.id, supersededBy: "", reviews: [] };
      records = canResubmit ? records.map((item) => item.id === record.id ? version : item) : [...records, version].slice(-MAX_RECORDS);
      await persist();
      return json(response, 201, { entry: sendRecord(version) });
    }

    if (parts[1] === "reviews" && parts.length === 2 && request.method === "POST") {
      if (!reviewer) return json(response, 403, { error: "A configured community reviewer account is required." });
      if (record.submitterAccountId === accountId) return json(response, 403, { error: "Contributors cannot review their own chart." });
      if (!["pending", "changes-requested"].includes(record.status)) return json(response, 409, { error: "Only pending charts can be reviewed." });
      const payload = await readBody(request);
      if (!["approve", "changes-requested", "reject"].includes(payload.decision)) return json(response, 400, { error: "Choose approve, changes-requested, or reject." });
      const review = { reviewerAccountId: accountId, decision: payload.decision, note: clean(payload.note, 500), createdAt: now() };
      const reviews = [...record.reviews.filter((item) => item.reviewerAccountId !== accountId), review].slice(-20);
      let status = record.status;
      if (review.decision === "reject") status = "rejected";
      else if (review.decision === "changes-requested") status = "changes-requested";
      else if (reviews.filter((item) => item.decision === "approve").length >= record.requiredApprovals) status = "published";
      const updated = { ...record, reviews, status, updatedAt: now() };
      records = records.map((item) => item.id === record.id ? updated : item);
      if (status === "published" && record.supersedesId) {
        records = records.map((item) => item.id === record.supersedesId ? { ...item, status: "superseded", supersededBy: record.id, updatedAt: updated.updatedAt } : item);
      }
      await persist();
      return json(response, 200, { entry: sendRecord(updated) });
    }

    return json(response, 405, { error: "Method not allowed." });
  }

  return { load, handle, requiredApprovals };
}
