"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { beatsPerBar, type ExpandedOccurrence } from "../../lib/chordChartArrangement";
import type { ChartPartInstrument, SavedInstrumentPart } from "../../lib/chordChartParts";

/** The optional section-level material shown alongside the arrangement. */
export type ArrangementCue = {
  lyrics: string;
  cue: string;
  parts: Record<string, string>;
};

export type ArrangementPreviewProps = {
  sequence: ExpandedOccurrence[];
  cues?: Record<string, ArrangementCue>;
  /** Enables the page-broken print artifact. The regular screen view is used otherwise. */
  printable?: boolean;
};

type ArrangementSegment = {
  occurrence: ExpandedOccurrence;
  barIndex: number;
  offset: number;
  duration: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};

type ArrangementBar = {
  key: string;
  sectionId: string;
  sectionTitle: string;
  repeat: number;
  meter: string;
  bpm: number;
  beats: number;
  number: number;
  segments: ArrangementSegment[];
};

type ArrangementPage = { key: string; bars: ArrangementBar[] };

const MAX_PREVIEW_EVENTS = 512;

const endingIdsFor = (occurrence: ExpandedOccurrence, ending: "first" | "second") => {
  const metadata = occurrence as ExpandedOccurrence & Record<string, unknown>;
  const candidates = ending === "first"
    ? [metadata.firstEndingIds, metadata.firstEnding, metadata.endingIds]
    : [metadata.secondEndingIds, metadata.secondEnding, metadata.endingIds];
  const nestedIds = metadata.endingIds && typeof metadata.endingIds === "object" && !Array.isArray(metadata.endingIds)
    ? (metadata.endingIds as Record<string, unknown>)[ending]
    : undefined;
  return [...candidates, nestedIds].flatMap((value) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
};

const endingLabelFor = (occurrence: ExpandedOccurrence) => {
  if (occurrence.ending === "first") return "1st ending";
  if (occurrence.ending === "second") return "2nd ending";
  const id = occurrence.id;
  if (id && endingIdsFor(occurrence, "first").includes(id)) return "1st ending";
  if (id && endingIdsFor(occurrence, "second").includes(id)) return "2nd ending";
  return "";
};

const groupedBars = (sequence: ExpandedOccurrence[]): ArrangementBar[] => {
  const groups = new Map<string, ExpandedOccurrence[]>();
  sequence.slice(0, MAX_PREVIEW_EVENTS).forEach((occurrence) => {
    const key = `${occurrence.sectionId}::${occurrence.repeat}`;
    const group = groups.get(key);
    if (group) group.push(occurrence);
    else groups.set(key, [occurrence]);
  });

  const bars: ArrangementBar[] = [];
  groups.forEach((occurrences, groupKey) => {
    const first = occurrences[0];
    if (!first) return;
    const beatsInBar = Math.max(1, beatsPerBar(first.meter));
    const origin = Math.min(...occurrences.map((occurrence) => occurrence.startBeat));
    const byBar = new Map<number, ArrangementBar>();
    occurrences.forEach((occurrence) => {
      const start = Math.max(0, occurrence.startBeat - origin);
      const duration = Math.max(0.125, occurrence.endBeat - occurrence.startBeat || occurrence.beats);
      const end = start + duration;
      let position = start;
      while (position < end - 0.0001) {
        const barIndex = Math.floor(position / beatsInBar);
        const barStart = barIndex * beatsInBar;
        const offset = position - barStart;
        const segmentDuration = Math.min(end - position, beatsInBar - offset);
        const segment: ArrangementSegment = {
          occurrence,
          barIndex,
          offset,
          duration: segmentDuration,
          continuesBefore: position > start + 0.0001,
          continuesAfter: end > position + segmentDuration + 0.0001,
        };
        const existing = byBar.get(barIndex);
        if (existing) existing.segments.push(segment);
        else byBar.set(barIndex, {
          key: `${groupKey}::bar-${barIndex}`,
          sectionId: first.sectionId,
          sectionTitle: first.sectionTitle,
          repeat: first.repeat,
          meter: first.meter,
          bpm: first.bpm,
          beats: beatsInBar,
          number: barIndex + 1,
          segments: [segment],
        });
        position += segmentDuration;
      }
    });
    [...byBar.values()].sort((left, right) => left.number - right.number).forEach((bar) => bars.push(bar));
  });
  return bars;
};

const pageGroups = (bars: ArrangementBar[]): ArrangementPage[] => {
  const pages: ArrangementPage[] = [];
  for (let index = 0; index < bars.length; index += 8) {
    const pageBars = bars.slice(index, index + 8);
    pages.push({ key: `page-${index / 8 + 1}`, bars: pageBars });
  }
  return pages;
};

const sectionCue = (cues: Record<string, ArrangementCue> | undefined, sectionId: string, sectionTitle: string) => cues?.[sectionId] ?? cues?.[sectionTitle];

const Bar = ({ bar, cues }: { bar: ArrangementBar; cues?: Record<string, ArrangementCue> }) => {
  const cue = sectionCue(cues, bar.sectionId, bar.sectionTitle);
  return (
    <article className="chord-workflow-bar" style={{ "--beat-count": bar.beats } as CSSProperties} aria-label={`${bar.sectionTitle}, repeat ${bar.repeat}, bar ${bar.number}`}>
      <header className="chord-workflow-bar__header">
        <strong>Bar {bar.number}</strong>
        <span>{bar.sectionTitle} · repeat {bar.repeat}</span>
        <span>{bar.meter} · {bar.bpm} BPM</span>
      </header>
      <div className="chord-workflow-beats" aria-label={`${bar.beats} beats`}>
        {Array.from({ length: bar.beats }, (_, beat) => <span key={beat}>{beat + 1}</span>)}
      </div>
      <div className="chord-workflow-events">
        {bar.segments.map((segment, index) => {
          const ending = endingLabelFor(segment.occurrence);
          const label = segment.continuesBefore ? `↳ ${segment.occurrence.chord}` : segment.occurrence.chord;
          return (
            <div
              className={`chord-workflow-event${segment.occurrence.held || segment.continuesAfter ? " is-held" : ""}`}
              key={`${segment.occurrence.id ?? segment.occurrence.occurrenceIndex}-${index}`}
              style={{ "--event-start": Math.round(segment.offset * 8), "--event-span": Math.max(1, Math.round(segment.duration * 8)) } as CSSProperties}
              title={`${segment.occurrence.chord} · ${segment.duration} beat${segment.duration === 1 ? "" : "s"}`}
            >
              <span className="chord-workflow-event__chord">{label}</span>
              {segment.occurrence.held || segment.continuesAfter ? <span className="chord-workflow-event__held">held{segment.continuesAfter ? " →" : ""}</span> : null}
              {ending ? <span className="chord-workflow-event__ending">{ending}</span> : null}
            </div>
          );
        })}
      </div>
      {cue ? (
        <aside className="chord-workflow-cue" aria-label={`${bar.sectionTitle} cues`}>
          {cue.cue ? <p><strong>Cue</strong> {cue.cue}</p> : null}
          {cue.lyrics ? <p><strong>Lyrics</strong> {cue.lyrics}</p> : null}
          {Object.entries(cue.parts).filter(([, value]) => value.trim()).map(([part, value]) => <p key={part}><strong>{part}</strong> {value}</p>)}
        </aside>
      ) : null}
    </article>
  );
};

const PreviewPages = ({ pages, cues }: { pages: ArrangementPage[]; cues?: Record<string, ArrangementCue> }) => (
  <div className="chord-workflow-pages">
    {pages.map((page, index) => (
      <section className={`chord-workflow-page${index > 0 ? " has-print-break" : ""}`} key={page.key} aria-label={`Printed page ${index + 1}`}>
        <div className="chord-workflow-page__heading"><span>Arrangement preview</span><span>Page {index + 1}</span></div>
        <div className="chord-workflow-bars">{page.bars.map((bar) => <Bar key={bar.key} bar={bar} cues={cues} />)}</div>
      </section>
    ))}
  </div>
);

/** A bounded, repeat-aware chart preview that is suitable for screen or print. */
export function ArrangementPreview({ sequence, cues, printable = false }: ArrangementPreviewProps) {
  const pages = useMemo(() => pageGroups(groupedBars(sequence)), [sequence]);
  if (!sequence.length) return <section className="chord-arrangement-preview" aria-label="Arrangement preview"><p className="chord-workflow-empty">Add an arrangement to preview bars.</p></section>;
  return (
    <section className="chord-arrangement-preview" data-printable={printable ? "true" : "false"} aria-label="Arrangement preview">
      {printable ? <div className="chord-workflow-print-artifact" data-enabled="true"><PreviewPages pages={pages} cues={cues} /></div> : <div className="chord-arrangement-screen"><PreviewPages pages={pages} cues={cues} /></div>}
    </section>
  );
}

export function ChartInstrumentPartsEditor({
  parts, sections, instrumentLabels, tuningChoices, disabled, maxParts, onAdd, onUpdate, onRemove,
}: {
  parts: SavedInstrumentPart[];
  sections: string[];
  instrumentLabels: Record<ChartPartInstrument, string>;
  tuningChoices: Record<ChartPartInstrument, Array<{ label: string; notes: string[] }>>;
  disabled: boolean;
  maxParts: number;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<SavedInstrumentPart>) => void;
  onRemove: (id: string) => void;
}) {
  return <section className="chart-control-group chart-instrument-parts" aria-label="Saved multi-instrument parts">
    <div className="chart-control-heading"><div><span className="label">Arrangement parts · {parts.length}/{maxParts}</span><h2>Save instrument-specific parts</h2></div><button className="btn" type="button" disabled={disabled || parts.length >= maxParts} onClick={onAdd}>Add part</button></div>
    <p className="muted">Each part keeps its instrument, tuning, capo, section, and chord-symbol sequence with the chart. Symbols are arrangement notes, not verified instrument voicings; use Deeper chord tools for local voicing candidates. Changes remain a draft until you save the chart.</p>
    {parts.length ? <div className="chart-section-cue-grid">{parts.map((part) => {
      const choices = tuningChoices[part.instrument];
      const currentTuning = part.tuning.join(" ");
      const hasTuningChoice = choices.some((choice) => choice.notes.join(" ") === currentTuning);
      return <article key={part.id} className="chart-instrument-part">
        <label>Part name<input disabled={disabled} maxLength={60} value={part.name} onChange={(event) => onUpdate(part.id, { name: event.target.value })} /></label>
        <label>Instrument<select disabled={disabled} value={part.instrument} onChange={(event) => {
          const nextInstrument = event.target.value as ChartPartInstrument;
          const nextTuning = tuningChoices[nextInstrument][0]?.notes ?? part.tuning;
          onUpdate(part.id, { instrument: nextInstrument, tuning: nextTuning.slice() });
        }}>{(Object.keys(instrumentLabels) as ChartPartInstrument[]).map((instrument) => <option key={instrument} value={instrument}>{instrumentLabels[instrument]}</option>)}</select></label>
        <label>Section<select disabled={disabled} value={part.section} onChange={(event) => onUpdate(part.id, { section: event.target.value })}><option value="">Whole arrangement</option>{part.section && !sections.includes(part.section) ? <option value={part.section}>{part.section} · retained</option> : null}{sections.map((section) => <option key={section} value={section}>{section}</option>)}</select></label>
        <label>Tuning, low to high<select disabled={disabled} value={hasTuningChoice ? currentTuning : "custom"} onChange={(event) => {
          const choice = choices.find((candidate) => candidate.notes.join(" ") === event.target.value);
          if (choice) onUpdate(part.id, { tuning: choice.notes.slice() });
        }}>{!hasTuningChoice ? <option value="custom">Custom · {currentTuning}</option> : null}{choices.map((choice) => <option key={choice.notes.join("-")} value={choice.notes.join(" ")}>{choice.label} · {choice.notes.join(" ")}</option>)}</select></label>
        <label>Capo<input disabled={disabled} type="number" min={0} max={24} value={part.capo} onChange={(event) => onUpdate(part.id, { capo: Math.max(0, Math.min(24, Number(event.target.value) || 0)) })} /></label>
        <label>Chord sequence<textarea disabled={disabled} maxLength={4000} value={part.chords} placeholder="e.g. G D Em C" onChange={(event) => onUpdate(part.id, { chords: event.target.value })} /></label>
        <button className="btn ghost" type="button" disabled={disabled} onClick={() => onRemove(part.id)}>Remove {part.name || "part"}</button>
      </article>;
    })}</div> : <p className="muted">No saved instrument parts yet. Add a part to capture a separate progression, tuning, and capo for another band role or instrument.</p>}
  </section>;
}

type DialogAction = { label: string; onClick: () => void; variant?: "primary" | "danger" | "ghost" };

type WorkflowDialogProps = {
  title: string;
  description: string;
  actions: DialogAction[];
  onCancel: () => void;
  children?: ReactNode;
};

const WorkflowDialog = ({ title, description, actions, onCancel, children }: WorkflowDialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    initialFocusRef.current?.focus();
    const dialog = dialogRef.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((element) => !element.hasAttribute("disabled"));
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    dialog?.addEventListener("keydown", onKeyDown);
    return () => {
      dialog?.removeEventListener("keydown", onKeyDown);
      if (restoreFocusRef.current?.isConnected) restoreFocusRef.current.focus();
    };
  }, [onCancel]);

  return (
    <div className="chord-workflow-dialog-backdrop">
      <div className="chord-workflow-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}>
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        {children}
        <div className="chord-workflow-dialog__actions">
          {actions.map((action, index) => <button key={action.label} ref={index === 0 ? initialFocusRef : undefined} className={`btn ${action.variant === "primary" ? "primary" : action.variant === "danger" ? "danger" : "ghost"}`} type="button" onClick={action.onClick}>{action.label}</button>)}
          <button className="btn ghost" type="button" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
};

export type ChartImportConflictDialogProps = {
  incomingName: string;
  existingName: string;
  onKeepBoth: () => void;
  onMerge: () => void;
  onReplace: () => void;
  onSkip: () => void;
  onCancel: () => void;
};

export function ChartImportConflictDialog({ incomingName, existingName, onKeepBoth, onMerge, onReplace, onSkip, onCancel }: ChartImportConflictDialogProps) {
  return <WorkflowDialog title="Chart already exists" description={`“${incomingName}” conflicts with the existing chart “${existingName}”. Merge adds missing cards and uniquely named sections, while keeping the existing chart’s settings and conflicting notes.`} actions={[{ label: "Merge non-conflicting details", onClick: onMerge, variant: "primary" }, { label: "Keep both", onClick: onKeepBoth, variant: "ghost" }, { label: "Replace", onClick: onReplace, variant: "danger" }, { label: "Skip", onClick: onSkip, variant: "ghost" }]} onCancel={onCancel} />;
}

export type ChartCommandItem = { id: string; label: string; category: string; keywords?: string; onSelect: () => void };
export function ChordChartCommandPalette({ items, onClose }: { items: ChartCommandItem[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const listId = useId();
  const results = useMemo(() => {
    const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      const haystack = `${item.label} ${item.category} ${item.keywords ?? ""}`.toLocaleLowerCase();
      return terms.every((term) => haystack.includes(term));
    }).slice(0, 12);
  }, [items, query]);
  useEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    return () => { if (restoreFocusRef.current?.isConnected) restoreFocusRef.current.focus(); };
  }, []);
  useEffect(() => setActiveIndex(0), [query]);
  const choose = (index: number) => {
    const item = results[index];
    if (!item) return;
    item.onSelect();
    closeRef.current();
  };
  return <div className="chord-workflow-dialog-backdrop chart-command-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="chord-workflow-dialog chart-command-palette" role="dialog" aria-modal="true" aria-label="Chord chart command search" onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      else if (event.key === "ArrowDown" && results.length) { event.preventDefault(); setActiveIndex((index) => (index + 1) % results.length); }
      else if (event.key === "ArrowUp" && results.length) { event.preventDefault(); setActiveIndex((index) => (index + results.length - 1) % results.length); }
      else if (event.key === "Enter" && results.length) { event.preventDefault(); choose(activeIndex); }
      else if (event.key === "Tab") { event.preventDefault(); inputRef.current?.focus(); }
    }}>
      <label htmlFor={`${listId}-query`}>Search chords, saved charts, and actions</label>
      <input id={`${listId}-query`} ref={inputRef} role="combobox" aria-expanded="true" aria-controls={`${listId}-results`} aria-activedescendant={results[activeIndex] ? `${listId}-${results[activeIndex].id}` : undefined} aria-autocomplete="list" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “G major”, “practice”, or a chart name" />
      <div id={`${listId}-results`} role="listbox" aria-label="Search results" className="chart-command-results">{results.length ? results.map((item, index) => <button key={item.id} id={`${listId}-${item.id}`} type="button" role="option" aria-selected={index === activeIndex} className={index === activeIndex ? "is-active" : ""} onMouseEnter={() => setActiveIndex(index)} onClick={() => choose(index)}><span><strong>{item.label}</strong><small>{item.category}</small></span><kbd>↵</kbd></button>) : <p className="muted">No chord, chart, or action matches.</p>}</div>
      <p className="chart-command-hint">↑ ↓ to navigate · Enter to open · Esc to close</p>
    </section>
  </div>;
}

export type UnsavedChartDialogProps = {
  label?: string;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
};

export function UnsavedChartDialog({ label = "this chart", onSave, onDiscard, onCancel }: UnsavedChartDialogProps) {
  return <WorkflowDialog title="Unsaved changes" description={`Save your changes to ${label} before leaving?`} actions={[{ label: "Save", onClick: onSave, variant: "primary" }, { label: "Discard", onClick: onDiscard, variant: "danger" }]} onCancel={onCancel} />;
}
