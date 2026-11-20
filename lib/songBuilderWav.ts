import type { LibrarySong, SongSetlist } from "./songLibrary";
import { barBeatSeconds, buildSongTimeline, measureClickCount, meterParts } from "./songBuilder";
import { createSongBuilderAudio } from "./songBuilderAudio";
import { loadSongBuilderSoundFont } from "./songBuilderSoundfont";
export function encodeWav(buffer: AudioBuffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = new ArrayBuffer(44 + frames * channels * 2);
  const view = new DataView(bytes);
  writeWavHeader(view, frames, channels, buffer.sampleRate);
  const data = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
  for (let i = 0; i < frames; i++)
    for (let channel = 0; channel < channels; channel++) {
      const sample = Math.max(-1, Math.min(1, data[channel][i]));
      view.setInt16(44 + (i * channels + channel) * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
    }
  return new Blob([bytes], { type: "audio/wav" });
}

function writeWavHeader(view: DataView, frames: number, channels: number, sampleRate: number) {
  const text = (at: number, value: string) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  const dataBytes = frames * channels * 2;
  text(0, "RIFF"); view.setUint32(4, dataBytes + 36, true); text(8, "WAVE"); text(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); text(36, "data"); view.setUint32(40, dataBytes, true);
}
export async function renderSongWav(song: LibrarySong, trackId?: string, tempoScale = 1) {
  const timeline = buildSongTimeline(song, undefined, tempoScale);
  if (!song.composition || !timeline.duration)
    throw new Error("Add music before exporting audio.");
  if (timeline.duration > 600)
    throw new Error("WAV export supports up to ten minutes. Export a shorter arrangement.");
  const context = new OfflineAudioContext(2, Math.ceil((timeline.duration + .5) * 44100), 44100);
  const player = createSongBuilderAudio(context);
  player.updateMaster(song.composition.master);
  const tracks = song.composition.tracks.map((track) => ({ ...track, muted: trackId ? track.id !== trackId : track.muted, solo: trackId ? track.id === trackId : track.solo }));
  player.updateMix(tracks);
  let lastMixSection = "";
  let mixedTracks = tracks;
  for (const bar of timeline.bars) {
    const occurrence = song.composition.sections.find((item) => item.id === bar.sectionId);
    const source = occurrence?.linkedTo ? song.composition.sections.find((item) => item.id === occurrence.linkedTo) : undefined;
    if (bar.sectionId !== lastMixSection) {
      lastMixSection = bar.sectionId;
      const mix = { ...(source?.mixByTrack ?? {}), ...(occurrence?.mixByTrack ?? {}) };
      mixedTracks = tracks.map((item) => ({ ...item, ...(mix[item.id] ?? {}) }));
      player.updateMix(mixedTracks, bar.startsAt);
    }
    const points = [...(source?.mixAutomation ?? []), ...(occurrence?.mixAutomation ?? [])].filter((point) => point.measure === bar.measureIndex + 1 && point.beat < bar.measureBeats).sort((left, right) => left.beat - right.beat);
    for (const point of points) {
      mixedTracks = mixedTracks.map((item) => item.id !== point.trackId ? item : { ...item, volume: point.volume ?? item.volume, pan: point.pan ?? item.pan, reverb: point.reverb ?? item.reverb });
      player.updateMix(mixedTracks, bar.startsAt + barBeatSeconds(bar, point.beat));
    }
  }
  const soundfont = await loadSongBuilderSoundFont().catch(() => undefined);
  if (soundfont) await player.loadSoundFont(soundfont.data, soundfont.revision);
  await player.prepare(timeline.events.flatMap((cue) => cue.pitches), false, [...new Set(timeline.events.map((cue) => cue.track.instrument))]);
  for (const cue of timeline.events) {
    const track = tracks.find((item) => item.id === cue.track.id)!;
    const pitches = cue.event.technique === "strum-up" ? [...cue.pitches].reverse() : cue.pitches;
    pitches.forEach((pitch, i) => player.play(pitch, Math.max(0, cue.at) + (cue.event.kind === "chord" ? i * (cue.event.strumSeconds ?? .012) : 0), cue.duration, track.instrument, cue.event.accent, track, cue.event.technique, { ...cue.event, targetMidi: cue.event.connectedTo ? timeline.events.find((next) => next.track.id === track.id && next.event.id === cue.event.connectedTo)?.pitches[0] : undefined }));
  }
  return encodeWav(await context.startRendering());
}

/** Render an arrangement-length count-in/click reference for recording and DAW sessions. */
export async function renderClickTrackWav(song: LibrarySong) {
  const timeline = buildSongTimeline(song);
  if (!song.composition || !timeline.duration) throw new Error("Add at least one bar before exporting a click track.");
  if (timeline.duration > 600) throw new Error("Click-track export supports up to ten minutes. Export a shorter arrangement.");
  const context = new OfflineAudioContext(2, Math.ceil((timeline.duration + .25) * 44100), 44100);
  const player = createSongBuilderAudio(context);
  for (const bar of timeline.bars) {
    const { denominator } = meterParts(bar.meter);
    const pulse = 4 / denominator;
    for (let index = 0; index < measureClickCount(bar.meter); index += 1) {
      const at = bar.startsAt + barBeatSeconds(bar, index * pulse);
      if (at < bar.startsAt + bar.duration) player.click(at, index === 0);
    }
  }
  return encodeWav(await context.startRendering());
}

/** Render a complete builder setlist as one stereo PCM file, with each song's tempo override and break. */
export async function renderSetlistWav(setlist: SongSetlist, songs: LibrarySong[]) {
  const entries = setlist.entries.flatMap((entry) => {
    const song = songs.find((item) => item.id === entry.songId);
    if (!song?.composition) return [];
    const scale = entry.performance?.tempo ? entry.performance.tempo / song.composition.bpm : 1;
    const duration = buildSongTimeline(song, undefined, scale).duration;
    return duration > 0 ? [{ song, scale, frames: Math.ceil((duration + .5) * 44100), breakSeconds: Math.max(0, Math.min(600, entry.breakAfterSeconds ?? setlist.transitionBreakSeconds ?? 0)) }] : [];
  }).map((entry, index, list) => ({ ...entry, breakSeconds: index === list.length - 1 ? 0 : entry.breakSeconds }));
  if (!entries.length) throw new Error("Add a Song Builder composition to this setlist before exporting audio.");
  const totalFrames = entries.reduce((sum, item) => sum + item.frames + Math.round(item.breakSeconds * 44100), 0);
  if (totalFrames / 44100 > 600) throw new Error("Setlist WAV export supports up to ten minutes. Shorten the setlist or reduce the breaks.");
  const output = new Uint8Array(44 + totalFrames * 4);
  writeWavHeader(new DataView(output.buffer), totalFrames, 2, 44100);
  let offset = 44;
  for (const entry of entries) {
    const clip = new Uint8Array(await (await renderSongWav(entry.song, undefined, entry.scale)).arrayBuffer());
    const data = clip.subarray(44);
    output.set(data.subarray(0, entry.frames * 4), offset);
    offset += entry.frames * 4 + Math.round(entry.breakSeconds * 44100) * 4;
  }
  return new Blob([output], { type: "audio/wav" });
}
