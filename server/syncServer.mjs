import http from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, writeFile, rename, mkdir, readdir, rm, unlink } from "node:fs/promises";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { createCommunityCatalog } from "./communityCatalog.mjs";

const port = Number(process.env.CHORD_HERO_SYNC_PORT ?? 8787);
const host = process.env.CHORD_HERO_SYNC_HOST ?? "127.0.0.1";
const storePath = resolve(process.env.CHORD_HERO_SYNC_STORE ?? resolve(dirname(fileURLToPath(import.meta.url)), "sync-store.json"));
const communityStorePath = resolve(process.env.CHORD_HERO_COMMUNITY_STORE ?? `${storePath}.community.json`);
const mediaStorePath = resolve(process.env.CHORD_HERO_SYNC_MEDIA_STORE ?? `${storePath}.media`);
const libraries = new Map();
const clients = new Map();
const activePresence = new Map();
const tickets = new Map();
let persistQueue = Promise.resolve();
const allowedOrigins = new Set((process.env.CHORD_HERO_SYNC_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean));
const identifier = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const MEDIA_CHUNK_BYTES = 512 * 1024;
const MEDIA_QUOTA_BYTES = Math.max(50 * 1024 * 1024, Number(process.env.CHORD_HERO_SYNC_MEDIA_QUOTA_BYTES) || 1024 * 1024 * 1024);
const TICKET_TTL_MS = 60_000;

function digest(token) { return createHash("sha256").update(token).digest(); }
function loadCredentials() {
  let configured;
  try { configured = JSON.parse(process.env.CHORD_HERO_SYNC_ACCOUNTS ?? "{}"); }
  catch { throw new Error("CHORD_HERO_SYNC_ACCOUNTS must be a JSON object mapping account IDs to access tokens."); }
  if (!configured || typeof configured !== "object" || Array.isArray(configured)) throw new Error("CHORD_HERO_SYNC_ACCOUNTS must be a JSON object mapping account IDs to access tokens.");
  const result = new Map();
  for (const [accountID, token] of Object.entries(configured)) {
    if (!identifier.test(accountID) || typeof token !== "string" || token.length < 32) throw new Error("Each sync account needs a valid account ID and an access token at least 32 characters long.");
    const tokenDigest = digest(token);
    if ([...result.values()].some((previous) => timingSafeEqual(previous, tokenDigest))) throw new Error("Each sync account must have a unique access token.");
    result.set(accountID, tokenDigest);
  }
  if (!result.size) throw new Error("Set CHORD_HERO_SYNC_ACCOUNTS before starting the sync server. The server will not accept identifier-only access.");
  return result;
}
const credentials = loadCredentials();

async function loadStore() {
  try {
    const parsed = JSON.parse(await readFile(storePath, "utf8"));
    Object.entries(parsed).forEach(([id, value]) => libraries.set(id, value));
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}
function persist() {
  const data = JSON.stringify(Object.fromEntries(libraries), null, 2);
  const task = persistQueue.catch(() => undefined).then(async () => {
    const temporary = `${storePath}.${randomBytes(8).toString("hex")}.tmp`;
    await writeFile(temporary, data, { mode: 0o600, flag: "wx" });
    await rename(temporary, storePath);
  });
  persistQueue = task;
  return task;
}
function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  response.end(JSON.stringify(body));
}
function account(request) {
  const accountID = request.headers["x-account-id"];
  const authorization = request.headers.authorization;
  if (typeof accountID !== "string" || !identifier.test(accountID) || typeof authorization !== "string" || !authorization.startsWith("Bearer ")) return null;
  const expected = credentials.get(accountID);
  const supplied = authorization.slice(7);
  if (!expected || supplied.length < 32) return null;
  return timingSafeEqual(expected, digest(supplied)) ? accountID : null;
}
const communityReviewerIds = (process.env.CHORD_HERO_COMMUNITY_REVIEWERS ?? "").split(",").map((value) => value.trim()).filter((value) => identifier.test(value) && credentials.has(value));
const communityCatalog = createCommunityCatalog({
  storePath: communityStorePath,
  reviewerIds: communityReviewerIds,
  approvalsRequired: Number(process.env.CHORD_HERO_COMMUNITY_APPROVALS) || 2,
  readBody: body,
  json,
});
function roleFor(record, accountID) {
  if (!accountID) return null;
  if (record.ownerId === accountID) return "owner";
  return record.permissions?.[accountID] ?? null;
}
function canWrite(role) { return role === "owner" || role === "editor"; }
function broadcast(libraryID, message) {
  (clients.get(libraryID) ?? new Set()).forEach(({ socket, accountID }) => {
    const role = roleFor(libraries.get(libraryID) ?? {}, accountID);
    if (role && socket.readyState === 1) socket.send(JSON.stringify({ ...message, accessRole: role }));
    else socket.close(1008, "Library access revoked");
  });
}
function presenceFor(libraryID) {
  const sessions = activePresence.get(libraryID);
  if (!sessions) return [];
  const cutoff = Date.now() - 45_000;
  for (const [sessionID, item] of sessions) if (item.updatedAtMs < cutoff) sessions.delete(sessionID);
  if (!sessions.size) activePresence.delete(libraryID);
  return [...sessions.values()].map(({ updatedAtMs, ...item }) => item);
}
async function body(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large"), { statusCode: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); }
  catch { throw Object.assign(new Error("Invalid JSON body"), { statusCode: 400 }); }
}
async function rawBody(request, maxBytes) {
  const chunks = []; let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBytes) throw Object.assign(new Error("Media chunk too large"), { statusCode: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
const mediaIdPattern = /^[a-f0-9]{64}$/;
function mediaLibraryDirectory(libraryID) { return join(mediaStorePath, libraryID); }
function mediaDirectory(libraryID, mediaID) { return join(mediaLibraryDirectory(libraryID), mediaID); }
async function mediaManifest(libraryID, mediaID) {
  try { return JSON.parse(await readFile(join(mediaDirectory(libraryID, mediaID), "manifest.json"), "utf8")); }
  catch (error) { if (error?.code === "ENOENT") return null; throw error; }
}
async function handleMediaRequest(request, response, libraryID, accountID, mediaMatch) {
  const record = libraries.get(libraryID);
  const role = roleFor(record ?? {}, accountID);
  if (!record || !role) return json(response, 403, { error: "Permission denied" });
  const mediaID = mediaMatch[2] ?? "";
  const chunkIndex = mediaMatch[4] === undefined ? null : Number(mediaMatch[4]);
  const isChunkList = mediaMatch[3] === "chunks" && chunkIndex === null;
  const hasChunk = mediaMatch[3] === "chunks" && chunkIndex !== null;
  if (mediaID && !mediaIdPattern.test(mediaID)) return json(response, 400, { error: "Invalid media ID" });
  if (hasChunk && (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 512)) return json(response, 400, { error: "Invalid media chunk index" });
  if (request.method === "GET" && !mediaID) {
    const directory = mediaLibraryDirectory(libraryID);
    let ids = [];
    try { ids = await readdir(directory); } catch (error) { if (error?.code !== "ENOENT") throw error; }
    const items = (await Promise.all(ids.filter((id) => mediaIdPattern.test(id)).map(async (id) => {
      const manifest = await mediaManifest(libraryID, id);
      if (!manifest) return null;
      let names = [];
      try { names = await readdir(mediaDirectory(libraryID, id)); } catch (error) { if (error?.code !== "ENOENT") throw error; }
      const uploaded = new Set(names.flatMap((name) => { const match = name.match(/^chunk-(\d+)\.bin$/); const index = match ? Number(match[1]) : -1; return index >= 0 && index < manifest.chunks ? [index] : []; }));
      return { ...manifest, uploadedChunks: uploaded.size, complete: uploaded.size === manifest.chunks };
    }))).filter(Boolean);
    return json(response, 200, { items, quotaBytes: MEDIA_QUOTA_BYTES });
  }
  if (!mediaID) return json(response, 405, { error: "Method not allowed" });
  if (isChunkList && request.method === "GET") {
    const manifest = await mediaManifest(libraryID, mediaID);
    if (!manifest) return json(response, 404, { error: "Media item not found" });
    let names = [];
    try { names = await readdir(mediaDirectory(libraryID, mediaID)); } catch (error) { if (error?.code !== "ENOENT") throw error; }
    const chunks = names.flatMap((name) => { const match = name.match(/^chunk-(\d+)\.bin$/); return match ? [Number(match[1])] : []; }).sort((left, right) => left - right);
    return json(response, 200, { chunks });
  }
  if (hasChunk && request.method === "PUT") {
    if (!canWrite(role)) return json(response, 403, { error: "Editor permission required" });
    const manifest = await mediaManifest(libraryID, mediaID);
    if (!manifest || chunkIndex >= manifest.chunks) return json(response, 404, { error: "Media manifest or chunk not found" });
    const data = await rawBody(request, MEDIA_CHUNK_BYTES + 64);
    if (data.length < 29 || data.length > MEDIA_CHUNK_BYTES + 28) return json(response, 400, { error: "Encrypted media chunk has an invalid size" });
    const directory = mediaDirectory(libraryID, mediaID);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const target = join(directory, `chunk-${chunkIndex}.bin`);
    const temporary = `${target}.${randomBytes(6).toString("hex")}.tmp`;
    await writeFile(temporary, data, { mode: 0o600, flag: "wx" });
    await rename(temporary, target);
    response.writeHead(204, { "cache-control": "no-store", "x-content-type-options": "nosniff" });
    return response.end();
  }
  if (hasChunk && request.method === "GET") {
    const manifest = await mediaManifest(libraryID, mediaID);
    if (!manifest || chunkIndex >= manifest.chunks) return json(response, 404, { error: "Media manifest or chunk not found" });
    try {
      const data = await readFile(join(mediaDirectory(libraryID, mediaID), `chunk-${chunkIndex}.bin`));
      response.writeHead(200, { "content-type": "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      return response.end(data);
    } catch (error) { if (error?.code === "ENOENT") return json(response, 404, { error: "Media chunk not found" }); throw error; }
  }
  if (hasChunk) return json(response, 405, { error: "Method not allowed" });
  if (request.method === "GET") {
    const manifest = await mediaManifest(libraryID, mediaID);
    return manifest ? json(response, 200, manifest) : json(response, 404, { error: "Media item not found" });
  }
  if (request.method === "PUT") {
    if (!canWrite(role)) return json(response, 403, { error: "Editor permission required" });
    const payload = await body(request);
    const allowedKind = ["backing-track", "practice-take"].includes(payload.kind);
    if (payload.id !== mediaID || !allowedKind || typeof payload.sourceId !== "string" || payload.sourceId.length > 120 || typeof payload.name !== "string" || payload.name.length > 160 || typeof payload.mimeType !== "string" || payload.mimeType.length > 120 || !payload.mimeType.startsWith("audio/") || !Number.isInteger(payload.sizeBytes) || payload.sizeBytes < 0 || payload.sizeBytes > 250 * 1024 * 1024 || !Number.isInteger(payload.chunks) || payload.chunks < 1 || payload.chunks > 512 || typeof payload.salt !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(payload.salt) || !payload.metadata || typeof payload.metadata !== "object" || Array.isArray(payload.metadata) || typeof payload.metadata.iv !== "string" || !/^[A-Za-z0-9_-]{16}$/.test(payload.metadata.iv) || typeof payload.metadata.ciphertext !== "string" || !/^[A-Za-z0-9_-]{1,45000}$/.test(payload.metadata.ciphertext)) return json(response, 400, { error: "Invalid encrypted media manifest" });
    if (createHash("sha256").update(`${payload.kind}:${payload.sourceId}`).digest("hex") !== mediaID) return json(response, 400, { error: "Media ID does not match its source" });
    if (JSON.stringify(payload.metadata).length > 45_100) return json(response, 400, { error: "Encrypted media metadata is too large" });
    const directory = mediaLibraryDirectory(libraryID);
    let ids = [];
    try { ids = await readdir(directory); } catch (error) { if (error?.code !== "ENOENT") throw error; }
    const existing = (await Promise.all(ids.filter((id) => mediaIdPattern.test(id) && id !== mediaID).map((id) => mediaManifest(libraryID, id)))).filter(Boolean);
    const current = await mediaManifest(libraryID, mediaID);
    const usedBytes = existing.reduce((sum, item) => sum + (Number(item.sizeBytes) || 0), 0);
    if (usedBytes + payload.sizeBytes > MEDIA_QUOTA_BYTES) return json(response, 413, { error: `Encrypted media quota exceeded (${Math.round(MEDIA_QUOTA_BYTES / 1024 / 1024)} MB per library).` });
    const manifest = { id: mediaID, kind: payload.kind, sourceId: payload.sourceId, songId: String(payload.songId ?? "").slice(0, 160), name: payload.name.slice(0, 160), mimeType: payload.mimeType.slice(0, 120), sizeBytes: payload.sizeBytes, chunks: payload.chunks, salt: payload.salt, metadata: payload.metadata, updatedAt: new Date().toISOString(), createdAt: current?.createdAt ?? new Date().toISOString() };
    await mkdir(mediaDirectory(libraryID, mediaID), { recursive: true, mode: 0o700 });
    const target = join(mediaDirectory(libraryID, mediaID), "manifest.json");
    if (current && current.salt !== payload.salt) {
      const names = await readdir(mediaDirectory(libraryID, mediaID));
      await Promise.all(names.filter((name) => /^chunk-\d+\.bin$/.test(name)).map((name) => unlink(join(mediaDirectory(libraryID, mediaID), name))));
    }
    const temporary = `${target}.${randomBytes(6).toString("hex")}.tmp`;
    await writeFile(temporary, JSON.stringify(manifest), { mode: 0o600, flag: "wx" });
    await rename(temporary, target);
    return json(response, 200, manifest);
  }
  if (request.method === "DELETE") {
    if (!canWrite(role)) return json(response, 403, { error: "Editor permission required" });
    await rm(mediaDirectory(libraryID, mediaID), { recursive: true, force: true });
    response.writeHead(204, { "cache-control": "no-store" });
    return response.end();
  }
  return json(response, 405, { error: "Method not allowed" });
}
function setCors(request, response) {
  const origin = request.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader("access-control-allow-origin", origin);
    response.setHeader("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
    response.setHeader("access-control-allow-headers", "Authorization, Content-Type, X-Account-Id");
    response.setHeader("vary", "Origin");
  }
}
function originAllowed(origin, request) {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  try { return new URL(origin).host === request.headers.host; }
  catch { return false; }
}
function newTicket(libraryID, accountID) {
  for (const [key, value] of tickets) if (value.expiresAt <= Date.now()) tickets.delete(key);
  const ticket = randomBytes(32).toString("base64url");
  tickets.set(ticket, { libraryID, accountID, expiresAt: Date.now() + TICKET_TTL_MS });
  return ticket;
}

const server = http.createServer(async (request, response) => {
  setCors(request, response);
  if (request.method === "OPTIONS") {
    if (!originAllowed(request.headers.origin, request)) return json(response, 403, { error: "Origin is not allowed" });
    response.writeHead(204, { "cache-control": "no-store" });
    return response.end();
  }
  try {
    const requestURL = new URL(request.url ?? "/", "http://localhost");
    if (requestURL.pathname === "/community/chords" || requestURL.pathname.startsWith("/community/chords/")) return await communityCatalog.handle(request, response, requestURL, account(request));
    const mediaRoute = request.url?.match(/^\/sync\/([^/?]+)\/media(?:\/([^/?]+))?(?:\/(chunks)(?:\/([^/?]+))?)?(?:\?.*)?$/);
    if (mediaRoute) {
      let mediaLibraryID;
      try { mediaLibraryID = decodeURIComponent(mediaRoute[1]); }
      catch { return json(response, 400, { error: "Invalid library ID" }); }
      if (!identifier.test(mediaLibraryID)) return json(response, 400, { error: "Invalid library ID" });
      const mediaAccountID = account(request);
      if (!mediaAccountID) return json(response, 401, { error: "Valid account ID and access token required" });
      if (mediaRoute[3] === "chunks" && mediaRoute[4] !== undefined && !/^\d{1,3}$/.test(mediaRoute[4])) return json(response, 400, { error: "Invalid media chunk index" });
      return await handleMediaRequest(request, response, mediaLibraryID, mediaAccountID, mediaRoute);
    }
    const route = request.url?.match(/^\/sync\/([^/?]+)(?:\/(ticket|access|presence|time))?(?:\?.*)?$/);
    if (!route) return json(response, 404, { error: "Not found" });
    let libraryID;
    try { libraryID = decodeURIComponent(route[1]); }
    catch { return json(response, 400, { error: "Invalid library ID" }); }
    if (!identifier.test(libraryID)) return json(response, 400, { error: "Invalid library ID" });
    const operation = route[2] ?? "library";
    const record = libraries.get(libraryID);
    const accountID = account(request);
    if (!accountID) return json(response, 401, { error: "Valid account ID and access token required" });

    if (operation === "time" && request.method === "GET") {
      if (!record || !roleFor(record, accountID)) return json(response, 403, { error: "Permission denied" });
      return json(response, 200, { serverTimeMs: Date.now() });
    }

    if (operation === "ticket" && request.method === "POST") {
      if (!record || !roleFor(record, accountID)) return json(response, 403, { error: "Permission denied" });
      return json(response, 200, { ticket: newTicket(libraryID, accountID), expiresInMs: TICKET_TTL_MS });
    }

    if (operation === "access" && request.method === "POST") {
      if (!record) return json(response, 404, { error: "Library not found" });
      if (roleFor(record, accountID) !== "owner") return json(response, 403, { error: "Only the library owner can manage access" });
      const payload = await body(request);
      const memberID = typeof payload.accountId === "string" ? payload.accountId.trim() : "";
      const role = payload.role;
      if (!identifier.test(memberID) || memberID === record.ownerId || !credentials.has(memberID)) return json(response, 400, { error: "Choose a configured collaborator account ID" });
      if (!["viewer", "editor", null].includes(role)) return json(response, 400, { error: "Role must be viewer, editor, or null to remove access" });
      const permissions = { ...(record.permissions ?? {}) };
      if (role === null) delete permissions[memberID];
      else permissions[memberID] = role;
      const updated = { ...record, permissions, updatedAt: new Date().toISOString() };
      libraries.set(libraryID, updated);
      await persist();
      broadcast(libraryID, { type: "library.access-updated", ...updated });
      return json(response, 200, { permissions: updated.permissions, updatedAt: updated.updatedAt });
    }

    if (operation === "presence" && request.method === "POST") {
      if (!record || !roleFor(record, accountID)) return json(response, 403, { error: "Permission denied" });
      const payload = await body(request);
      const sessionID = typeof payload.sessionId === "string" ? payload.sessionId : "";
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(sessionID) || typeof payload.active !== "boolean") return json(response, 400, { error: "A valid session ID and active state are required" });
      const sessions = activePresence.get(libraryID) ?? new Map();
      const rawClock = payload.clock && typeof payload.clock === "object" ? payload.clock : null;
      const clock = rawClock && /^[A-Za-z0-9_-]{8,100}$/.test(String(rawClock.runId ?? "")) && ["running", "paused", "stopped"].includes(rawClock.status)
        ? { runId: String(rawClock.runId), status: rawClock.status, songTitle: String(rawClock.songTitle ?? "Rehearsal").slice(0, 120), songId: typeof rawClock.songId === "string" ? rawClock.songId.slice(0, 100) : undefined, scope: typeof rawClock.scope === "string" ? rawClock.scope.slice(0, 100) : undefined, tempoScale: Number.isFinite(rawClock.tempoScale) ? Math.max(0.5, Math.min(2, Number(rawClock.tempoScale))) : 1, loop: rawClock.loop === true, bpm: Math.max(40, Math.min(240, Math.round(Number(rawClock.bpm) || 100))), beatsPerBar: Math.max(1, Math.min(16, Math.round(Number(rawClock.beatsPerBar) || 4))), meter: /^\d{1,2}\/\d{1,2}$/.test(String(rawClock.meter ?? "")) ? String(rawClock.meter).slice(0, 8) : "4/4", startedAtServerMs: Number.isFinite(rawClock.startedAtServerMs) ? Math.max(0, Number(rawClock.startedAtServerMs)) : undefined, elapsedBeforeStartMs: Math.max(0, Math.min(86_400_000, Math.round(Number(rawClock.elapsedBeforeStartMs) || 0))), updatedAt: typeof rawClock.updatedAt === "string" && Number.isFinite(Date.parse(rawClock.updatedAt)) ? rawClock.updatedAt.slice(0, 40) : new Date().toISOString() }
        : undefined;
      const message = { type: "presence.updated", presence: { sessionId: sessionID, accountId: accountID, active: payload.active, songId: String(payload.songId ?? "").slice(0, 100), songTitle: String(payload.songTitle ?? "Song Builder").slice(0, 120), sectionTitle: String(payload.sectionTitle ?? "").slice(0, 120), measure: Number.isFinite(payload.measure) ? Math.max(1, Math.min(9999, Math.round(payload.measure))) : undefined, trackName: String(payload.trackName ?? "").slice(0, 80), beat: Number.isFinite(payload.beat) ? Math.max(1, Math.min(17, Math.round(payload.beat * 100) / 100)) : undefined, selection: String(payload.selection ?? "").slice(0, 120), clock, updatedAt: new Date().toISOString() } };
      if (payload.active) {
        sessions.set(sessionID, { ...message.presence, updatedAtMs: Date.now() });
        activePresence.set(libraryID, sessions);
      } else {
        sessions.delete(sessionID);
        if (sessions.size) activePresence.set(libraryID, sessions); else activePresence.delete(libraryID);
      }
      broadcast(libraryID, message);
      return json(response, 200, { ok: true });
    }

    if (operation !== "library") return json(response, 405, { error: "Method not allowed" });
    if (request.method === "GET") {
      if (!record) return json(response, 404, { error: "Library not found" });
      if (!roleFor(record, accountID)) return json(response, 403, { error: "Permission denied" });
      return json(response, 200, { ...record, accessRole: roleFor(record, accountID) });
    }
    if (request.method === "POST") {
      const payload = await body(request);
      if (!payload.state || typeof payload.state !== "object" || Array.isArray(payload.state)) return json(response, 400, { error: "Library state is required" });
      let nextRecord = record;
      if (!nextRecord) nextRecord = { libraryID, ownerId: accountID, revision: 0, updatedAt: new Date().toISOString(), permissions: {}, state: payload.state };
      const role = roleFor(nextRecord, accountID);
      if (!canWrite(role)) return json(response, 403, { error: "Editor permission required" });
      if (Number(payload.baseRevision) !== Number(nextRecord.revision)) return json(response, 409, { error: "Revision conflict", current: nextRecord });
      nextRecord = { ...nextRecord, revision: nextRecord.revision + 1, updatedAt: new Date().toISOString(), state: payload.state };
      libraries.set(libraryID, nextRecord);
      await persist();
      broadcast(libraryID, { type: "library.updated", ...nextRecord });
      return json(response, 200, { ...nextRecord, accessRole: roleFor(nextRecord, accountID) });
    }
    return json(response, 405, { error: "Method not allowed" });
  } catch (error) {
    return json(response, Number(error?.statusCode) || 500, { error: Number(error?.statusCode) ? error.message : "Sync request failed" });
  }
});

const websocket = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY_BYTES });
websocket.on("connection", (socket, _request, context) => {
  const set = clients.get(context.libraryID) ?? new Set();
  const client = { socket, accountID: context.accountID };
  set.add(client);
  clients.set(context.libraryID, set);
  const record = libraries.get(context.libraryID);
  socket.send(JSON.stringify({ type: "library.snapshot", ...record, accessRole: roleFor(record, context.accountID) }));
  for (const presence of presenceFor(context.libraryID)) socket.send(JSON.stringify({ type: "presence.updated", presence: { ...presence, active: true } }));
  socket.on("close", () => { set.delete(client); if (!set.size) clients.delete(context.libraryID); });
  socket.on("error", () => socket.close());
});
server.on("upgrade", (request, socket, head) => {
  let url;
  try { url = new URL(request.url ?? "/", "http://localhost"); }
  catch { return socket.destroy(); }
  const match = url.pathname.match(/^\/sync\/([^/]+)\/events$/);
  if (!match) return socket.destroy();
  const origin = request.headers.origin;
  if (!originAllowed(origin, request)) return socket.destroy();
  let libraryID;
  try { libraryID = decodeURIComponent(match[1]); }
  catch { return socket.destroy(); }
  const ticket = url.searchParams.get("ticket") ?? "";
  const grant = tickets.get(ticket);
  tickets.delete(ticket);
  const record = libraries.get(libraryID);
  if (!grant || grant.expiresAt <= Date.now() || grant.libraryID !== libraryID || !record || !roleFor(record, grant.accountID)) return socket.destroy();
  websocket.handleUpgrade(request, socket, head, (client) => websocket.emit("connection", client, request, { libraryID, accountID: grant.accountID }));
});
server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;

await loadStore();
await communityCatalog.load();
server.listen(port, host, () => console.log(`Chord Hero authenticated sync server listening on http://${host}:${port}`));
