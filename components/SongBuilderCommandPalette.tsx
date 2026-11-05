"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type SongBuilderCommand = {
  id: string;
  label: string;
  description?: string;
  keywords?: string;
  shortcut?: string;
  disabled?: boolean;
  run: () => void;
};

type Props = { open: boolean; commands: SongBuilderCommand[]; onClose: () => void };

export default function SongBuilderCommandPalette({ open, commands, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const visibleCommands = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return commands.filter((command) => !search || `${command.label} ${command.description ?? ""} ${command.keywords ?? ""}`.toLocaleLowerCase().includes(search));
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setActiveIndex(0);
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => { window.cancelAnimationFrame(frame); restoreFocusRef.current?.focus(); };
  }, [open]);

  useEffect(() => setActiveIndex((index) => Math.min(index, Math.max(0, visibleCommands.length - 1))), [visibleCommands.length]);

  if (!open) return null;
  const run = (command: SongBuilderCommand | undefined) => {
    if (!command || command.disabled) return;
    onClose();
    command.run();
  };

  return <div className="builder-command-overlay">
    <section className="builder-command-palette" role="dialog" aria-modal="true" aria-labelledby="builder-command-title" onKeyDown={(event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      else if (event.key === "ArrowDown") { event.preventDefault(); setActiveIndex((index) => Math.min(visibleCommands.length - 1, index + 1)); }
      else if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((index) => Math.max(0, index - 1)); }
      else if (event.key === "Enter") { event.preventDefault(); run(visibleCommands[activeIndex]); }
      else if (event.key === "Tab") {
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled])')];
        const first = items[0]; const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <h2 id="builder-command-title">Song Builder commands</h2>
      <label className="sr-only" htmlFor="builder-command-search">Search commands</label>
      <input ref={inputRef} id="builder-command-search" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }} placeholder="Search actions, workspaces, and exports…" autoComplete="off" />
      <ul aria-label="Available Song Builder commands">
        {visibleCommands.map((command, index) => <li key={command.id}>
          <button type="button" disabled={command.disabled} aria-current={activeIndex === index ? "true" : undefined} onMouseEnter={() => setActiveIndex(index)} onClick={() => run(command)}>
            <span><strong>{command.label}</strong>{command.description ? <small>{command.description}</small> : null}</span>
            {command.shortcut ? <kbd>{command.shortcut}</kbd> : null}
          </button>
        </li>)}
      </ul>
      {!visibleCommands.length ? <p>No matching commands. Try a different search.</p> : null}
      <footer><span>↑ ↓ navigate</span><span>Enter run</span><span>Esc close</span><span>⌘/Ctrl K open</span></footer>
    </section>
    <button className="builder-command-dismiss" type="button" aria-label="Close Song Builder commands" onClick={onClose} />
  </div>;
}
