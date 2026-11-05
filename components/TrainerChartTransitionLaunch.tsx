"use client";

import { useEffect, useState } from "react";
import { CHORD_LOOKUP, LEVELS } from "../lib/chords";
import type { Chord } from "./ChordDiagram";

export default function TrainerChartTransitionLaunch({ onStart }: { onStart: (from: Chord, to: Chord, level: number) => void }) {
  const [pair, setPair] = useState<{ from: Chord; to: Chord; level: number } | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const fromName = url.searchParams.get("trainerFrom")?.slice(0, 24) ?? "";
    const toName = url.searchParams.get("trainerTo")?.slice(0, 24) ?? "";
    const from = CHORD_LOOKUP.get(fromName);
    const to = CHORD_LOOKUP.get(toName);
    if (!from || !to || from.name === to.name) return;
    const level = LEVELS.findIndex((item) => item.chords.some((chord) => chord.name === from.name) && item.chords.some((chord) => chord.name === to.name));
    setPair({ from, to, level });
    url.searchParams.delete("trainerFrom"); url.searchParams.delete("trainerTo");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);
  if (!pair) return null;
  return <aside className="trainer-chart-pair-launch"><strong>From Chord Library: {pair.from.name} → {pair.to.name}</strong><p>{pair.level >= 0 ? `Both shapes are available in level ${pair.level + 1}.` : "These shapes are not paired in a standard level; the exact catalog route will be loaded."} Start at a relaxed pace.</p><button className="btn primary" type="button" onClick={() => onStart(pair.from, pair.to, pair.level)}>Practice this pair · 6 seconds</button></aside>;
}
