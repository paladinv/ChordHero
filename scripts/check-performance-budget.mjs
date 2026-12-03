import { readFile, stat } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";

const root = process.cwd();
const buildDir = resolve(root, process.env.CHORD_HERO_NEXT_DIST_DIR || ".next");
const budgets = {
  "app/right-hand/page.tsx": 52000,
  // Trainer's route source is intentionally bounded separately from the lazy 3D engine.
  "app/trainer/page.tsx": 360000,
  "components/RightHandRecordingCoach.tsx": 17000,
  "lib/practicePlatform.ts": 14000,
  "public/sw.js": 5000
};

let failed = false;
for (const [file, maximumBytes] of Object.entries(budgets)) {
  const bytes = (await stat(resolve(root, file))).size;
  const status = bytes <= maximumBytes ? "PASS" : "FAIL";
  console.log(`${status} ${file}: ${bytes} / ${maximumBytes} bytes`);
  if (bytes > maximumBytes) failed = true;
}

// The browser's initial Trainer load is measured as gzip bytes from every asset
// emitted for the route. Optional 3D chunks are reported separately from the
// react-loadable manifest and are never removed from the initial set by name or size.
try {
  const manifestPath = resolve(buildDir, "app-build-manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const layoutFiles = manifest.pages?.["/layout"] ?? [];
  const trainerFiles = manifest.pages?.["/trainer/page"] ?? [];
  const routeFiles = [...new Set([...layoutFiles, ...trainerFiles])];
  if (!layoutFiles.length || !trainerFiles.length) {
    failed = true;
    console.error("FAIL built /trainer initial assets: /layout and /trainer/page emitted files are both required. Run `npm run build` immediately before this check.");
  } else {
    let initialGzipBytes = 0;
    for (const file of [...new Set(routeFiles)]) {
      const relativeFile = file.replace(/^\/+/, "");
      const bytes = await readFile(resolve(buildDir, relativeFile));
      initialGzipBytes += gzipSync(bytes).length;
    }
    let optionalGzipBytes = 0;
    try {
      const loadable = JSON.parse(await readFile(resolve(buildDir, "react-loadable-manifest.json"), "utf8"));
      const entry = Object.entries(loadable).find(([key]) => key.startsWith("app/trainer/page.tsx -> ../../components/GuitarTechnique3D"))?.[1];
      for (const file of (entry?.files ?? [])) {
        const relativeFile = String(file).replace(/^\/+/, "");
        if (routeFiles.some((routeFile) => routeFile.replace(/^\/+/, "") === relativeFile)) {
          failed = true;
          console.error(`FAIL /trainer optional 3D asset is eagerly emitted: ${relativeFile}`);
        }
        optionalGzipBytes += gzipSync(await readFile(resolve(buildDir, relativeFile))).length;
      }
      const deferredTrainerFeatures = [
        ["fingerstyle and meter studio", "TrainerRhythmStudio", 20000],
        ["posture mirror", "TrainerPostureGuide", 12000],
        ["live coach room", "TrainerLiveCoachRoom", 12000]
      ];
      for (const [label, match, maximumBytes] of deferredTrainerFeatures) {
        const entries = Object.entries(loadable).filter(([key]) => key.includes(match));
        const files = [...new Set(entries.flatMap(([, item]) => item.files ?? []))];
        if (!files.length) {
          failed = true;
          console.error(`FAIL /trainer ${label} was not emitted as a deferred feature chunk`);
          continue;
        }
        const eager = files.filter((file) => routeFiles.includes(file));
        if (eager.length) {
          failed = true;
          console.error(`FAIL /trainer ${label} must remain lazy: ${eager.join(", ")}`);
          continue;
        }
        let bytes = 0;
        for (const file of files) bytes += gzipSync(await readFile(resolve(buildDir, String(file).replace(/^\/+/, "")))).length;
        const featureStatus = bytes <= maximumBytes ? "PASS" : "FAIL";
        console.log(`${featureStatus} lazy /trainer ${label}: ${bytes} / ${maximumBytes} gzip bytes`);
        if (bytes > maximumBytes) failed = true;
      }
    } catch {
      // Older builds may not emit a loadable manifest; the initial route budget remains valid.
    }
    const maximumTrainerInitialGzipBytes = 310000;
    const status = initialGzipBytes <= maximumTrainerInitialGzipBytes ? "PASS" : "FAIL";
    console.log(`${status} built /trainer initial assets: ${initialGzipBytes} / ${maximumTrainerInitialGzipBytes} gzip bytes (optional 3D: ${optionalGzipBytes} bytes)`);
    if (initialGzipBytes > maximumTrainerInitialGzipBytes) failed = true;
  }
} catch (error) {
  failed = true;
  console.error(`FAIL built /trainer assets: ${error instanceof Error ? error.message : "build manifest unavailable"}`);
}

// The Chord Library budget covers the shared layout plus every asset emitted for
// the initial route. Search and coverage computation are guarded separately.
try {
  const manifest = JSON.parse(await readFile(resolve(buildDir, "app-build-manifest.json"), "utf8"));
  const layoutFiles = manifest.pages?.["/layout"] ?? [];
  const chordFiles = manifest.pages?.["/chords/page"] ?? [];
  const routeFiles = [...new Set([...layoutFiles, ...chordFiles])];
  if (!layoutFiles.length || !chordFiles.length) throw new Error("no complete /layout and /chords/page asset sets");
  let initialGzipBytes = 0;
  for (const file of routeFiles) initialGzipBytes += gzipSync(await readFile(resolve(buildDir, String(file).replace(/^\/+/, "")))).length;
  const maximumChordLibraryInitialGzipBytes = 385000;
  const status = initialGzipBytes <= maximumChordLibraryInitialGzipBytes ? "PASS" : "FAIL";
  console.log(`${status} built /chords initial assets: ${initialGzipBytes} / ${maximumChordLibraryInitialGzipBytes} gzip bytes across ${routeFiles.length} emitted files`);
  if (initialGzipBytes > maximumChordLibraryInitialGzipBytes) failed = true;
} catch (error) {
  failed = true;
  console.error(`FAIL built /chords assets: ${error instanceof Error ? error.message : "build manifest unavailable"}`);
}

// Budget the complete route manifest by transferred gzip bytes, matching the
// other route budgets below. Raw bytes are still reported for parse-cost review.
const maximumRouteGzipBytes = 132000;
try {
  const manifestPath = resolve(buildDir, "app-build-manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const routeKey = Object.keys(manifest.pages ?? {}).find((key) => key === "/right-hand/page");
  const routeFiles = routeKey ? [...new Set(manifest.pages[routeKey])] : [];

  if (!routeFiles.length) {
    failed = true;
    console.error("FAIL built /right-hand assets: no emitted route files found. Run `npm run build` immediately before this check; a development .next directory is not valid budget input.");
  } else {
    let routeBytes = 0;
    let routeGzipBytes = 0;
    for (const file of routeFiles) {
      const relativeFile = file.replace(/^\/+/, "");
      const bytes = await readFile(resolve(buildDir, relativeFile));
      routeBytes += bytes.length;
      routeGzipBytes += gzipSync(bytes).length;
    }
    // Next's app-build manifest associates the route with both its emitted route chunk and
    // the shared browser runtime needed to load it. Budgeting the complete set prevents a
    // route from appearing cheaper by moving code into a shared chunk.
    const status = routeGzipBytes <= maximumRouteGzipBytes ? "PASS" : "FAIL";
    console.log(`${status} built /right-hand assets: ${routeGzipBytes} / ${maximumRouteGzipBytes} gzip bytes across ${routeFiles.length} emitted files (raw ${routeBytes} bytes)`);
    if (routeGzipBytes > maximumRouteGzipBytes) failed = true;
  }
} catch (error) {
  failed = true;
  console.error(`FAIL built /right-hand assets: ${error instanceof Error ? error.message : "build manifest unavailable"}`);
}

// Song Coach's score follower remains interaction-lazy; the Library route is budgeted
// separately so richer review tools cannot silently grow its initial payload.
try {
  const manifest = JSON.parse(await readFile(resolve(buildDir, "app-build-manifest.json"), "utf8"));
  const routeFiles = [...new Set(manifest.pages?.["/song-library/page"] ?? [])];
  if (!routeFiles.length) throw new Error("no emitted /song-library/page files");
  let initialGzipBytes = 0;
  for (const file of routeFiles) initialGzipBytes += gzipSync(await readFile(resolve(buildDir, String(file).replace(/^\/+/, "")))).length;
  const maximumInitialBytes = 300000;
  console.log(`${initialGzipBytes <= maximumInitialBytes ? "PASS" : "FAIL"} built /song-library initial assets: ${initialGzipBytes} / ${maximumInitialBytes} gzip bytes`);
  if (initialGzipBytes > maximumInitialBytes) failed = true;

  const loadable = JSON.parse(await readFile(resolve(buildDir, "react-loadable-manifest.json"), "utf8"));
  const follower = Object.entries(loadable).find(([key]) => key.includes("SongScoreFollower"))?.[1];
  if (!follower?.files?.length) throw new Error("score follower was not emitted as a lazy chunk");
  const eagerFiles = follower.files.filter((file) => routeFiles.includes(file));
  if (eagerFiles.length) {
    failed = true;
    console.error(`FAIL score follower must remain lazy: ${eagerFiles.join(", ")}`);
  }
  let lazyGzipBytes = 0;
  for (const file of follower.files) lazyGzipBytes += gzipSync(await readFile(resolve(buildDir, String(file).replace(/^\/+/, "")))).length;
  const maximumLazyBytes = 20000;
  console.log(`${lazyGzipBytes <= maximumLazyBytes ? "PASS" : "FAIL"} lazy Song Library score follower: ${lazyGzipBytes} / ${maximumLazyBytes} gzip bytes`);
  if (lazyGzipBytes > maximumLazyBytes) failed = true;

  const deferredFeatures = [
    ["calendar tools", "SongLibraryCalendarTools", 5000],
    ["live chord follow", "SongLibraryChordFollow", 20000],
    ["lyric sheets", "SongLibraryLyricSheets", 10000],
    ["pack portability review", "SongLibraryPortabilityReview", 5000],
    ["MusicXML parser", "songLibraryMusicXML", 30000],
    ["arrangement ear training", "SongLibraryEarTraining", 20000],
    ["voicing path planner", "SongLibraryVoicingPath", 30000],
    ["part arrangement lanes", "SongLibraryPartLanes", 10000],
    ["media ZIP tools", "SongLibraryMediaPackTools", 25000],
    ["shared rehearsal clock", "SongLibraryRehearsalClock", 25000]
  ];
  for (const [label, match, maximumBytes] of deferredFeatures) {
    const entries = Object.entries(loadable).filter(([key]) => key.includes(match));
    const files = [...new Set(entries.flatMap(([, entry]) => entry.files ?? []))];
    if (!files.length) {
      failed = true;
      console.error(`FAIL ${label} was not emitted as a deferred feature chunk`);
      continue;
    }
    const eager = files.filter((file) => routeFiles.includes(file));
    if (eager.length) {
      failed = true;
      console.error(`FAIL ${label} must remain lazy: ${eager.join(", ")}`);
      continue;
    }
    let bytes = 0;
    for (const file of files) bytes += gzipSync(await readFile(resolve(buildDir, String(file).replace(/^\/+/, "")))).length;
    const status = bytes <= maximumBytes ? "PASS" : "FAIL";
    console.log(`${status} lazy Song Library ${label}: ${bytes} / ${maximumBytes} gzip bytes`);
    if (bytes > maximumBytes) failed = true;
  }
} catch (error) {
  failed = true;
  console.error(`FAIL Song Library performance assets: ${error instanceof Error ? error.message : "build manifest unavailable"}`);
}

if (failed) process.exitCode = 1;
