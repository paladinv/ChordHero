"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { deriveRepertoireCoverage, recommendQuickPractice } from "../lib/songLibraryLearning";
import type { LibrarySong, SongInstrument, SongPracticeProgress, SongRecommendationFocus } from "../lib/songLibrary";

const dimensions = { keys: "Keys", meters: "Meters", techniques: "Techniques", instruments: "Instruments" } as const;

type Props = {
  songs: LibrarySong[];
  practiceProgress: SongPracticeProgress[];
  recommendationFocus: SongRecommendationFocus;
};

export default function SongLibraryInsights({ songs, practiceProgress, recommendationFocus }: Props) {
  const [minutes, setMinutes] = useState<5 | 15 | 30 | 60>(15);
  const [instrument, setInstrument] = useState<SongInstrument>("guitar");
  const [tuning, setTuning] = useState("");
  const coverage = useMemo(() => deriveRepertoireCoverage(songs), [songs]);
  const tunings = useMemo(() => [...new Set(songs.flatMap((song) => song.variations.filter((variation) => (variation.instrument ?? "guitar") === instrument).map((variation) => variation.tuningId)))].sort(), [instrument, songs]);
  const practice = useMemo(() => recommendQuickPractice(practiceProgress, songs, { minutes, instrument, tuningId: tuning || undefined, focus: recommendationFocus }), [instrument, minutes, practiceProgress, recommendationFocus, songs, tuning]);

  return <>
    <div className="library-management-card v6-dashboard-card repertoire-coverage" aria-labelledby="repertoire-coverage-title">
      <span className="label">Repertoire coverage</span><h2 id="repertoire-coverage-title">See where your set is strong</h2>
      <p className="muted">Active songs counted once per category; a song with several variations can appear in several keys, meters, or techniques.</p>
      {coverage.songCount ? <div className="coverage-dimensions">{(Object.keys(dimensions) as Array<keyof typeof dimensions>).map((dimension) => <div className="coverage-dimension" key={dimension}><strong>{dimensions[dimension]}</strong><ul>{coverage.dimensions[dimension].slice(0, 5).map((item) => <li key={item.label}><span>{item.label}</span><progress value={item.percent} max={100} aria-label={`${item.songs} songs · ${item.label}`} /><small>{item.songs} song{item.songs === 1 ? "" : "s"}</small></li>)}</ul>{!coverage.dimensions[dimension].length && <small className="muted">No metadata recorded yet.</small>}</div>)}</div> : <p className="muted">Add an active song to start seeing repertoire breadth.</p>}
    </div>
    <div className="library-management-card v6-dashboard-card quick-practice-picker" aria-labelledby="quick-practice-title">
      <span className="label">Practice picker</span><h2 id="quick-practice-title">Build a session around today</h2>
      <p className="muted">Choose your available time and current instrument setup. Suggestions favor weak/due/new material and avoid a tuning change when practical.</p>
      <div className="two-inputs"><label>Time<select value={minutes} onChange={(event) => setMinutes(Number(event.target.value) as 5 | 15 | 30 | 60)}><option value={5}>5 minutes</option><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={60}>60 minutes</option></select></label><label>Instrument<select value={instrument} onChange={(event) => { setInstrument(event.target.value as SongInstrument); setTuning(""); }}>{(["guitar", "ukulele", "bass", "piano", "vocals", "percussion"] as SongInstrument[]).map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></label><label>Current tuning<select value={tuning} onChange={(event) => setTuning(event.target.value)}><option value="">Any tuning</option>{tunings.map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
      <p className="muted" role="status" aria-live="polite">Estimated {practice.totalMinutes} of {minutes} minutes · ranked by your “{recommendationFocus.replace(/-/g, " ")}” focus.</p>
      <div className="quick-practice-picks">{practice.picks.map((pick) => <Link className="queue-row" key={pick.songId} href={`/songs?songId=${encodeURIComponent(pick.songId)}&variationId=${encodeURIComponent(pick.variationId)}&sectionId=${encodeURIComponent(pick.sectionId)}`}><span><strong>{pick.title}</strong><small>{pick.minutes} min · focus: {songs.find((song) => song.id === pick.songId)?.sections.find((section) => section.id === pick.sectionId)?.title ?? "song"} · {pick.reason}</small></span><b aria-label={`Priority ${pick.score}`}>{pick.score}</b></Link>)}{!practice.picks.length && <p className="muted">No active songs have a {instrument} arrangement yet. Try another instrument or add a matching variation.</p>}</div>
    </div>
  </>;
}
