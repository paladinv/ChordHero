import type { LibrarySong } from "./songLibrary";
import { buildSongTimeline } from "./songBuilder";
import { encodeWav } from "./songBuilderWav";
import type { BuilderCompSegment, BuilderTake } from "./songBuilderTakes";

function takeRangeDuration(song: LibrarySong, take: BuilderTake) {
  const timeline = buildSongTimeline(song, take.sectionId);
  const firstPass = timeline.bars.filter((bar) => bar.repeat === 1);
  const start = firstPass.find((bar) => bar.measureIndex + 1 === (take.startMeasure ?? 1));
  const end = firstPass.find((bar) => bar.measureIndex + 1 === (take.endMeasure ?? take.startMeasure ?? 1));
  return start && end ? end.startsAt + end.duration - start.startsAt : 0;
}

export function availableTakePasses(song: LibrarySong, take: BuilderTake) {
  const range = takeRangeDuration(song, take);
  if (!range || !take.durationSeconds) return 1;
  return Math.max(1, Math.min(32, Math.floor((take.durationSeconds - Math.max(0, take.offset)) / range)));
}

/** Render bar-by-bar take selections into an aligned local WAV comp. */
export async function renderBuilderComp(song: LibrarySong, trackId: string, sectionId: string, segments: BuilderCompSegment[], takes: BuilderTake[]) {
  if (!song.composition) throw new Error("Add a composition before rendering a take comp.");
  const timeline = buildSongTimeline(song, sectionId);
  if (!timeline.bars.length) throw new Error("This section has no bars to comp.");
  if (timeline.duration > 600) throw new Error("Comp rendering supports sections up to ten minutes.");
  const trackSegments = new Map(segments.filter((segment) => segment.sectionId === sectionId && segment.trackId === trackId).map((segment) => [segment.measure, segment]));
  if (!trackSegments.size) throw new Error("Choose a recorded take for at least one bar before rendering the comp.");
  if (typeof AudioContext === "undefined" || typeof OfflineAudioContext === "undefined") throw new Error("Audio comp rendering is unavailable in this browser.");

  const decodeContext = new AudioContext();
  const decoded = new Map<string, AudioBuffer>();
  try {
    for (const takeId of new Set([...trackSegments.values()].map((segment) => segment.takeId))) {
      const take = takes.find((item) => item.id === takeId);
      if (!take) continue;
      decoded.set(take.id, await decodeContext.decodeAudioData(await take.blob.arrayBuffer()));
    }
  } finally {
    await decodeContext.close().catch(() => undefined);
  }

  const output = new OfflineAudioContext(2, Math.ceil((timeline.duration + 0.25) * 44_100), 44_100);
  let renderedBars = 0;
  for (const targetBar of timeline.bars) {
    const segment = trackSegments.get(targetBar.measureIndex + 1);
    if (!segment) continue;
    const take = takes.find((item) => item.id === segment.takeId);
    const buffer = take && decoded.get(take.id);
    if (!take || !buffer || take.sectionId !== sectionId || take.trackId !== trackId) continue;
    const firstPass = timeline.bars.filter((bar) => bar.repeat === 1);
    const sourceStartBar = firstPass.find((bar) => bar.measureIndex + 1 === (take.startMeasure ?? 1));
    const sourceBar = firstPass.find((bar) => bar.measureIndex === targetBar.measureIndex);
    if (!sourceStartBar || !sourceBar || sourceBar.measureIndex + 1 < (take.startMeasure ?? 1) || sourceBar.measureIndex + 1 > (take.endMeasure ?? take.startMeasure ?? 1)) continue;
    const passDuration = takeRangeDuration(song, take);
    const startAt = Math.max(0, take.offset) + Math.max(0, segment.pass - 1) * passDuration + sourceBar.startsAt - sourceStartBar.startsAt;
    const length = Math.min(targetBar.duration, buffer.duration - startAt);
    if (length <= 0.01) continue;
    const source = output.createBufferSource();
    source.buffer = buffer;
    source.connect(output.destination);
    source.start(targetBar.startsAt, startAt, length);
    renderedBars += 1;
  }
  if (!renderedBars) throw new Error("The selected takes do not contain audio for the chosen bars. Choose an earlier recorded pass or record the range again.");
  return encodeWav(await output.startRendering());
}
