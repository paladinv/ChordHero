"use client";

import { useEffect, useState } from "react";
import { normalizeRightHandMeter, rightHandMeterGridIsAligned } from "../lib/rightHandMeter";

type Props = { value: string; spokenCount: boolean; gridSubdivisionsPerQuarter: number; disabled?: boolean; onChange: (meter: string) => void; onSpokenCountChange: (enabled: boolean) => void };
const PRESETS = ["4/4", "3/4", "5/8", "7/8", "6/8", "3+2/8", "2+2+3/8", "3/4 | 2/4"];

export default function RightHandMeterControls({ value, spokenCount, gridSubdivisionsPerQuarter, disabled = false, onChange, onSpokenCountChange }: Props) {
  const [draft, setDraft] = useState(value);
  const [message, setMessage] = useState("");
  useEffect(() => setDraft(value), [value]);
  const apply = () => {
    const normalized = normalizeRightHandMeter(draft);
    if (!normalized) { setMessage("Use one to four bars, such as 7/8, 3+2/8, or 3/4 | 2/4."); return; }
    onChange(normalized); setDraft(normalized); setMessage(`Meter applied: ${normalized}.`);
  };
  const voiceAvailable = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  return <section className="right-hand-meter-controls" aria-label="Meter and spoken count settings">
    <label>Meter cycle<input value={draft} maxLength={64} disabled={disabled} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); apply(); } }} aria-describedby="right-hand-meter-help" placeholder="4/4 or 3+2/8 | 3/4" /></label>
    <div className="right-hand-meter-presets" aria-label="Common meter presets">{PRESETS.map((item) => <button type="button" key={item} disabled={disabled} aria-pressed={value === item} onClick={() => { setDraft(item); const normalized = normalizeRightHandMeter(item); if (normalized) { onChange(normalized); setMessage(`Meter applied: ${normalized}.`); } }}>{item}</button>)}</div>
    <div className="right-hand-meter-actions"><button type="button" disabled={disabled} onClick={apply}>Apply meter</button><label><input type="checkbox" checked={spokenCount && voiceAvailable} disabled={disabled || !voiceAvailable} onChange={(event) => onSpokenCountChange(event.target.checked)} /> Spoken pulse count</label></div>
    <small id="right-hand-meter-help">“+” sets accent groups; “|” changes the next bar. Tempo remains quarter-note BPM; meter pulses follow the written denominator. Mixed-bar cycles use one denominator throughout. Spoken count is optional and may lag on some devices.{!voiceAvailable ? " Speech is not supported in this browser." : ""}</small>
    {!rightHandMeterGridIsAligned(value, gridSubdivisionsPerQuarter) ? <small role="note">Some bar or accent boundaries fall between this drill&apos;s pattern steps. Meter clicks still mark the exact pulse; open an eighth- or sixteenth-note drill for every accent to line up with a visible step.</small> : null}
    {message ? <small role="status">{message}</small> : null}
  </section>;
}
