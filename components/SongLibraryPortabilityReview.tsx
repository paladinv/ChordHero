"use client";

import { reviewRehearsalPackPortability, type OfflineRehearsalPack } from "../lib/songLibraryOffline";

export default function SongLibraryPortabilityReview({ pack }: { pack: OfflineRehearsalPack }) {
  const review = reviewRehearsalPackPortability(pack);
  return <div className="library-management-card feature-card portability-matrix"><span className="label">Cross-device compatibility review</span><h2>What this pack keeps on each platform</h2><div className="portability-targets">{review.targets.map((target) => <article key={target.platform}><strong>{target.platform} · {target.status === "full-pack" ? "full pack data" : "core song/setlist data"}</strong><p>{target.preserves.join(" · ")}</p>{target.omitted.length > 0 && <small>Not retained: {target.omitted.join(" · ")}</small>}</article>)}</div><p className="muted">All platforms omit {review.notIncluded.join(" · ")}. Local audio/video files are never embedded.</p></div>;
}
