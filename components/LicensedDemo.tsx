"use client";

import { FormEvent, useEffect, useState } from "react";
import { createRightHandDemoBundle, normalizeRightHandDemoSource, parseRightHandDemoBundle, type RightHandDemoSource } from "../lib/rightHandDemoLibrary";

export type DemoSource = RightHandDemoSource;

type Props = { technique: DemoSource["technique"]; source?: DemoSource };
const STORAGE_KEY = "chord-hero:right-hand:licensed-demo-registry:v1";
const emptyForm = { src: "", title: "", creator: "", licence: "", attributionURL: "", captionsURL: "", transcript: "", leftHandedSrc: "" };

function readRegistry(): DemoSource[] { try { const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"); return Array.isArray(value) ? value.map(normalizeRightHandDemoSource).filter((item): item is DemoSource => Boolean(item)).slice(-24) : []; } catch { return []; } }

export default function LicensedDemo({ technique, source }: Props) {
  const [registry, setRegistry] = useState<DemoSource[]>([]);
  const [selectedId, setSelectedId] = useState(source?.id ?? "");
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState("Only import footage you have permission to use.");
  const [leftHanded, setLeftHanded] = useState(false);
  const [rightsReviewed, setRightsReviewed] = useState(false);
  useEffect(() => {
    setRegistry(readRegistry());
    try { setLeftHanded(JSON.parse(localStorage.getItem("chord-hero:practice-platform:v1") ?? "null")?.accessibility?.handedness === "left"); } catch { /* no-op */ }
  }, []);
  const available = [source, ...registry].filter((item): item is DemoSource => Boolean(item) && item!.technique === technique);
  const selected = available.find((item) => item.id === selectedId) ?? available[0];
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const importSource = (event: FormEvent) => {
    event.preventDefault();
    if (!rightsReviewed) { setMessage("Confirm that you reviewed the source licence and have permission to stream it before saving."); return; }
    const next = normalizeRightHandDemoSource({ id: crypto.randomUUID(), technique, ...form, title: form.title.trim(), creator: form.creator.trim(), licence: form.licence.trim(), transcript: form.transcript.trim() || undefined, captionsURL: form.captionsURL.trim() || undefined, leftHandedSrc: form.leftHandedSrc.trim() || undefined, rightsReviewed: true });
    if (!next) { setMessage("Provide a playable HTTPS video URL, title, creator, licence, HTTPS attribution link, and valid optional captions/left-handed URLs."); return; }
    const all = [...registry.filter((item) => item.id !== next.id), next].slice(-24); localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); setRegistry(all); setSelectedId(next.id); setForm(emptyForm); setRightsReviewed(false); setMessage("Metadata saved locally. The rights checkbox is your attestation only; Chord Hero cannot verify rights or host the footage.");
  };
  const exportMetadata = () => { try { const bundle = createRightHandDemoBundle(registry); const url = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "right-hand-demo-metadata.json"; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); setMessage("Reviewed source metadata exported. Media files are not included."); } catch (error) { setMessage(error instanceof Error ? error.message : "Metadata could not be exported."); } };
  const importMetadata = async (file?: File) => { if (!file || file.size > 64 * 1024) { setMessage("Choose a metadata bundle no larger than 64 KB."); return; } try { const incoming = parseRightHandDemoBundle(await file.text()); const byId = new Map(registry.map((item) => [item.id, item])); incoming.forEach((item) => byId.set(item.id, item)); const all = [...byId.values()].slice(-24); localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); setRegistry(all); setSelectedId(incoming.find((item) => item.technique === technique)?.id ?? selectedId); setMessage("Reviewed metadata imported. Licence claims are not independently verified and video bytes were not imported."); } catch (error) { setMessage(error instanceof Error ? error.message : "Metadata bundle could not be imported."); } };
  const removeSelected = () => { if (!selected || !registry.some((item) => item.id === selected.id)) return; const next = registry.filter((item) => item.id !== selected.id); localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setRegistry(next); setSelectedId(next.find((item) => item.technique === technique)?.id ?? ""); setMessage("Selected metadata removed from this device."); };
  return <div className="licensed-demo-manager">
    {available.length ? <label>Saved demonstration<select value={selected?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)}>{available.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.creator}</option>)}</select></label> : null}
    {selected ? <figure className={`licensed-demo ${leftHanded && !selected.leftHandedSrc ? "mirrored" : ""}`}>
      <video controls playsInline preload="metadata" src={leftHanded && selected.leftHandedSrc ? selected.leftHandedSrc : selected.src} aria-label={`${leftHanded ? "Left-handed" : "Right-handed"} ${technique} close-up demonstration`}>{selected.captionsURL ? <track kind="captions" src={selected.captionsURL} srcLang="en" label="English" default /> : null}</video>
      <figcaption>{selected.title} · {selected.creator} · {selected.licence} · <a href={selected.attributionURL} target="_blank" rel="noreferrer">Attribution</a>{leftHanded && !selected.leftHandedSrc ? " · visually mirrored" : ""}<small>{selected.rightsReviewed ? "Rights reviewed by local user; not independently verified." : "Legacy source metadata; verify permissions before playing."}</small></figcaption>
      {selected.transcript ? <details><summary>Transcript</summary><p>{selected.transcript}</p></details> : null}
    </figure> : <div className="licensed-demo-placeholder" role="note"><strong>Video awaiting licensed source</strong><p>On-screen technique guidance remains available. Add a source you are authorized to stream; Chord Hero does not bundle footage.</p></div>}
    <details className="licensed-demo-import"><summary>Manage video references</summary>
      {registry.length ? <div className="learning-actions"><button type="button" onClick={exportMetadata}>Export reviewed metadata</button><button type="button" onClick={removeSelected} disabled={!registry.some((item) => item.id === selected?.id)}>Remove selected source</button></div> : null}
      <label>Import reviewed demo metadata<input type="file" accept="application/json,.json" onChange={(event) => { void importMetadata(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></label><small>Only source links and accessibility/attribution metadata are bundled. Video media is streamed from its host and is not cached for offline use.</small>
      <details><summary>Add a rights-reviewed video source</summary><form onSubmit={importSource}>
      <label>Video URL<input type="url" value={form.src} onChange={(event) => update("src", event.target.value)} placeholder="https://…" required /></label><label>Title<input value={form.title} onChange={(event) => update("title", event.target.value)} required /></label><label>Creator<input value={form.creator} onChange={(event) => update("creator", event.target.value)} required /></label><label>Licence<input value={form.licence} onChange={(event) => update("licence", event.target.value)} placeholder="CC BY 4.0 or permission reference" required /></label><label>Attribution URL<input type="url" value={form.attributionURL} onChange={(event) => update("attributionURL", event.target.value)} placeholder="https://…" required /></label><label>Captions URL<input type="url" value={form.captionsURL} onChange={(event) => update("captionsURL", event.target.value)} placeholder="Optional WebVTT URL" /></label><label>Left-handed variant<input type="url" value={form.leftHandedSrc} onChange={(event) => update("leftHandedSrc", event.target.value)} placeholder="Optional HTTPS video URL" /></label><label>Transcript<textarea value={form.transcript} onChange={(event) => update("transcript", event.target.value)} rows={4} placeholder="Optional accessible transcript" /></label><label><input type="checkbox" checked={rightsReviewed} onChange={(event) => setRightsReviewed(event.target.checked)} /> I reviewed this source&apos;s licence and have permission to stream it</label><button type="submit">Save source metadata</button>
      </form></details>
    </details><p className="licensed-demo-status" role="status">{message}</p>
  </div>;
}
