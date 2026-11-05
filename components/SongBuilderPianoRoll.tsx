"use client";

import { useEffect, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { midiNoteLabel } from "@/lib/songBuilder";
import type { SongCompositionEvent, SongCompositionMeasure } from "@/lib/songLibrary";

type Props = {
  events: SongCompositionEvent[];
  measureBeats: number;
  subdivision: number;
  durationBeats: number;
  onToggle: (pitch: number, startBeat: number, durationBeats: number, event?: SongCompositionEvent) => void;
  measures?: SongCompositionMeasure[];
  activeMeasureIndex?: number;
  onToggleAtMeasure?: (measureIndex: number, pitch: number, startBeat: number, durationBeats: number, event?: SongCompositionEvent) => void;
};

const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

const MEASURES_PER_WINDOW = 4;

export default function SongBuilderPianoRoll({ events, measureBeats, subdivision, durationBeats, onToggle, measures, activeMeasureIndex = 0, onToggleAtMeasure }: Props) {
  const [lowestOctave, setLowestOctave] = useState(3);
  const [focus, setFocus] = useState({ pitch: 60 + 12, step: 0 });
  const [windowStart, setWindowStart] = useState(0);
  const lowPitch = (lowestOctave + 1) * 12;
  const highPitch = lowPitch + 35;
  const availableMeasures = measures?.length ? measures : [{ id: "active", events, beats: measureBeats }];
  const visibleMeasures = availableMeasures.slice(windowStart, windowStart + MEASURES_PER_WINDOW);
  const stepCounts = visibleMeasures.map((measure) => Math.max(1, Math.ceil((measure.beats ?? measureBeats) * subdivision / 4)));
  const steps = Math.max(1, stepCounts.reduce((total, count) => total + count, 0));
  const measureOffsets = stepCounts.map((_, index) => stepCounts.slice(0, index).reduce((sum, count) => sum + count, 0));
  const focusedPitch = Math.max(lowPitch, Math.min(highPitch, focus.pitch));
  const focusedStep = Math.max(0, Math.min(steps - 1, focus.step));
  const rows = Array.from({ length: 36 }, (_, index) => highPitch - index);
  const eventAt = (globalStep: number) => {
    const measurePosition = stepCounts.findIndex((count, index) => globalStep >= measureOffsets[index] && globalStep < measureOffsets[index] + count);
    if (measurePosition < 0) return null;
    const localStep = globalStep - measureOffsets[measurePosition];
    return { measureIndex: windowStart + measurePosition, measure: visibleMeasures[measurePosition], localStep, beat: localStep * 4 / subdivision };
  };
  const eventFor = (pitch: number, globalStep: number) => {
    const position = eventAt(globalStep);
    return position?.measure.events.find((event) => event.kind === "note" && Math.abs(event.startBeat - position.beat) < 0.001 && event.midiPitches?.includes(pitch)) ?? null;
  };

  useEffect(() => {
    setWindowStart(Math.floor(Math.max(0, activeMeasureIndex) / MEASURES_PER_WINDOW) * MEASURES_PER_WINDOW);
  }, [activeMeasureIndex]);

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
      <div><h3>Multi-bar piano roll</h3><p>Edit notes across bar lines. Change duration with the entry control above; each four-bar window keeps the grid manageable.</p></div>
      <label>Octave range<select value={lowestOctave} onChange={(event) => { const next = Number(event.target.value); const nextLow = (next + 1) * 12; setLowestOctave(next); setFocus((current) => ({ ...current, pitch: Math.max(nextLow, Math.min(nextLow + 35, current.pitch)) })); }}>
        <option value={2}>C2–B4</option><option value={3}>C3–B5</option><option value={4}>C4–B6</option>
      </select></label>
    </div>
    {availableMeasures.length > MEASURES_PER_WINDOW ? <div className="builder-inline-actions builder-piano-roll-pages"><button className="btn" type="button" disabled={windowStart === 0} onClick={() => { const next = Math.max(0, windowStart - MEASURES_PER_WINDOW); setWindowStart(next); setFocus({ pitch: focusedPitch, step: 0 }); }}>Previous bars</button><span>Bars {windowStart + 1}–{Math.min(availableMeasures.length, windowStart + MEASURES_PER_WINDOW)} of {availableMeasures.length}</span><button className="btn" type="button" disabled={windowStart + MEASURES_PER_WINDOW >= availableMeasures.length} onClick={() => { const next = Math.min(availableMeasures.length - 1, windowStart + MEASURES_PER_WINDOW); setWindowStart(next); setFocus({ pitch: focusedPitch, step: 0 }); }}>Next bars</button></div> : null}
    <div className="builder-piano-roll-scroll">
      <div className="builder-piano-roll-grid" data-piano-roll role="grid" aria-label={`Pitches ${midiNoteLabel(lowPitch)} to ${midiNoteLabel(highPitch)}, bars ${windowStart + 1} through ${windowStart + visibleMeasures.length}`} style={{ "--steps": steps } as CSSProperties}>
        <div className="builder-piano-roll-row builder-piano-roll-header" role="row"><span>Pitch</span>{Array.from({ length: steps }, (_, step) => { const position = eventAt(step); const isBarline = stepCounts.some((_, index) => measureOffsets[index] === step && index > 0); return <span key={step} role="columnheader" className={isBarline ? "barline" : ""} title={position ? `Bar ${position.measureIndex + 1}, beat ${(position.beat + 1).toFixed(2)}` : undefined}>{position?.localStep === 0 ? `Bar ${position.measureIndex + 1}` : position?.localStep ? position.localStep + 1 : "1"}</span>; })}</div>
        {rows.map((pitch) => {
          const pitchClass = pitch % 12;
          return <div className={`builder-piano-roll-row ${BLACK_KEYS.has(pitchClass) ? "black-key-row" : ""}`} role="row" key={pitch}>
            <strong role="rowheader">{midiNoteLabel(pitch)}</strong>
            {Array.from({ length: steps }, (_, step) => {
              const event = eventFor(pitch, step);
              const position = eventAt(step);
              const active = focusedPitch === pitch && focusedStep === step;
              const isBarline = position?.localStep === 0 && step > 0;
              return <button key={step} type="button" role="gridcell" data-piano-cell={`${pitch}:${step}`} tabIndex={active ? 0 : -1} className={`${event ? "active" : ""} ${isBarline ? "barline" : ""}`} aria-pressed={Boolean(event)} aria-label={`${midiNoteLabel(pitch)}, bar ${(position?.measureIndex ?? windowStart) + 1}, beat ${((position?.beat ?? 0) + 1).toFixed(2)}${event ? ", note present" : ", empty"}`} aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End Enter Space" onFocus={() => setFocus({ pitch, step })} onKeyDown={(keyEvent) => moveFocus(keyEvent, pitch, step)} onClick={() => { if (!position) return; if (onToggleAtMeasure) onToggleAtMeasure(position.measureIndex, pitch, position.beat, durationBeats, event ?? undefined); else onToggle(pitch, position.beat, durationBeats, event ?? undefined); }} />;
            })}
          </div>;
        })}
      </div>
    </div>
    <p className="song-builder-muted">Keyboard: arrow keys move by pitch or step, including across bar lines; Home/End move to the first or last step in this window. Enter or Space toggles a note.</p>
  </section>;
}
