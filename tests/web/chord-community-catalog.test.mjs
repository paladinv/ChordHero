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
  assert.equal((await call("/community/chords", "submitter", "POST", { instrument: "guitar", contributor: "A player", license: "Self-authored", entry: { ...chart, frets: [-1, 3, 2, 0, 1, 1] } })).statusCode, 400, "out-of-formula pitches are rejected before entering human review");
  const created = await call("/community/chords", "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Personal chart", license: "Self-authored", entry: chart });
  assert.equal(created.statusCode, 201);
  const pending = created.payload.entry;
  assert.equal(pending.status, "pending");
  assert.equal(pending.harmonicValidation.status, "pass", "the server validates actual sounding notes, including the named inversion bass");
  assert.equal((await call("/community/chords?status=pending", "student")).payload.entries.length, 0, "other students cannot see pending contributions");
  assert.equal((await call("/community/chords?status=pending", "reviewer1")).payload.entries.length, 1, "configured reviewers can see pending contributions");
  assert.equal((await call(`/community/chords/${pending.id}/reviews`, "submitter", "POST", { decision: "approve" })).statusCode, 403, "authors cannot approve their own entries");
  assert.equal((await call(`/community/chords/${pending.id}/reviews`, "reviewer1", "POST", { decision: "approve", note: "Shape checked" })).payload.entry.status, "pending", "one approval is not enough when quorum is two");
  assert.equal((await call(`/community/chords/${pending.id}/reviews`, "reviewer2", "POST", { decision: "approve", note: "Pitches confirmed" })).payload.entry.status, "published");
  assert.equal((await call("/community/chords", "student")).payload.entries.length, 1, "published charts become searchable");
  assert.equal("submitterAccountId" in (await call(`/community/chords/${pending.id}`, "student")).payload.entry, false, "public records do not disclose account identifiers");
  const playTest = await call(`/community/chords/${pending.id}/playability`, "player-one", "POST", { instrument: "guitar", tuning: chart.tuning, capo: 0, result: "playable", note: "Private setup note" });
  assert.equal(playTest.statusCode, 200, "a player can record an instrument-specific community play test");
  assert.deepEqual(playTest.payload.entry.playabilitySummary.setups[0], { instrument: "guitar", tuning: chart.tuning, capo: 0, total: 1, playable: 1, difficult: 0, uncertain: 0 });
  assert.equal(JSON.stringify((await call(`/community/chords/${pending.id}`, "student")).payload.entry).includes("Private setup note"), false, "private play-test notes never enter public responses");
  const otherPlayTest = await call(`/community/chords/${pending.id}/playability`, "player-two", "POST", { instrument: "guitar", tuning: chart.tuning, capo: 0, result: "difficult" });
  assert.deepEqual([otherPlayTest.payload.entry.playabilitySummary.total, otherPlayTest.payload.entry.playabilitySummary.difficult], [2, 1], "public aggregates distinguish playable and difficult reports");
  assert.equal((await call(`/community/chords/${pending.id}/playability`, "player-two", "POST", { instrument: "guitar", tuning: ["E"], capo: 0, result: "playable" })).statusCode, 400, "play tests reject tunings with the wrong string count");
  const updatedPlayTest = await call(`/community/chords/${pending.id}/playability`, "player-two", "POST", { instrument: "guitar", tuning: chart.tuning, capo: 0, result: "uncertain" });
  assert.equal(updatedPlayTest.payload.entry.playabilitySummary.total, 2, "a player's repeated test updates their setup result instead of inflating counts");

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
  const revised = await call(`/community/chords/${correctionEntry.id}/versions`, "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Corrected fingering", license: "Self-authored", entry: { ...chart, name: "C revised", frets: [-1, 3, 2, 0, 1, 3] } });
  correctionEntry = revised.payload.entry;
  assert.equal(correctionEntry.status, "pending");
  assert.equal(correctionEntry.version, 2, "resubmitting a pending candidate does not consume a published version number");
  assert.equal(correctionEntry.reviewSummary.approvals, 0, "resubmission resets reviewer quorum");
  assert.equal((await call(`/community/chords/${pending.id}/versions`, "student")).payload.entries.length, 1, "unapproved changes stay private in version history");
  await call(`/community/chords/${correctionEntry.id}/reviews`, "reviewer1", "POST", { decision: "approve" });
  await call(`/community/chords/${correctionEntry.id}/reviews`, "reviewer2", "POST", { decision: "approve" });
  const secondCorrection = await call(`/community/chords/${correctionEntry.id}/versions`, "submitter", "POST", { instrument: "guitar", contributor: "A player", source: "Second correction", license: "Self-authored", entry: { ...chart, name: "C final", frets: [-1, 3, 2, 0, 1, 3] } });
  const finalVersion = secondCorrection.payload.entry;
  await call(`/community/chords/${finalVersion.id}/reviews`, "reviewer1", "POST", { decision: "approve" });
  await call(`/community/chords/${finalVersion.id}/reviews`, "reviewer2", "POST", { decision: "approve" });
  assert.equal((await call(`/community/chords/${pending.id}`, "student")).statusCode, 404, "older published shape is superseded after correction approval");
  const updates = (await call(`/community/chords/updates?since=${encodeURIComponent(checkedAt)}`, "student")).payload;
  assert.equal(updates.entries.at(-1).id, finalVersion.id, "following the first published chart surfaces later corrections in its lineage");
  assert.equal((await call("/community/chords/follows", "student")).payload.ids[0], pending.id);
  assert.equal((await call(`/community/chords/${finalVersion.id}/versions`, "student")).payload.entries.length, 3, "version history includes the complete published lineage");

  const alternateShape = { ...chart, name: "C/E", frets: [0, 3, 2, 0, 1, 0] };
  const nonDuplicate = await call("/community/chords", "submitter3", "POST", { instrument: "guitar", contributor: "Another player", source: "Personal chart", license: "Self-authored", entry: alternateShape });
  await call(`/community/chords/${nonDuplicate.payload.entry.id}/reviews`, "reviewer1", "POST", { decision: "approve" });
  await call(`/community/chords/${nonDuplicate.payload.entry.id}/reviews`, "reviewer2", "POST", { decision: "approve" });

  const issue = await call("/community/chords/reports", "student", "POST", { chordId: "c-major-open", category: "soundsWrong", note: "The first string seems a semitone high.", tuning: "Standard", capo: 2, partialCapo: [1, 0, 0, 0, 0, 0] });
  assert.equal(issue.statusCode, 201, "an explicit user action can send a bounded chart issue report to the shared queue");
  const issueId = issue.payload.report.id;
  assert.equal((await call("/community/chords/reports", "student")).payload.reports.length, 1, "report submitters can view their own queue record");
  assert.equal((await call("/community/chords/reports", "another-student")).payload.reports.length, 0, "other students cannot read private reports");
  assert.equal((await call("/community/chords/reports", "reviewer1")).payload.reports.length, 1, "reviewers can view the issue queue");
  assert.equal((await call(`/community/chords/reports/${issueId}`, "reviewer1", "POST", { decision: "resolved", note: "Pitch map checked" })).payload.report.status, "resolved");

  const rightsClaim = await call(`/community/chords/${finalVersion.id}/claims`, "student", "POST", { category: "rights", note: "I own this chart and request a rights review." });
  assert.equal(rightsClaim.payload.entry.status, "rights-review", "rights claims immediately place the record on a public-browsing hold");
  assert.equal((await call("/community/chords", "another-student")).payload.entries.some((item) => item.id === finalVersion.id), false);
  const claim = rightsClaim.payload.entry.claims?.at?.(-1) ?? (await call(`/community/chords/${finalVersion.id}`, "reviewer1")).payload.entry.claims.at(-1);
  assert.equal((await call(`/community/chords/${finalVersion.id}/claims/${claim.id}`, "reviewer1", "POST", { decision: "restore" })).payload.entry.status, "published", "reviewers can resolve a rights claim by restoring the chart");

  const duplicate = await call("/community/chords", "submitter2", "POST", { instrument: "guitar", contributor: "Another player", source: "Personal chart", license: "Self-authored", entry: { ...chart, name: "C alternate", frets: [-1, 3, 2, 0, 1, 3] } });
  const duplicateRecord = duplicate.payload.entry;
  await call(`/community/chords/${duplicateRecord.id}/reviews`, "reviewer1", "POST", { decision: "approve" });
  await call(`/community/chords/${duplicateRecord.id}/reviews`, "reviewer2", "POST", { decision: "approve" });
  await call(`/community/chords/${duplicateRecord.id}/claims`, "student", "POST", { category: "duplicate", note: "This is the same fret pattern as another published chart." });
  const duplicateClaimId = (await call(`/community/chords/${duplicateRecord.id}`, "reviewer1")).payload.entry.claims.at(-1).id;
  const badMerge = await call(`/community/chords/${duplicateRecord.id}/claims/${duplicateClaimId}`, "reviewer1", "POST", { decision: "merge", mergeIntoId: nonDuplicate.payload.entry.id });
  assert.equal(badMerge.statusCode, 400, "a duplicate merge cannot target a different fret pattern");
  const merged = await call(`/community/chords/${duplicateRecord.id}/claims/${duplicateClaimId}`, "reviewer1", "POST", { decision: "merge", mergeIntoId: finalVersion.id });
  assert.equal(merged.payload.entry.status, "merged", "reviewer-approved exact duplicates remain as linked historical records");
  assert.equal(merged.payload.entry.mergedIntoId, finalVersion.id);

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
  const incomplete = await call("/community/chords", "incomplete-player", "POST", { instrument: "guitar", contributor: "A player", source: "Partial shell", license: "Self-authored", entry: { ...chart, frets: [-1, 3, 2, -1, 1, 0] } });
  assert.equal(incomplete.payload.entry.harmonicValidation.status, "incomplete", "valid partial voicings are accepted but clearly flagged for reviewer inspection");
  assert.equal((await call("/community/chords/reports", "student", "POST", { chordId: "not-a-chart", category: "soundsWrong", note: "This chart should not be accepted.", tuning: "Standard", capo: 0 })).statusCode, 400, "issue reports must reference a known bundled chart");
  console.log("Chord community catalog passed: private review queue, requested revisions, quorum publication, version lineage, follows, updates, and persistence.");
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}
