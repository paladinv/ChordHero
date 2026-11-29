import type { SongComposition, SongLibraryState } from "./songLibrary";
import { mergeLibraryStates } from "./songSync";

export type SongBuilderMergeConflict = {
  id: string;
  songId: string;
  songTitle: string;
  path: Array<string | number>;
  localValue: unknown;
  remoteValue: unknown;
};

type MergeResult<T> = { value: T; conflicts: SongBuilderMergeConflict[] };
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (record(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
}
const same = (left: unknown, right: unknown) => canonical(left) === canonical(right);
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const hasId = (value: unknown): value is { id: string } => record(value) && typeof value.id === "string";

function mergeValue(base: unknown, local: unknown, remote: unknown, path: Array<string | number>, conflict: (path: Array<string | number>, local: unknown, remote: unknown) => void): unknown {
  if (same(local, remote)) return local;
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  if (Array.isArray(local) && Array.isArray(remote)) {
    const baseArray = Array.isArray(base) ? base : [];
    if ([...local, ...remote, ...baseArray].every(hasId)) {
      const baseMap = new Map(baseArray.map((item) => [item.id, item]));
      const localMap = new Map(local.map((item) => [item.id, item]));
      const remoteMap = new Map(remote.map((item) => [item.id, item]));
      const baseOrder = baseArray.map((item) => item.id);
      const localOrder = local.map((item) => item.id);
      const remoteOrder = remote.map((item) => item.id);
      let order: string[];
      if (same(localOrder, baseOrder)) order = [...remoteOrder, ...localOrder.filter((id) => !remoteOrder.includes(id))];
      else if (same(remoteOrder, baseOrder) || same(localOrder, remoteOrder)) order = [...localOrder, ...remoteOrder.filter((id) => !localOrder.includes(id))];
      else {
        order = [...remoteOrder];
        for (let index = 0; index < localOrder.length; index += 1) {
          const id = localOrder[index];
          if (order.includes(id)) continue;
          const nextShared = localOrder.slice(index + 1).find((candidate) => order.includes(candidate));
          const previousShared = localOrder.slice(0, index).reverse().find((candidate) => order.includes(candidate));
          if (nextShared) order.splice(order.indexOf(nextShared), 0, id);
          else if (previousShared) order.splice(order.indexOf(previousShared) + 1, 0, id);
          else order.push(id);
        }
      }
      const ids = [...new Set(order)];
      return ids.flatMap((id) => {
        const before = baseMap.get(id); const left = localMap.get(id); const right = remoteMap.get(id);
        if (left === undefined && right === undefined) return [];
        if (left === undefined) return before === undefined || same(right, before) ? [] : (conflict([...path, id], undefined, right), [right]);
        if (right === undefined) return before === undefined || same(left, before) ? [] : (conflict([...path, id], left, undefined), []);
        return [mergeValue(before, left, right, [...path, id], conflict)];
      });
    }
    const length = Math.max(baseArray.length, local.length, remote.length);
    return Array.from({ length }, (_, index) => mergeValue(baseArray[index], local[index], remote[index], [...path, index], conflict)).filter((item) => item !== undefined);
  }
  if (record(local) && record(remote) && (record(base) || base === undefined)) {
    const merged: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(record(base) ? base : {}), ...Object.keys(local), ...Object.keys(remote)]);
    for (const key of keys) {
      const value = mergeValue(record(base) ? base[key] : undefined, local[key], remote[key], [...path, key], conflict);
      if (value !== undefined) merged[key] = value;
    }
    return merged;
  }
  conflict(path, local, remote);
  return remote;
}

export function mergeCollaborativeSongLibraries(base: SongLibraryState | null, local: SongLibraryState, remote: SongLibraryState): MergeResult<SongLibraryState> {
  const merged = mergeLibraryStates(local, remote);
  const conflicts: SongBuilderMergeConflict[] = [];
  const songs = merged.songs.map((song) => {
    const localSong = local.songs.find((item) => item.id === song.id);
    const remoteSong = remote.songs.find((item) => item.id === song.id);
    if (!localSong?.composition || !remoteSong?.composition) return song;
    const baseSong = base?.songs.find((item) => item.id === song.id);
    const composition = mergeValue(baseSong?.composition, localSong.composition, remoteSong.composition, [], (path, localValue, remoteValue) => {
      conflicts.push({ id: `${song.id}:${canonical(path)}`, songId: song.id, songTitle: song.title, path, localValue, remoteValue });
    }) as SongComposition;
    return { ...song, composition, updatedAt: [localSong.updatedAt ?? "", remoteSong.updatedAt ?? ""].sort().at(-1) };
  });
  return { value: { ...merged, songs }, conflicts };
}

export function applySongBuilderConflictChoice(state: SongLibraryState, item: SongBuilderMergeConflict, choice: "local" | "remote"): SongLibraryState {
  const songs = state.songs.map((song) => {
    if (song.id !== item.songId || !song.composition) return song;
    const composition = structuredClone(song.composition) as unknown as Record<string, unknown>;
    let parent: unknown = composition;
    for (const part of item.path.slice(0, -1)) {
      if (parent === null || typeof parent !== "object") return song;
      if (Array.isArray(parent) && typeof part === "string") {
        const index = parent.findIndex((entry) => hasId(entry) && entry.id === part);
        if (index < 0) return song;
        parent = parent[index];
      } else parent = (parent as Record<string | number, unknown>)[part];
    }
    const key = item.path.at(-1);
    if (key === undefined || parent === null || typeof parent !== "object") return song;
    const selected = choice === "local" ? item.localValue : item.remoteValue;
    if (Array.isArray(parent)) {
      if (typeof key === "string") {
        const index = parent.findIndex((entry) => hasId(entry) && entry.id === key);
        if (selected === undefined) { if (index >= 0) parent.splice(index, 1); }
        else if (index >= 0) parent[index] = structuredClone(selected);
        else parent.push(structuredClone(selected));
      } else if (selected === undefined) parent.splice(key, 1);
      else parent[key] = structuredClone(selected);
    } else {
      const target = parent as Record<string | number, unknown>;
      if (selected === undefined) delete target[key]; else target[key] = structuredClone(selected);
    }
    return { ...song, composition: composition as unknown as SongComposition, updatedAt: new Date().toISOString() };
  });
  return { ...state, songs };
}

export function describeSongBuilderConflict(item: SongBuilderMergeConflict) {
  const path: string[] = [];
  let collection = "";
  for (const part of item.path) {
    if (typeof part === "number") {
      path.push(collection === "measureMap" ? `bar ${part + 1}` : `item ${part + 1}`);
      collection = "";
    } else if (["sections", "tracks", "events"].includes(part)) {
      collection = part;
      path.push(part);
    } else if (part === "measuresByTrack") {
      collection = "measureMap";
      path.push("part measures");
    } else if (collection === "sections" || collection === "tracks" || collection === "events") {
      path.push(`${collection === "sections" ? "section" : collection === "tracks" ? "track" : "event"} ${part.slice(0, 8)}`);
      collection = "";
    } else if (collection === "measureMap") {
      path.push(`track ${part.slice(0, 8)}`);
    } else {
      path.push(({ measuresByTrack: "part measures", key: "key", midiPitches: "pitches", tempoChanges: "tempo changes", tempoRamps: "tempo ramps", repeatStart: "repeat start", repeatEnd: "repeat end", repeatTimes: "repeat count", navigationMark: "navigation mark", navigationJump: "navigation instruction" } as Record<string, string>)[part] ?? part);
    }
  }
  const label = path.filter(Boolean).join(" · ");
  return `${item.songTitle || "Untitled song"}${label ? ` · ${label}` : " · arrangement"}`;
}

