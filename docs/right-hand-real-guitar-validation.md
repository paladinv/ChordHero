# Right Hand real-guitar validation matrix

This is a manual validation checklist for the Right Hand route. It is intentionally explicit about the current evidence boundary: no real-guitar hardware validation has been completed in this workspace, and score accuracy is not claimed as validated.

| Scenario | Device / input | What to check | Result |
| --- | --- | --- | --- |
| Exercise discovery | Desktop and mobile browser | Search by title, skill focus, coaching cue, and pattern token; check practiced/clean filters and empty-state reset using keyboard and touch. | Not run |
| Custom pattern editor | Supported browser with audio enabled | Edit a routine, undo multiple changes, verify subdivision counts, audition one bar, and confirm no mic permission is requested by playback. | Not run |
| Browser compatibility panel | HTTPS browser and unsupported-media test environment | API availability is distinguished from granted permission; unavailable capabilities give an honest status and do not block non-recording practice. | Not run |
| Microphone preflight, quiet room | Built-in mic | Permission is requested only after clicking the preflight button; the temporary sample reports RMS, peak, clipping and ambient-noise guidance; no audio is retained. | Not run |
| Microphone preflight, gain too high | Audio interface or phone mic | Clipping guidance appears and the test sample is discarded. | Not run |
| Chord calibration setup isolation | Two acoustic/electric guitars with the same tuning, then one alternate tuning | Calibrate one setup; confirm the other setup/tuning has its own empty or matching profile. Return to the first setup and confirm its signatures are restored. | Not run |
| Recorded strumming take | Acoustic guitar + supported browser | Recording, post-record diagnostics, timing/chord evidence and confidence caveats remain understandable. | Not run |
| Quiet / noisy environment | Real room noise | Readiness guidance is actionable and post-record diagnostics remain authoritative. | Not run |
| External teacher media | HTTPS audio/video with a saved timestamp | Link opens with a media seek fragment near the saved timestamp; redacted exports omit the target. | Not run |
| Local recording reference | Same browser with a retained take | Reference affordance points back to the local coach only; audio is not uploaded or exposed to another account/device. | Not run |
| Encrypted cloud pull / merge | Authenticated revisioned sync service | Pull decrypts and previews only; explicit confirmation invokes the existing safe merge. | Not run |
| Cloud revision conflict | Two clients / stale base revision | Push does not overwrite; newer revision is refreshed for review and retry. | Not run |

Before claiming hardware readiness, run this matrix with at least one acoustic guitar, one electric/interface input, headphones, and a noisy-room case. Record browser, operating system, microphone path, gain, and whether each expected empty/error state appeared.
