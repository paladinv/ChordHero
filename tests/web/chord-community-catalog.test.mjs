import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createCommunityCatalog } from "../../server/communityCatalog.mjs";

const tempRoot = await mkdtemp(join(process.cwd(), ".tmp-chord-community-test-"));
const response = () => ({ statusCode: 0, payload: null });
const json = (target, status, payload) => { target.statusCode = status; target.payload = payload; return payload; };
const readBody = async (request) => request.bodyValue ?? {};
const catalog = createCommunityCatalog({ storePath: join(tempRoot, "community.json"), reviewerIds: ["reviewer1", "reviewer2"], approvalsRequired: 2, readBody, json });
const call = async (path, accountId = "student", method = "GET", bodyValue) => {
  const target = response();
  const request = { method, bodyValue };
  await catalog.handle(request, target, new URL(path, "http://local.test"), accountId);
  return target;
};

try {
  await catalog.load();
  assert.equal(await catalog.handle({ method: "GET" }, response(), new URL("/community/chords-elsewhere", "http://local.test"), "student"), false, "near-match routes are not captured by the chart API");
  assert.equal((await call("/community/chords", null)).statusCode, 401, "community catalog is never anonymous");
  assert.equal((await call("/community/chords", "submitter", "POST", { instrument: "guitar", contributor: "A player", entry: { name: "C", root: "C", quality: "major", frets: [0], tuning: ["E"], fingers: [null], capo: 0 } })).statusCode, 400, "malformed charts cannot enter the review queue");

  const chart = { name: "C", root: "C", quality: "major", qualityLabel: "Major", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null], tuning: ["E", "A", "D", "G", "B", "E"], capo: 0, instrument: "guitar" };
  const created = await call("/community/chords", "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Personal chart", license: "Self-authored", entry: chart });
  assert.equal(created.statusCode, 201);
  const pending = created.payload.entry;
  assert.equal(pending.status, "pending");
  assert.equal((await call("/community/chords?status=pending", "student")).payload.entries.length, 0, "other students cannot see pending contributions");
  assert.equal((await call("/community/chords?status=pending", "reviewer1")).payload.entries.length, 1, "configured reviewers can see pending contributions");
  assert.equal((await call(`/community/chords/${pending.id}/reviews`, "submitter", "POST", { decision: "approve" })).statusCode, 403, "authors cannot approve their own entries");
  assert.equal((await call(`/community/chords/${pending.id}/reviews`, "reviewer1", "POST", { decision: "approve", note: "Shape checked" })).payload.entry.status, "pending", "one approval is not enough when quorum is two");
  assert.equal((await call(`/community/chords/${pending.id}/reviews`, "reviewer2", "POST", { decision: "approve", note: "Pitches confirmed" })).payload.entry.status, "published");
  assert.equal((await call("/community/chords", "student")).payload.entries.length, 1, "published charts become searchable");
  assert.equal("submitterAccountId" in (await call(`/community/chords/${pending.id}`, "student")).payload.entry, false, "public records do not disclose account identifiers");

  assert.equal((await call(`/community/chords/${pending.id}/follow`, "student", "POST", { following: true })).statusCode, 200);
  const checkedAt = new Date().toISOString();
  assert.equal((await call(`/community/chords/updates?since=${encodeURIComponent(checkedAt)}`, "student")).payload.entries.length, 0, "update feed is quiet when no followed chart has changed");
  const correction = await call(`/community/chords/${pending.id}/versions`, "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Corrected fingering", license: "Self-authored", entry: { ...chart, name: "C revised", frets: [-1, 3, 2, 0, 1, 3] } });
  assert.equal(correction.statusCode, 201, "corrections are submitted as new versions");
  let correctionEntry = correction.payload.entry;
  assert.equal(correctionEntry.version, 2);
  const requested = await call(`/community/chords/${correctionEntry.id}/reviews`, "reviewer1", "POST", { decision: "changes-requested", note: "Check the high string" });
  assert.equal(requested.payload.entry.status, "changes-requested");
  assert.equal((await call(`/community/chords/${correctionEntry.id}/versions`, "another-student", "POST", { instrument: "guitar", contributor: "Other", license: "Self-authored", entry: chart })).statusCode, 409, "only the submission author can revise requested changes");
  const revised = await call(`/community/chords/${correctionEntry.id}/versions`, "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Corrected fingering", license: "Self-authored", entry: { ...chart, name: "C revised", frets: [-1, 3, 2, 0, 1, 2] } });
  correctionEntry = revised.payload.entry;
  assert.equal(correctionEntry.status, "pending");
  assert.equal(correctionEntry.version, 2, "resubmitting a pending candidate does not consume a published version number");
  assert.equal(correctionEntry.reviewSummary.approvals, 0, "resubmission resets reviewer quorum");
  assert.equal((await call(`/community/chords/${pending.id}/versions`, "student")).payload.entries.length, 1, "unapproved changes stay private in version history");
  await call(`/community/chords/${correctionEntry.id}/reviews`, "reviewer1", "POST", { decision: "approve" });
  await call(`/community/chords/${correctionEntry.id}/reviews`, "reviewer2", "POST", { decision: "approve" });
  const secondCorrection = await call(`/community/chords/${correctionEntry.id}/versions`, "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Second correction", license: "Self-authored", entry: { ...chart, name: "C final", frets: [-1, 3, 2, 0, 1, 1] } });
  const finalVersion = secondCorrection.payload.entry;
  await call(`/community/chords/${finalVersion.id}/reviews`, "reviewer1", "POST", { decision: "approve" });
  await call(`/community/chords/${finalVersion.id}/reviews`, "reviewer2", "POST", { decision: "approve" });
  assert.equal((await call(`/community/chords/${pending.id}`, "student")).statusCode, 404, "older published shape is superseded after correction approval");
  const updates = (await call(`/community/chords/updates?since=${encodeURIComponent(checkedAt)}`, "student")).payload;
  assert.equal(updates.entries.at(-1).id, finalVersion.id, "following the first published chart surfaces later corrections in its lineage");
  assert.equal((await call("/community/chords/follows", "student")).payload.ids[0], pending.id);
  assert.equal((await call(`/community/chords/${finalVersion.id}/versions`, "student")).payload.entries.length, 3, "version history includes the complete published lineage");

  const restartedCatalog = createCommunityCatalog({ storePath: join(tempRoot, "community.json"), reviewerIds: ["reviewer1", "reviewer2"], approvalsRequired: 2, readBody, json });
  await restartedCatalog.load();
  const persisted = response();
  await restartedCatalog.handle({ method: "GET" }, persisted, new URL("/community/chords", "http://local.test"), "student");
  assert.equal(persisted.payload.entries[0].id, finalVersion.id, "published charts and follows persist across service restarts");
  assert.equal((await call(`/community/chords/${pending.id}/follow`, "student", "POST", { following: false })).statusCode, 200, "old follows can be removed after a chart is superseded");
  const unreviewedCatalog = createCommunityCatalog({ storePath: join(tempRoot, "no-reviewers", "community.json"), readBody, json });
  await unreviewedCatalog.load();
  const unavailable = response();
  await unreviewedCatalog.handle({ method: "POST", bodyValue: {} }, unavailable, new URL("/community/chords", "http://local.test"), "submitter");
  assert.equal(unavailable.statusCode, 503, "submissions stay disabled until the moderator quorum exists");
  console.log("Chord community catalog passed: private review queue, requested revisions, quorum publication, version lineage, follows, updates, and persistence.");
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}
