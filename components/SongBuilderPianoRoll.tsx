"use client";

import { useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { midiNoteLabel } from "@/lib/songBuilder";
import type { SongCompositionEvent } from "@/lib/songLibrary";

type Props = {
  events: SongCompositionEvent[];
  measureBeats: number;
  subdivision: number;
  durationBeats: number;
  onToggle: (pitch: number, startBeat: number, durationBeats: number, event?: SongCompositionEvent) => void;
};

const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

export default function SongBuilderPianoRoll({ events, measureBeats, subdivision, durationBeats, onToggle }: Props) {
  const [lowestOctave, setLowestOctave] = useState(3);
  const [focus, setFocus] = useState({ pitch: 60 + 12, step: 0 });
  const lowPitch = (lowestOctave + 1) * 12;
  const highPitch = lowPitch + 35;
  const steps = Math.max(1, Math.ceil(measureBeats * subdivision / 4));
  const focusedPitch = Math.max(lowPitch, Math.min(highPitch, focus.pitch));
  const focusedStep = Math.max(0, Math.min(steps - 1, focus.step));
  const rows = Array.from({ length: 36 }, (_, index) => highPitch - index);
  const eventFor = (pitch: number, step: number) => {
    const beat = step * 4 / subdivision;
    return events.find((event) => event.kind === "note" && Math.abs(event.startBeat - beat) < 0.001 && event.midiPitches?.includes(pitch));
  };

  function moveFocus(event: ReactKeyboardEvent<HTMLButtonElement>, pitch: number, step: number) {
    const next = {
      pitch: Math.max(lowPitch, Math.min(highPitch, pitch + (event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0))),
      step: Math.max(0, Math.min(steps - 1, step + (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : event.key === "Home" ? -step : event.key === "End" ? steps - 1 - step : 0))),
    };
    if (next.pitch === pitch && next.step === step) return;
    event.preventDefault();
    setFocus(next);
    event.currentTarget.closest("[data-piano-roll]")?.querySelector<HTMLButtonElement>(`[data-piano-cell="${next.pitch}:${next.step}"]`)?.focus();
  }

  return <section className="builder-piano-roll" aria-label="Piano roll note editor">
    <div className="builder-piano-roll-head">
      <div><h3>Piano roll</h3><p>Click a pitch at a grid step to add or remove a note. Change its duration with the entry control above.</p></div>
      <label>Octave range<select value={lowestOctave} onChange={(event) => { const next = Number(event.target.value); const nextLow = (next + 1) * 12; setLowestOctave(next); setFocus((current) => ({ ...current, pitch: Math.max(nextLow, Math.min(nextLow + 35, current.pitch)) })); }}>
        <option value={2}>C2–B4</option><option value={3}>C3–B5</option><option value={4}>C4–B6</option>
      </select></label>
    </div>
    <div className="builder-piano-roll-scroll">
      <div className="builder-piano-roll-grid" data-piano-roll role="grid" aria-label={`Pitches ${midiNoteLabel(lowPitch)} to ${midiNoteLabel(highPitch)}, ${steps} timing steps`} style={{ "--steps": steps } as CSSProperties}>
        <div className="builder-piano-roll-row builder-piano-roll-header" role="row"><span>Pitch</span>{Array.from({ length: steps }, (_, step) => <span key={step} role="columnheader">{step + 1}</span>)}</div>
        {rows.map((pitch) => {
          const pitchClass = pitch % 12;
          return <div className={`builder-piano-roll-row ${BLACK_KEYS.has(pitchClass) ? "black-key-row" : ""}`} role="row" key={pitch}>
            <strong role="rowheader">{midiNoteLabel(pitch)}</strong>
            {Array.from({ length: steps }, (_, step) => {
              const event = eventFor(pitch, step);
              const active = focusedPitch === pitch && focusedStep === step;
              return <button key={step} type="button" role="gridcell" data-piano-cell={`${pitch}:${step}`} tabIndex={active ? 0 : -1} className={event ? "active" : ""} aria-pressed={Boolean(event)} aria-label={`${midiNoteLabel(pitch)}, step ${step + 1}, beat ${(step * 4 / subdivision + 1).toFixed(2)}${event ? ", note present" : ", empty"}`} aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End Enter Space" onFocus={() => setFocus({ pitch, step })} onKeyDown={(keyEvent) => moveFocus(keyEvent, pitch, step)} onClick={() => onToggle(pitch, step * 4 / subdivision, durationBeats, event)} />;
            })}
          </div>;
        })}
      </div>
    </div>
    <p className="song-builder-muted">Keyboard: arrow keys move by pitch or step; Home/End move to the first or last step. Enter or Space toggles a note.</p>
  </section>;
}
