"use client";

import type { SongCompositionTrack, SongMixAutomationPoint } from "@/lib/songLibrary";

type Props = {
  points: SongMixAutomationPoint[];
  track: SongCompositionTrack;
  measures: number;
  measureBeats: number[];
  onLocate: (measureIndex: number) => void;
};

const properties = [
  { key: "volume", label: "Volume", color: "builder-mix-volume", min: 0, max: 1, fallback: (track: SongCompositionTrack) => track.volume ?? 1 },
  { key: "pan", label: "Pan", color: "builder-mix-pan", min: -1, max: 1, fallback: () => 0 },
  { key: "reverb", label: "Reverb", color: "builder-mix-reverb", min: 0, max: 1, fallback: (track: SongCompositionTrack) => track.reverb ?? 0 },
] as const;

export default function SongBuilderMixAutomationLane({ points, track, measures, measureBeats, onLocate }: Props) {
  const safeMeasures = Math.max(1, measures);
  const measureStarts = Array.from({ length: safeMeasures + 1 }, (_, index) => measureBeats.slice(0, index).reduce((sum, beats) => sum + beats, 0));
  const totalBeats = Math.max(1, measureStarts.at(-1) ?? safeMeasures * 4);
  const x = (measure: number, beat: number) => 82 + 612 * Math.max(0, Math.min(totalBeats, (measureStarts[Math.max(0, Math.min(safeMeasures, measure - 1))] ?? 0) + beat)) / totalBeats;
  const visible = points.filter((point) => point.trackId === track.id && point.measure <= safeMeasures);

  return <div className="builder-mix-automation-lane">
    <p>Each row shows a mix control across the section. A smooth keyframe ramps into its value; hold keyframes retain the previous step behavior.</p>
    <svg viewBox="0 0 720 174" role="group" aria-label={`Mix automation lanes for ${track.name}`}>
      {properties.map((property, row) => {
        const top = 12 + row * 54;
        const y = (value: number) => top + 36 - (Math.max(property.min, Math.min(property.max, value)) - property.min) / (property.max - property.min) * 28;
        const frames = visible.filter((point) => point[property.key] !== undefined).sort((left, right) => left.measure - right.measure || left.beat - right.beat);
        let path = `M 82 ${y(property.fallback(track))}`;
        let previousValue = property.fallback(track);
        for (const frame of frames) {
          const pointX = x(frame.measure, frame.beat);
          const value = frame[property.key]!;
          if (frame.transition === "linear") path += ` L ${pointX} ${y(value)}`;
          else path += ` L ${pointX} ${y(previousValue)} L ${pointX} ${y(value)}`;
          previousValue = value;
        }
        path += ` L 694 ${y(previousValue)}`;
        return <g key={property.key} className={property.color}>
          <line x1="82" y1={top + 38} x2="694" y2={top + 38} className="builder-mix-lane-axis" />
          <text x="8" y={top + 25}>{property.label}</text>
          <path d={path} className="builder-mix-lane-path" />
          {frames.map((frame) => <g key={frame.id} role="button" tabIndex={0} aria-label={`Locate ${property.label.toLowerCase()} keyframe at bar ${frame.measure}, beat ${Number((frame.beat + 1).toFixed(2))}${frame.transition === "linear" ? ", smooth transition" : ", hold"}`} onClick={() => onLocate(frame.measure - 1)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onLocate(frame.measure - 1); } }}>
            <circle cx={x(frame.measure, frame.beat)} cy={y(frame[property.key]!)} r="5" className="builder-mix-lane-point" />
          </g>)}
        </g>;
      })}
      {Array.from({ length: safeMeasures + 1 }, (_, measure) => <g key={measure}>
        <line x1={82 + 612 * measure / safeMeasures} y1="8" x2={82 + 612 * measure / safeMeasures} y2="166" className="builder-mix-lane-bar" />
        {measure < safeMeasures ? <text x={82 + 612 * (measure + 0.5) / safeMeasures} y="171" textAnchor="middle">{measure + 1}</text> : null}
      </g>)}
    </svg>
  </div>;
}
