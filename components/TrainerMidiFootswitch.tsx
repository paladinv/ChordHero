"use client";

import { useEffect, useRef, useState } from "react";

type Action = "next" | "repeat" | "clean";
type MidiInput = MIDIInput;
type MidiAccess = MIDIAccess;
type Props = { active: boolean; onNext: () => void; onRepeat: () => void; onClean: () => void };

const LABELS: Record<Action, string> = { next: "Next", repeat: "Repeat current", clean: "Mark clean" };
const STORAGE_KEY = "chord-hero.trainer.midi-footswitch.v1";

function inputsOf(access: MidiAccess) {
  const result: MidiInput[] = [];
  for (const input of access.inputs.values()) result.push(input);
  return result;
}

export default function TrainerMidiFootswitch({ active, onNext, onRepeat, onClean }: Props) {
  const [status, setStatus] = useState("MIDI is optional. Connect only after choosing the button.");
  const [learning, setLearning] = useState<Action | null>(null);
  const [mappings, setMappings] = useState<Partial<Record<Action, string>>>({});
  const accessRef = useRef<MidiAccess | null>(null);
  const callbacksRef = useRef({ onNext, onRepeat, onClean, active, learning, mappings });
  useEffect(() => { callbacksRef.current = { onNext, onRepeat, onClean, active, learning, mappings }; }, [active, learning, mappings, onClean, onNext, onRepeat]);
  useEffect(() => { try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"); if (value && typeof value === "object") setMappings(value); } catch {} }, []);
  useEffect(() => () => {
    if (accessRef.current) inputsOf(accessRef.current).forEach((input) => { input.onmidimessage = null; });
  }, []);

  const learnInput = async () => {
    const requestMIDIAccess = (navigator as unknown as { requestMIDIAccess?: () => Promise<MidiAccess> }).requestMIDIAccess;
    if (!requestMIDIAccess) { setStatus("This browser does not support Web MIDI. Keep using the large buttons or N / R / C shortcuts."); return; }
    try {
      const access = accessRef.current ?? await requestMIDIAccess.call(navigator);
      accessRef.current = access;
      const currentInputs = inputsOf(access);
      if (!currentInputs.length) { setStatus("No MIDI input is connected. Connect a footswitch and try again."); return; }
      currentInputs.forEach((input) => {
        input.onmidimessage = (event) => {
          const bytes = event.data;
          if (!bytes || bytes.length < 2) return;
          const statusByte = bytes[0] & 0xf0;
          const isNoteOn = statusByte === 0x90 && (bytes[2] ?? 0) > 0;
          const isControl = statusByte === 0xb0 && (bytes[2] ?? 0) > 0;
          if (!isNoteOn && !isControl) return;
          const signature = `${statusByte === 0x90 ? "note" : "cc"}:${bytes[1]}`;
          const current = callbacksRef.current;
          if (current.learning) {
            const nextMappings = { ...current.mappings, [current.learning]: signature };
            callbacksRef.current.mappings = nextMappings;
            setMappings(nextMappings);
            setLearning(null);
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(nextMappings)); } catch {}
            setStatus(`Learned ${LABELS[current.learning]} on ${input.name ?? "MIDI input"} (${signature}).`);
            return;
          }
          if (!current.active) return;
          const action = (Object.keys(current.mappings) as Action[]).find((key) => current.mappings[key] === signature);
          if (action === "next") current.onNext();
          else if (action === "repeat") current.onRepeat();
          else if (action === "clean") current.onClean();
        };
      });
      setStatus(`Connected to ${currentInputs.map((input) => input.name || "MIDI device").join(", ")}. Choose Learn, then press a pedal.`);
    } catch {
      setStatus("MIDI permission was declined or the device could not be opened.");
    }
  };

  return <div className="trainer-midi-footswitch">
    <p>Web MIDI runs only while this optional panel is open. A note-on or control-change message can be learned for each action.</p>
    <button className="btn" type="button" onClick={() => void learnInput()}>Connect MIDI footswitch</button>
    <div className="trainer-midi-mappings">{(["next", "repeat", "clean"] as Action[]).map((action) => <div key={action}><strong>{LABELS[action]}</strong><small>{mappings[action] ?? "Not mapped"}</small><button className="btn ghost" type="button" onClick={() => { setLearning(action); if (!accessRef.current) void learnInput(); else setStatus(`Press the pedal for ${LABELS[action]}.`); }}>{learning === action ? "Press pedal…" : "Learn"}</button></div>)}</div>
    <small role="status">{active ? status : `${status} The round is idle; learned messages will act only during a running round.`}</small>
    {!active && <small>MIDI button presses are ignored unless a round is running.</small>}
  </div>;
}
