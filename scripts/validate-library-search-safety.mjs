import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const compiled = path.join(root, ".test-artifacts", `library-search-${process.pid}`, "compiled");
mkdirSync(path.dirname(compiled), { recursive: true });
try {
  const require = createRequire(import.meta.url);
  const compile = spawnSync(process.execPath, [
    require.resolve("typescript/bin/tsc"), "--outDir", compiled, "--noEmit", "false", "--incremental", "false",
    "--noEmitOnError", "false", "--module", "nodenext", "--moduleResolution", "nodenext", "--rewriteRelativeImportExtensions", "true", "--resolveJsonModule", "true", "--jsx", "react-jsx",
    "--esModuleInterop", "true", "--skipLibCheck", "true", "--target", "es2022", "lib/librarySearchSafety.ts"
  ], { cwd: root, encoding: "utf8" });
  const diagnostics = `${compile.stdout ?? ""}${compile.stderr ?? ""}`.trim();
  const knownJsonImportDiagnostic = compile.status === 2 && /^lib\/chordQualities\.ts\(1,\d+\): error TS2856: Import attributes are not allowed on statements that compile to CommonJS 'require' calls\.?$/.test(diagnostics);
  if (compile.status !== 0 && !knownJsonImportDiagnostic) process.stderr.write(diagnostics);
  assert.ok(compile.status === 0 || knownJsonImportDiagnostic, "search helper transpiles without unexpected diagnostics");
  const { librarySearchFeedback, matchesLibrarySearch, normalizeLibraryQuery, parseStructuredLibraryQuery, resolveSelectedLibraryEntry, searchLibraryEntries } = require(path.join(compiled, "lib/librarySearchSafety.js"));
  const { chordLibrary } = JSON.parse(readFileSync("shared/content/v1/chords.json", "utf8"));
const example = chordLibrary[0];
assert.ok(example, "shared chord content provides a library-search fixture");

assert.equal(normalizeLibraryQuery("  D/A  "), "d/a");
assert.equal(normalizeLibraryQuery(null), "", "malformed non-string queries normalize safely");
assert.equal(normalizeLibraryQuery("C♯"), "c#", "unicode sharps normalize safely");
assert.equal(matchesLibrarySearch(example, "   "), true, "blank search leaves each entry eligible");
assert.ok(searchLibraryEntries(chordLibrary, example.chord.name).some((entry) => entry.id === example.id), "search finds a known chord by display name");
assert.ok(searchLibraryEntries(chordLibrary, `  ${example.root.toLowerCase()}  `).length > 0, "search trims and matches a root");
assert.deepEqual(searchLibraryEntries(chordLibrary, "query-with-no-library-match-9a4c"), [], "unmatched text returns an empty collection");
assert.doesNotThrow(() => searchLibraryEntries(chordLibrary, "D/A"), "D/A is a safe slash-chord query");
assert.doesNotThrow(() => searchLibraryEntries(chordLibrary, "C/B"), "C/B is a safe slash-chord query, including a non-chord bass");
assert.deepEqual(searchLibraryEntries(chordLibrary, null), [], "malformed query input safely produces no results");
assert.equal(matchesLibrarySearch(example, null), false, "malformed direct match queries safely fail closed");
const pitchClass = (note) => ({ C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11 })[note];
const enharmonicMinor = searchLibraryEntries(chordLibrary, "Db minor");
assert.ok(enharmonicMinor.some((entry) => pitchClass(entry.root) === 1 && entry.quality === "minor"), "flat spelling finds the equivalent sharp-root chord family");
assert.ok(searchLibraryEntries(chordLibrary, "B# major").some((entry) => pitchClass(entry.root) === 0 && entry.quality === "major"), "B-sharp spelling finds the equivalent C-major family");
assert.ok(searchLibraryEntries(chordLibrary, "C major chord").some((entry) => entry.root === "C" && entry.quality === "major"), "plain major-chord wording is recognized");
assert.ok(searchLibraryEntries(chordLibrary, "C minor seventh").some((entry) => entry.root === "C" && entry.quality === "minor7"), "text quality alias finds minor seventh shapes");
assert.ok(searchLibraryEntries(chordLibrary, "C major seventh").some((entry) => entry.root === "C" && entry.quality === "major7"), "text quality alias finds major seventh shapes");
const slashFixture = { ...example, id: "search-d-over-a", root: "D", quality: "major", chord: { ...example.chord, name: "D/A" } };
const slashNonChordBassFixture = { ...example, id: "search-c-over-b", root: "C", quality: "major", chord: { ...example.chord, name: "C/B" } };
assert.ok(matchesLibrarySearch(slashFixture, "D/A"), "D/A identity and bass parse safely");
assert.ok(matchesLibrarySearch(slashNonChordBassFixture, "C/B"), "C/B remains searchable even though B is outside the C triad");

const standardContext = { capo: 0, tuning: { label: "Standard", semitoneOffsets: [0, 0, 0, 0, 0, 0] } };
const capoContext = { capo: 2, tuning: { label: "Drop D", semitoneOffsets: [-2, 0, 0, 0, 0, 0] } };
const dOverAActual = { ...slashFixture, chord: { ...slashFixture.chord, frets: [-1, 0, 0, 2, 3, 2] } };
const cOverBActual = { ...slashNonChordBassFixture, chord: { ...slashNonChordBassFixture.chord, frets: [-1, 2, 2, 0, 1, 0] } };
assert.ok(matchesLibrarySearch(dOverAActual, "root:D quality:maj bass:A capo:0 tuning:Standard", standardContext), "structured D/A checks the actual lowest sounding note");
assert.ok(matchesLibrarySearch(cOverBActual, "root:C quality:major bass:B", standardContext), "structured C/B accepts a non-chord sounding bass");
assert.equal(matchesLibrarySearch(cOverBActual, "root:C bass:C", standardContext), false, "structured bass does not trust the display label or root");
assert.equal(matchesLibrarySearch(dOverAActual, "capo:2 tuning:\"Drop D\"", capoContext), true, "quoted tuning and current capo context match");
assert.equal(matchesLibrarySearch(dOverAActual, "capo:2 tuning:Drop D", capoContext), true, "unquoted multiword tuning and current capo context match");
assert.equal(matchesLibrarySearch(dOverAActual, "tuning:Drop D capo:2", capoContext), true, "unquoted tuning stops at the next structured field");
assert.equal(matchesLibrarySearch(dOverAActual, "capo:1 tuning:\"Drop D\"", capoContext), false, "capo filters match only the current instrument context");
assert.equal(matchesLibrarySearch(dOverAActual, "capo:2 tuning:Standard", capoContext), false, "tuning filters match only the current instrument context");
const aliasQuery = parseStructuredLibraryQuery("root:Db quality:maj7 bass:E capo:2 tuning:\"Drop D\"");
assert.equal(aliasQuery.mode, "structured");
assert.equal(aliasQuery.root, 1, "enharmonic structured roots normalize to pitch class");
assert.equal(aliasQuery.quality, "major7", "quality aliases normalize to catalog IDs");
assert.equal(aliasQuery.tuning, "drop d");
assert.equal(parseStructuredLibraryQuery("root:C tuning:Drop D capo:2").tuning, "drop d", "multiword unquoted tuning parses without absorbing following fields");
for (const invalid of ["root:H", "quality:mystery", "capo:99", "tuning:\"Drop D", "root:", "wat:C"]) {
  assert.doesNotThrow(() => searchLibraryEntries(chordLibrary, invalid, standardContext), `${invalid} never throws`);
  assert.ok(librarySearchFeedback(invalid).errors.length > 0, `${invalid} returns helpful syntax feedback`);
  assert.deepEqual(searchLibraryEntries(chordLibrary, invalid, standardContext), [], `${invalid} fails closed`);
}
assert.ok(searchLibraryEntries(chordLibrary, "C major").length > 0, "plain chord-name behavior remains unchanged when no structured fields are present");

const matches = searchLibraryEntries(chordLibrary, example.chord.name);
assert.equal(resolveSelectedLibraryEntry(matches, example.id)?.id, example.id, "selection keeps a matching ID");
assert.equal(resolveSelectedLibraryEntry(matches, "stale-id"), matches[0], "stale selection falls back to a visible result");
assert.equal(resolveSelectedLibraryEntry([], "stale-id"), null, "empty filtered collections resolve safely");

  console.log("Library search validation passed against production helpers.");
} finally {
  rmSync(path.dirname(compiled), { recursive: true, force: true });
}
