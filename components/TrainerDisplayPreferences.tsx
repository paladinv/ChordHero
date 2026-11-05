"use client";

import type { TrainerFeedbackDensity, TrainerRecapDetail } from "../lib/trainerLocalData";

type Props = {
  display: "full" | "light"; onDisplay: (value: "full" | "light") => void;
  large: boolean; onLarge: (value: boolean) => void;
  text: "normal" | "large"; onText: (value: "normal" | "large") => void;
  diagrams: "visible" | "minimal"; onDiagrams: (value: "visible" | "minimal") => void;
  feedback: TrainerFeedbackDensity; onFeedback: (value: TrainerFeedbackDensity) => void;
  recap: TrainerRecapDetail; onRecap: (value: TrainerRecapDetail) => void;
  hydrated: boolean;
};

export default function TrainerDisplayPreferences(props: Props) {
  const disabled = !props.hydrated;
  return <div className="trainer-display-settings" aria-label="Trainer display and feedback preferences">
    <label>Display density<select value={props.display} onChange={(event) => props.onDisplay(event.target.value as Props["display"])} disabled={disabled}><option value="full">Full guides</option><option value="light">Lightweight diagrams</option></select></label>
    <label>Diagram size<select value={props.large ? "large" : "normal"} onChange={(event) => props.onLarge(event.target.value === "large")} disabled={disabled}><option value="normal">Normal</option><option value="large">Large</option></select></label>
    <label>Text scale<select value={props.text} onChange={(event) => props.onText(event.target.value as Props["text"])} disabled={disabled}><option value="normal">Normal text</option><option value="large">Large text</option></select></label>
    <label>Diagram visibility<select value={props.diagrams} onChange={(event) => props.onDiagrams(event.target.value as Props["diagrams"])} disabled={disabled}><option value="visible">Show diagrams</option><option value="minimal">Focus on names</option></select></label>
    <label>In-round feedback<select value={props.feedback} onChange={(event) => props.onFeedback(event.target.value as TrainerFeedbackDensity)} disabled={disabled}><option value="quiet">Quiet · suppress optional coaching</option><option value="standard">Standard · movement cues on request</option><option value="detailed">Detailed · technique and self-checks</option></select></label>
    <label>Round recap<select value={props.recap} onChange={(event) => props.onRecap(event.target.value as TrainerRecapDetail)} disabled={disabled}><option value="brief">Brief · expand analysis if needed</option><option value="full">Full analysis</option></select></label>
    <small>Display and feedback preferences are local, separate from saved drills, and survive progress-only resets. In-round feedback controls visual coaching; screen-reader announcements have their own setting.</small>
  </div>;
}
