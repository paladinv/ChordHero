"use client";

import type { ReactNode } from "react";
import type { Chord } from "./ChordDiagram";
import ChordDiagram from "./ChordDiagram";

export default function TrainerRoundPreview({ sequence, silent, index, orientation, previewAudioCue, playCue, rehearsalMode, checkpoint, onSilentStart, onNext, onTimedStart }: { sequence: Chord[]; silent: boolean; index: number; orientation: "left" | "right"; previewAudioCue: boolean; playCue: (first: boolean) => void; rehearsalMode: boolean; checkpoint?: ReactNode; onSilentStart: () => void; onNext: () => void; onTimedStart: () => void }) {
  return <div className="trainer-preview" aria-label={silent ? "Untimed silent round pass" : "Round preview"}>
    <div><span className="label">{silent ? "Silent-first pass · no ratings" : "Sequence preview"}</span><h3>{silent ? `Chord ${Math.min(sequence.length, index + 1)} of ${sequence.length}: ${sequence[index]?.name ?? "—"}` : "Review the route before the count-in."}</h3>{checkpoint}</div>
    {silent ? <><ChordDiagram chord={sequence[index] ?? sequence[0]} orientation={orientation} /><p>No audio, metronome, timer, or ratings during this pass.</p><div className="trainer-inline-actions"><button className="btn" type="button" onClick={onNext} disabled={index >= sequence.length - 1}>Next chord</button><button className="btn primary" type="button" onClick={onTimedStart}>Launch timed round · same route/settings</button></div><small>Exact {sequence.length}-chord route and current settings carry into the normal timed round.</small></> : <><ol>{sequence.map((chord, itemIndex) => <li key={`${chord.name}-${itemIndex}`}><span>{itemIndex + 1}</span>{chord.name}{previewAudioCue && <button type="button" aria-label={`Play rhythm cue for ${chord.name}`} onClick={() => playCue(itemIndex === 0)}>♪</button>}</li>)}</ol><div className="trainer-inline-actions"><button className="btn" type="button" onClick={onSilentStart}>Begin untimed silent pass</button><button className="btn primary" onClick={onTimedStart}>Begin {rehearsalMode ? "4-beat stage intro" : "3-beat count-in"}</button></div></>}
  </div>;
}
