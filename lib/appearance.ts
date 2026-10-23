export type AppearancePreference = "system" | "light" | "dark";
export const APPEARANCE_STORAGE_KEY = "chord-hero:appearance:v1";
export const APPEARANCE_CHANGE_EVENT = "chord-hero:appearance-change";

export function readAppearancePreference(): AppearancePreference {
  if (typeof window === "undefined") return "system";
  try {
    const preference = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    return preference === "light" || preference === "dark" ? preference : "system";
  } catch {
    return "system";
  }
}

export function writeAppearancePreference(preference: AppearancePreference) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(APPEARANCE_STORAGE_KEY, preference);
  window.dispatchEvent(new CustomEvent(APPEARANCE_CHANGE_EVENT, { detail: preference }));
}

export function resolveAppearance(preference: AppearancePreference, systemPrefersDark: boolean): "light" | "dark" {
  return preference === "system" ? (systemPrefersDark ? "dark" : "light") : preference;
}

export function applyAppearance(preference: AppearancePreference) {
  if (typeof document === "undefined") return;
  const systemPrefersDark = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;
  const theme = resolveAppearance(preference, systemPrefersDark);
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#101817" : "#1f7a74");
}
