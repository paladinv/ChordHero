import type { LibrarySong, SongBackingTrack, SongCompositionTrack, SongSetlist } from "./songLibrary";
import { barBeatSeconds, buildSongTimeline, measureClickCount, meterParts, resolveSongMixAt } from "./songBuilder";
import { createSongBuilderAudio } from "./songBuilderAudio";
import { loadSongBuilderSoundFont } from "./songBuilderSoundfont";
import { loadRecording } from "./songRecording";
import { pitchShiftAudioBuffer, pitchShiftFactor } from "./songBuilderPitch";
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
export async function renderSongBuffer(song: LibrarySong, trackId?: string, tempoScale = 1) {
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
  let mixedTracks: SongCompositionTrack[] = tracks;
  for (const bar of timeline.bars) {
    const occurrence = song.composition.sections.find((item) => item.id === bar.sectionId);
    const source = occurrence?.linkedTo ? song.composition.sections.find((item) => item.id === occurrence.linkedTo) : undefined;
    const allPoints = [...(source?.mixAutomation ?? []), ...(occurrence?.mixAutomation ?? [])];
    for (let beat = 0; beat < bar.measureBeats; beat += 0.25) {
      mixedTracks = resolveSongMixAt(tracks, allPoints, timeline.bars, bar.index, beat, { ...(source?.mixByTrack ?? {}), ...(occurrence?.mixByTrack ?? {}) });
      player.updateMix(mixedTracks, bar.startsAt + barBeatSeconds(bar, beat));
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
  return context.startRendering();
}

export async function renderSongWav(song: LibrarySong, trackId?: string, tempoScale = 1) {
  return encodeWav(await renderSongBuffer(song, trackId, tempoScale));
}

/** Render the composed tracks with opted-in local audio clips, preserving each clip's trim and fades. */
export async function renderSongMixBufferWithBackingTracks(song: LibrarySong, backingTracks: SongBackingTrack[], tempoScale = 1) {
  const base = await renderSongBuffer(song, undefined, tempoScale);
  const selected = backingTracks.filter((track) => track.songId === song.id && track.includeInExport);
  if (!selected.length || !song.composition) return base;
  const timeline = buildSongTimeline(song, undefined, tempoScale);
  const output = new OfflineAudioContext(2, Math.ceil((timeline.duration + 0.5) * base.sampleRate), base.sampleRate);
  const baseSource = output.createBufferSource();
  baseSource.buffer = base;
  baseSource.connect(output.destination);
  baseSource.start(0);
  const decoder = new AudioContext();
  try {
    for (const track of selected) {
      const blob = await loadRecording(`backing-track:${track.id}`);
      if (!blob) throw new Error(`${track.name} is not available on this device. Relink it before exporting the full mix.`);
      if ((track.pitchShiftSemitones ?? 0) !== 0 && blob.size > 30_000_000) throw new Error(`${track.name}: pitch shifting is limited to reference files under 30 MB.`);
      const decoded = await decoder.decodeAudioData(await blob.arrayBuffer());
      const pitchFactor = pitchShiftFactor(track.pitchShiftSemitones ?? 0);
      const media = pitchFactor === 1 ? decoded : await pitchShiftAudioBuffer(decoded, track.pitchShiftSemitones ?? 0);
      const anchorIndex = timeline.bars.findIndex((bar) => (!track.sectionId || bar.sectionId === track.sectionId) && (!track.measure || bar.measureIndex + 1 === track.measure));
      if (anchorIndex < 0) continue;
      const anchor = timeline.bars[anchorIndex];
      const anchorAt = anchor.startsAt + barBeatSeconds(anchor, Math.max(0, Math.min(anchor.measureBeats, (track.beat ?? 1) - 1)));
      const trimStart = Math.max(0, Math.min(media.duration, (track.trimStartSeconds ?? 0) / pitchFactor));
      const trimEnd = Math.max(trimStart, Math.min(media.duration, (track.trimEndSeconds ?? decoded.duration) / pitchFactor));
      const offset = track.offsetMs / 1000 / pitchFactor;
      const referenceBpm = (measure: number) => [...(track.tempoMap ?? [])].filter((point) => point.measure <= measure).sort((left, right) => left.measure - right.measure).at(-1)?.bpm ?? track.alignmentBpm ?? song.composition!.bpm;
      const rateAt = (barIndex: number) => {
        const bar = timeline.bars[barIndex];
        return Math.max(0.5, Math.min(2, bar.bpm / referenceBpm(bar.measureIndex + 1))) / pitchFactor;
      };
      const startAt = anchorAt + (offset < 0 ? -offset / rateAt(anchorIndex) : 0);
      const mediaStart = trimStart + Math.max(0, offset);
      if (startAt >= timeline.duration || mediaStart >= trimEnd) continue;
      const source = output.createBufferSource();
      source.buffer = media;
      const gain = output.createGain();
      const peak = Math.min(4, Math.pow(10, (track.gainDb ?? 0) / 20));
      gain.gain.setValueAtTime(0, startAt);
      const fadeIn = Math.max(0, track.fadeInSeconds ?? 0);
      if (fadeIn) gain.gain.linearRampToValueAtTime(peak, Math.min(timeline.duration, startAt + fadeIn));
      else gain.gain.setValueAtTime(peak, startAt);
      source.connect(gain);
      gain.connect(output.destination);
      for (let index = anchorIndex; index < timeline.bars.length; index += 1) {
        const bar = timeline.bars[index];
        const at = Math.max(startAt, bar.startsAt);
        if (at >= timeline.duration) break;
        source.playbackRate.setValueAtTime(rateAt(index), at);
      }
      let remainingMedia = Math.max(0, trimEnd - mediaStart);
      let stopAt = timeline.duration;
      for (let index = anchorIndex; index < timeline.bars.length; index += 1) {
        const bar = timeline.bars[index];
        const from = Math.max(startAt, bar.startsAt);
        const to = Math.min(timeline.duration, bar.startsAt + bar.duration);
        if (to <= from) continue;
        const speed = rateAt(index);
        const capacity = (to - from) * speed;
        if (remainingMedia <= capacity) { stopAt = from + remainingMedia / speed; break; }
        remainingMedia -= capacity;
      }
      const fadeOut = Math.max(0, track.fadeOutSeconds ?? 0);
      if (fadeOut && stopAt > startAt) {
        gain.gain.setValueAtTime(peak, Math.max(startAt, stopAt - fadeOut));
        gain.gain.linearRampToValueAtTime(0, stopAt);
      }
      source.start(startAt, mediaStart);
      source.stop(Math.max(startAt + 0.01, stopAt));
    }
    return output.startRendering();
  } finally { await decoder.close().catch(() => undefined); }
}

export async function renderSongWavWithBackingTracks(song: LibrarySong, backingTracks: SongBackingTrack[], tempoScale = 1) {
  return encodeWav(await renderSongMixBufferWithBackingTracks(song, backingTracks, tempoScale));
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
    const groupStarts = new Set<number>();
    let groupOffset = 0;
    for (const group of bar.beatGrouping) { groupStarts.add(groupOffset); groupOffset += group; }
    for (let index = 0; index < measureClickCount(bar.meter); index += 1) {
      const at = bar.startsAt + barBeatSeconds(bar, index * pulse);
      if (at < bar.startsAt + bar.duration) player.click(at, groupStarts.has(index));
    }
  }
  return encodeWav(await context.startRendering());
}

/** Render a complete builder setlist as one stereo PCM file, with each song's tempo override and break. */
export async function renderSetlistWav(setlist: SongSetlist, songs: LibrarySong[], backingTracks: SongBackingTrack[] = []) {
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
    const clip = new Uint8Array(await (await renderSongWavWithBackingTracks(entry.song, backingTracks, entry.scale)).arrayBuffer());
    const data = clip.subarray(44);
    output.set(data.subarray(0, entry.frames * 4), offset);
    offset += entry.frames * 4 + Math.round(entry.breakSeconds * 44100) * 4;
  }
  return new Blob([output], { type: "audio/wav" });
}
