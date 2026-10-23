import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { normalizeSongArrangementTemplateStore, removeSongArrangementTemplate, saveSongArrangementTemplate } = require("../../lib/songArrangementTemplates.ts");

const source = { name: "Verse / chorus", key: "G", timeSignature: "4/4", bpm: 96, sections: [{ title: "Verse", chords: "G D Em C", lyrics: "local draft", tab: "e|--0--|" }] };
const saved = saveSongArrangementTemplate([], source, "2026-10-23T12:00:00.000Z");
assert.equal(saved.length, 1);
assert.equal(saved[0].sections[0].lyrics, "local draft");
assert.equal(saved[0].createdAt, "2026-10-23T12:00:00.000Z");
const replacement = saveSongArrangementTemplate(saved, { ...source, bpm: 80 }, "2026-10-24T12:00:00.000Z");
assert.equal(replacement.length, 1, "same-name template replacement does not create duplicates");
assert.equal(replacement[0].id, saved[0].id, "replacing a template keeps its stable id");
assert.equal(replacement[0].createdAt, saved[0].createdAt);
assert.equal(replacement[0].bpm, 80);
const normalized = normalizeSongArrangementTemplateStore({ version: 1, templates: [{ ...replacement[0], bpm: 999, sections: Array.from({ length: 20 }, (_, i) => ({ title: `S${i}`, chords: "C".repeat(500), lyrics: "x".repeat(1500), tab: "t".repeat(1000) })) }] });
assert.equal(normalized[0].bpm, 240);
assert.equal(normalized[0].sections.length, 16);
assert.equal(normalized[0].sections[0].chords.length, 400);
assert.equal(normalized[0].sections[0].lyrics.length, 1200);
assert.equal(normalized[0].sections[0].tab.length, 800);
assert.deepEqual(normalizeSongArrangementTemplateStore({ version: 2, templates: [replacement[0]] }), [], "unknown template versions fail closed");
assert.deepEqual(removeSongArrangementTemplate(replacement, replacement[0].id), []);
console.log("Arrangement template validation, bounded persistence, replacement, and deletion passed.");
