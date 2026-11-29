"use client";

import { useEffect, useState } from "react";
import type { ChordCatalogPackEntry } from "../lib/chordLibraryNewTools";
import InstrumentVoicingDiagram from "./InstrumentVoicingDiagram";

type CommunityClaim = { id: string; category: "rights" | "duplicate" | "incorrect"; note: string; createdAt: string; resolvedAt: string; decision: string };
type PlayabilitySummary = { total: number; playable: number; difficult: number; uncertain: number; setups: Array<{ instrument: string; tuning: string[]; capo: number; total: number; playable: number; difficult: number; uncertain: number }> };
type CommunityRecord = { id: string; entry: ChordCatalogPackEntry; instrument: string; contributor: string; source: string; sourceUrl: string; license: string; status: string; createdAt: string; updatedAt: string; version: number; supersedesId: string; mergedIntoId: string; isMine: boolean; canReview: boolean; canModerate: boolean; canClaim: boolean; claims?: CommunityClaim[]; claimsSummary: { count: number; latestCategory: string; latestNote: string }; harmonicValidation: { status: string; missing: string[]; extra: string[]; bass: string; message: string } | null; playabilitySummary?: PlayabilitySummary; reviewSummary: { approvals: number; requiredApprovals: number; latestDecision: string; latestNote: string } };
type CommunityReport = { id: string; chordId: string; category: string; note: string; tuning: string; capo: number; partialCapo: number[]; status: string; createdAt: string; resolution: string; isMine: boolean };
type CommunityResponse = { entries: CommunityRecord[]; reports?: CommunityReport[]; reviewer?: boolean; requiredApprovals?: number; reviewersConfigured?: number; total?: number };
const LAST_CHECK_PREFIX = "chord-hero-community-last-check-v1:";

async function communityRequest<T>(baseURL: string, accountId: string, token: string, path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(`${baseURL.replace(/\/+$/, "")}/community/chords${path}`, {
    method,
    headers: { "x-account-id": accountId, authorization: `Bearer ${token}`, ...(data === undefined ? {} : { "content-type": "application/json" }) },
    cache: "no-store",
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `Community service returned ${response.status}.`);
  return result as T;
}

function CommunityPlayabilityForm({ record, baseURL, accountId, token, onUpdate }: { record: CommunityRecord; baseURL: string; accountId: string; token: string; onUpdate: (entry: CommunityRecord) => void }) {
  const [tuning, setTuning] = useState(record.entry.tuning.join(" "));
  const [capo, setCapo] = useState(record.entry.capo);
  const [result, setResult] = useState<"playable" | "difficult" | "uncertain">("playable");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const summary = record.playabilitySummary;
  const setupLabel = (setup: PlayabilitySummary["setups"][number]) => `${setup.instrument} · ${setup.tuning.join(" ")} · capo ${setup.capo}`;
  const submit = async () => {
    const notes = tuning.trim().split(/[\s,]+/).filter(Boolean);
    setBusy(true);
    try {
      const response = await communityRequest<{ entry: CommunityRecord }>(baseURL, accountId, token, `/${record.id}/playability`, "POST", { instrument: record.instrument, tuning: notes, capo, result, note });
      onUpdate(response.entry);
      setStatus("Play test saved for this instrument setup. It is self-reported, not a chart certification.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save play test."); }
    finally { setBusy(false); }
  };
  return <details className="community-playability">
    <summary>Community play tests{summary?.total ? ` · ${summary.total}` : ""}</summary>
    <p className="muted">Player reports help compare setup-specific playability; they are self-reported and do not certify a chart.</p>
    {summary?.total ? <><p>{summary.playable} playable · {summary.difficult} difficult · {summary.uncertain} unsure</p><ul>{summary.setups.slice(0, 6).map((setup, index) => <li key={`${setup.instrument}-${setup.tuning.join("")}-${setup.capo}-${index}`}>{setupLabel(setup)}: {setup.playable} playable, {setup.difficult} difficult, {setup.uncertain} unsure</li>)}</ul></> : <p className="muted">No play tests yet.</p>}
    <div className="library-compact-controls"><label>Test tuning<input value={tuning} maxLength={40} onChange={(event) => setTuning(event.target.value)} aria-label={`Test tuning for ${record.entry.name}`} placeholder="E A D G B E"/></label><label>Capo fret<input type="number" min={0} max={24} value={capo} onChange={(event) => setCapo(Math.max(0, Math.min(24, Number(event.target.value) || 0)))}/></label><label>How did it feel?<select value={result} onChange={(event) => setResult(event.target.value as typeof result)}><option value="playable">Playable</option><option value="difficult">Difficult</option><option value="uncertain">Could not tell</option></select></label></div>
    <label>Optional private note<textarea value={note} maxLength={250} rows={2} onChange={(event) => setNote(event.target.value)} placeholder="This note is not shown in public summaries."/></label>
    <button className="btn" type="button" disabled={busy || !tuning.trim()} onClick={() => void submit()}>{busy ? "Saving play test…" : "Submit play test"}</button>
    {status ? <p role="status" aria-live="polite">{status}</p> : null}
  </details>;
}

export default function ChordCommunityPanel({ enabled, baseURL, accountId, token, candidateEntry }: { enabled: boolean; baseURL: string; accountId: string; token: string; candidateEntry: ChordCatalogPackEntry }) {
  const [entries, setEntries] = useState<CommunityRecord[]>([]);
  const [versionHistory, setVersionHistory] = useState<Record<string, CommunityRecord[]>>({});
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [updates, setUpdates] = useState<CommunityRecord[]>([]);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [instrument, setInstrument] = useState("all");
  const [contributor, setContributor] = useState("");
  const [source, setSource] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [license, setLicense] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [claimCategory, setClaimCategory] = useState<"rights" | "duplicate" | "incorrect">("incorrect");
  const [claimNote, setClaimNote] = useState("");
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
  const [isReviewer, setIsReviewer] = useState(false);
  const [requiredApprovals, setRequiredApprovals] = useState(2);
  const [reviewersConfigured, setReviewersConfigured] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchDraft.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    if (!enabled || !baseURL || !accountId || !token || followedIds.length === 0) return;
    let active = true;
    const reload = async () => {
      try {
        const params = new URLSearchParams({ limit: "40" });
        if (search) params.set("q", search);
        if (instrument !== "all") params.set("instrument", instrument);
        const [visible, pending, follows] = await Promise.all([
          communityRequest<CommunityResponse>(baseURL, accountId, token, `?${params.toString()}`),
          communityRequest<CommunityResponse>(baseURL, accountId, token, `?status=pending&limit=40`),
          communityRequest<{ ids: string[] }>(baseURL, accountId, token, "/follows"),
        ]);
        if (!active) return;
        const merged = new Map<string, CommunityRecord>();
        [...visible.entries, ...pending.entries].forEach((item) => merged.set(item.id, item));
        setEntries([...merged.values()]);
        setFollowedIds(follows.ids);
        setIsReviewer(visible.reviewer === true || pending.reviewer === true);
        setRequiredApprovals(visible.requiredApprovals ?? 2);
        setReviewersConfigured(visible.reviewersConfigured ?? 0);
        if (visible.reviewer === true || pending.reviewer === true) {
          const reportQueue = await communityRequest<{ reports: CommunityReport[] }>(baseURL, accountId, token, "/reports");
          if (active) setReports(reportQueue.reports);
        } else setReports([]);
      } catch (error) { if (active) setStatus(error instanceof Error ? error.message : "Could not load the community catalog."); }
    };
    void reload();
    return () => { active = false; };
  }, [accountId, baseURL, enabled, instrument, search, token]);

  useEffect(() => {
    if (!enabled || !baseURL || !accountId || !token) return;
    let active = true;
    const updateCheck = async () => {
      const key = `${LAST_CHECK_PREFIX}${accountId}`;
      try {
        const since = localStorage.getItem(key);
        const result = await communityRequest<{ checkedAt: string; entries: CommunityRecord[] }>(baseURL, accountId, token, `/updates?since=${encodeURIComponent(since ?? "1970-01-01T00:00:00.000Z")}`);
        if (!active) return;
        setUpdates(result.entries);
        localStorage.setItem(key, result.checkedAt);
      } catch (error) { if (active) setStatus(error instanceof Error ? error.message : "Could not check followed chart updates."); }
    };
    void updateCheck();
    const timer = window.setInterval(() => void updateCheck(), 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [accountId, baseURL, enabled, followedIds.length, token]);

  const currentInstrument = candidateEntry.instrument ?? (candidateEntry.frets.length === 6 ? "guitar" : "");
  const canShare = Boolean(currentInstrument && contributor.trim() && license.trim() && rightsConfirmed && reviewersConfigured >= requiredApprovals && candidateEntry.frets.length >= 4 && candidateEntry.frets.length <= 7);
  const payload = { entry: { ...candidateEntry, instrument: currentInstrument }, instrument: currentInstrument, contributor: contributor.trim(), source: source.trim(), sourceUrl: sourceUrl.trim(), license: license.trim() };

  const withBusy = async (action: () => Promise<void>) => {
    setBusy(true);
    try { await action(); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Community request failed."); }
    finally { setBusy(false); }
  };

  const submit = () => withBusy(async () => {
    if (!canShare) { setStatus("Confirm that you have permission to share this chart and provide contributor and license details."); return; }
    await communityRequest(baseURL, accountId, token, "", "POST", payload);
    setStatus("Contribution submitted for human review. It is not in the published catalog yet.");
    setRightsConfirmed(false);
    const result = await communityRequest<CommunityResponse>(baseURL, accountId, token, "?status=pending&limit=40");
    setEntries(result.entries);
  });

  const proposeCorrection = (record: CommunityRecord) => withBusy(async () => {
    if (!canShare) { setStatus("Confirm sharing permission and attribution before submitting a correction."); return; }
    if (record.instrument !== currentInstrument || record.entry.root !== candidateEntry.root || record.entry.quality !== candidateEntry.quality) { setStatus("Corrections must retain the same instrument, root, and chord quality."); return; }
    await communityRequest(baseURL, accountId, token, `/${record.id}/versions`, "POST", payload);
    setStatus(`Version ${record.version + 1} submitted for review. The currently published chart remains available until approval.`);
    const result = await communityRequest<CommunityResponse>(baseURL, accountId, token, "?status=pending&limit=40");
    setEntries(result.entries);
  });

  const reviseSubmission = (record: CommunityRecord) => withBusy(async () => {
    if (!record.isMine || record.status !== "changes-requested") { setStatus("Only your own changes-requested submission can be revised here."); return; }
    if (!canShare) { setStatus("Confirm sharing permission and attribution before resubmitting the correction."); return; }
    if (record.instrument !== currentInstrument || record.entry.root !== candidateEntry.root || record.entry.quality !== candidateEntry.quality) { setStatus("A revised chart must keep the same instrument, root, and chord quality."); return; }
    await communityRequest(baseURL, accountId, token, `/${record.id}/versions`, "POST", payload);
    setStatus("Revised submission returned to human review; existing reviewer decisions were cleared.");
    const result = await communityRequest<CommunityResponse>(baseURL, accountId, token, "?status=pending&limit=40");
    setEntries(result.entries);
  });

  const toggleFollow = (record: CommunityRecord) => withBusy(async () => {
    const following = !followedIds.includes(record.id);
    const result = await communityRequest<{ ids: string[] }>(baseURL, accountId, token, `/${record.id}/follow`, "POST", { following });
    setFollowedIds(result.ids);
    setStatus(following ? `Following ${record.entry.name}; approved corrections will appear here.` : `Stopped following ${record.entry.name}.`);
  });

  const loadVersionHistory = (record: CommunityRecord) => withBusy(async () => {
    const result = await communityRequest<{ entries: CommunityRecord[] }>(baseURL, accountId, token, `/${record.id}/versions`);
    setVersionHistory((current) => ({ ...current, [record.id]: result.entries }));
  });

  const review = (record: CommunityRecord, decision: "approve" | "changes-requested" | "reject") => withBusy(async () => {
    const result = await communityRequest<{ entry: CommunityRecord }>(baseURL, accountId, token, `/${record.id}/reviews`, "POST", { decision, note: reviewNotes[record.id] ?? "" });
    setEntries((current) => current.map((item) => item.id === record.id ? result.entry : item));
    setStatus(decision === "approve" && result.entry.status === "published" ? "Reviewer quorum reached. Chart version is now published." : `Review recorded: ${result.entry.reviewSummary.approvals}/${result.entry.reviewSummary.requiredApprovals} approvals.`);
  });

  const submitClaim = (record: CommunityRecord) => withBusy(async () => {
    if (claimNote.trim().length < 8) { setStatus("Add a short explanation of at least eight characters for the claim."); return; }
    const result = await communityRequest<{ entry: CommunityRecord }>(baseURL, accountId, token, `/${record.id}/claims`, "POST", { category: claimCategory, note: claimNote.trim() });
    setEntries((current) => current.map((item) => item.id === record.id ? result.entry : item));
    setClaimNote("");
    setStatus(claimCategory === "rights" ? "Rights claim submitted; the chart is held from public browsing pending review." : "Moderation claim submitted for human review.");
  });

  const resolveClaim = (record: CommunityRecord, claim: CommunityClaim, decision: "dismiss" | "restore" | "remove" | "merge") => withBusy(async () => {
    const result = await communityRequest<{ entry: CommunityRecord }>(baseURL, accountId, token, `/${record.id}/claims/${claim.id}`, "POST", { decision, mergeIntoId: mergeTargets[record.id], note: reviewNotes[record.id] ?? "" });
    setEntries((current) => current.map((item) => item.id === record.id ? result.entry : item));
    setStatus(decision === "merge" ? `Duplicate retained as a historical record and merged into ${result.entry.mergedIntoId}.` : `Moderation claim ${decision}ed; chart status is ${result.entry.status}.`);
  });

  const resolveReport = (report: CommunityReport, decision: "resolved" | "dismissed") => withBusy(async () => {
    const result = await communityRequest<{ report: CommunityReport }>(baseURL, accountId, token, `/reports/${report.id}`, "POST", { decision, note: reviewNotes[report.id] ?? "" });
    setReports((current) => current.map((item) => item.id === report.id ? result.report : item));
    setStatus(`Issue report ${decision}.`);
  });

  const checkUpdates = () => withBusy(async () => {
    const key = `${LAST_CHECK_PREFIX}${accountId}`;
    const since = localStorage.getItem(key);
    const result = await communityRequest<{ checkedAt: string; entries: CommunityRecord[] }>(baseURL, accountId, token, `/updates?since=${encodeURIComponent(since ?? "1970-01-01T00:00:00.000Z")}`);
    localStorage.setItem(key, result.checkedAt); setUpdates(result.entries);
    setStatus(result.entries.length ? `${result.entries.length} followed chart update${result.entries.length === 1 ? "" : "s"} found.` : "No new followed-chart updates.");
  });

  if (!baseURL || !accountId || !token) return <section className="community-catalog-card"><h4>Shared reviewed catalog</h4><p className="muted">Connect the configured profile-sync account to browse or contribute. The access token stays in memory and is used only for authenticated requests.</p></section>;

  return <section className="community-catalog-card" aria-labelledby="community-catalog-title">
    <div className="library-section-heading"><div><span className="label">Shared, reviewed charts</span><h4 id="community-catalog-title">Community catalog</h4></div><button className="btn ghost" type="button" disabled={busy} onClick={checkUpdates}>Check followed updates</button></div>
    <p className="muted">Submissions are private until approved by {requiredApprovals} reviewer{requiredApprovals === 1 ? "" : "s"}. {reviewersConfigured < requiredApprovals ? "The server has not configured enough reviewers, so contributions are paused." : `${reviewersConfigured} reviewer account${reviewersConfigured === 1 ? " is" : "s are"} configured.`} Published corrections create a new version; the old shape is preserved until review succeeds.</p>
    <div className="community-search-row"><label>Search published charts<input value={searchDraft} maxLength={100} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Chord, source, or contributor"/></label><label>Instrument<select value={instrument} onChange={(event) => setInstrument(event.target.value)}><option value="all">All instruments</option>{["guitar", "ukulele", "baritone-guitar", "seven-string", "mandolin", "banjo", "bass", "five-string-bass"].map((value) => <option key={value}>{value}</option>)}</select></label></div>
    {updates.length ? <aside className="community-update-notice" role="status"><strong>{updates.length} followed chart update{updates.length === 1 ? "" : "s"}</strong><ul>{updates.slice(0, 8).map((record) => <li key={record.id}>{record.entry.name} · version {record.version} · {record.contributor}</li>)}</ul></aside> : null}
    {status ? <p role="status" aria-live="polite">{status}</p> : null}
    {isReviewer ? <details className="community-review-queue"><summary>Shared chart issue queue · {reports.filter((report) => report.status === "open").length} open</summary>{reports.length ? <ul>{reports.map((report) => <li key={report.id}><strong>{report.category} · {report.chordId}</strong><span>{report.note} · {report.tuning}, capo {report.capo}{report.partialCapo?.some(Boolean) ? ` · partial capo ${report.partialCapo.join(" ")}` : ""}</span><small>{report.status === "open" ? "Awaiting reviewer" : `${report.status} · ${report.resolution}`}</small>{report.status === "open" ? <div className="community-review-controls"><label>Reviewer note<textarea maxLength={500} rows={2} value={reviewNotes[report.id] ?? ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [report.id]: event.target.value }))}/></label><div className="chip-row"><button className="btn" type="button" disabled={busy} onClick={() => void resolveReport(report, "resolved")}>Resolve</button><button className="btn ghost" type="button" disabled={busy} onClick={() => void resolveReport(report, "dismissed")}>Dismiss</button></div></div> : null}</li>)}</ul> : <p className="muted">No submitted issue reports are visible.</p>}</details> : null}
    <details className="community-share-form"><summary>Submit the current transcribed chart</summary><p>Share only charts you authored or have permission to contribute. A license/permission statement is required; review does not certify copyright ownership.</p>
      <div className="library-compact-controls"><label>Contributor<input maxLength={80} value={contributor} onChange={(event) => setContributor(event.target.value)} placeholder="Name or handle"/></label><label>Source<input maxLength={200} value={source} onChange={(event) => setSource(event.target.value)} placeholder="Book, teacher, or self-authored"/></label><label>Source URL<input type="url" maxLength={300} value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://…"/></label><label>License / permission<input maxLength={120} value={license} onChange={(event) => setLicense(event.target.value)} placeholder="e.g. Self-authored or CC BY 4.0"/></label></div>
      <label className="community-rights-confirmation"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)}/> I have permission to share this chart and the attribution/license details are accurate.</label>
      <button className="btn primary" type="button" disabled={busy || !canShare} onClick={submit}>Submit for review</button>
    </details>
    <div className="community-record-list" aria-label="Community chart results">
      {entries.map((record) => <article key={record.id} className={`community-record status-${record.status}`}>
        <div className="community-record-heading"><strong>{record.entry.name} · {record.entry.qualityLabel}</strong><span>{record.instrument} · version {record.version} · {record.status}</span></div>
        <InstrumentVoicingDiagram voicing={{ frets: record.entry.frets }} tuning={record.entry.tuning} label={record.entry.name}/>
        {record.status === "published" ? <CommunityPlayabilityForm key={record.id} record={record} baseURL={baseURL} accountId={accountId} token={token} onUpdate={(updated) => setEntries((current) => current.map((item) => item.id === updated.id ? updated : item))}/> : null}
        <p className="muted">{record.entry.tuning.join(" ")} · capo {record.entry.capo} · {record.contributor} · {record.license}</p>
        {record.harmonicValidation ? <p className={`community-harmonic-check is-${record.harmonicValidation.status}`}><strong>Automated pitch check: {record.harmonicValidation.status}</strong> · {record.harmonicValidation.message}{record.harmonicValidation.bass ? ` Bass ${record.harmonicValidation.bass}.` : ""}</p> : null}
        {record.status === "rights-review" ? <p className="community-update-notice">Temporarily hidden from public browsing while a rights claim is reviewed.</p> : null}
        {record.status === "merged" ? <p className="muted">Merged into chart {record.mergedIntoId}; this historical record is retained.</p> : null}
        {record.sourceUrl ? <a href={record.sourceUrl} target="_blank" rel="noreferrer">Source reference</a> : record.source ? <small>Source: {record.source}</small> : null}
        <details className="community-version-history" onToggle={(event) => { if (event.currentTarget.open && !versionHistory[record.id]) void loadVersionHistory(record); }}><summary>Version history</summary>{versionHistory[record.id] ? <ol>{versionHistory[record.id].map((version) => <li key={version.id}><div><strong>Version {version.version} · {version.status}</strong><time dateTime={version.updatedAt}>{new Date(version.updatedAt).toLocaleDateString()}</time><span>{version.entry.name} · {version.instrument} · {version.entry.frets.map((fret) => fret < 0 ? "x" : fret).join(" ")}</span>{version.status === "published" || version.status === "superseded" && followedIds.includes(version.id) ? <button className="btn ghost" type="button" disabled={busy} onClick={() => void toggleFollow(version)}>{followedIds.includes(version.id) ? "Unfollow this version" : "Follow this chart"}</button> : null}</div></li>)}</ol> : <p className="muted">Loading chart revisions…</p>}</details>
        {record.status === "pending" || record.status === "changes-requested" ? <><p className="muted">Review: {record.reviewSummary.approvals}/{record.reviewSummary.requiredApprovals} approvals{record.reviewSummary.latestDecision ? ` · latest: ${record.reviewSummary.latestDecision}` : ""}{isReviewer && record.reviewSummary.latestNote ? ` · ${record.reviewSummary.latestNote}` : ""}</p>{record.status === "changes-requested" && record.isMine && record.entry.root === candidateEntry.root && record.entry.quality === candidateEntry.quality && record.instrument === currentInstrument ? <button className="btn" type="button" disabled={busy || !canShare} onClick={() => reviseSubmission(record)}>Resubmit revised chart</button> : null}</> : <div className="chip-row"><button className="btn ghost" type="button" disabled={busy} onClick={() => toggleFollow(record)}>{followedIds.includes(record.id) ? "Unfollow chart" : "Follow chart updates"}</button>{record.status === "published" && record.entry.root === candidateEntry.root && record.entry.quality === candidateEntry.quality && record.instrument === currentInstrument ? <button className="btn" type="button" disabled={busy || !canShare} onClick={() => proposeCorrection(record)}>Submit current chart as correction</button> : null}</div>}
        {record.canReview ? <div className="community-review-controls"><label>Reviewer note<textarea maxLength={500} rows={2} value={reviewNotes[record.id] ?? ""} onChange={(event) => setReviewNotes((current) => ({ ...current, [record.id]: event.target.value }))}/></label><div className="chip-row"><button className="btn primary" type="button" disabled={busy} onClick={() => review(record, "approve")}>Approve</button><button className="btn" type="button" disabled={busy} onClick={() => review(record, "changes-requested")}>Request changes</button><button className="btn ghost" type="button" disabled={busy} onClick={() => review(record, "reject")}>Reject</button></div></div> : null}
        {record.canClaim ? <details className="community-claim-form"><summary>Report rights, duplicate, or chart concern</summary><p className="muted">Rights claims immediately hold the chart from public browsing until reviewer action. Duplicate merges preserve both records and only allow exact shape matches.</p><label>Claim type<select value={claimCategory} onChange={(event) => setClaimCategory(event.target.value as typeof claimCategory)}><option value="incorrect">Chart concern</option><option value="duplicate">Duplicate chart</option><option value="rights">Rights / takedown request</option></select></label><label>Reason<textarea maxLength={500} rows={2} value={claimNote} onChange={(event) => setClaimNote(event.target.value)}/></label><button className="btn" type="button" disabled={busy || claimNote.trim().length < 8} onClick={() => void submitClaim(record)}>Send claim to reviewers</button></details> : null}
        {record.canModerate && record.claims?.length ? <section className="community-claim-moderation"><strong>Reviewer moderation</strong>{record.claims.filter((claim) => !claim.resolvedAt).map((claim) => <article key={claim.id}><p><strong>{claim.category}</strong> · {claim.note}</p><time dateTime={claim.createdAt}>{new Date(claim.createdAt).toLocaleDateString()}</time>{claim.category === "duplicate" ? <label>Exact duplicate merge target<select value={mergeTargets[record.id] ?? ""} onChange={(event) => setMergeTargets((current) => ({ ...current, [record.id]: event.target.value }))}><option value="">No target selected</option>{entries.filter((candidate) => candidate.id !== record.id && candidate.status === "published" && candidate.instrument === record.instrument && candidate.entry.root === record.entry.root && candidate.entry.quality === record.entry.quality && candidate.entry.capo === record.entry.capo && candidate.entry.tuning.join(",") === record.entry.tuning.join(",") && candidate.entry.frets.join(",") === record.entry.frets.join(",")).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.entry.name} · {candidate.id}</option>)}</select></label> : null}<div className="chip-row"><button className="btn" type="button" disabled={busy} onClick={() => void resolveClaim(record, claim, "dismiss")}>Dismiss</button>{claim.category === "rights" ? <><button className="btn" type="button" disabled={busy} onClick={() => void resolveClaim(record, claim, "restore")}>Restore chart</button><button className="btn ghost" type="button" disabled={busy} onClick={() => void resolveClaim(record, claim, "remove")}>Remove chart</button></> : <>{record.status === "rights-review" ? <button className="btn" type="button" disabled={busy} onClick={() => void resolveClaim(record, claim, "restore")}>Restore</button> : null}{claim.category === "duplicate" ? <button className="btn ghost" type="button" disabled={busy || !mergeTargets[record.id]} onClick={() => void resolveClaim(record, claim, "merge")}>Merge exact duplicate</button> : null}</>}</div></article>)}</section> : null}
      </article>)}
      {!entries.length ? <p className="muted">No matching published charts or pending submissions are visible for this account.</p> : null}
    </div>
  </section>;
}
