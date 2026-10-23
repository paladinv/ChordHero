# Chord chart accessibility and device QA checklist

This is a manual checklist for a real-device QA pass. It is not evidence that these devices or assistive technologies have been tested.

- Keyboard only: tab through chart setup, vocal-range note inputs, formula controls, import/export actions, and practice controls; confirm visible focus, logical order, and that Enter/Space activate buttons without trapping focus.
- Screen reader (VoiceOver on iOS/macOS and TalkBack on Android): confirm each input announces its label and value, status updates are announced once, headings provide useful navigation, and decorative diagrams do not duplicate their visual labels.
- Small screens / 200% zoom: verify the chart settings, inputs, results, dialogs, and buttons remain reachable without horizontal scrolling or clipped focus indicators.
- Stage audio: explicitly start and stop previews; verify stop releases playback, no audio starts on page load, and an unavailable audio context gives a readable status.
- Import review: with an authorized sample ChordPro file, check that repeated chord occurrences retain line/column positions and that beat/bar placement is described as an estimate; verify MusicXML stays on its own parser path.
- Vocal helper: enter known low/high note pairs and confirm ranking; verify invalid notes are explained and no microphone permission is requested.
- Locality: use browser storage inspection/network monitoring to confirm review notes remain local until the user explicitly copies/exports them; no automatic upload should occur.
