import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const source = fs.readFileSync(new URL("../../lib/appearance.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
const module = { exports: {} };
new Function("module", "exports", compiled)(module, module.exports);
const { APPEARANCE_CHANGE_EVENT, APPEARANCE_STORAGE_KEY, applyAppearance, readAppearancePreference, resolveAppearance, writeAppearancePreference } = module.exports;

const practiceSource = fs.readFileSync(new URL("../../lib/practicePlatform.ts", import.meta.url), "utf8");
const practiceCompiled = ts.transpileModule(practiceSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText;
const practiceModule = { exports: {} };
new Function("module", "exports", "require", practiceCompiled)(practiceModule, practiceModule.exports, (id) => {
  if (id === "./rightHandExercises") return { RIGHT_HAND_EXERCISES: [] };
  if (id === "./practicePlatformNormalization") return { normalizePracticeAssignment: (value) => value, normalizePracticeResult: (value) => value };
  throw new Error(`Unexpected practice-platform dependency: ${id}`);
});

assert.equal(resolveAppearance("system", false), "light");
assert.equal(resolveAppearance("system", true), "dark");
assert.equal(resolveAppearance("light", true), "light");
assert.equal(resolveAppearance("dark", false), "dark");
const normalizedState = practiceModule.exports.normalizePracticePlatformState({ accessibility: { appearance: "dark", highContrast: true } });
assert.equal(normalizedState.accessibility.highContrast, true);
assert.equal(Object.hasOwn(normalizedState.accessibility, "appearance"), false);

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
const originalCustomEvent = Object.getOwnPropertyDescriptor(globalThis, "CustomEvent");
const stored = new Map();
const dispatched = [];
let prefersDark = false;
let themeColor = "";
const root = { dataset: {}, style: {} };

Object.defineProperty(globalThis, "window", { configurable: true, value: {
  localStorage: {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value)
  },
  matchMedia: () => ({ matches: prefersDark }),
  dispatchEvent: (event) => dispatched.push(event)
} });
Object.defineProperty(globalThis, "document", { configurable: true, value: {
  documentElement: root,
  querySelector: () => ({ setAttribute: (_name, value) => { themeColor = value; } })
} });
Object.defineProperty(globalThis, "CustomEvent", { configurable: true, value: class {
  constructor(type, init) { this.type = type; this.detail = init.detail; }
} });

try {
  assert.equal(readAppearancePreference(), "system");
  stored.set(APPEARANCE_STORAGE_KEY, "invalid");
  assert.equal(readAppearancePreference(), "system");
  writeAppearancePreference("dark");
  assert.equal(stored.get(APPEARANCE_STORAGE_KEY), "dark");
  assert.equal(dispatched[0].type, APPEARANCE_CHANGE_EVENT);

  prefersDark = true;
  applyAppearance("system");
  assert.equal(root.dataset.theme, "dark");
  assert.equal(root.style.colorScheme, "dark");
  assert.equal(themeColor, "#101817");
  applyAppearance("light");
  assert.equal(root.dataset.theme, "light");
  assert.equal(themeColor, "#1f7a74");
  applyAppearance("dark");
  assert.equal(root.dataset.theme, "dark");
} finally {
  for (const [key, descriptor] of [["window", originalWindow], ["document", originalDocument], ["CustomEvent", originalCustomEvent]]) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
}

console.log("Appearance preference defaults, local persistence, system resolution, and explicit themes passed.");
