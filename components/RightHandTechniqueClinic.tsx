"use client";

import { useState } from "react";
import LicensedDemo from "./LicensedDemo";
import { DIFFICULTY_DETAILS, type RightHandExercise } from "../lib/rightHandExercises";

export default function RightHandTechniqueClinic({ exercise }: { exercise: RightHandExercise }) {
  const { technique, difficulty } = exercise;
  const [showDemoMedia, setShowDemoMedia] = useState(false);
  return <>
    <p><strong>{DIFFICULTY_DETAILS[difficulty].label}:</strong> {DIFFICULTY_DETAILS[difficulty].description}</p>
    <p><a href="/right-hand-content-guide.html" target="_blank" rel="noreferrer">View level criteria and content source</a> <small>(opens the concise guide)</small></p>
    <div className="motion-storyboard" aria-label={`${technique} motion demonstration`}>
      <span><b>1</b>Set a relaxed grip</span><span><b>2</b>Move through the target string</span><span><b>3</b>Return without locking the wrist</span>
    </div>
    <p>The follow-along and optional video reference respond to the global left/right-handed setting. Remote media is not fetched until you open this slot.</p>
    {showDemoMedia ? <LicensedDemo technique={technique} /> : <button className="load-demo-media" type="button" onClick={() => setShowDemoMedia(true)}>Load close-up video slot</button>}
  </>;
}

export function RightHandNotationGuide() {
  return <>
    <div>
      <span><b>↓ / ↑</b> Down / up stroke</span>
      <span><b>×</b> Muted stroke</span>
      <span><b>—</b> Rest; keep moving</span>
      <span><b>P i m a</b> Thumb, index, middle, ring</span>
      <span><b>1–6</b> High E to low E string</span>
      <span><b>Orange edge</b> Accent</span>
    </div>
    <p>Shortcuts: Space play/pause · ↑/↓ tempo · [ / ] previous/next.</p>
  </>;
}
