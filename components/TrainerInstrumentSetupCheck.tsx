"use client";

import { useEffect, useState } from "react";
import { trainerInstrumentSetupAdvice, type TrainerInstrumentSetup, type TrainerStringFeel, type TrainerStringGauge } from "../lib/trainerInstrumentSetup";

const STORAGE_KEY = "chord-hero.trainer.instrument-setup.v1";
const DEFAULT_SETUP: TrainerInstrumentSetup = { stringFeel: "unsure", gauge: "unsure" };

function parseSetup(value: unknown): TrainerInstrumentSetup {
  if (!value || typeof value !== "object") return DEFAULT_SETUP;
  const source = value as Partial<TrainerInstrumentSetup>;
  return {
    stringFeel: ["unsure", "comfortable", "hard", "veryHard"].includes(String(source.stringFeel)) ? source.stringFeel as TrainerStringFeel : "unsure",
    gauge: ["unsure", "light", "medium", "heavy"].includes(String(source.gauge)) ? source.gauge as TrainerStringGauge : "unsure"
  };
}

export default function TrainerInstrumentSetupCheck() {
  const [setup, setSetup] = useState(DEFAULT_SETUP);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try { setSetup(parseSetup(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null"))); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(setup)); } catch {}
  }, [loaded, setup]);
  return <article className="trainer-instrument-setup-check">
    <span className="label">Instrument comfort check · self-reported</span>
    <label>How hard do the strings feel to press?<select value={setup.stringFeel} onChange={(event) => setSetup((current) => ({ ...current, stringFeel: event.target.value as TrainerStringFeel }))}><option value="unsure">Not sure</option><option value="comfortable">Comfortable</option><option value="hard">Harder than usual</option><option value="veryHard">Very hard</option></select></label>
    <label>String gauge, if known<select value={setup.gauge} onChange={(event) => setSetup((current) => ({ ...current, gauge: event.target.value as TrainerStringGauge }))}><option value="unsure">Not sure</option><option value="light">Light</option><option value="medium">Medium</option><option value="heavy">Heavy</option></select></label>
    <p role="status" aria-live="polite">{trainerInstrumentSetupAdvice(setup)}</p>
    <small>Trainer cannot measure action, diagnose setup, or assess injury. This preference stays on this device.</small>
  </article>;
}
