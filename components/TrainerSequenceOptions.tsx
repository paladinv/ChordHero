"use client";

type Props = {
  variation: boolean;
  onVariation: (value: boolean) => void;
  balanced: boolean;
  onBalanced: (value: boolean) => void;
  repeatLimit: number;
  onRepeatLimit: (value: number) => void;
  disabled: boolean;
};

export default function TrainerSequenceOptions({ variation, onVariation, balanced, onBalanced, repeatLimit, onRepeatLimit, disabled }: Props) {
  return <fieldset className="trainer-sequence-options" disabled={disabled}>
    <legend>Route variety</legend>
    <label><input type="checkbox" checked={variation} onChange={(event) => onVariation(event.target.checked)} /> Shuffle the order in general drills</label>
    <small>Uses the same selected chord pool; pair, song, progression, benchmark, and replay routes keep their order.</small>
    <label><input type="checkbox" checked={balanced} onChange={(event) => onBalanced(event.target.checked)} /> Balance transitions before repeating a pair</label>
    <small>When enabled, new available directed changes are preferred first; weak changes remain eligible.</small>
    {balanced && <label>Maximum uses of one directed transition<select value={repeatLimit} onChange={(event) => onRepeatLimit(Number(event.target.value))}>{[1, 2, 3, 4].map((value) => <option key={value} value={value}>{value} per round</option>)}</select></label>}
  </fieldset>;
}
