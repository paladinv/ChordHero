"use client";

import { useMemo } from "react";
import { suggestSongLibraryTags } from "../lib/songLibraryCare";

export default function SongLibraryTagSuggestions({ tags, input, onSelect }: { tags: string[]; input: string; onSelect: (tag: string) => void }) {
  const suggestions = useMemo(() => suggestSongLibraryTags(tags, input), [input, tags]);
  if (!suggestions.length) return null;
  return <div className="personal-tag-suggestions" role="group" aria-label="Suggested existing personal tags"><span className="muted">Reuse a tag</span>{suggestions.map((tag) => <button className="filter-toggle" type="button" key={tag} onClick={() => onSelect(tag)}>{tag}</button>)}</div>;
}
