"use client";
type Props = { haptic: boolean; supported: boolean; announcement: "off" | "status" | "chords"; onHaptic: (value: boolean) => void; onAnnouncement: (value: "off" | "status" | "chords") => void };
export default function TrainerAccessibilityControls({ haptic, supported, announcement, onHaptic, onAnnouncement }: Props) {
  return <><label><input type="checkbox" checked={haptic} onChange={(event) => onHaptic(event.target.checked)} disabled={!supported} /> Haptic beat pulses <small>{supported ? "opt-in; independent of sound" : "not supported by this browser"}</small></label><label>Screen-reader announcements<select value={announcement} onChange={(event) => onAnnouncement(event.target.value as Props["announcement"])}><option value="off">Off</option><option value="status">Status and current chord</option><option value="chords">Current and next chord</option></select></label></>;
}
