import type { SongCompositionTrack } from "./songLibrary";

export const SONG_BUILDER_MELODIC_MIDI_CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];

export function songTrackMidiChannel(track: SongCompositionTrack, tracks: SongCompositionTrack[]) {
  if (track.midiChannel !== undefined) return track.midiChannel;
  if (track.instrument === "percussion") return 9;
  const melodicTracks = tracks.filter((item) => item.instrument !== "percussion");
  const index = Math.max(0, melodicTracks.findIndex((item) => item.id === track.id));
  return SONG_BUILDER_MELODIC_MIDI_CHANNELS[index % SONG_BUILDER_MELODIC_MIDI_CHANNELS.length];
}

