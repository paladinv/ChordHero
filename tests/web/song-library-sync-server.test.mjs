import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { createServer } from "node:net";
import WebSocket from "ws";

async function freePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

const tempRoot = await mkdtemp(join(process.cwd(), ".tmp-song-library-clock-test-"));
const ownerToken = "owner-token-0123456789-abcdefghijklmnopqrstuvwxyz";
const viewerToken = "viewer-token-0123456789-abcdefghijklmnopqrstuvwxyz";
let child;
let socket;
try {
  const port = await freePort();
  child = spawn(process.execPath, ["server/syncServer.mjs"], {
    cwd: process.cwd(),
    env: { ...process.env, CHORD_HERO_SYNC_HOST: "127.0.0.1", CHORD_HERO_SYNC_PORT: String(port), CHORD_HERO_SYNC_STORE: join(tempRoot, "store.json"), CHORD_HERO_SYNC_MEDIA_STORE: join(tempRoot, "media"), CHORD_HERO_SYNC_ACCOUNTS: JSON.stringify({ owner: ownerToken, viewer: viewerToken }) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const start = new Promise((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => reject(new Error(`Sync server did not start: ${output}`)), 8000);
    child.stdout.on("data", (chunk) => { output += chunk.toString(); if (output.includes("listening on")) { clearTimeout(timeout); resolve(); } });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    child.once("error", (error) => { clearTimeout(timeout); reject(error); });
    child.once("exit", (code) => { clearTimeout(timeout); reject(new Error(`Sync server exited (${code}): ${output}`)); });
  });
  await start;
  const base = `http://127.0.0.1:${port}`;
  const headers = (accountId, token) => ({ "x-account-id": accountId, authorization: `Bearer ${token}`, "content-type": "application/json" });
  const created = await fetch(`${base}/sync/practice-library`, { method: "POST", headers: headers("owner", ownerToken), body: JSON.stringify({ baseRevision: 0, state: { version: 16 } }) });
  assert.equal(created.status, 200, "owner creates the authenticated shared library");
  const time = await fetch(`${base}/sync/practice-library/time`, { headers: headers("owner", ownerToken) });
  const timeBody = await time.json();
  assert.equal(time.status, 200);
  assert.ok(Math.abs(Date.now() - timeBody.serverTimeMs) < 1000, "authenticated server clock returns current server epoch time");
  assert.equal((await fetch(`${base}/sync/practice-library/time`)).status, 401, "clock calibration rejects unauthenticated callers");
  assert.equal((await fetch(`${base}/sync/practice-library/time`, { headers: headers("viewer", viewerToken) })).status, 403, "clock calibration rejects accounts without library access");

  const authorizedPresence = await fetch(`${base}/sync/practice-library/presence`, { method: "POST", headers: headers("owner", ownerToken), body: JSON.stringify({ sessionId: "clock-session-0001", active: true, songTitle: "Shared practice", clock: { runId: "clock-run-00000001", status: "running", songTitle: "Shared practice", bpm: 900, beatsPerBar: 32, meter: "6/8", startedAtServerMs: Date.now(), elapsedBeforeStartMs: 10_000_000 } }) });
  assert.equal(authorizedPresence.status, 200);

  const ticketResponse = await fetch(`${base}/sync/practice-library/ticket`, { method: "POST", headers: headers("owner", ownerToken) });
  const { ticket } = await ticketResponse.json();
  socket = new WebSocket(`ws://127.0.0.1:${port}/sync/practice-library/events?ticket=${encodeURIComponent(ticket)}`);
  const queuedMessages = [];
  const messageWaiters = [];
  socket.on("message", (data) => {
    const message = JSON.parse(data.toString());
    const waiter = messageWaiters.shift();
    if (waiter) waiter.resolve(message); else queuedMessages.push(message);
  });
  const receive = () => new Promise((resolve, reject) => {
    if (queuedMessages.length) { resolve(queuedMessages.shift()); return; }
    const timeout = setTimeout(() => reject(new Error("Timed out waiting for a rehearsal presence update.")), 3000);
    messageWaiters.push({ resolve: (message) => { clearTimeout(timeout); resolve(message); } });
    socket.once("error", (error) => { clearTimeout(timeout); reject(error); });
  });
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  await receive(); // initial revision snapshot
  const initialPresence = await receive();
  assert.equal(initialPresence.type, "presence.updated");
  assert.equal(initialPresence.presence.clock.bpm, 240, "server clamps shared tempo to its safe range");
  assert.equal(initialPresence.presence.clock.beatsPerBar, 16, "server clamps shared meter count");
  assert.equal(initialPresence.presence.clock.meter, "6/8");

  const viewerPresence = await fetch(`${base}/sync/practice-library/presence`, { method: "POST", headers: headers("viewer", viewerToken), body: JSON.stringify({ sessionId: "clock-session-viewer", active: true }) });
  assert.equal(viewerPresence.status, 403, "a non-member cannot publish rehearsal presence");
  const changed = await fetch(`${base}/sync/practice-library/presence`, { method: "POST", headers: headers("owner", ownerToken), body: JSON.stringify({ sessionId: "clock-session-0002", active: true, clock: { runId: "clock-run-00000002", status: "paused", songTitle: "Next song", bpm: 90, beatsPerBar: 3, meter: "3/4", elapsedBeforeStartMs: 4500 } }) });
  assert.equal(changed.status, 200);
  const update = await receive();
  assert.equal(update.type, "presence.updated", "clock controls are delivered through the authenticated WebSocket");
  assert.equal(update.presence.clock.runId, "clock-run-00000002");
  assert.equal(update.presence.clock.status, "paused");
  console.log("Song Library rehearsal clock sync passed · server-time auth, role checks, bounded clock state, and WebSocket updates.");
} finally {
  if (socket && socket.readyState !== WebSocket.CLOSED) socket.close();
  if (child && child.exitCode === null && !child.killed) {
    child.kill("SIGTERM");
    await new Promise((resolve) => { const timer = setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 2000); child.once("exit", () => { clearTimeout(timer); resolve(); }); });
  }
  await rm(tempRoot, { recursive: true, force: true });
}
