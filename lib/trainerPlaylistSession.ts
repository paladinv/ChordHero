import type { Chord } from "../components/ChordDiagram";
import type { TrainerPlaylistStage } from "./trainerPlaylist";
import type { TrainerPlaylistKind } from "./trainerPlaylistTemplates";

type PlaylistSetupShape = {
  drill: string;
  length: number;
  pace: number | "manual";
  bpm: number;
  warmUp: boolean;
  rhythm: boolean;
  landingCheckpoint: boolean;
  strum: string;
  songId: string;
};

export type TrainerPlaylistSessionStage<T> = TrainerPlaylistStage<{
  setup: T;
  section?: { section: "verse" | "chorus" | "bridge" | "turnaround"; chunkSize: 4 | 8 };
  route?: Chord[];
}>;

function sectionChunk(route: Chord[], section: "verse" | "chorus" | "bridge" | "turnaround", chunkSize: 4) {
  if (!route.length) return [];
  const sectionIndex = ["verse", "chorus", "bridge", "turnaround"].indexOf(section);
  const start = Math.floor(sectionIndex * route.length / 4);
  const end = Math.floor((sectionIndex + 1) * route.length / 4);
  return route.slice(start, end).slice(0, chunkSize);
}

/** Build the ordered rounds only when the deferred playlist editor is opened and started. */
export function buildTrainerPlaylistSession<T extends PlaylistSetupShape>(
  selectedKinds: TrainerPlaylistKind[],
  currentSetup: T,
  pair: [string, string],
  availableChords: Chord[],
  songSet: { id: string; title: string; chords: Chord[] } | null,
): TrainerPlaylistSessionStage<T>[] {
  const comfortablePace = (value: T["pace"]): T["pace"] => (typeof value === "number" ? Math.max(6, value) : 6) as T["pace"];
  const makeStage = (label: string, setup: T, section?: TrainerPlaylistSessionStage<T>["value"]["section"]): TrainerPlaylistSessionStage<T> => ({
    label,
    value: { setup, section },
    estimatedSeconds: Math.ceil(setup.length * (setup.drill === "rhythmOnly" ? 240 / setup.bpm : typeof setup.pace === "number" ? setup.pace : 6) + 4),
  });
  const songPool = songSet ? songSet.chords.flatMap((item) => {
    const match = availableChords.find((candidate) => candidate.name === item.name);
    return match ? [match] : [];
  }) : [];
  const section = songSet ? (["verse", "chorus", "bridge", "turnaround"] as const).find((candidate) => sectionChunk(songPool, candidate, 4).length >= 2) : undefined;

  return selectedKinds.flatMap((kind) => {
    if (kind === "warmup") return [makeStage("Gentle warm-up", { ...currentSetup, drill: "random", length: 5, pace: comfortablePace(currentSetup.pace), warmUp: true, rhythm: false, landingCheckpoint: false } as T)];
    if (kind === "focus") return [makeStage(`Focus ${pair[0]} → ${pair[1]}`, { ...currentSetup, drill: "pair", pairFrom: pair[0], pairTo: pair[1], length: 5, pace: comfortablePace(currentSetup.pace), warmUp: false, rhythm: false, landingCheckpoint: false } as T)];
    if (kind === "rhythm") return [makeStage(`Rhythm-only · ${pair[0]}`, { ...currentSetup, drill: "rhythmOnly", pairFrom: pair[0], length: 5, pace: 4, rhythm: true, strum: currentSetup.strum === "none" ? "downUp" : currentSetup.strum, warmUp: false, landingCheckpoint: false } as T)];
    if (songSet && section) return [makeStage(`${songSet.title} · ${section}`, { ...currentSetup, drill: "song", songId: songSet.id, length: 5, pace: comfortablePace(currentSetup.pace), warmUp: false, rhythm: true, landingCheckpoint: false } as T, { section, chunkSize: 4 })];
    return [makeStage("Progression finish", { ...currentSetup, drill: "progression", length: 5, pace: comfortablePace(currentSetup.pace), warmUp: false, rhythm: true, landingCheckpoint: false } as T)];
  });
}
