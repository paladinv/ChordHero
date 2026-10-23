"use client";

import { useEffect, useMemo, useState } from "react";
import type { RightHandExercise, RightHandTechnique } from "../lib/rightHandExercises";
import { validRightHandPattern, validRightHandPatternToken } from "../lib/rightHandPracticeRuntime";
import { readPracticePlatformState, updatePracticePlatformState, type CustomRightHandRoutine } from "../lib/practicePlatform";
import { duplicateRoutineToken, insertRoutineToken, moveRoutineToken, removeRoutineToken, replaceRoutineToken, toggleRoutineTokenAccent } from "../lib/rightHandRoutineEditing";

type Props = {
  exercise: RightHandExercise;
  bpm: number;
  activeRoutineId?: string;
  onApplyRoutine?: (routine: CustomRightHandRoutine) => void;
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

export default function RightHandRoutineBuilder({ exercise, bpm, onApplyRoutine }: Props) {
  const [title, setTitle] = useState("");
  const [tokens, setTokens] = useState<string[]>(() => exercise.pattern.slice(0, 32));
  const [insertAt, setInsertAt] = useState(() => Math.min(exercise.pattern.length, 32));
  const [routines, setRoutines] = useState<CustomRightHandRoutine[]>([]);
  const [selectedRoutineId, setSelectedRoutineId] = useState("");
  const [message, setMessage] = useState("");
  const palette = useMemo(() => TOKENS[exercise.technique], [exercise.technique]);

  const refresh = () => {
    const next = usableRoutines(readPracticePlatformState().customRoutines, exercise.technique);
    setRoutines(next);
    if (selectedRoutineId && !next.some((routine) => routine.id === selectedRoutineId)) setSelectedRoutineId("");
  };

  useEffect(() => {
    setTokens(exercise.pattern.slice(0, 32));
    setInsertAt(Math.min(exercise.pattern.length, 32));
    setTitle("");
    setSelectedRoutineId("");
    setMessage("");
    refresh();
    // The authored exercise remains the identity anchor for custom patterns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise.id, exercise.technique]);

  const addToken = (token: string) => {
    if (tokens.length >= 32 || !validRightHandPatternToken(token, exercise.technique)) return;
    const position = Math.max(0, Math.min(insertAt, tokens.length));
    setTokens((current) => insertRoutineToken(current, token, position));
    setInsertAt(position + 1);
  };
  const removeToken = (index: number) => {
    setTokens((current) => removeRoutineToken(current, index));
    setInsertAt((position) => position > index ? position - 1 : position);
  };
  const duplicateToken = (index: number) => {
    if (tokens.length >= 32) return;
    setTokens((current) => duplicateRoutineToken(current, index));
    setInsertAt(index + 2);
  };
  const moveToken = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= tokens.length) return;
    setTokens((current) => moveRoutineToken(current, index, direction));
    setInsertAt(target);
  };
  const replaceToken = (index: number, token: string) => {
    if (!validRightHandPatternToken(token, exercise.technique)) return;
    setTokens((current) => replaceRoutineToken(current, index, token, exercise.technique));
  };
  const toggleAccent = (index: number) => {
    setTokens((current) => toggleRoutineTokenAccent(current, index, exercise.technique));
  };

  const load = (id: string) => {
    setSelectedRoutineId(id);
    const routine = routines.find((item) => item.id === id);
    if (!routine) return;
    setTitle(routine.title);
    setTokens([...routine.pattern]);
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
        <div className="routine-token-preview" aria-label="Routine pattern preview">
          <span className="label">Preview · {tokens.length}/32 steps</span>
          <div className="routine-token-list" role="list">
            {tokens.map((token, index) => <div className="routine-token-step" key={`${token}-${index}`} role="listitem">
              <label className="routine-token-value">Step {index + 1}<select value={token} onChange={(event) => replaceToken(index, event.target.value)} aria-label={`Replace token at step ${index + 1}`}>{palette.map((option) => <option key={option} value={option}>{option}</option>)}{token.endsWith("!") && !palette.includes(token) ? <option value={token}>{token}</option> : null}</select></label>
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
        <div className="routine-actions"><button type="button" onClick={save}>{selectedRoutine ? "Update routine" : "Save routine"}</button>{selectedRoutine ? <><button type="button" onClick={() => onApplyRoutine?.(selectedRoutine)} disabled={!onApplyRoutine}>Apply to player</button><button type="button" onClick={remove}>Delete</button></> : null}</div>
      </div>
      <p role="status">{message || "Choose an insertion point, then add, reorder, duplicate, or remove individual steps."}</p>
    </details>
  );
}
