"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useLocale } from "../lib/localeClient";
import {
  APPEARANCE_CHANGE_EVENT,
  APPEARANCE_STORAGE_KEY,
  applyAppearance,
  readAppearancePreference
} from "../lib/appearance";

const AccessibilityPanel = dynamic(() => import("./AccessibilityPanel"), {
  ssr: false,
  loading: () => <div className="accessibility-panel accessibility-panel-loading" role="status">Loading controls…</div>
});

const STORAGE_KEY = "chord-hero:practice-platform:v1";
const OPEN_ACCESSIBILITY_EVENT = "chord-hero:open-accessibility";

function applySavedPreferences() {
  applyAppearance(readAppearancePreference());
  try {
    const state = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    const preferences = state?.accessibility;
    if (!preferences) return;
    const root = document.documentElement;
    root.dataset.motion = preferences.reducedMotion ? "reduced" : "full";
    root.dataset.contrast = preferences.highContrast ? "high" : "standard";
    root.dataset.colorblind = preferences.colorBlindSafe ? "safe" : "standard";
    root.dataset.spacing = preferences.dyslexiaSpacing ? "wide" : "standard";
    root.dataset.handedness = preferences.handedness === "left" ? "left" : "right";
    root.style.setProperty("--diagram-scale", String(Number(preferences.diagramScale) || 1));
    root.style.setProperty("--audio-volume", String(preferences.audioMuted ? 0 : Number(preferences.audioVolume) || 0.8));
  } catch {
    // Malformed local settings should never stop the global shell from loading.
  }
}

export default function AppEnhancements() {
  const { t } = useLocale();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    applySavedPreferences();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then(() => setOfflineReady(true)).catch(() => setOfflineReady(false));
    }
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onOpenAccessibility = () => setSettingsOpen(true);
    const onStorageChange = (event: StorageEvent) => {
      if (event.key === APPEARANCE_STORAGE_KEY) applyAppearance(readAppearancePreference());
      else applySavedPreferences();
    };
    const onPracticeStateChange = () => applySavedPreferences();
    const onAppearanceChange = () => applyAppearance(readAppearancePreference());
    const onSystemAppearanceChange = () => {
      if (readAppearancePreference() === "system") applyAppearance("system");
    };
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener(OPEN_ACCESSIBILITY_EVENT, onOpenAccessibility);
    window.addEventListener("storage", onStorageChange);
    window.addEventListener("chord-hero:practice-state", onPracticeStateChange);
    window.addEventListener(APPEARANCE_CHANGE_EVENT, onAppearanceChange);
    colorScheme.addEventListener("change", onSystemAppearanceChange);
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener(OPEN_ACCESSIBILITY_EVENT, onOpenAccessibility);
      window.removeEventListener("storage", onStorageChange);
      window.removeEventListener("chord-hero:practice-state", onPracticeStateChange);
      window.removeEventListener(APPEARANCE_CHANGE_EVENT, onAppearanceChange);
      colorScheme.removeEventListener("change", onSystemAppearanceChange);
    };
  }, []);

  return (
    <div className="app-enhancements">
      <button className="accessibility-trigger" type="button" onClick={() => setSettingsOpen((open) => !open)} aria-expanded={settingsOpen} aria-controls="accessibility-panel">
        <span aria-hidden="true">Aa</span> {t("accessibility")}
      </button>
      {settingsOpen ? <AccessibilityPanel offlineReady={offlineReady} installPrompt={installPrompt} onInstallHandled={() => setInstallPrompt(null)} onClose={() => setSettingsOpen(false)} /> : null}
    </div>
  );
}
