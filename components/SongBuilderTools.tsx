"use client";

import { useEffect, useMemo, useState } from "react";
import type { LibrarySong, SongComposition, SongCompositionEvent, SongCompositionMeasure, SongCompositionSection, SongCompositionTrack } from "@/lib/songLibrary";
import { alignSectionLyrics, checkComposition, editMeasure, eventLabel, findCompositionHarmonicClashes, optimizeSectionVoicings, pasteMeasures, suggestHarmonicChords, suggestVoicings, TECHNIQUES, transposeComposition } from "@/lib/songBuilderEditing";
import { suggestFingerings, writeAcrossBars } from "@/lib/songBuilderStudio";
import { eventMidiPitches, measureQuarterBeats, midiNoteLabel, SONG_BUILDER_DRUMS, songBuilderDrumName } from "@/lib/songBuilder";
import { createSongBuilderAudio } from "@/lib/songBuilderAudio";

const MIX_PRESETS_STORAGE_KEY = "chord-hero-song-builder-mix-presets-v1";
type TrackMixPreset = { id: string; name: string; tracks: Array<{ key: string; volume: number; pan: number; reverb: number; muted: boolean; solo: boolean; sound?: SongCompositionTrack["sound"] }> };
function fingeringNumbers(frets: Array<number | null>) {
  const positions = [...new Set(frets.filter((fret): fret is number => fret !== null && fret > 0))].sort((left, right) => left - right);
  return frets.map((fret) => fret === null || fret === 0 ? null : Math.min(4, positions.indexOf(fret) + 1));
}

export type PracticeSettings = { enabled: boolean; start: number; end: number; beat: number; countIn: boolean; increase: number; maximum: number };
export type ScoreSettings = { barsPerLine: number; trackId: string; diagrams: boolean; sectionBreaks: boolean; paper: "letter" | "a4"; orientation: "landscape" | "portrait" };
type Props = {
  workspace: "compose" | "arrange" | "practice" | "export";
  song: LibrarySong; composition: SongComposition; section: SongCompositionSection; track: SongCompositionTrack; measureIndex: number;
  selectedEventId: string; onSelectEvent: (id: string) => void; onChange: (composition: SongComposition) => void;
  onMessage: (message: string) => void; onLocate: (sectionId: string, trackId: string, measureIndex: number) => void;
  practice: PracticeSettings; onPractice: (settings: PracticeSettings) => void; score: ScoreSettings; onScore: (settings: ScoreSettings) => void;
  onDownload: (format: "midi" | "musicxml") => void; onImport: (file: File) => void;
  onRevision: (name: string) => void; onRestore: (composition: SongComposition) => void;
};

export default function SongBuilderTools(props: Props) {
  const { song, composition, section, track, measureIndex, selectedEventId, onSelectEvent, onChange, practice, onPractice, score, onScore } = props;
  const [rangeStart, setRangeStart] = useState(1); const [rangeEnd, setRangeEnd] = useState(1);
  const [clipboard, setClipboard] = useState<SongCompositionMeasure[]>([]); const [transpose, setTranspose] = useState(0); const [shift, setShift] = useState(0);
  const [revisionName, setRevisionName] = useState("");
  const [songTranspose, setSongTranspose] = useState(0);
  const [mixPresetName, setMixPresetName] = useState("");
  const [mixPresets, setMixPresets] = useState<TrackMixPreset[]>([]);
  const [mixPresetsLoaded, setMixPresetsLoaded] = useState(false);
  const measures = section.measuresByTrack[track.id] ?? [];
  const measure = measures[measureIndex]; const event = measure?.events.find((item) => item.id === selectedEventId);
  const issues = useMemo(() => checkComposition(composition), [composition]);
  const harmonicClashes = useMemo(() => findCompositionHarmonicClashes(composition), [composition]);
  const previous = measures.flatMap((bar, barIndex) => bar.events.filter((item) => item.kind === "chord" && (barIndex < measureIndex || barIndex === measureIndex && item.startBeat < (event?.startBeat ?? Infinity))).map((item) => ({ item, barIndex }))).sort((left, right) => left.barIndex - right.barIndex || left.item.startBeat - right.item.startBeat).at(-1)?.item.voicing;
  const chord = event?.kind === "chord" ? event.chord ?? "C" : "C";
  const voicings = useMemo(() => suggestVoicings(track, chord, previous), [track, chord, previous]);
  const harmonicChords = useMemo(() => suggestHarmonicChords(composition.key, chord), [composition.key, chord]);
  const fretted = ["guitar", "ukulele", "bass"].includes(track.instrument);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MIX_PRESETS_STORAGE_KEY) ?? "[]");
      setMixPresets(Array.isArray(saved) ? saved.filter((item): item is TrackMixPreset => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.tracks)).slice(-24) : []);
    } catch { setMixPresets([]); }
    setMixPresetsLoaded(true);
  }, []);
  useEffect(() => {
    if (!mixPresetsLoaded) return;
    try { localStorage.setItem(MIX_PRESETS_STORAGE_KEY, JSON.stringify(mixPresets.slice(-24))); }
    catch { props.onMessage("Mix presets could not be saved. Browser storage may be full."); }
  }, [mixPresets, mixPresetsLoaded, props.onMessage]);
  const changeEvent = (patch: Partial<SongCompositionEvent>) => { if (!event)return;try{if(patch.durationBeats!==undefined||patch.startBeat!==undefined)onChange(writeAcrossBars(composition,section.id,track.id,measureIndex,{...event,...patch},event.id));else onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.map((item) => item.id === event.id ? { ...item, ...patch } : item) })));}catch(error){props.onMessage(error instanceof Error?error.message:"Could not update the event.");} };
  const changeTrack = (id: string, patch: Partial<SongCompositionTrack>) => onChange({ ...composition, tracks: composition.tracks.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const changeSectionMix = (id: string, key: "volume" | "pan" | "reverb", value: number) => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, mixByTrack: { ...item.mixByTrack, [id]: { ...item.mixByTrack?.[id], [key]: value } } } : item) });
  const number = (value: string, min: number, max: number, fallback: number) => Math.max(min, Math.min(max, Number(value) || fallback));
  async function previewVoicing(voicing: Array<number | null>) {
    const audio = createSongBuilderAudio();
    try { const pitches = eventMidiPitches(track, { id: "preview", kind: "chord", chord, voicing, startBeat: 0, durationBeats: 1 }); await audio.prepare(pitches, false, [track.instrument]); pitches.forEach((midi, i) => audio.play(midi, audio.context.currentTime + i * 0.025, 1, track.instrument, false, track)); }
    catch { props.onMessage("This browser could not play the chord preview."); }
    finally { window.setTimeout(() => audio.close(), 1800); }
  }
  function resolveHarmonicClash(clash: (typeof harmonicClashes)[number]) {
    const targetSection = composition.sections.find((item) => item.id === clash.sectionId);
    const targetTrack = composition.tracks.find((item) => item.id === clash.trackId);
    const targetEvent = targetSection?.measuresByTrack[clash.trackId]?.[clash.measureIndex]?.events.find((item) => item.id === clash.eventId);
    if (!targetSection || !targetTrack || !targetEvent) return;
    const fretted = ["guitar", "ukulele", "bass"].includes(targetTrack.instrument);
    let updatedEvent: SongCompositionEvent;
    if (fretted) {
      const positions = targetTrack.tuning.flatMap((open, index) => {
        const fret = clash.suggestedPitch - open - targetTrack.capo;
        return fret >= 0 && fret <= 24 ? [{ string: targetTrack.tuning.length - index, fret }] : [];
      }).sort((left, right) => Math.abs(left.fret - (targetEvent.fret ?? 0)) - Math.abs(right.fret - (targetEvent.fret ?? 0)) || left.fret - right.fret);
      updatedEvent = { ...targetEvent, midiPitches: [clash.suggestedPitch], string: positions[0]?.string, fret: positions[0]?.fret };
    } else {
      const pitches = targetEvent.midiPitches?.length ? targetEvent.midiPitches.map((pitch) => pitch === clash.pitch ? clash.suggestedPitch : pitch) : [clash.suggestedPitch];
      updatedEvent = { ...targetEvent, midiPitches: pitches };
    }
    onChange(editMeasure(composition, clash.sectionId, clash.trackId, clash.measureIndex, (measure) => ({ ...measure, events: measure.events.map((item) => item.id === targetEvent.id ? updatedEvent : item) })));
    props.onLocate(clash.sectionId, clash.trackId, clash.measureIndex);
    props.onMessage(`Changed the note to ${midiNoteLabel(clash.suggestedPitch)} to fit ${clash.chord}. Undo restores the original note.`);
  }

  return <section className="song-builder-card card builder-tools" aria-label="Composition tools">
    <h2>Composition tools</h2>
    <details open data-tool="compose"><summary>Edit notes and measures</summary>
      <p>Click a written event in the grid or choose it here. Change its settings directly; use Delete event to remove it.</p>
      <div className="song-builder-fields">
        <label>Event in current bar<select value={event?.id ?? ""} onChange={(e) => onSelectEvent(e.target.value)}><option value="">Select an event</option>{measure?.events.map((item) => <option key={item.id} value={item.id}>Beat {Number((item.startBeat + 1).toFixed(3))}: {track.instrument === "percussion" && item.kind === "note" ? songBuilderDrumName(item.midiPitches?.[0] ?? 36) : eventLabel(item)}</option>)}</select></label>
        {event ? <>
          <label>Start beat<input type="number" min={1} max={measureQuarterBeats(section.timeSignature ?? composition.timeSignature) + 1} step={1 / 12} value={event.startBeat + 1} onChange={(e) => changeEvent({ startBeat: Math.max(0, Math.min(measureQuarterBeats(section.timeSignature ?? composition.timeSignature) - 1 / 96, (Number(e.target.value) || 1) - 1)) })}/></label>
          <label>Length in quarter beats<input type="number" min={1 / 96} max={16} step={1 / 12} value={event.durationBeats} onChange={(e) => changeEvent({ durationBeats: number(e.target.value, 1 / 96, 16, 1) })}/></label>
          {event.kind === "chord" ? <label>Chord symbol<input value={event.chord ?? ""} onChange={(e) => changeEvent({ chord: e.target.value, voicing: undefined, midiPitches: undefined })}/></label> : event.kind === "note" ? fretted ? <>
            <label>Note string<input type="number" min={1} max={track.tuning.length} value={event.string ?? 1} onChange={(e) => changeEvent({ string: number(e.target.value, 1, track.tuning.length, 1), fret: event.fret ?? 0, midiPitches: undefined })}/></label>
            <label>Note fret<input type="number" min={0} max={24} value={event.fret ?? 0} onChange={(e) => changeEvent({ fret: number(e.target.value, 0, 24, 0), string: event.string ?? 1, midiPitches: undefined })}/></label>
          </> : track.instrument === "percussion" ? <label>Drum sound<select value={event.midiPitches?.[0] ?? 36} onChange={(e) => changeEvent({ midiPitches: [Number(e.target.value)], string: undefined, fret: undefined })}>{SONG_BUILDER_DRUMS.map((drum) => <option key={drum.pitch} value={drum.pitch}>{drum.label} · MIDI {drum.pitch}</option>)}</select></label> : <label>Pitch · MIDI number<input type="number" min={0} max={127} value={event.midiPitches?.[0] ?? 60} onChange={(e) => changeEvent({ midiPitches: [number(e.target.value, 0, 127, 60)], string: undefined, fret: undefined })}/></label> : null}
          {event.kind === "note" ? <label>Lyric or syllable<input maxLength={120} value={event.lyric ?? ""} placeholder="Align a word to this note" onChange={(e) => changeEvent({ lyric: e.target.value || undefined })}/></label> : null}
          {event.kind === "chord" ? <div className="song-builder-wide"><strong>Harmony coach · {composition.key}</strong><p>These diatonic triads show a common musical role. Try a resting chord, a setup chord, or a dominant that leads home. Choosing one preserves the event timing.</p><div className="builder-harmony-suggestions">{harmonicChords.map((idea) => <button key={idea.chord} type="button" className="btn" title={idea.explanation} aria-label={`${idea.roman} ${idea.chord}, ${idea.role}: ${idea.explanation}`} onClick={() => { const shape = suggestVoicings(track, idea.chord, previous)[0]; changeEvent({ chord: idea.chord, voicing: shape, midiPitches: undefined }); }}>{idea.roman} · {idea.chord}<small>{idea.role}</small></button>)}</div>{harmonicChords.length ? <ul className="builder-harmony-notes">{harmonicChords.map((idea) => <li key={idea.chord}><strong>{idea.roman} · {idea.role}:</strong> {idea.explanation}</li>)}</ul> : <p>No scale chords are available for this key.</p>}</div> : null}
          <label>Technique<select value={event.technique ?? ""} onChange={(e) => changeEvent({ technique: e.target.value as SongCompositionEvent["technique"] || undefined })}><option value="">None</option>{TECHNIQUES.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Tuplet<select value={event.tuplet ?? ""} onChange={(e) => { const tuplet = Number(e.target.value) || undefined; changeEvent({ tuplet, durationBeats: tuplet ? (tuplet === 3 ? 1 : 2) / tuplet : 0.5 }); }}><option value="">None</option><option value={3}>Triplet eighth</option><option value={5}>Quintuplet eighth</option><option value={7}>Septuplet eighth</option></select></label>
          <label className="song-builder-check"><input type="checkbox" checked={event.tie ?? false} onChange={(e) => changeEvent({ tie: e.target.checked })}/>Tie to next matching note</label>
          <label className="song-builder-check"><input type="checkbox" checked={event.accent ?? false} onChange={(e) => changeEvent({ accent: e.target.checked })}/>Accent</label>
          <button type="button" className="btn" onClick={() => changeEvent({ durationBeats: Math.min(16, event.durationBeats * 1.5) })}>Dot duration ×1.5</button>
          <button type="button" className="btn" onClick={() => { onChange(editMeasure(composition, section.id, track.id, measureIndex, (current) => ({ ...current, events: current.events.filter((item) => item.id !== event.id) }))); onSelectEvent(""); }}>Delete event</button>
        </> : null}
      </div>
      {event?.kind === "chord" ? <div><h3>Suggested chord diagrams</h3><p>Ranked for a small hand stretch and a short move from the previous chord. Digits inside the dots suggest left-hand fingers.</p><div className="builder-voicings">{voicings.map((frets) => { const fingers = fingeringNumbers(frets); const firstFret = Math.max(1, Math.min(...frets.filter((f): f is number => f !== null && f > 0))); return <div key={frets.join()}><svg role="img" aria-label={`${chord} frets ${frets.map((fret) => fret ?? "X").join(" ")}; fingers ${fingers.map((finger) => finger ?? "open").join(" ")}`} viewBox="0 0 130 110"><text x="65" y="12" textAnchor="middle">{chord}</text>{frets.map((fret, i) => { const x = 15 + i * 100 / Math.max(1, frets.length - 1); const y = 36 + ((fret === null ? firstFret : fret) - firstFret) * 17; return <g key={i}><line x1={x} y1="28" x2={x} y2="96" stroke="currentColor"/>{fret ? <><circle cx={x} cy={y} r="6" fill="currentColor"/><text x={x} y={y + 2.5} fill="var(--surface, white)" fontSize="7" fontWeight="700" textAnchor="middle">{fingers[i]}</text></> : null}<text x={x} y="24" textAnchor="middle">{fret ?? "×"}</text></g>; })}{[0, 1, 2, 3, 4].map((row) => <line key={row} x1="15" y1={28 + row * 17} x2="115" y2={28 + row * 17} stroke="currentColor"/>)}</svg><button className="btn" type="button" onClick={() => changeEvent({ voicing: frets, midiPitches: undefined })}>Use shape</button><button className="btn" type="button" onClick={() => void previewVoicing(frets)}>Hear shape</button></div>; })}</div></div> : null}
      <h3>Copy a passage</h3><div className="song-builder-fields">
        <label>First bar<input type="number" min={1} max={measures.length} value={rangeStart} onChange={(e) => setRangeStart(number(e.target.value, 1, measures.length, 1))}/></label>
        <label>Last bar<input type="number" min={rangeStart} max={measures.length} value={rangeEnd} onChange={(e) => setRangeEnd(number(e.target.value, rangeStart, measures.length, rangeStart))}/></label>
        <button className="btn" type="button" onClick={() => { const copied = structuredClone(measures.slice(rangeStart - 1, Math.max(rangeStart, rangeEnd))).map((measure) => ({ ...measure, events: measure.events.map((event) => ({ ...event, midiPitches: eventMidiPitches(track, event) })) })); setClipboard(copied); props.onMessage(`Copied ${copied.length} bars. Choose a track, section, and destination bar to paste.`); }}>Copy bars</button>
        <label>Transpose semitones<input type="number" min={-24} max={24} value={transpose} onChange={(e) => setTranspose(number(e.target.value, -24, 24, 0))}/></label>
        <label>Shift quarter beats<input type="number" min={-16} max={16} step={0.25} value={shift} onChange={(e) => setShift(number(e.target.value, -16, 16, 0))}/></label>
        <button className="btn" type="button" disabled={!clipboard.length || measureIndex + clipboard.length > 512} onClick={() => { onChange(pasteMeasures(composition, section.id, track.id, measureIndex, clipboard, transpose, shift)); props.onMessage(`Pasted ${clipboard.length} bars at bar ${measureIndex + 1}. Check the composition for fret and timing issues.`); }}>Paste at selected bar</button>
      </div>
    </details>
    <details data-tool="arrange"><summary>Transpose the whole song</summary><p>Move every pitched track and the displayed key together. Fretted notes are reassigned to nearby playable positions when the tuning allows.</p><div className="builder-inline-actions"><label>Semitones<select value={songTranspose} onChange={(event) => setSongTranspose(Number(event.target.value))}>{Array.from({ length: 25 }, (_, index) => index - 12).map((value) => <option key={value} value={value}>{value > 0 ? `+${value}` : value} {value === 0 ? "· no change" : value === 12 || value === -12 ? "· octave" : ""}</option>)}</select></label><button className="btn primary" type="button" disabled={songTranspose === 0} onClick={() => { onChange(transposeComposition(composition, songTranspose)); props.onMessage(`Transposed the complete song by ${songTranspose > 0 ? "+" : ""}${songTranspose} semitones. Check any fretted notes reported as unplayable.`); setSongTranspose(0); }}>Transpose all tracks</button></div></details>
    <details data-tool="practice"><summary>Track mixer</summary><p>Mix, mute, or solo tracks for playback. Named mix presets are saved in this browser and can be reused across songs.</p><div className="builder-mixer">{composition.tracks.map((item) => <fieldset key={item.id}>
      <legend>{item.name}</legend>
      <label>Volume<input type="range" min={0} max={1} step={0.05} value={item.volume ?? 1} onChange={(e) => changeTrack(item.id, { volume: Number(e.target.value) })}/></label>
      <label>Pan<input type="range" min={-1} max={1} step={0.1} value={item.pan ?? 0} onChange={(e) => changeTrack(item.id, { pan: Number(e.target.value) })}/></label>
      {item.instrument !== "percussion" ? <label>Sound<select value={item.sound ?? "clean"} onChange={(e) => changeTrack(item.id, { sound: e.target.value as SongCompositionTrack["sound"] })}>{[["clean", "Clean sampled"], ["acoustic", "Acoustic"], ["warm", "Warm"], ["bright", "Bright"], ["electric", "Electric lead"], ["organ", "Organ"], ["bell", "Bell"], ["synth", "Soft synth"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label> : null}
      <label>Reverb · {Math.round((item.reverb ?? 0) * 100)}%<input type="range" min={0} max={1} step={0.05} value={item.reverb ?? 0} onChange={(e) => changeTrack(item.id, { reverb: Number(e.target.value) })}/></label>
      <label className="song-builder-check"><input type="checkbox" checked={item.muted ?? false} onChange={(e) => changeTrack(item.id, { muted: e.target.checked })}/>Mute</label>
      <label className="song-builder-check"><input type="checkbox" checked={item.solo ?? false} onChange={(e) => changeTrack(item.id, { solo: e.target.checked })}/>Solo</label>
    </fieldset>)}</div><div className="builder-mix-presets"><div className="song-builder-fields"><label>Mix preset name<input maxLength={60} value={mixPresetName} onChange={(event) => setMixPresetName(event.target.value)} placeholder="Balanced rehearsal" /></label><button className="btn" type="button" disabled={composition.tracks.length === 0} onClick={() => { const preset: TrackMixPreset = { id: crypto.randomUUID(), name: mixPresetName.trim() || `${song.title} mix`, tracks: composition.tracks.map((item) => ({ key: `${item.instrument}:${item.name}`, volume: item.volume ?? 1, pan: item.pan ?? 0, reverb: item.reverb ?? 0, muted: item.muted ?? false, solo: item.solo ?? false, sound: item.sound })) }; setMixPresets((current) => [...current, preset].slice(-24)); setMixPresetName(""); props.onMessage(`Saved mix preset “${preset.name}” in this browser.`); }}>Save current mix</button><button className="btn" type="button" onClick={() => onChange({ ...composition, tracks: composition.tracks.map((item) => ({ ...item, volume: 1, pan: 0, reverb: 0, muted: false, solo: false, sound: "clean" })) })}>Reset mix</button></div>{mixPresets.map((preset) => <div className="builder-inline-actions" key={preset.id}><strong>{preset.name}</strong><button className="btn" type="button" onClick={() => { const settings = new Map(preset.tracks.map((item) => [item.key, item])); onChange({ ...composition, tracks: composition.tracks.map((item) => { const saved = settings.get(`${item.instrument}:${item.name}`); return saved ? { ...item, volume: saved.volume, pan: saved.pan, reverb: saved.reverb, muted: saved.muted, solo: saved.solo, sound: saved.sound } : item; }) }); props.onMessage(`Applied ${preset.name}. Tracks without a matching name and instrument kept their current mix.`); }}>Apply</button><button className="text-button" type="button" onClick={() => setMixPresets((current) => current.filter((item) => item.id !== preset.id))}>Remove</button></div>)}</div></details>
    <details data-tool="arrange"><summary>Section mix automation · {section.title}</summary><p>Set a section-specific mix. Playback and full-song WAV export glide to these levels at the start of this section.</p><div className="builder-section-mix">{composition.tracks.map((item) => { const mix = section.mixByTrack?.[item.id] ?? {}; return <fieldset key={item.id}><legend>{item.name}</legend><label>Volume · {Math.round((mix.volume ?? item.volume ?? 1) * 100)}%<input type="range" min={0} max={1} step={0.05} value={mix.volume ?? item.volume ?? 1} onChange={(event) => changeSectionMix(item.id, "volume", Number(event.target.value))}/></label><label>Pan · {Math.round((mix.pan ?? item.pan ?? 0) * 100)}%<input type="range" min={-1} max={1} step={0.1} value={mix.pan ?? item.pan ?? 0} onChange={(event) => changeSectionMix(item.id, "pan", Number(event.target.value))}/></label><label>Reverb · {Math.round((mix.reverb ?? item.reverb ?? 0) * 100)}%<input type="range" min={0} max={1} step={0.05} value={mix.reverb ?? item.reverb ?? 0} onChange={(event) => changeSectionMix(item.id, "reverb", Number(event.target.value))}/></label></fieldset>; })}</div><button className="btn" type="button" disabled={!section.mixByTrack} onClick={() => onChange({ ...composition, sections: composition.sections.map((item) => { if (item.id !== section.id) return item; const mixByTrack = { ...item.mixByTrack }; delete mixByTrack[track.id]; return { ...item, mixByTrack: Object.keys(mixByTrack).length ? mixByTrack : undefined }; }) })}>Reset {track.name} section mix</button></details>
    <details data-tool="compose"><summary>Time lyrics to the melody</summary><p>Distribute the section words across note events on the selected track. Edit individual syllables in the event controls.</p><button className="btn" type="button" onClick={() => { onChange(alignSectionLyrics(composition, section.id, track.id)); props.onMessage(`Lyrics aligned across the notes in ${track.name}.`); }}>Align section lyrics to {track.name}</button></details>
    {fretted ? <details data-tool="compose"><summary>Voice leading for {section.title}</summary><p>Choose playable chord shapes across the whole section, favoring small fret changes between consecutive chords.</p><button className="btn" type="button" disabled={!measures.some((bar) => bar.events.some((item) => item.kind === "chord"))} onClick={() => { onChange(optimizeSectionVoicings(composition, section.id, track.id)); props.onMessage(`Suggested connected chord voicings for ${track.name} in ${section.title}. Undo restores the previous shapes.`); }}>Optimize section voicings</button></details> : null}
    <details data-tool="practice"><summary>Practice a passage</summary><div className="song-builder-fields">
      <label className="song-builder-check"><input type="checkbox" checked={practice.enabled} onChange={(e) => onPractice({ ...practice, enabled: e.target.checked })}/>Use bars from the selected playback range</label>
      <label>Start bar<input type="number" min={1} value={practice.start} onChange={(e) => onPractice({ ...practice, start: number(e.target.value, 1, 32768, 1) })}/></label>
      <label>End bar<input type="number" min={practice.start} value={practice.end} onChange={(e) => onPractice({ ...practice, end: number(e.target.value, practice.start, 32768, practice.start) })}/></label>
      <label>Start beat<input type="number" min={1} max={16} step={0.25} value={practice.beat} onChange={(e) => onPractice({ ...practice, beat: number(e.target.value, 1, 16, 1) })}/></label>
      <label className="song-builder-check"><input type="checkbox" checked={practice.countIn} onChange={(e) => onPractice({ ...practice, countIn: e.target.checked })}/>Count in</label>
      <label>Increase each loop · %<input type="number" min={0} max={20} value={practice.increase} onChange={(e) => onPractice({ ...practice, increase: number(e.target.value, 0, 20, 0) })}/></label>
      <label>Maximum tempo · %<input type="number" min={50} max={200} value={practice.maximum} onChange={(e) => onPractice({ ...practice, maximum: number(e.target.value, 50, 200, 120) })}/></label>
      <label>Swing · {Math.round((composition.swing ?? 0) * 100)}%<input type="range" min={0} max={0.5} step={0.05} value={composition.swing ?? 0} onChange={(e) => onChange({ ...composition, swing: Number(e.target.value) })}/></label>
      <label>Humanize playback · {Math.round(composition.humanize ?? 0)}%<input type="range" min={0} max={100} step={5} value={composition.humanize ?? 0} onChange={(e) => onChange({ ...composition, humanize: Number(e.target.value) })}/></label>
    </div><p>Use Shift+click or drag across the bar buttons to select a passage. Click a grid position, then “Start here” to practice from that beat.</p></details>
    <details data-tool="export"><summary>Score layout and file exchange</summary><div className="song-builder-fields">
      <label>Measures per line<select value={score.barsPerLine} onChange={(e) => onScore({ ...score, barsPerLine: Number(e.target.value) })}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
      <label>PDF paper<select value={score.paper} onChange={(e) => onScore({ ...score, paper: e.target.value as ScoreSettings["paper"] })}><option value="letter">Letter</option><option value="a4">A4</option></select></label>
      <label>PDF orientation<select value={score.orientation} onChange={(e) => onScore({ ...score, orientation: e.target.value as ScoreSettings["orientation"] })}><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></label>
      <label>Instrument part<select value={score.trackId} onChange={(e) => onScore({ ...score, trackId: e.target.value })}><option value="">All tracks</option>{composition.tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="song-builder-check"><input type="checkbox" checked={score.diagrams} onChange={(e) => onScore({ ...score, diagrams: e.target.checked })}/>Include chord diagrams</label>
      <label className="song-builder-check"><input type="checkbox" checked={score.sectionBreaks} onChange={(e) => onScore({ ...score, sectionBreaks: e.target.checked })}/>Start sections on a new page</label>
      <label className="song-builder-check"><input type="checkbox" checked={section.pageBreak ?? false} onChange={(e) => onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, pageBreak: e.target.checked } : item) })}/>Page break before this section</label>
      <button className="btn" type="button" onClick={() => props.onDownload("midi")}>Download MIDI</button><button className="btn" type="button" onClick={() => props.onDownload("musicxml")}>Download MusicXML</button>
      <label>Import MIDI, MusicXML, or ChordPro<input type="file" accept=".mid,.midi,.musicxml,.xml,.mxl,.json,.cho,.chordpro,.pro,.txt" onChange={(e) => { const file = e.target.files?.[0]; if (file) props.onImport(file); e.target.value = ""; }}/></label>
    </div><p>Imports create a new song. Use MusicXML (.xml/.musicxml/.mxl), MIDI format 0/1, portable composition JSON, or ChordPro/plain lyric charts (.cho/.pro/.txt) with inline chord labels such as [C]words [G]here. Expressive audio effects are previewed; MIDI exports include pitched notes and percussion hits.</p></details>
    <details data-tool="arrange"><summary>Version history and recovery</summary><div className="song-builder-fields"><label>Revision name<input maxLength={80} value={revisionName} onChange={(e) => setRevisionName(e.target.value)}/></label><button className="btn" type="button" onClick={() => { props.onRevision(revisionName.trim() || "Named revision"); setRevisionName(""); }}>Save revision</button></div><p>Recent autosaves and named revisions are kept with Song Library backups. Restoring a revision can be undone.</p><ul>{song.builderRevisions?.slice().reverse().map((revision) => <li key={revision.id}><button type="button" className="btn" onClick={() => props.onRestore(revision.composition)}>Restore {revision.name} · {new Date(revision.savedAt).toLocaleString()}</button></li>)}</ul></details>
    <details><summary>Melody and chord review · {harmonicClashes.length} suggestions</summary><p>Strong-beat notes a semitone or tone away from another track’s active chord are listed as possible clashes. Chromatic and passing tones may be intentional.</p>{harmonicClashes.length ? <ul className="builder-harmony-clashes">{harmonicClashes.slice(0, 80).map((clash) => <li key={`${clash.sectionId}:${clash.trackId}:${clash.eventId}`}><span><strong>{clash.sectionTitle} · bar {clash.measureIndex + 1}:</strong> {midiNoteLabel(clash.pitch)} over {clash.chord}</span><button className="btn" type="button" onClick={() => resolveHarmonicClash(clash)}>Try {midiNoteLabel(clash.suggestedPitch)}</button></li>)}</ul> : <p>No likely strong-beat clashes found.</p>}</details>
    <details><summary>Composition checks · {issues.length} {issues.length === 1 ? "note" : "notes"}</summary>{issues.length ? <ul>{issues.slice(0, 100).map((issue, i) => <li key={i}><button type="button" className="text-button" onClick={() => props.onLocate(issue.sectionId, issue.trackId, issue.measureIndex)}>{issue.message}</button></li>)}</ul> : <p>No rhythm gaps, timing, overlap, pitch-range, voicing, or cross-track unison issues found.</p>}</details>
  </section>;
}
