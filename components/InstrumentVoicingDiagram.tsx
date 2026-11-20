export default function InstrumentVoicingDiagram({ voicing, tuning, label }: { voicing: { frets: readonly number[] }; tuning: readonly string[]; label: string }) {
  const width = 260, height = 142, left = 34, right = 246, top = 25, bottom = 122;
  const gap = (right - left) / Math.max(1, tuning.length - 1);
  const positive = voicing.frets.filter((fret) => fret > 0);
  const base = positive.length && Math.max(...positive) > 4 ? Math.min(...positive) : 1;
  const labelText = voicing.frets.map((fret, index) => `string ${tuning.length - index}, ${tuning[index]} ${fret < 0 ? "muted" : fret === 0 ? "open" : `fret ${fret}`}`).join("; ");
  return <svg className="instrument-voicing-diagram" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}, ${tuning.length}-string voicing. ${labelText}.`}>
    <title>{`${label} · ${tuning.length}-string voicing`}</title>
    {tuning.map((note, index) => {
      const x = left + index * gap;
      return <g key={`string-${index}`}><line x1={x} y1={top} x2={x} y2={bottom} className="diagram-string"/><text x={x} y="15" textAnchor="middle" className="diagram-base">{note}</text>
        {voicing.frets[index] < 0 ? <text x={x} y="137" textAnchor="middle" className="diagram-mute">X</text> : voicing.frets[index] === 0 ? <text x={x} y="137" textAnchor="middle" className="diagram-open">O</text> : <circle cx={x} cy={top + (voicing.frets[index] - base + 0.5) * ((bottom - top) / 4)} r="8" className="diagram-dot"/>}
      </g>;
    })}
    {Array.from({ length: 5 }, (_, index) => { const y = top + index * ((bottom - top) / 4); return <g key={`fret-${index}`}><line x1={left} y1={y} x2={right} y2={y} className={index === 0 && base === 1 ? "diagram-nut" : "diagram-fret"}/>{index < 4 ? <text x="10" y={y + 12} className="diagram-base">{base + index}</text> : null}</g>; })}
  </svg>;
}
