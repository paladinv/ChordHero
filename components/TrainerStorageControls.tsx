"use client";

type Scope = "fingering" | "history" | null;
type Props = { review: "closed" | "review" | "armed"; estimate: { localBytes: number; quota: number | null }; takes: Array<{ bytes: number }>; fingeringChoices: Record<string, string>; historyCount: number; recording: boolean; captureStarting: boolean; status: string; selectiveClear: Scope; onReview: () => void; onClear: (scope: "fingering" | "history") => void; onCancel: () => void; onDelete: () => void };

export default function TrainerStorageControls({ review, estimate, takes, fingeringChoices, historyCount, recording, captureStarting, status, selectiveClear, onReview, onClear, onCancel, onDelete }: Props) {
  const cues = Object.entries(fingeringChoices);
  return <div className="trainer-storage-manager">
    <span className="label">Storage manager</span>
    <p>Trainer progress is local browser storage. Recordings are in-memory only; offline packs are downloaded files and are not managed here.</p>
    <button className="btn" type="button" onClick={onReview}>Review Trainer storage</button>
    {review !== "closed" && <section className="trainer-storage-review" aria-label="Review Trainer storage">
      <p>Trainer progress data: {(estimate.localBytes / 1024).toFixed(1)} KB{estimate.quota ? ` of ${(estimate.quota / 1024 / 1024).toFixed(0)} MB browser quota` : ""}. In-memory recordings: {takes.length} ({(takes.reduce((sum, take) => sum + take.bytes, 0) / 1024).toFixed(1)} KB).</p>
      <p>Review scope: {historyCount} completed rounds · {cues.length} saved per-chord fingering cues · any local fretboard spaced reviews · {takes.length} in-memory recording{takes.length === 1 ? "" : "s"}.</p>
      <details><summary>What reset clears and keeps</summary><ul><li>Clears ratings, transition and chord records, rounds, goals, notes, milestones, retention reminders, fretboard geography spaced reviews, saved interrupted round, and other data in the Trainer progress key; also clears this tab&apos;s in-memory recordings.</li><li>Keeps display/accessibility preferences, separately saved practice sets and fingering preferences, Song Library data, and downloaded offline packs.</li></ul></details>
      {cues.length > 0 && <details><summary>Review fingering cues</summary><ul>{cues.map(([id, choice]) => <li key={id}><strong>{id}</strong> · {choice === "alternate-text" ? "Alternate text cue" : "Diagrammed fingering"}</li>)}</ul></details>}
      <div className="trainer-inline-actions"><button className="btn ghost" type="button" onClick={() => onClear("fingering")}>{selectiveClear === "fingering" ? "Click again to clear fingering cues" : "Clear per-chord fingering cues"}</button><button className="btn ghost" type="button" onClick={() => onClear("history")}>{selectiveClear === "history" ? "Click again to clear completed history" : "Clear completed-round history"}</button></div>
      {(recording || captureStarting) && <small role="status">Storage deletion is disabled while a recording or browser permission request is active.</small>}
      {review === "armed" && <p role="alert"><strong>Ready to delete:</strong> a second click clears Trainer progress, fretboard spaced reviews, and current tab&apos;s in-memory recordings. The listed settings, custom sets, Song Library, and downloaded packs remain.</p>}
      <div className="trainer-inline-actions"><button className="btn ghost" type="button" onClick={onCancel}>Cancel</button><button className="btn" type="button" onClick={onDelete} disabled={(status !== "idle" && status !== "complete") || recording || captureStarting}>{review === "armed" ? "Confirm delete Trainer progress" : "Review, then delete Trainer progress"}</button></div>
    </section>}
  </div>;
}
