"use client";

import type { SongCompositionMeasure } from "@/lib/songLibrary";

type TempoRamp = NonNullable<SongCompositionMeasure["tempoRamps"]>[number];
type Props = {
  ramps: TempoRamp[];
  measureBeats: number;
  baseBpm: number;
  onChange: (ramps: TempoRamp[]) => void;
};

const clampTempo = (value: number) => Math.max(40, Math.min(240, Math.round(value || 90)));

export default function SongTempoAutomationLane({ ramps, measureBeats, baseBpm, onChange }: Props) {
  const beats = Math.max(0.25, measureBeats);
  const x = (beat: number) => 38 + 340 * Math.max(0, Math.min(beats, beat)) / beats;
  const y = (bpm: number) => 82 - 58 * (clampTempo(bpm) - 40) / 200;
  const beatTicks = [...Array.from({ length: Math.ceil(beats) }, (_, index) => index), beats].filter((beat, index, values) => values.findIndex((value) => Math.abs(value - beat) < 0.001) === index);
  const findGap = () => {
    let cursor = 0;
    for (const ramp of [...ramps].sort((left, right) => left.startBeat - right.startBeat)) {
      if (ramp.startBeat - cursor >= 0.25) return { startBeat: cursor, endBeat: ramp.startBeat };
      cursor = Math.max(cursor, ramp.endBeat);
    }
    return beats - cursor >= 0.25 ? { startBeat: cursor, endBeat: beats } : undefined;
  };
  const updateRamp = (id: string, change: Partial<TempoRamp>) => {
    const current = ramps.find((ramp) => ramp.id === id);
    if (!current) return;
    const candidate = { ...current, ...change };
    if (candidate.endBeat <= candidate.startBeat || ramps.some((ramp) => ramp.id !== id && candidate.startBeat < ramp.endBeat && candidate.endBeat > ramp.startBeat)) return;
    onChange(ramps.map((ramp) => ramp.id === id ? candidate : ramp));
  };
  const addRamp = () => {
    const gap = findGap();
    if (!gap) return;
    const prior = [...ramps].filter((ramp) => ramp.endBeat <= gap.startBeat).sort((left, right) => right.endBeat - left.endBeat)[0];
    const startBpm = clampTempo(prior?.endBpm ?? baseBpm);
    const endBpm = startBpm <= 220 ? startBpm + 20 : startBpm - 20;
    onChange([...ramps, { id: crypto.randomUUID(), ...gap, startBpm, endBpm }]);
  };

  return <fieldset className="builder-tempo-lane">
    <legend>Tempo automation · smooth ramps</legend>
    <p>Draw the tempo change across this bar. Beat positions are quarter beats; “bar end” lets a ramp reach the next downbeat.</p>
    <svg viewBox="0 0 400 104" role="img" aria-label={`Tempo automation lane for ${beats} quarter beats with ${ramps.length} ramp${ramps.length === 1 ? "" : "s"}`}>
      <line x1="38" y1="82" x2="378" y2="82" className="builder-tempo-axis" />
      {[40, 90, 140, 190, 240].map((tempo) => <g key={tempo}>
        <line x1="38" y1={y(tempo)} x2="378" y2={y(tempo)} className="builder-tempo-grid" />
        <text x="32" y={y(tempo) + 3} textAnchor="end">{tempo}</text>
      </g>)}
      {beatTicks.map((beat) => <g key={beat}>
        <line x1={x(beat)} y1="82" x2={x(beat)} y2="88" className="builder-tempo-axis" />
        <text x={x(beat)} y="101" textAnchor="middle">{beat === 0 ? "1" : beat === beats ? "End" : String(beat + 1)}</text>
      </g>)}
      <line x1={x(beats)} y1="17" x2={x(beats)} y2="88" className="builder-tempo-bar-end" />
      {ramps.map((ramp) => <g key={ramp.id}>
        <line x1={x(ramp.startBeat)} y1={y(ramp.startBpm)} x2={x(ramp.endBeat)} y2={y(ramp.endBpm)} className="builder-tempo-ramp-line" />
        <circle cx={x(ramp.startBeat)} cy={y(ramp.startBpm)} r="5" className="builder-tempo-ramp-point" />
        <circle cx={x(ramp.endBeat)} cy={y(ramp.endBpm)} r="5" className="builder-tempo-ramp-point" />
      </g>)}
    </svg>
    {ramps.map((ramp, index) => <div className="builder-tempo-ramp-controls" key={ramp.id}>
      <strong>Ramp {index + 1}</strong>
      <label>Start beat · {Number((ramp.startBeat + 1).toFixed(2))}<input aria-label={`Tempo ramp ${index + 1} start beat`} type="range" min={1} max={Math.max(1, ramp.endBeat + 0.75)} step={0.25} value={ramp.startBeat + 1} onChange={(event) => updateRamp(ramp.id, { startBeat: Math.min(ramp.endBeat - 0.25, Math.max(0, Number(event.target.value) - 1)) })} /></label>
      <label>End beat · {ramp.endBeat >= beats ? "Bar end" : Number((ramp.endBeat + 1).toFixed(2))}<input aria-label={`Tempo ramp ${index + 1} end beat or bar end`} type="range" min={ramp.startBeat + 1.25} max={beats + 1} step={0.25} value={ramp.endBeat + 1} onChange={(event) => updateRamp(ramp.id, { endBeat: Math.min(beats, Math.max(ramp.startBeat + 0.25, Number(event.target.value) - 1)) })} /></label>
      <label>Start BPM · {ramp.startBpm}<input aria-label={`Tempo ramp ${index + 1} starting tempo`} type="range" min={40} max={240} step={1} value={ramp.startBpm} onChange={(event) => updateRamp(ramp.id, { startBpm: clampTempo(Number(event.target.value)) })} /></label>
      <label>End BPM · {ramp.endBpm}<input aria-label={`Tempo ramp ${index + 1} ending tempo`} type="range" min={40} max={240} step={1} value={ramp.endBpm} onChange={(event) => updateRamp(ramp.id, { endBpm: clampTempo(Number(event.target.value)) })} /></label>
      <button className="text-button" type="button" onClick={() => onChange(ramps.filter((item) => item.id !== ramp.id))}>Remove ramp</button>
    </div>)}
    <button className="btn" type="button" disabled={ramps.length >= 16 || !findGap()} onClick={addRamp}>Add tempo ramp</button>
  </fieldset>;
}
