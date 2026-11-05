import type { Chord } from "../components/ChordDiagram";
import { useCallback, useEffect, useRef, useState } from "react";

export type TrainerFeedbackDensity = "quiet" | "standard" | "detailed";
export type TrainerRecapDetail = "brief" | "full";
export type TrainerHandedness = "left" | "right";

const DISPLAY_PREFERENCES_KEY = "chord-hero.trainer.display.v1";

/** Local-only presentation preferences; keeping them outside progress means resets do not erase accessibility choices. */
export function useTrainerDisplayPreferences() {
  const [largeDiagrams, setLargeDiagrams] = useState(false);
  const [displayPreference, setDisplayPreference] = useState<"full" | "light">("full");
  const [displayHandedness, setDisplayHandedness] = useState<TrainerHandedness>("right");
  const [textScale, setTextScale] = useState<"normal" | "large">("normal");
  const [diagramVisibility, setDiagramVisibility] = useState<"visible" | "minimal">("visible");
  const [simpleWorkspace, setSimpleWorkspace] = useState(true);
  const [feedbackDensity, setFeedbackDensity] = useState<TrainerFeedbackDensity>("detailed");
  const [recapDetail, setRecapDetail] = useState<TrainerRecapDetail>("full");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(DISPLAY_PREFERENCES_KEY);
      if (stored) {
        const prefs = JSON.parse(stored) as Record<string, unknown>;
        if (prefs.density === "light" || prefs.density === "full") setDisplayPreference(prefs.density);
        if (prefs.diagrams === "large" || prefs.diagrams === "normal") setLargeDiagrams(prefs.diagrams === "large");
        if (prefs.simple === false || prefs.simple === true) setSimpleWorkspace(prefs.simple);
        if (prefs.handedness === "left" || prefs.handedness === "right") setDisplayHandedness(prefs.handedness);
        if (prefs.textScale === "large" || prefs.textScale === "normal") setTextScale(prefs.textScale);
        if (prefs.diagramVisibility === "minimal" || prefs.diagramVisibility === "visible") setDiagramVisibility(prefs.diagramVisibility);
        if (prefs.feedbackDensity === "quiet" || prefs.feedbackDensity === "standard" || prefs.feedbackDensity === "detailed") setFeedbackDensity(prefs.feedbackDensity);
        if (prefs.recapDetail === "brief" || prefs.recapDetail === "full") setRecapDetail(prefs.recapDetail);
      } else {
        const legacy = window.localStorage.getItem("chord-hero.trainer.display");
        if (legacy === "light" || legacy === "full") setDisplayPreference(legacy);
      }
    } catch { /* Keep usable defaults when storage is unavailable or malformed. */ }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DISPLAY_PREFERENCES_KEY, JSON.stringify({
        density: displayPreference,
        diagrams: largeDiagrams ? "large" : "normal",
        simple: simpleWorkspace,
        handedness: displayHandedness,
        textScale,
        diagramVisibility,
        feedbackDensity,
        recapDetail
      }));
    } catch { /* Accessibility preferences stay active in memory for this visit. */ }
  }, [diagramVisibility, displayHandedness, displayPreference, feedbackDensity, hydrated, largeDiagrams, recapDetail, simpleWorkspace, textScale]);

  return {
    largeDiagrams, setLargeDiagrams, displayPreference, setDisplayPreference,
    displayHandedness, setDisplayHandedness, textScale, setTextScale,
    diagramVisibility, setDiagramVisibility, simpleWorkspace, setSimpleWorkspace,
    feedbackDensity, setFeedbackDensity, recapDetail, setRecapDetail, hydrated
  };
}

export type ChartIssueCategory = "wrong-fingering" | "wrong-harmony" | "unplayable" | "duplicate" | "other";
export type ChartIssueReport = {
  id: string;
  date: string;
  shapeId: string;
  harmony: string;
  frets: number[];
  fingers: Array<number | null>;
  tuning: string;
  capo: number;
  instrumentProfile: string;
  handedness: "right" | "left";
  category: ChartIssueCategory;
  note: string;
};

export function sanitizeChartIssueReport(value: unknown): ChartIssueReport | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<ChartIssueReport>;
  const categories: ChartIssueCategory[] = ["wrong-fingering", "wrong-harmony", "unplayable", "duplicate", "other"];
  if (typeof item.id !== "string" || typeof item.shapeId !== "string" || typeof item.harmony !== "string" || !categories.includes(item.category as ChartIssueCategory)) return null;
  const frets = Array.isArray(item.frets) ? item.frets.slice(0, 6).map((fret) => typeof fret === "number" && Number.isFinite(fret) ? Math.max(-1, Math.min(24, Math.round(fret))) : 0) : [];
  if (frets.length !== 6) return null;
  const fingers = Array.isArray(item.fingers) ? item.fingers.slice(0, 6).map((finger) => typeof finger === "number" && Number.isFinite(finger) ? Math.max(0, Math.min(4, Math.round(finger))) : null) : [];
  if (fingers.length !== 6) return null;
  return {
    id: item.id.slice(0, 80), date: typeof item.date === "string" ? item.date.slice(0, 24) : new Date().toISOString(),
    shapeId: item.shapeId.slice(0, 120), harmony: item.harmony.slice(0, 80), frets, fingers,
    tuning: typeof item.tuning === "string" ? item.tuning.slice(0, 80) : "standard", capo: typeof item.capo === "number" ? Math.max(0, Math.min(12, Math.round(item.capo))) : 0,
    instrumentProfile: typeof item.instrumentProfile === "string" ? item.instrumentProfile.slice(0, 40) : "acoustic",
    handedness: item.handedness === "left" ? "left" : "right", category: item.category as ChartIssueCategory,
    note: typeof item.note === "string" ? item.note.trim().slice(0, 300) : ""
  };
}

export function parseChartIssues(value: unknown): ChartIssueReport[] {
  return Array.isArray(value) ? value.slice(0, 50).flatMap((entry) => { const report = sanitizeChartIssueReport(entry); return report ? [report] : []; }) : [];
}

export function chartIssueFromShape(input: { id: string; chord: Chord; harmony: string; tuning: string; capo: number; instrumentProfile: string; handedness: "right" | "left"; category: ChartIssueCategory; note: string }): ChartIssueReport {
  return sanitizeChartIssueReport({ id: `chart-issue-${Date.now()}`, date: new Date().toISOString(), shapeId: input.id, harmony: input.harmony, frets: input.chord.frets, fingers: (input.chord.fingers ?? []).map((finger) => typeof finger === "number" ? finger : null), tuning: input.tuning, capo: input.capo, instrumentProfile: input.instrumentProfile, handedness: input.handedness, category: input.category, note: input.note })!;
}

export function buildRecommendationSignals(rounds: Array<{ ratings: { clean: number; needsWork: number; missed: number }; effort?: string | null }>, tensions: Array<{ tension: string }>) {
  const recent = rounds.slice(0, 5);
  const rated = recent.reduce((sum, round) => sum + round.ratings.clean + round.ratings.needsWork + round.ratings.missed, 0);
  const clean = recent.reduce((sum, round) => sum + round.ratings.clean, 0);
  const signals: string[] = [];
  if (rated) signals.push(`Recent self-ratings: ${clean}/${rated} clean changes (${Math.round(clean / rated * 100)}%).`);
  const effort = recent.find((round) => round.effort === "exhausting" || round.effort === "working")?.effort;
  if (effort) signals.push(`Recent effort note: ${effort}; the suggested pace stays gentle.`);
  const fatigue = tensions.slice(0, 7).filter((session) => /tens|sore|tight|fatigue|pain/i.test(session.tension)).length;
  if (fatigue) signals.push(`${fatigue} recent fatigue/tension note${fatigue === 1 ? " was" : "s were"} recorded.`);
  return signals;
}
export function recommendationReason(hasWeakPair: boolean) { return hasWeakPair ? "The lowest-rated tracked transition is available in this level, so the next round isolates it at five changes and a slower pace." : "There is not enough rated transition evidence in this level yet, so a short current-drill round gathers the next local signal."; }

export function buildScreenReaderAnnouncement(mode: "off" | "status" | "chords", status: string, statusLabel: string, countInBeat: number, current: string | null, next: string | null) {
  if (mode === "off") return "";
  if (status === "countIn") return `Count-in beat ${countInBeat}.`;
  if (status === "running" && current) return mode === "chords" ? `Current chord ${current}. Next chord ${next ?? "end of round"}.` : `Round live. Current chord ${current}.`;
  return `Round status: ${statusLabel}.`;
}

export function useTrainerAccessibility(silentPractice: boolean, status: string) {
  const [hapticMetronome, setHapticMetronome] = useState(false);
  const [announcementMode, setAnnouncementMode] = useState<"off" | "status" | "chords">("status");
  const [hapticSupported, setHapticSupported] = useState(false);
  useEffect(() => { setHapticSupported(typeof navigator !== "undefined" && typeof navigator.vibrate === "function"); }, []);
  const hapticEnabledRef = useRef(hapticMetronome && hapticSupported);
  const silentPracticeRef = useRef(silentPractice);
  useEffect(() => { hapticEnabledRef.current = hapticMetronome && hapticSupported; silentPracticeRef.current = silentPractice; }, [hapticMetronome, hapticSupported, silentPractice]);
  const pulseHaptic = useCallback(() => { if (silentPracticeRef.current || !hapticEnabledRef.current || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return; try { navigator.vibrate(12); } catch {} }, []);
  useEffect(() => { if (status === "paused" || status === "complete") try { navigator.vibrate?.(0); } catch {} }, [status]);
  useEffect(() => () => { try { navigator.vibrate?.(0); } catch {} }, []);
  return { hapticMetronome, setHapticMetronome, hapticSupported, announcementMode, setAnnouncementMode, pulseHaptic };
}
