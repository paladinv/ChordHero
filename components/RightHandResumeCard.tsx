"use client";

import type { RightHandSession } from "../lib/rightHandSessionContinuity";

type Props = {
  session: RightHandSession;
  exerciseTitle?: string;
  onContinue: () => void;
  onDismiss: () => void;
};

export default function RightHandResumeCard({ session, exerciseTitle, onContinue, onDismiss }: Props) {
  return <section className="right-hand-resume-card" aria-labelledby="right-hand-resume-title">
    <div>
      <span className="label">Saved session</span>
      <h2 id="right-hand-resume-title">Continue where you left off</h2>
      <p><strong>{session.activeRoutine?.title ?? exerciseTitle ?? "Right-hand drill"}</strong>{session.activeRoutine ? ` · based on ${exerciseTitle ?? "saved exercise"}` : ""}</p>
    </div>
    <dl>
      <div><dt>Tempo</dt><dd>{session.bpm} BPM</dd></div>
      <div><dt>Trouble loop</dt><dd>{session.loop ? `Steps ${session.loop.start + 1}–${session.loop.end + 1}` : "Full pattern"}</dd></div>
    </dl>
    <div className="right-hand-resume-actions">
      <button type="button" onClick={onContinue}>Continue</button>
      <button type="button" className="secondary" onClick={onDismiss}>Dismiss</button>
    </div>
  </section>;
}
