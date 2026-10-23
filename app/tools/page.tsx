"use client";

import Link from "next/link";
import RightHandBackupTools from "../../components/RightHandBackupTools";

const OPEN_ACCESSIBILITY_EVENT = "chord-hero:open-accessibility";

function openAccessibility() {
  window.dispatchEvent(new Event(OPEN_ACCESSIBILITY_EVENT));
}

export default function ToolsPage() {
  return (
    <main className="page tools-page">
      <header className="workspace-page-heading">
        <div><span className="eyebrow">WORKSPACE</span><h1>Tools</h1><p>Set up Chord Hero, manage your local practice data, and find teaching tools.</p></div>
      </header>

      <section className="tools-section" aria-labelledby="tools-preferences-title">
        <div className="tools-section-heading"><div><span className="eyebrow">PERSONALIZE</span><h2 id="tools-preferences-title">Your setup</h2></div></div>
        <div className="tools-link-list">
          <button className="tools-link-row" type="button" onClick={openAccessibility}><span><strong>Accessibility and language</strong><small>Display, audio, motion, contrast, and handedness</small></span><span aria-hidden="true">↗</span></button>
          <Link className="tools-link-row" href="/library?workspace=tools#library-tool-workspace"><span><strong>Profiles and chord packs</strong><small>Local learner profiles, assignments, and saved practice sets</small></span><span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className="tools-section" aria-labelledby="tools-data-title">
        <div className="tools-section-heading"><div><span className="eyebrow">YOUR DATA</span><h2 id="tools-data-title">Backup and transfer</h2></div><p>Practice stays on this device unless you choose to export or sync it.</p></div>
        <details className="tools-disclosure">
          <summary>Right Hand practice backup</summary>
          <RightHandBackupTools />
        </details>
        <div className="tools-link-list compact-tools-links">
          <Link className="tools-link-row" href="/song-library?view=manage#song-data-tools"><span><strong>Song Library backup</strong><small>Export, import, and review song data</small></span><span aria-hidden="true">→</span></Link>
          <Link className="tools-link-row" href="/library?workspace=tools#library-tool-workspace"><span><strong>Chord Library export</strong><small>Move custom packs and practice records</small></span><span aria-hidden="true">→</span></Link>
          <Link className="tools-link-row" href="/practice#sync-tools"><span><strong>Practice sync</strong><small>Connect your optional revision-safe sync endpoint</small></span><span aria-hidden="true">→</span></Link>
        </div>
      </section>

      <section className="tools-section" aria-labelledby="tools-teaching-title">
        <div className="tools-section-heading"><div><span className="eyebrow">TEACHING</span><h2 id="tools-teaching-title">Teacher and student tools</h2></div></div>
        <div className="tools-link-list">
          <Link className="tools-link-row" href="/practice#teacher-tools"><span><strong>Practice assignments</strong><small>Create local assignments and share progress reports</small></span><span aria-hidden="true">→</span></Link>
          <Link className="tools-link-row" href="/song-library?view=manage#song-profile-tools"><span><strong>Song Library roles</strong><small>Manage rehearsal roles and permissions on this device</small></span><span aria-hidden="true">→</span></Link>
          <Link className="tools-link-row" href="/about"><span><strong>About Chord Hero</strong><small>Approach, licensing, and audio credits</small></span><span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </main>
  );
}
