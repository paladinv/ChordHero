import type { LibrarySong, SongComposition, SongCompositionEvent, SongCompositionMeasure, SongCompositionSection, SongCompositionTrack, SongInstrument, SongSection, SongSectionKind } from "./songLibrary";

const LIMIT = 5 * 1024 * 1024;
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const pack = (v: unknown) => encodeURIComponent(JSON.stringify(v));
const unpack = <T,>(v: string): T | undefined => { try { return JSON.parse(decodeURIComponent(v)) as T; } catch { return undefined; } };
type Node = { name: string; attrs: Record<string, string>; text: string; children: Node[] };
const decodeXml = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, code: string) => {
  if (code === "amp") return "&"; if (code === "lt") return "<"; if (code === "gt") return ">"; if (code === "quot") return "\""; if (code === "apos") return "'";
  const n = code.toLowerCase().startsWith("#x") ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
  return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "�";
});
function readXml(source: string): Node {
  if (source.length > LIMIT) throw new Error("MusicXML files must be 5 MB or smaller.");
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(source)) throw new Error("Document types and external entities are not supported.");
  const root: Node = { name: "#document", attrs: {}, text: "", children: [] }; const stack = [root]; let count = 0;
  const tokens = source.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<[^>]+>|[^<]+/g) ?? [];
  for (const token of tokens) {
    if (token.startsWith("<!--") || token.startsWith("<?")) continue;
    if (token.startsWith("<![CDATA[")) { stack.at(-1)!.text += token.slice(9, -3); continue; }
    if (token.startsWith("</")) { const name = token.slice(2, -1).trim(); if (stack.length < 2 || stack.at(-1)!.name !== name) throw new Error("MusicXML has mismatched closing tags."); stack.pop(); continue; }
    if (token.startsWith("<")) {
      const name = token.match(/^<\s*([\w:.-]+)/)?.[1]; if (!name) throw new Error("MusicXML contains an invalid element.");
      const selfClosing = /\/>$/.test(token); const attrs: Record<string, string> = {};
      const body = token.slice(token.indexOf(name) + name.length, token.length - (selfClosing ? 2 : 1)); const pattern = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let match: RegExpExecArray | null;
      while ((match = pattern.exec(body))) attrs[match[1]] = decodeXml(match[2] ?? match[3] ?? "");
      const node: Node = { name, attrs, text: "", children: [] }; stack.at(-1)!.children.push(node);
      if (++count > 100_000 || stack.length > 64) throw new Error("MusicXML exceeds supported structural limits.");
      if (!selfClosing) stack.push(node); continue;
    }
    stack.at(-1)!.text += decodeXml(token);
  }
  if (stack.length !== 1) throw new Error("MusicXML has unclosed elements."); return root;
}
const child = (n: Node | undefined, name: string) => n?.children.find((c) => c.name === name);
const all = (n: Node | undefined, name: string) => n?.children.filter((c) => c.name === name) ?? [];
const val = (n: Node | undefined, name: string, fallback = "") => child(n, name)?.text.trim() || fallback;
const num = (n: Node | undefined, name: string, fallback = 0) => { const x = Number(val(n, name)); return Number.isFinite(x) ? x : fallback; };
const stepNo: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOf = (note: Node) => { const p = child(note, "pitch"); if (!p) return undefined; const step = val(p, "step").toUpperCase(); return stepNo[step] === undefined ? undefined : (num(p, "octave", 4) + 1) * 12 + stepNo[step] + num(p, "alter"); };
const midiPitchXml = (n: number) => { const pc = ((Math.round(n) % 12) + 12) % 12; const steps = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]; const sharp = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0][pc]; return "<pitch><step>" + steps[pc] + "</step>" + (sharp ? "<alter>1</alter>" : "") + "<octave>" + (Math.floor(n / 12) - 1) + "</octave></pitch>"; };
const instrumentOf = (s: string): SongInstrument => /ukulele/i.test(s) ? "ukulele" : /bass/i.test(s) ? "bass" : /piano|keyboard/i.test(s) ? "piano" : /vocal|voice/i.test(s) ? "vocals" : /drum|percussion/i.test(s) ? "percussion" : "guitar";
const kindOf = (s: string): SongSectionKind => ({ introduction: "intro", verse: "verse", "pre-chorus": "pre-chorus", chorus: "chorus", bridge: "bridge", solo: "solo", coda: "coda", ending: "ending" } as Record<string, SongSectionKind>)[s.toLowerCase()] ?? "other";
const fifthsKey = (f: number) => ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"][Math.max(0, Math.min(14, f + 7))];
const keyFifths: Record<string, number> = { Cb: -7, Gb: -6, Db: -5, Ab: -4, Eb: -3, Bb: -2, F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7 };
const chordRoot = (c: string) => c.replace(/♯/g, "#").replace(/♭/g, "b").match(/^[A-G](?:#|b)?/)?.[0] ?? "C";
function sourceSections(song: LibrarySong): SongCompositionSection[] {
  if (song.composition?.sections.length) return song.composition.sections;
  return song.sections.map((s) => ({ id: s.id, title: s.title, kind: s.kind ?? "other", repeats: 1, lyrics: s.blocks.filter((b) => b.type === "lyrics").map((b) => b.text ?? b.lines?.join(" ") ?? "").join(" ") || undefined, measuresByTrack: { P1: [{ id: s.id + "-1", beats: 4, events: s.blocks.flatMap((b) => b.type === "chords" ? b.chords ?? [] : []).map((chord, i) => ({ id: s.id + "-c" + i, kind: "chord" as const, chord, startBeat: i % 4, durationBeats: 1 })) }] } }));
}

/** Licensed export: real MusicXML note/harmony/measure data plus a bounded extension for app-only song blocks. */
export function serializeSongMusicXML(song: LibrarySong): string {
  const comp = song.composition; const tracks: SongCompositionTrack[] = comp?.tracks.length ? comp.tracks : [{ id: "P1", name: "Guitar", instrument: "guitar", tuning: [40, 45, 50, 55, 59, 64], tuningLabel: "Standard", capo: 0 }];
  const sections = sourceSections(song); const partList = tracks.map((t) => "<score-part id=\"" + esc(t.id) + "\"><part-name>" + esc(t.name) + "</part-name><score-instrument id=\"" + esc(t.id + "-I1") + "\"><instrument-name>" + esc(t.instrument) + "</instrument-name></score-instrument></score-part>").join("");
  const parts = tracks.map((track) => {
    let measureNo = 0; let priorSection = "";
    const rendered = sections.flatMap((section) => {
      const measures = section.measuresByTrack[track.id] ?? []; return (measures.length ? measures : [{ id: section.id + "-empty", events: [], beats: 4 }]).map((measure, localIndex) => {
        const no = ++measureNo; const first = priorSection !== section.id; priorSection = section.id; const [beats, beatType] = (section.timeSignature ?? comp?.timeSignature ?? song.timeSignature ?? "4/4").split("/");
        const attrs = no === 1 ? "<attributes><divisions>4</divisions><key><fifths>" + (keyFifths[comp?.key ?? song.key] ?? 0) + "</fifths></key><time><beats>" + esc(beats || "4") + "</beats><beat-type>" + esc(beatType || "4") + "</beat-type></time><clef><sign>" + (track.instrument === "bass" ? "F" : "G") + "</sign><line>" + (track.instrument === "bass" ? "4" : "2") + "</line></clef><staff-details>" + track.tuning.map((midi, i) => { const pc = ((midi % 12) + 12) % 12; const sharp = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0][pc]; return "<staff-tuning line=\"" + (track.tuning.length - i) + "\"><tuning-step>" + ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"][pc] + "</tuning-step>" + (sharp ? "<tuning-alter>1</tuning-alter>" : "") + "<tuning-octave>" + (Math.floor(midi / 12) - 1) + "</tuning-octave></staff-tuning>"; }).join("") + "</staff-details>" + (track.capo ? "<transpose><chromatic>" + track.capo + "</chromatic></transpose>" : "") + "</attributes>" : "";
        const tempo = no === 1 ? "<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>" + Math.max(30, Math.min(300, comp?.bpm ?? song.bpm)) + "</per-minute></metronome></direction-type><sound tempo=\"" + Math.max(30, Math.min(300, comp?.bpm ?? song.bpm)) + "\"/></direction>" : "";
        const marker = first ? "<direction><direction-type><words>CHORDHERO_SECTION:" + esc(pack({ id: section.id, title: section.title, kind: section.kind })) + "</words></direction-type></direction>" : "";
        let cursor = 0;
        const eventXml = [...(measure.events ?? [])].sort((a, b) => a.startBeat - b.startBeat).map((event) => {
          const start = Math.max(0, event.startBeat); const duration = Math.max(0.25, event.durationBeats); const seek = (cursor > start ? "<backup><duration>" + Math.round((cursor - start) * 4) + "</duration></backup>" : "") + (cursor < start ? "<forward><duration>" + Math.round((start - cursor) * 4) + "</duration></forward>" : "");
          const pitches = event.midiPitches?.length ? event.midiPitches : event.kind === "note" && event.string !== undefined && event.fret !== undefined ? [track.tuning[track.tuning.length - event.string] + event.fret] : [];
          const metadata = esc(pack({ ...event, startBeat: start, durationBeats: duration }));
          const technical = event.string !== undefined || event.fret !== undefined ? "<technical>" + (event.string ? "<string>" + event.string + "</string>" : "") + (event.fret !== undefined ? "<fret>" + event.fret + "</fret>" : "") + "</technical>" : "";
          const lyric = event.lyric ? "<lyric><syllabic>single</syllabic><text>" + esc(event.lyric) + "</text></lyric>" : "";
          const body = (pitch: number | undefined, isChord: boolean) => "<note>" + (isChord ? "<chord/>" : "") + (pitch === undefined ? "<rest/>" : midiPitchXml(pitch)) + "<duration>" + Math.max(1, Math.round(duration * 4)) + "</duration><voice>1</voice><type>" + (duration >= 4 ? "whole" : duration >= 2 ? "half" : duration >= 1 ? "quarter" : "eighth") + "</type><notations>" + technical + "<other-notation type=\"single\">CHORDHERO_EVENT:" + metadata + "</other-notation></notations>" + lyric + "</note>";
          const chord = event.chord ? "<harmony><root><root-step>" + chordRoot(event.chord)[0] + "</root-step>" + (/[#b]/.test(chordRoot(event.chord).slice(1)) ? "<root-alter>" + (chordRoot(event.chord)[1] === "#" ? 1 : -1) + "</root-alter>" : "") + "</root><kind text=\"" + esc(event.chord) + "\">" + (/dim|°/i.test(event.chord) ? "diminished" : /aug|\+/i.test(event.chord) ? "augmented" : /maj7/i.test(event.chord) ? "major-seventh" : /m(?!aj)/i.test(event.chord) ? "minor" : /7/.test(event.chord) ? "dominant" : "major") + "</kind></harmony>" : "";
          cursor = Math.max(cursor, start + duration);
          return seek + chord + (pitches.length ? pitches.map((pitch, i) => body(pitch, i > 0)).join("") : body(undefined, false));
        }).join("");
        const lyricWords = first && section.lyrics ? "<direction><direction-type><words>" + esc(section.lyrics) + "</words></direction-type></direction>" : "";
        return "<measure number=\"" + no + "\">" + attrs + tempo + marker + lyricWords + eventXml + "</measure>";
      });
    }).join("");
    return "<part id=\"" + esc(track.id) + "\">" + rendered + "</part>";
  }).join("");
  const fields: Array<[string, unknown]> = [["chordhero:sections-v1", song.sections], ["chordhero:variations-v1", song.variations], ["chordhero:song-map-v1", song.songMap ?? []], ["chordhero:lyric-sheets-v1", song.lyricSheets ?? []], ["chordhero:rights-v1", song.rights ?? { status: "licensed" }], ["chordhero:source-v1", { source: song.source, license: song.license, sourceUrl: song.sourceUrl }]];
  const extension = fields.map(([name, data]) => "<miscellaneous-field name=\"" + esc(name) + "\">" + esc(pack(data)) + "</miscellaneous-field>").join("");
  return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<score-partwise version=\"4.0\"><work><work-title>" + esc(song.title) + "</work-title></work><identification><creator type=\"composer\">" + esc(song.artist) + "</creator><rights>" + esc(song.license || "Licensed source confirmed by user") + "</rights><miscellaneous>" + extension + "</miscellaneous></identification><part-list>" + partList + "</part-list>" + parts + "</score-partwise>";
}

/** Read uncompressed score-partwise XML. DTD/entity declarations and timewise XML are rejected. */
export function parseSongMusicXML(source: string, origin = "Licensed MusicXML"): Pick<LibrarySong, "title" | "artist" | "sections" | "source" | "license" | "rights" | "composition" | "variations" | "songMap" | "lyricSheets"> {
  const doc = readXml(source); const score = child(doc, "score-partwise"); if (!score) throw new Error("Only MusicXML score-partwise documents are supported.");
  const identification = child(score, "identification"); const misc = Object.fromEntries(all(child(identification, "miscellaneous"), "miscellaneous-field").map((f) => [f.attrs.name, f.text.trim()]));
  const title = val(child(score, "work"), "work-title", val(score, "movement-title", "Imported score")).slice(0, 160);
  const creators = all(identification, "creator"); const artist = (creators.find((c) => c.attrs.type === "composer")?.text ?? creators[0]?.text ?? "Unknown artist").trim().slice(0, 160);
  const names = new Map(all(child(score, "part-list"), "score-part").map((p) => [p.attrs.id, p.attrs.name ?? val(p, "part-name", "Instrument")]));
  const partNodes = all(score, "part").slice(0, 16); if (!partNodes.length) throw new Error("MusicXML has no instrument parts.");
  let key = "C"; let bpm = 90; let meter = "4/4"; let divisions = 1; let ordinal = 0;
  const sectionById = new Map<string, SongCompositionSection>(); const trackMeasures: Record<string, Record<string, SongCompositionMeasure[]>> = {}; const tracks: SongCompositionTrack[] = [];
  const rawSections = unpack<SongSection[]>(misc["chordhero:sections-v1"] ?? "");
  for (const [pIndex, part] of partNodes.entries()) {
    const id = part.attrs.id || "P" + (pIndex + 1); const name = names.get(id) ?? "Guitar"; const instrument = instrumentOf(name); let tuning = instrument === "bass" ? [28, 33, 38, 43] : [40, 45, 50, 55, 59, 64]; let capo = 0; let sectionId = "section-1";
    const local: Array<{ sectionId: string; measure: SongCompositionMeasure }> = [];
    for (const [mIndex, measure] of all(part, "measure").entries()) {
      const attrs = child(measure, "attributes");
      if (attrs) {
        divisions = Math.max(1, Math.min(1024, num(attrs, "divisions", divisions)));
        const fifths = child(attrs, "key"); if (fifths) key = fifthsKey(num(fifths, "fifths", 0)) ?? "C";
        const time = child(attrs, "time"); if (time) meter = val(time, "beats", "4") + "/" + val(time, "beat-type", "4");
        const staffTunings = all(child(attrs, "staff-details"), "staff-tuning");
        if (staffTunings.length) tuning = staffTunings.map((t) => ((num(t, "tuning-octave", 4) + 1) * 12) + (stepNo[val(t, "tuning-step", "E").toUpperCase()] ?? 4) + num(t, "tuning-alter")).sort((a, b) => a - b).slice(0, 8);
        capo = Math.max(0, Math.min(12, num(child(attrs, "transpose"), "chromatic", capo)));
      }
      const markerText = all(measure, "direction").flatMap((direction) => all(child(direction, "direction-type"), "words")).map((w) => w.text.trim()).find((w) => w.startsWith("CHORDHERO_SECTION:"));
      const marker = markerText ? unpack<{ id?: string; title?: string; kind?: SongSectionKind }>(markerText.slice("CHORDHERO_SECTION:".length)) : undefined;
      if (marker) sectionId = String(marker.id || "section-" + (++ordinal)).slice(0, 100);
      else if (pIndex === 0 && !sectionById.has(sectionId)) sectionId = "section-" + (++ordinal);
      if (!sectionById.has(sectionId)) sectionById.set(sectionId, { id: sectionId, title: marker?.title ?? "Section " + (ordinal || 1), kind: marker?.kind ?? "other", repeats: 1, measuresByTrack: {} });
      const events: SongCompositionEvent[] = []; const eventIds = new Map<string, SongCompositionEvent>(); let cursor = 0; let previous: SongCompositionEvent | undefined;
      for (const node of measure.children) {
        if (node.name === "backup") { cursor = Math.max(0, cursor - num(node, "duration") / divisions); continue; }
        if (node.name === "forward") { cursor += num(node, "duration") / divisions; continue; }
        if (node.name === "direction") { const tempo = num(child(child(node, "direction-type"), "metronome"), "per-minute", Number(child(node, "sound")?.attrs.tempo) || 0); if (tempo > 0) bpm = Math.max(30, Math.min(300, tempo)); continue; }
        if (node.name === "harmony") {
          const root = child(node, "root"); const step = val(root, "root-step"); const alter = num(root, "root-alter"); const kind = val(node, "kind", "major"); const kindSuffix: Record<string, string> = { minor: "m", "minor-seventh": "m7", "major-seventh": "maj7", dominant: "7", diminished: "dim", "diminished-seventh": "dim7", augmented: "aug", "augmented-seventh": "aug7", "suspended-fourth": "sus4", "suspended-second": "sus2" }; const chord = step ? step + (alter > 0 ? "#" : alter < 0 ? "b" : "") + (child(node, "kind")?.attrs.text ?? kindSuffix[kind] ?? "") : "";
          if (chord) events.push({ id: id + "-h" + mIndex + "-" + events.length, kind: "chord", chord, startBeat: cursor + num(node, "offset") / divisions, durationBeats: 1 }); continue;
        }
        if (node.name !== "note") continue;
        const duration = Math.max(0.25, num(node, "duration", divisions) / divisions); const pitch = midiOf(node); const isChord = Boolean(child(node, "chord"));
        const encoded = all(child(node, "notations"), "other-notation").find((x) => x.text.trim().startsWith("CHORDHERO_EVENT:"))?.text.trim();
        const meta = encoded ? unpack<Partial<SongCompositionEvent>>(encoded.slice("CHORDHERO_EVENT:".length)) : undefined;
        if (meta?.id && eventIds.has(meta.id)) { const prior = eventIds.get(meta.id)!; if (pitch !== undefined && !prior.midiPitches?.includes(pitch)) prior.midiPitches = [...(prior.midiPitches ?? []), pitch]; previous = prior; cursor = Math.max(cursor, prior.startBeat + prior.durationBeats); continue; }
        if (isChord && previous && pitch !== undefined) { previous.midiPitches = [...(previous.midiPitches ?? []), pitch]; cursor = Math.max(cursor, previous.startBeat + previous.durationBeats); continue; }
        const technical = child(child(node, "notations"), "technical");
        const stringNumber = num(technical, "string", 0); const fretNumber = num(technical, "fret", -1);
        const event: SongCompositionEvent = { id: String(meta?.id ?? id + "-e" + mIndex + "-" + events.length).slice(0, 100), kind: meta?.kind ?? (pitch === undefined ? "rest" : "note"), startBeat: meta?.startBeat !== undefined && Number.isFinite(meta.startBeat) ? meta.startBeat : cursor, durationBeats: meta?.durationBeats !== undefined && Number.isFinite(meta.durationBeats) ? meta.durationBeats : duration, midiPitches: meta?.midiPitches?.length ? [...meta.midiPitches] : pitch === undefined ? undefined : [pitch], chord: meta?.chord, technique: meta?.technique, string: meta?.string ?? (stringNumber > 0 ? stringNumber : undefined), fret: meta?.fret ?? (fretNumber >= 0 ? fretNumber : undefined), voicing: meta?.voicing, tie: meta?.tie, bendSemitones: meta?.bendSemitones, slideToFret: meta?.slideToFret, lyric: meta?.lyric ?? (val(child(node, "lyric"), "text") || undefined), accent: meta?.accent, velocity: meta?.velocity };
        events.push(event); previous = event; if (meta?.id) eventIds.set(meta.id, event); if (!isChord) cursor = Math.max(cursor, event.startBeat + event.durationBeats);
      }
      const meterBeats = Number(meter.split("/")[0]) || 4;
      local.push({ sectionId, measure: { id: "measure-" + id + "-" + (mIndex + 1), events: events.slice(0, 2048), beats: Math.max(1, Math.min(32, meterBeats)) } });
      if (marker) { const section = sectionById.get(sectionId)!; section.title = String(marker.title ?? section.title).slice(0, 120); section.kind = marker.kind ?? "other"; }
    }
    tracks.push({ id, name: name.slice(0, 80), instrument, tuning, tuningLabel: tuning.map((n) => ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][n % 12] + (Math.floor(n / 12) - 1)).join(" "), capo });
    trackMeasures[id] = {}; for (const item of local) (trackMeasures[id][item.sectionId] ??= []).push(item.measure);
  }
  for (const section of sectionById.values()) section.measuresByTrack = Object.fromEntries(tracks.map((track) => [track.id, trackMeasures[track.id]?.[section.id] ?? []]));
  let compositionSections = [...sectionById.values()].slice(0, 64);
  if (rawSections?.length) compositionSections = rawSections.slice(0, 64).map((s) => ({ id: s.id, title: s.title, kind: s.kind ?? "other", repeats: 1, lyrics: s.blocks.filter((b) => b.type === "lyrics").map((b) => b.text ?? "").join("\n") || undefined, measuresByTrack: Object.fromEntries(tracks.map((t) => [t.id, trackMeasures[t.id]?.[s.id] ?? []])) }));
  if (!compositionSections.length) throw new Error("MusicXML contains no measures.");
  const composition: SongComposition = { version: 1, key, bpm, timeSignature: meter, subdivision: 4, tracks, sections: compositionSections };
  const sourceMeta = unpack<{ source?: string; license?: string; sourceUrl?: string }>(misc["chordhero:source-v1"] ?? "");
  return {
    title, artist, sections: rawSections?.slice(0, 64) ?? compositionSections.map((s) => ({ id: s.id, title: s.title, kind: s.kind, blocks: s.lyrics ? [{ type: "lyrics", text: s.lyrics }] : [] })),
    source: sourceMeta?.source ?? origin, license: sourceMeta?.license ?? val(identification, "rights", "User-provided MusicXML; verify rights before sharing."),
    rights: unpack<LibrarySong["rights"]>(misc["chordhero:rights-v1"] ?? "") ?? { status: "licensed", evidence: "Imported MusicXML; verify its license before sharing." },
    composition, variations: unpack<LibrarySong["variations"]>(misc["chordhero:variations-v1"] ?? "") ?? [], songMap: unpack<LibrarySong["songMap"]>(misc["chordhero:song-map-v1"] ?? ""), lyricSheets: unpack<LibrarySong["lyricSheets"]>(misc["chordhero:lyric-sheets-v1"] ?? ""),
  };
}
