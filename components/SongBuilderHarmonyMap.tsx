"use client";

import { chordFunctionLabels } from "@/lib/songLibraryLearning";
import { measureCount } from "@/lib/songBuilder";
import type { SongComposition } from "@/lib/songLibrary";

type Props = {
  composition: SongComposition;
  onLocate: (sectionId: string, trackId: string, measureIndex: number, eventId: string) => void;
};

function cadenceLabel(roman: string[]) {
  const pair = roman.slice(-2).map((value) => value.replace(/[0-9+°ø]/g, "").split("/")[0]);
  if (pair.length < 2) return "";
  const [before, last] = pair;
  if (/^V$/.test(before) && /^I$/.test(last)) return "Authentic cadence · V–I";
  if (/^ii$/.test(before) && /^V$/.test(last)) return "Predominant to dominant · ii–V";
  if (/^V$/.test(before) && /^vi$/.test(last)) return "Deceptive resolution · V–vi";
  if (/^iv$/.test(before) && /^I$/.test(last)) return "Plagal color · iv–I";
  if (/^IV$/.test(before) && /^I$/.test(last)) return "Plagal cadence · IV–I";
  return "";
}

export default function SongBuilderHarmonyMap({ composition, onLocate }: Props) {
  return <details className="builder-harmony-map">
    <summary>Whole-song harmony map · {composition.key}</summary>
    <p>See chord function and cadence motion across every section. Select a chord to jump to its bar and edit it. Roman numerals follow the song key; chromatic roots are marked.</p>
    {composition.sections.map((section) => {
      const totalMeasures = measureCount(section);
      const bars = Array.from({ length: totalMeasures }, (_, measureIndex) => {
        const chords = composition.tracks.flatMap((track) => (section.measuresByTrack[track.id]?.[measureIndex]?.events ?? [])
          .filter((event) => event.kind === "chord" && event.chord)
          .map((event) => ({ track, event, chord: event.chord! })))
          .sort((left, right) => left.event.startBeat - right.event.startBeat);
        return { measureIndex, chords };
      });
      const progression = bars.flatMap((bar) => bar.chords.map(({ chord }) => chordFunctionLabels(chord, composition.key).roman));
      const cadence = cadenceLabel(progression);
      return <section className="builder-harmony-section" key={section.id}>
        <header><h3>{section.title}</h3><span>{progression.length ? progression.join(" · ") : "No chord symbols yet"}</span>{cadence ? <small>{cadence}</small> : null}</header>
        <div className="builder-harmony-map-grid">
          {bars.map(({ measureIndex, chords }) => <article key={measureIndex}>
            <h4>Bar {measureIndex + 1}</h4>
            {chords.length ? chords.map(({ track, event, chord }, index) => {
              const label = chordFunctionLabels(chord, composition.key);
              return <button className={`builder-harmony-map-chord${label.inKey ? "" : " chromatic"}`} type="button" key={event.id} title={`${label.explanation} · ${track.name} · beat ${Number((event.startBeat + 1).toFixed(2))}`} aria-label={`${chord}, ${label.roman}${label.inKey ? "" : ", chromatic"}, ${track.name}, bar ${measureIndex + 1}`} onClick={() => onLocate(section.id, track.id, measureIndex, event.id)}>
                <strong>{label.roman}</strong><span>{chord}</span>{index === 0 ? null : <small>beat {Number((event.startBeat + 1).toFixed(2))}</small>}
              </button>;
            }) : <span className="song-builder-muted">—</span>}
          </article>)}
        </div>
      </section>;
    })}
  </details>;
}
