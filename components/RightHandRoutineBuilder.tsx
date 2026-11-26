"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RightHandExercise, RightHandTechnique } from "../lib/rightHandExercises";
import { readPracticeAudioPreferences, rightHandSubdivisionsPerBeat, validRightHandPattern, validRightHandPatternToken } from "../lib/rightHandPracticeRuntime";
import { rightHandMeterBarStepCount, rightHandMeterPosition } from "../lib/rightHandMeter";
import { playRecordedGuitarStep, preloadRightHandAudio } from "../lib/recordedAudio";
import { readPracticePlatformState, updatePracticePlatformState, type CustomRightHandRoutine } from "../lib/practicePlatform";
import { duplicateRoutineToken, editRightHandRoutinePattern, insertRoutineToken, moveRoutineToken, removeRoutineToken, replaceRoutineToken, rightHandRoutineEditorState, toggleRoutineTokenAccent, undoRightHandRoutinePattern } from "../lib/rightHandRoutineEditing";
import { parseRightHandMidi, parseRightHandNotation, rightHandPatternFromMidi, type RightHandMidiImport } from "../lib/rightHandNotationImport";

type Props = {
  exercise: RightHandExercise;
  bpm: number;
  meter: string;
  activeRoutineId?: string;
  onApplyRoutine?: (routine: CustomRightHandRoutine) => void;
  onSetBpm?: (bpm: number) => void;
};

const TOKENS: Record<RightHandTechnique, string[]> = {
  strumming: ["D", "U", "X", "·", "D!", "U!"],
  plectrum: ["1D", "1U", "2D", "2U", "3D", "3U", "4D", "4U", "5D", "5U", "6D", "6U", "·", "D!"],
  fingerpicking: ["P6", "P5", "P4", "i3", "m2", "a1", "P6+ima", "im2+3", "·", "P6!"]
};

function usableRoutines(value: unknown, technique: RightHandTechnique) {
  if (!Array.isArray(value)) return [];
  return value.filter((routine): routine is CustomRightHandRoutine => {
    if (!routine || typeof routine !== "object") return false;
    const item = routine as Partial<CustomRightHandRoutine>;
    return typeof item.id === "string" && typeof item.title === "string" && item.title.trim().length > 0
      && item.technique === technique && typeof item.bpm === "number" && Number.isFinite(item.bpm)
      && typeof item.createdAt === "string" && Array.isArray(item.pattern)
      && validRightHandPattern(item.pattern, technique);
  });
}

export default function RightHandRoutineBuilder({ exercise, bpm, meter, onApplyRoutine, onSetBpm }: Props) {
  const [title, setTitle] = useState("");
  const [editor, setEditor] = useState(() => rightHandRoutineEditorState(exercise.pattern.slice(0, 32)));
  const tokens = editor.pattern;
  const [insertAt, setInsertAt] = useState(() => Math.min(exercise.pattern.length, 32));
  const [routines, setRoutines] = useState<CustomRightHandRoutine[]>([]);
  const [selectedRoutineId, setSelectedRoutineId] = useState("");
  const [message, setMessage] = useState("");
  const [notationText, setNotationText] = useState("");
  const [notationPreview, setNotationPreview] = useState<{ pattern: string[]; errors: string[] } | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [pendingMidi, setPendingMidi] = useState<RightHandMidiImport | null>(null);
  const [midiPitchMapping, setMidiPitchMapping] = useState<Record<number, string>>({});
  const [auditioning, setAuditioning] = useState(false);
  const previewContextRef = useRef<AudioContext | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const previewGenerationRef = useRef(0);
  const palette = useMemo(() => TOKENS[exercise.technique], [exercise.technique]);
  const subdivisions = rightHandSubdivisionsPerBeat(exercise.subdivision);
  const tokenPositions = useMemo(() => tokens.map((_, index) => rightHandMeterPosition(index, subdivisions, meter)), [meter, subdivisions, tokens]);

  const stopAudition = useCallback((announce = true) => {
    previewGenerationRef.current += 1;
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = null;
    const context = previewContextRef.current;
    previewContextRef.current = null;
    if (context && context.state !== "closed") void context.close();
    setAuditioning(false);
    if (announce) setMessage("Pattern preview stopped.");
  }, []);

  const updateTokens = (edit: (current: string[]) => string[]) => {
    stopAudition(false);
    setEditor((current) => editRightHandRoutinePattern(current, edit(current.pattern)));
  };

  const audition = async () => {
    if (auditioning) { stopAudition(); return; }
    if (typeof AudioContext === "undefined") { setMessage("Audio preview is not supported in this browser."); return; }
    const preferences = readPracticeAudioPreferences();
    if (preferences.audioMuted || preferences.audioVolume <= 0) { setMessage("Turn on practice audio in accessibility settings to hear a preview."); return; }
    const generation = ++previewGenerationRef.current;
    const context = new AudioContext();
    previewContextRef.current = context;
    setAuditioning(true);
    setMessage("Preparing a short pattern preview…");
    try {
      await context.resume();
      await preloadRightHandAudio(context);
      if (generation !== previewGenerationRef.current) return;
      const previewTokens = tokens.slice(0, Math.min(tokens.length, rightHandMeterBarStepCount(meter, subdivisions)));
      const firstAt = context.currentTime + 0.08;
      const playable = previewTokens.filter((token) => token !== "·" && token !== "-");
      const results = await Promise.all(previewTokens.map((token, index) => token === "·" || token === "-" ? false : playRecordedGuitarStep(context, {
        token,
        technique: exercise.technique,
        accent: token.endsWith("!"),
        volume: preferences.audioVolume * 0.24,
        when: firstAt + index / subdivisions * 60 / bpm,
      })));
      if (generation !== previewGenerationRef.current) return;
      if (results.filter(Boolean).length !== playable.length) throw new Error("A preview sample could not be loaded. Check the offline audio bundle or connection.");
      const previewSeconds = previewTokens.length / subdivisions * 60 / bpm;
      setMessage(`Playing the first ${Math.ceil(previewTokens.length / subdivisions)} pulse${Math.ceil(previewTokens.length / subdivisions) === 1 ? "" : "s"} of the pattern.`);
      previewTimerRef.current = window.setTimeout(() => {
        if (generation !== previewGenerationRef.current) return;
        previewTimerRef.current = null;
        previewContextRef.current = null;
        setAuditioning(false);
        setMessage("Pattern preview complete. Edit or apply it to practise the full routine.");
        if (context.state !== "closed") void context.close();
      }, Math.ceil((previewSeconds + 0.65) * 1000));
    } catch (error) {
      if (generation === previewGenerationRef.current) {
        previewContextRef.current = null;
        setAuditioning(false);
        setMessage(error instanceof Error ? error.message : "Pattern preview could not be played.");
        if (context.state !== "closed") void context.close();
      }
    }
  };

  useEffect(() => () => {
    previewGenerationRef.current += 1;
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current);
    const context = previewContextRef.current;
    previewContextRef.current = null;
    if (context && context.state !== "closed") void context.close();
  }, []);

  const refresh = () => {
    const next = usableRoutines(readPracticePlatformState().customRoutines, exercise.technique);
    setRoutines(next);
    if (selectedRoutineId && !next.some((routine) => routine.id === selectedRoutineId)) setSelectedRoutineId("");
  };

  useEffect(() => {
    stopAudition(false);
    setEditor(rightHandRoutineEditorState(exercise.pattern.slice(0, 32)));
    setInsertAt(Math.min(exercise.pattern.length, 32));
    setTitle("");
    setSelectedRoutineId("");
    setMessage("");
    setNotationText(""); setNotationPreview(null); setPendingMidi(null); setMidiPitchMapping({}); setImportMessage("");
    refresh();
    // The authored exercise remains the identity anchor for custom patterns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id, exercise.technique, stopAudition]);

  const addToken = (token: string) => {
    if (tokens.length >= 32 || !validRightHandPatternToken(token, exercise.technique)) return;
    const position = Math.max(0, Math.min(insertAt, tokens.length));
    updateTokens((current) => insertRoutineToken(current, token, position));
    setInsertAt(position + 1);
  };
  const removeToken = (index: number) => {
    updateTokens((current) => removeRoutineToken(current, index));
    setInsertAt((position) => position > index ? position - 1 : position);
  };
  const duplicateToken = (index: number) => {
    if (tokens.length >= 32) return;
    updateTokens((current) => duplicateRoutineToken(current, index));
    setInsertAt(index + 2);
  };
  const moveToken = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= tokens.length) return;
    updateTokens((current) => moveRoutineToken(current, index, direction));
    setInsertAt(target);
  };
  const replaceToken = (index: number, token: string) => {
    if (!validRightHandPatternToken(token, exercise.technique)) return;
    updateTokens((current) => replaceRoutineToken(current, index, token, exercise.technique));
  };
  const toggleAccent = (index: number) => {
    updateTokens((current) => toggleRoutineTokenAccent(current, index, exercise.technique));
  };

  const applyImportedPattern = (pattern: string[], label: string) => {
    if (!validRightHandPattern(pattern, exercise.technique)) { setImportMessage("The imported pattern needs at least two valid steps for this technique."); return; }
    updateTokens(() => pattern.slice(0, 32)); setInsertAt(Math.min(pattern.length, 32));
    setImportMessage(`${label} loaded into the editor preview. Save or apply the routine when ready.`);
  };

  const previewNotation = () => {
    const parsed = parseRightHandNotation(notationText, exercise.technique);
    setNotationPreview(parsed);
    setImportMessage(parsed.errors.length ? parsed.errors.join(" ") : `Notation preview: ${parsed.pattern.join(" · ")}`);
  };

  const importFile = async (file?: File) => {
    if (!file) return;
    setPendingMidi(null); setMidiPitchMapping({}); setNotationPreview(null);
    if (file.size > 512 * 1024) { setImportMessage("Choose a MIDI or text rhythm file no larger than 512 KB."); return; }
    const name = file.name.toLowerCase();
    try {
      if (name.endsWith(".mid") || name.endsWith(".midi") || file.type === "audio/midi" || file.type === "audio/x-midi") {
        const imported = parseRightHandMidi(await file.arrayBuffer(), subdivisions);
        const mapping = Object.fromEntries(imported.pitches.map((pitch, index) => [pitch, palette[index % palette.length]]));
        setPendingMidi(imported); setMidiPitchMapping(mapping);
        setImportMessage(`${imported.events.length} MIDI note onsets found · ${imported.bpm} BPM detected · review the note-to-stroke mapping before applying.`);
      } else {
        const text = await file.text(); setNotationText(text);
        const parsed = parseRightHandNotation(text, exercise.technique); setNotationPreview(parsed);
        setImportMessage(parsed.errors.length ? parsed.errors.join(" ") : `Notation preview: ${parsed.pattern.join(" · ")}`);
      }
    } catch (error) { setImportMessage(error instanceof Error ? error.message : "This rhythm file could not be imported."); }
  };

  const midiPreview = useMemo(() => {
    if (!pendingMidi) return null;
    try { return rightHandPatternFromMidi(pendingMidi, midiPitchMapping, exercise.technique); }
    catch (error) { return { pattern: [] as string[], warnings: [error instanceof Error ? error.message : "MIDI mapping is incomplete."] }; }
  }, [exercise.technique, midiPitchMapping, pendingMidi]);

  const load = (id: string) => {
    stopAudition(false);
    setSelectedRoutineId(id);
    const routine = routines.find((item) => item.id === id);
    if (!routine) return;
    setTitle(routine.title);
    setEditor(rightHandRoutineEditorState(routine.pattern));
    setInsertAt(routine.pattern.length);
    setMessage(`Loaded ${routine.title}.`);
  };

  const save = () => {
    const cleanTitle = title.trim().slice(0, 80);
    if (!cleanTitle || !validRightHandPattern(tokens, exercise.technique)) {
      setMessage("Add a name and at least two valid tokens for this technique.");
      return;
    }
    const now = new Date().toISOString();
    const id = selectedRoutineId || globalThis.crypto?.randomUUID?.() || `routine-${Date.now()}`;
    const next = updatePracticePlatformState((state) => {
      const routine: CustomRightHandRoutine = { id, title: cleanTitle, pattern: [...tokens], technique: exercise.technique, bpm: Math.max(40, Math.min(180, Math.round(bpm))), createdAt: selectedRoutineId ? (state.customRoutines.find((item) => item.id === id)?.createdAt ?? now) : now };
      const existing = state.customRoutines.some((item) => item.id === id);
      return { ...state, customRoutines: existing ? state.customRoutines.map((item) => item.id === id ? routine : item) : [...state.customRoutines, routine].slice(-80) };
    });
    setRoutines(usableRoutines(next.customRoutines, exercise.technique));
    setSelectedRoutineId(id);
    setTitle(cleanTitle);
    setMessage(selectedRoutineId ? "Routine updated locally." : "Routine saved locally.");
  };

  const remove = () => {
    if (!selectedRoutineId) return;
    const deleted = routines.find((routine) => routine.id === selectedRoutineId);
    const next = updatePracticePlatformState((state) => ({ ...state, customRoutines: state.customRoutines.filter((routine) => routine.id !== selectedRoutineId) }));
    setRoutines(usableRoutines(next.customRoutines, exercise.technique));
    setSelectedRoutineId("");
    setTitle("");
    setMessage(deleted ? `${deleted.title} deleted.` : "Routine deleted.");
  };

  const selectedRoutine = routines.find((routine) => routine.id === selectedRoutineId);
  return (
    <details className="custom-routine-builder">
      <summary>Build a custom routine · {routines.length} saved</summary>
      <div className="routine-editor">
        <label>Routine name<input value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} placeholder="My crossing warmup" /></label>
        {routines.length ? <label>Load saved routine<select value={selectedRoutineId} onChange={(event) => load(event.target.value)}><option value="">New routine</option>{routines.map((routine) => <option key={routine.id} value={routine.id}>{routine.title}</option>)}</select></label> : null}
        <div className="routine-token-palette" aria-label={`${exercise.technique} token palette`}>
          <label className="routine-insert-position">Insert at<select value={insertAt} onChange={(event) => setInsertAt(Number(event.target.value))} aria-label="Choose where the next token is inserted">
            <option value={0}>Beginning</option>
            {tokens.map((token, index) => <option key={`insert-${index}`} value={index + 1}>After step {index + 1} ({token})</option>)}
          </select></label>
          <span className="label">Add a token</span>{palette.map((token) => <button key={token} type="button" onClick={() => addToken(token)} disabled={tokens.length >= 32} aria-label={`Insert ${token} at the selected position`}>{token}</button>)}
        </div>
        <details className="routine-import-tools"><summary>Import notation or MIDI rhythm</summary><p>Imports are limited to 32 pattern steps. MIDI is read locally; note-on events map to the current exercise grid, and velocity ≥ 87% becomes an accent. No file is uploaded.</p><label>Simple notation<input value={notationText} maxLength={2048} onChange={(event) => setNotationText(event.target.value)} placeholder={exercise.technique === "strumming" ? "D U D! · U" : exercise.technique === "plectrum" ? "6D 4U 3D 2U" : "P6 i3 m2 a1"} /></label><div className="routine-import-actions"><button type="button" onClick={previewNotation}>Preview notation</button><button type="button" disabled={!notationPreview?.pattern.length} onClick={() => notationPreview && applyImportedPattern(notationPreview.pattern, "Notation")}>Use notation pattern</button><label>Or choose a local rhythm file<input type="file" accept=".mid,.midi,.txt,.csv,text/plain,audio/midi,audio/x-midi" onChange={(event) => { void importFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label></div>{notationPreview?.errors.length ? <ul className="routine-import-errors">{notationPreview.errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul> : null}{pendingMidi ? <><strong>Map MIDI note pitches to {exercise.technique} strokes</strong><div className="routine-midi-map">{pendingMidi.pitches.map((pitch) => <label key={pitch}>MIDI {pitch}<select value={midiPitchMapping[pitch] ?? ""} onChange={(event) => setMidiPitchMapping((current) => ({ ...current, [pitch]: event.target.value }))}><option value="">Choose token</option>{palette.map((token) => <option key={token} value={token}>{token}</option>)}</select></label>)}</div>{midiPreview?.pattern.length ? <div className="routine-midi-preview" aria-label="MIDI rhythm pattern preview">Preview · {midiPreview.pattern.join(" · ")}</div> : <small>{midiPreview?.warnings.join(" ")}</small>}{midiPreview?.warnings.length ? <small>{midiPreview.warnings.join(" ")}</small> : null}<div className="routine-import-actions"><button type="button" disabled={!midiPreview?.pattern.length} onClick={() => midiPreview && applyImportedPattern(midiPreview.pattern, "MIDI rhythm")}>Use MIDI pattern</button><button type="button" onClick={() => onSetBpm?.(Math.max(40, Math.min(180, pendingMidi.bpm)))} disabled={!onSetBpm}>Use MIDI tempo · {Math.max(40, Math.min(180, pendingMidi.bpm))} BPM</button></div></> : null}<p role="status">{importMessage}</p></details>
        <div className="routine-token-preview" aria-label="Routine pattern preview">
          <span className="label">Preview · {tokens.length}/32 steps</span>
          <small>{exercise.subdivision} grid · {meter} meter · one-bar audition</small>
          <div className="routine-token-list" role="list">
            {tokens.map((token, index) => <div className={`routine-token-step${index % subdivisions === 0 ? " beat-start" : ""}${tokenPositions[index]?.accent ? " accent-start" : ""}`} key={`${token}-${index}`} role="listitem">
              <span className="routine-step-count">{`${tokenPositions[index].barIndex + 1}:${tokenPositions[index].pulseLabel}`}</span>
              <label className="routine-token-value">Step {index + 1}<select value={token} onChange={(event) => replaceToken(index, event.target.value)} aria-label={`Replace token at step ${index + 1}, pulse ${tokenPositions[index].pulse + 1}`}>{palette.map((option) => <option key={option} value={option}>{option}</option>)}{token.endsWith("!") && !palette.includes(token) ? <option value={token}>{token}</option> : null}</select></label>
              <div className="routine-token-controls" aria-label={`Controls for ${token} at step ${index + 1}`}>
                <button type="button" onClick={() => toggleAccent(index)} aria-pressed={token.endsWith("!")} aria-label={`${token.endsWith("!") ? "Remove" : "Add"} accent at step ${index + 1}`} title={token.endsWith("!") ? "Remove accent" : "Accent step"}>!</button>
                <button type="button" onClick={() => moveToken(index, -1)} disabled={index === 0} aria-label={`Move ${token} at step ${index + 1} earlier`} title="Move earlier">↑</button>
                <button type="button" onClick={() => moveToken(index, 1)} disabled={index === tokens.length - 1} aria-label={`Move ${token} at step ${index + 1} later`} title="Move later">↓</button>
                <button type="button" onClick={() => duplicateToken(index)} disabled={tokens.length >= 32} aria-label={`Duplicate ${token} at step ${index + 1}`} title="Duplicate step">＋</button>
                <button type="button" onClick={() => removeToken(index)} aria-label={`Remove ${token} at step ${index + 1}`} title="Remove step">×</button>
              </div>
            </div>)}
          </div>
        </div>
        <div className="routine-actions"><button type="button" onClick={() => setEditor((current) => undoRightHandRoutinePattern(current))} disabled={!editor.undo.length} aria-label="Undo the last pattern edit">Undo last edit</button><button type="button" onClick={() => void audition()}>{auditioning ? "Stop preview" : "Audition first bar"}</button><button type="button" onClick={save}>{selectedRoutine ? "Update routine" : "Save routine"}</button>{selectedRoutine ? <><button type="button" onClick={() => onApplyRoutine?.(selectedRoutine)} disabled={!onApplyRoutine}>Apply to player</button><button type="button" onClick={remove}>Delete</button></> : null}</div>
      </div>
      <p role="status">{message || "Choose an insertion point, then add, reorder, duplicate, or remove individual steps."}</p>
    </details>
  );
}
