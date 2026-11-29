"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { beatsPerBar, paginateArrangementItems, type ExpandedOccurrence } from "../../lib/chordChartArrangement";
import { analyzeInstrumentPartFit, parseSavedPartChord, parseSavedPartChordSymbols, savedPartVoicingMidiNotes, type ChartPartInstrument, type PartRhythmAction, type SavedInstrumentPart, type SavedPartVoicing } from "../../lib/chordChartParts";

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
  manualPageBreakBefore?: boolean;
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
          ...(barIndex === 0 && occurrence.manualPageBreakBefore ? { manualPageBreakBefore: true } : {}),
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
  return paginateArrangementItems(bars, 8).map((pageBars, index) => ({ key: `page-${index + 1}`, bars: pageBars }));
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

function SavedPartDiagram({ voicing, label }: { voicing: SavedPartVoicing; label: string }) {
  const strings = voicing.frets.length;
  const left = 30, right = 30 + Math.max(1, strings - 1) * 24, top = 36, bottom = 126;
  const fretCount = 5;
  const base = Math.max(1, voicing.baseFret);
  const descriptions = voicing.frets.map((fret, index) => `string ${index + 1} ${fret < 0 ? "muted" : fret === 0 ? "open" : `fret ${fret}`}`).join(", ");
  return <svg className="chart-part-diagram" viewBox="0 0 190 150" role="img" aria-label={`${label}: ${descriptions}; base fret ${base}`}>
    <title>{label} · fretboard diagram, base fret {base}</title>
    {Array.from({ length: fretCount + 1 }, (_, index) => <line key={`fret-${index}`} x1={left} x2={right} y1={top + (bottom - top) * index / fretCount} y2={top + (bottom - top) * index / fretCount} stroke="currentColor" strokeWidth={index === 0 && base === 1 ? 2 : 1} />)}
    {Array.from({ length: strings }, (_, index) => <line key={`string-${index}`} x1={left + index * 24} x2={left + index * 24} y1={top} y2={bottom} stroke="currentColor" strokeWidth={1} />)}
    <text x="4" y="22" fontSize="10" fill="currentColor">{base === 1 ? "open" : `fret ${base}`}</text>
    {voicing.frets.map((fret, index) => {
      const x = left + index * 24;
      if (fret < 0 || fret === 0) return <text key={`mark-${index}`} x={x} y={24} textAnchor="middle" fontSize="12" fontWeight="bold" fill="currentColor">{fret < 0 ? "×" : "○"}</text>;
      const row = Math.max(0, Math.min(fretCount - 1, fret - base));
      const y = top + (bottom - top) * (row + 0.5) / fretCount;
      return <g key={`mark-${index}`}><circle cx={x} cy={y} r="7" fill="currentColor" /><text x={x} y={y + 3} textAnchor="middle" fontSize="8" fill="var(--surface, white)">{voicing.intervals[index] || "•"}</text></g>;
    })}
    <text x={right + 9} y={bottom + 12} fontSize="9" fill="currentColor">{strings} strings</text>
  </svg>;
}

function SavedPartDiagramDisclosure({ voicing, label }: { voicing: SavedPartVoicing; label: string }) {
  const [open, setOpen] = useState(false);
  return <div><button className="btn ghost" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? "Hide fretboard diagram" : "Show fretboard diagram"}</button>{open ? <SavedPartDiagram voicing={voicing} label={label} /> : null}</div>;
}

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

function SavedPartsAudition({ parts, bpm }: { parts: SavedInstrumentPart[]; bpm: number }) {
  const [status, setStatus] = useState("Audio audition is idle. Saved parts are synthesized locally only after you press Play.");
  const contextRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioScheduledSourceNode[]>([]);
  const timerRef = useRef<number | null>(null);
  const release = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    sourcesRef.current.forEach((source) => { try { source.stop(); } catch { /* source may have already ended */ } });
    sourcesRef.current = [];
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close();
  }, []);
  useEffect(() => () => release(), [release, parts]);
  const stop = () => { release(); setStatus("Combined audition stopped; scheduled audio was released."); };
  const play = async () => {
    release();
    const solos = parts.filter((part) => part.solo);
    const audible = parts.filter((part) => !part.muted && (!solos.length || part.solo));
    if (!audible.length) { setStatus("No audible parts. Unmute a part or clear solo selections."); return; }
    const AudioCtor = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) { setStatus("Web Audio is unavailable in this browser."); return; }
    const context = new AudioCtor();
    contextRef.current = context;
    await context.resume().catch(() => undefined);
    const beatSeconds = 60 / Math.max(30, Math.min(240, bpm));
    const origin = context.currentTime + 0.08;
    const nodes: AudioScheduledSourceNode[] = [];
    let finalEnd = origin;
    let played = 0;
    audible.forEach((part) => {
      const symbols = part.chords.split(/[\s,|;]+/).slice(0, 32).flatMap((token) => parseSavedPartChordSymbols(token, 1));
      if (!symbols.length) return;
      const bus = context.createGain();
      bus.gain.value = 0.12 * (part.volume ?? 0.8);
      bus.connect(context.destination);
      const actions: PartRhythmAction[] = part.rhythmActions?.length ? part.rhythmActions : ["down", "rest", "down", "rest"];
      const meter = part.meter?.match(/^(\d{1,2})\/(2|4|8|16)$/);
      const beatsPerBar = meter ? Math.max(1, Math.min(32, Number(meter[1]) * 4 / Number(meter[2]))) : 4;
      const beatsPerChord = part.barCount ? Math.max(0.25, Math.min(16, beatsPerBar * part.barCount / symbols.length)) : 2;
      symbols.slice(0, 16).forEach((symbol, chordIndex) => {
        const identity = parseSavedPartChord(symbol);
        const voicing = part.voicings?.find((candidate) => candidate.chord === symbol) ?? part.voicings?.find((candidate) => { const parsed = parseSavedPartChord(candidate.chord); return parsed && identity && parsed.root === identity.root && parsed.quality === identity.quality; });
        if (!voicing) return;
        const notes = savedPartVoicingMidiNotes(part, voicing).flatMap((midi, string) => midi === null ? [] : [{ midi, string }]);
        const slotsPerChord = Math.min(32, Math.max(1, Math.ceil(beatsPerChord * 2)));
        for (let slot = 0; slot < slotsPerChord; slot += 1) {
          const action = actions[slot % actions.length];
          if (!action || action === "rest") continue;
          const ordered = action.endsWith("up") ? notes.slice().reverse() : notes;
          const chordStart = origin + (Math.max(0, part.entryBeat ?? 0) + chordIndex * beatsPerChord + slot * 0.5) * beatSeconds;
          if (chordStart - origin > 30) continue;
          ordered.forEach(({ midi }, stringIndex) => {
            const oscillator = context.createOscillator();
            const envelope = context.createGain();
            const start = chordStart + stringIndex * 0.012;
            const velocity = action.startsWith("accented-") ? 0.34 : 0.24;
            oscillator.type = "triangle";
            oscillator.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
            envelope.gain.setValueAtTime(0.0001, start);
            envelope.gain.exponentialRampToValueAtTime(velocity, start + 0.012);
            envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
            oscillator.connect(envelope).connect(bus);
            oscillator.start(start);
            oscillator.stop(start + 0.27);
            nodes.push(oscillator);
            finalEnd = Math.max(finalEnd, start + 0.3);
            played += 1;
          });
        }
      });
    });
    if (!played) { release(); setStatus("No verified saved shapes matched these part progressions, so nothing was played."); return; }
    sourcesRef.current = nodes;
    const seconds = Math.min(30_000, Math.max(0, finalEnd - context.currentTime) * 1000) + 350;
    timerRef.current = window.setTimeout(() => { release(); setStatus(`Finished local combined audition · ${audible.length} part${audible.length === 1 ? "" : "s"}, ${Math.round(bpm)} BPM.`); }, seconds);
    setStatus(`Playing ${audible.length} saved part${audible.length === 1 ? "" : "s"} together at ${Math.round(bpm)} BPM; part meter, length, entry, rhythm, and mix are approximated. Audio is synthetic and local.`);
  };
  return <div className="chart-action-row chart-part-audition"><button className="btn" type="button" onClick={() => void play()}>Audition saved parts together</button><button className="btn ghost" type="button" onClick={stop}>Stop</button><span className="chart-evidence" role="status" aria-live="polite">{status}</span></div>;
}

export function ChartInstrumentPartsEditor({
  parts, sections, instrumentLabels, tuningChoices, disabled, maxParts, practiceSummary, bpm, onAdd, onUpdate, onRemove, onGenerateVoicings, onPractice,
}: {
  parts: SavedInstrumentPart[];
  sections: string[];
  instrumentLabels: Record<ChartPartInstrument, string>;
  tuningChoices: Record<ChartPartInstrument, Array<{ label: string; notes: string[] }>>;
  disabled: boolean;
  maxParts: number;
  practiceSummary: Record<string, { checks: number; clean: number; missed: number; hitRatePercent: number | null; latestAt: string | null }>;
  bpm: number;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<SavedInstrumentPart>) => void;
  onRemove: (id: string) => void;
  onGenerateVoicings: (part: SavedInstrumentPart) => SavedPartVoicing[];
  onPractice: (part: SavedInstrumentPart, chord: string, outcome: "clean" | "missed") => void;
}) {
  const fitReport = useMemo(() => analyzeInstrumentPartFit(parts), [parts]);
  return <section className="chart-control-group chart-instrument-parts" aria-label="Saved multi-instrument parts">
    <div className="chart-control-heading"><div><span className="label">Arrangement parts · {parts.length}/{maxParts}</span><h2>Save instrument-specific parts</h2></div><button className="btn" type="button" disabled={disabled || parts.length >= maxParts} onClick={onAdd}>Add part</button></div>
    <p className="muted">Each part keeps its instrument, tuning, capo, chord-symbol sequence, rhythm, mix, and generated shapes with the chart. Shape generation is bounded; each saved voicing is rechecked against its chord formula and the part&apos;s tuning/capo. Changes remain a draft until you save the chart.</p>
    {parts.length ? <SavedPartsAudition parts={parts} bpm={bpm} /> : null}
    {parts.length ? <div className="chart-section-cue-grid">{parts.map((part) => {
      const choices = tuningChoices[part.instrument];
      const currentTuning = part.tuning.join(" ");
      const hasTuningChoice = choices.some((choice) => choice.notes.join(" ") === currentTuning);
      return <article key={part.id} className="chart-instrument-part">
        <label>Part name<input disabled={disabled} maxLength={60} value={part.name} onChange={(event) => onUpdate(part.id, { name: event.target.value })} /></label>
        <label>Instrument<select disabled={disabled} value={part.instrument} onChange={(event) => {
          const nextInstrument = event.target.value as ChartPartInstrument;
          const nextTuning = tuningChoices[nextInstrument][0]?.notes ?? part.tuning;
          onUpdate(part.id, { instrument: nextInstrument, tuning: nextTuning.slice(), voicings: [] });
        }}>{(Object.keys(instrumentLabels) as ChartPartInstrument[]).map((instrument) => <option key={instrument} value={instrument}>{instrumentLabels[instrument]}</option>)}</select></label>
        <label>Section<select disabled={disabled} value={part.section} onChange={(event) => onUpdate(part.id, { section: event.target.value })}><option value="">Whole arrangement</option>{part.section && !sections.includes(part.section) ? <option value={part.section}>{part.section} · retained</option> : null}{sections.map((section) => <option key={section} value={section}>{section}</option>)}</select></label>
        <label>Tuning, low to high<select disabled={disabled} value={hasTuningChoice ? currentTuning : "custom"} onChange={(event) => {
          const choice = choices.find((candidate) => candidate.notes.join(" ") === event.target.value);
          if (choice) onUpdate(part.id, { tuning: choice.notes.slice(), voicings: [] });
        }}>{!hasTuningChoice ? <option value="custom">Custom · {currentTuning}</option> : null}{choices.map((choice) => <option key={choice.notes.join("-")} value={choice.notes.join(" ")}>{choice.label} · {choice.notes.join(" ")}</option>)}</select></label>
        <label>Capo<input disabled={disabled} type="number" min={0} max={24} value={part.capo} onChange={(event) => onUpdate(part.id, { capo: Math.max(0, Math.min(24, Number(event.target.value) || 0)), voicings: [] })} /></label>
        <label>Part meter<select disabled={disabled} value={part.meter ?? ""} onChange={(event) => onUpdate(part.id, { meter: event.target.value || undefined })}><option value="">Follow chart</option>{["2/4", "3/4", "4/4", "6/8", "12/8"].map((meter) => <option key={meter}>{meter}</option>)}</select></label>
        <label>Part bars<input disabled={disabled} type="number" min={1} max={1000} placeholder="Follow chart" value={part.barCount ?? ""} onChange={(event) => onUpdate(part.id, { barCount: event.target.value ? Math.max(1, Math.min(1000, Number(event.target.value) || 1)) : undefined })} /></label>
        <label>Entry beat<input disabled={disabled} type="number" min={0} max={64} step={0.5} placeholder="0" value={part.entryBeat ?? ""} onChange={(event) => onUpdate(part.id, { entryBeat: event.target.value ? Math.max(0, Math.min(64, Number(event.target.value) || 0)) : undefined })} /></label>
        <label>Part rhythm<select disabled={disabled} value={part.rhythmActions?.join(",") ?? ""} onChange={(event) => onUpdate(part.id, { rhythmActions: event.target.value ? event.target.value.split(",") as PartRhythmAction[] : undefined })}><option value="">No override · follow chart</option><option value="down,up,down,up">Eighth-note down/up</option><option value="down,rest,down,rest">Quarter-note downs</option><option value="down,rest,rest,rest">Half-time downbeat</option><option value="accented-down,up,down,up">Accented down/up</option></select></label>
        <label>Part volume<input aria-label={`${part.name} part volume`} disabled={disabled} type="range" min={0} max={1} step={0.05} value={part.volume ?? 0.8} onChange={(event) => onUpdate(part.id, { volume: Number(event.target.value) })} /></label>
        <label className="chart-checkbox"><input disabled={disabled} type="checkbox" checked={Boolean(part.muted)} onChange={(event) => onUpdate(part.id, { muted: event.target.checked })} />Mute in combined audition</label>
        <label className="chart-checkbox"><input disabled={disabled} type="checkbox" checked={Boolean(part.solo)} onChange={(event) => onUpdate(part.id, { solo: event.target.checked })} />Solo in combined audition</label>
        <label>Chord sequence<textarea disabled={disabled} maxLength={4000} value={part.chords} placeholder="e.g. G D Em C" onChange={(event) => onUpdate(part.id, { chords: event.target.value, voicings: [] })} /></label>
        <div className="chart-action-row"><button className="btn" type="button" disabled={disabled || !part.chords.trim()} onClick={() => onUpdate(part.id, { voicings: onGenerateVoicings(part) })}>Generate &amp; validate playable shapes</button><span className="muted">Search uses this part&apos;s tuning and capo; up to 32 symbols × 2 shapes.</span></div>
        {part.voicings?.length ? <div className="chart-generated-list" aria-label={`${part.name} verified voicings`}>{part.voicings.map((voicing, index) => {
          const stats = practiceSummary[`${part.id}:${voicing.chord}`] ?? { checks: 0, clean: 0 };
          return <article key={`${voicing.chord}-${index}`} className="chart-generated-voicing"><strong>{voicing.chord} · {voicing.likelyBarre ? "likely barre" : "no likely barre"}</strong><SavedPartDiagramDisclosure voicing={voicing} label={`${part.name} ${voicing.chord}`} /><span>Fret positions, low to high: {voicing.frets.map((fret) => fret < 0 ? "×" : fret).join(" ")}</span><span>Sounding notes: {voicing.notes.filter((note) => note !== "×").join(" · ")}</span><span>Intervals: {voicing.intervals.filter((interval) => interval !== "×").join(" · ")} · base fret {voicing.baseFret}</span><div className="chart-action-row"><button className="btn ghost" type="button" disabled={disabled} onClick={() => onPractice(part, voicing.chord, "clean")}>Mark clean</button><button className="btn ghost" type="button" disabled={disabled} onClick={() => onPractice(part, voicing.chord, "missed")}>Mark missed</button><span className="muted">Part evidence: {stats.clean} clean / {stats.checks} checks</span></div></article>;
        })}</div> : null}
        <button className="btn ghost" type="button" disabled={disabled} onClick={() => onRemove(part.id)}>Remove {part.name || "part"}</button>
      </article>;
    })}</div> : <p className="muted">No saved instrument parts yet. Add a part to capture a separate progression, tuning, and capo for another band role or instrument.</p>}
    {parts.length > 1 ? <div className="chart-part-fit" aria-label="Combined band arrangement check">
      <h3>Combined part fit · {fitReport.chordCount} chord identities</h3>
      <p className="muted">Conservative local check from verified shapes and standard string-octave assumptions. Density and low-register flags are prompts to listen, not arrangement rules.</p>
      {fitReport.state === "needs-voicings" ? <p role="status">Generate verified voicings for at least one part to compare their combined pitch coverage.</p> : null}
      {fitReport.issues.length ? <ul className="chart-health-list">{fitReport.issues.slice(0, 24).map((issue, index) => <li key={issue.kind + "-" + issue.chord + "-" + index} className={issue.kind === "unvoiced" || issue.kind === "missing-tone" || issue.kind === "timing-conflict" || issue.kind === "rhythm-conflict" ? "chart-health-warn" : ""}><strong>{issue.chord} · {issue.kind.replace(/-/g, " ")}</strong><span>{issue.detail} · {issue.parts.join(", ")}</span></li>)}</ul>
        : fitReport.state === "ready" ? <p className="chart-health-ok" role="status">Saved parts cover their chord formulas with no flagged low-register clusters or heavy doubling.</p> : null}
    </div> : <p className="muted">Add a second part to check combined chord-tone coverage, doubling, and close low-register notes.</p>}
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
