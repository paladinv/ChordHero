"use client";

import { useState } from "react";
import { midiNoteLabel } from "@/lib/songBuilder";
import type { TimelineBar } from "@/lib/songBuilder";

type Props = {
  bars: TimelineBar[];
  onLocate: (sectionId: string, trackId: string, measureIndex: number, eventId?: string) => void;
};

function eventDescription(cue: TimelineBar["events"][number]) {
  const { track, event: item, pitches } = cue;
  const note = item.kind === "rest"
    ? "rest"
    : item.kind === "chord"
      ? (item.chord ?? "chord") + (item.voicing ? ", voicing " + item.voicing.map((fret) => fret === null ? "muted" : "fret " + fret).join(", ") : "")
      : item.string !== undefined
        ? midiNoteLabel(pitches[0] ?? track.tuning[track.tuning.length - item.string] ?? 60) + ", string " + item.string + ", fret " + (item.fret ?? 0)
        : pitches.map(midiNoteLabel).join(" and ") || "note";
  const extras = [item.lyric ? "lyric " + item.lyric : "", item.technique ? item.technique.replace(/-/g, " ") : "", item.dynamic ? "dynamic " + item.dynamic : "", item.articulation ?? ""].filter(Boolean);
  return track.name + ": " + note + (extras.length ? "; " + extras.join(", ") : "");
}

export default function SongBuilderAccessibleScore({ bars, onLocate }: Props) {
  const [open, setOpen] = useState(false);
  return <details className="builder-score-transcript" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Accessible score text · {bars.length} bars</summary>
    <p>Each entry names its section, repeat pass, bar, track, pitch or chord, onset, duration, and any lyric or articulation. Activate an entry to open it in the editor.</p>
    {open ? <div className="builder-score-transcript-scroll" role="region" aria-label="Score events in reading order" tabIndex={0}>
      <table>
        <caption>Score events, in playback order</caption>
        <thead><tr><th scope="col">Location</th><th scope="col">Beat</th><th scope="col">Duration</th><th scope="col">Part</th><th scope="col">Event</th></tr></thead>
        <tbody>{bars.flatMap((bar) => {
          const cues = bar.events.slice().sort((left, right) => left.at - right.at);
          if (!cues.length) return [<tr key={"empty-" + bar.index}><th scope="row">{bar.sectionTitle}, repeat {bar.repeat}{bar.measurePass && bar.measurePass > 1 ? `, inner pass ${bar.measurePass}` : ""}, bar {bar.measureIndex + 1}</th><td>—</td><td>{bar.measureBeats} beats</td><td>All tracks</td><td>Empty measure</td></tr>];
          return cues.map((cue, index) => <tr key={bar.index + "-" + cue.track.id + "-" + cue.event.id + "-" + index}>
            {index === 0 ? <th scope="rowgroup" rowSpan={cues.length}>{bar.sectionTitle}, repeat {bar.repeat}{bar.measurePass && bar.measurePass > 1 ? `, inner pass ${bar.measurePass}` : ""}, bar {bar.measureIndex + 1}</th> : null}
            <td>{(cue.event.startBeat + 1).toFixed(2)}</td><td>{cue.event.durationBeats.toFixed(2)} beats</td>
            <td>{cue.track.name} · {cue.track.instrument}</td>
            <td><button className="text-button" type="button" onClick={() => onLocate(bar.sectionId, cue.track.id, bar.measureIndex, cue.event.id)}>{eventDescription(cue)}</button></td>
          </tr>);
        })}</tbody>
      </table>
    </div> : null}
  </details>;
}
