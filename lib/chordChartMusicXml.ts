/** MusicXML interchange for chord charts. The standard score content exposes
 * timed harmony/lyrics to other readers; a small namespaced-by-name metadata
 * field preserves the richer Chord Hero chart for exact local round trips. */

export type MusicXmlOccurrence = { chord: string; beats?: number; lyricBefore?: string; lyricAfter?: string };
export type MusicXmlSection = {
  title: string;
  meter?: string;
  bpm?: number;
  repeats?: number;
  chords?: readonly string[];
  beatDurations?: readonly number[];
  occurrences?: readonly MusicXmlOccurrence[];
  lyrics?: string;
};

export type ParsedChordChartMusicXml = {
  title: string;
  key: string;
  symbols: string[];
  sections: MusicXmlSection[];
  embeddedChart: unknown | null;
  issues: string[];
};

const MAX_XML_CHARS = 1_000_000;
const MAX_EMBEDDED_CHART_CHARS = 500_000;
const MAX_XML_SECTIONS = 40;
const MAX_XML_OCCURRENCES = 800;

const xmlEscape = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const xmlUnescape = (value: string) => value
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, "&");

function safeMeter(value: unknown) {
  const match = typeof value === "string" ? value.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/) : null;
  const numerator = match ? Math.max(1, Math.min(16, Number(match[1]))) : 4;
  const denominator = match && [1, 2, 4, 8, 16].includes(Number(match[2])) ? Number(match[2]) : 4;
  return { text: `${numerator}/${denominator}`, numerator, denominator };
}

function symbolParts(symbol: string) {
  const clean = symbol.trim().replace(/♯/g, "#").replace(/♭/g, "b").slice(0, 40);
  const match = clean.match(/^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/);
  if (!match) return null;
  const quality = match[3] ?? "";
  const kind = /^m(?!aj)|minor/i.test(quality) ? "minor"
    : /dim|°/i.test(quality) ? "diminished"
      : /aug|\+/i.test(quality) ? "augmented"
        : /sus2/i.test(quality) ? "suspended-second"
          : /sus4|sus/i.test(quality) ? "suspended-fourth"
            : /maj.*(?:7|9|11|13)/i.test(quality) ? "major-seventh"
              : /7|9|11|13/i.test(quality) ? "dominant"
                : "major";
  return { symbol: clean, root: `${match[1]}${match[2]}`, step: match[1], alter: match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0, kind, bass: match[4] ? `${match[4]}${match[5]}` : "" };
}

const KEY_FIFTHS: Record<string, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7,
  F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7,
  Am: 0, Em: 1, Bm: 2, "F#m": 3, "C#m": 4, "G#m": 5, "D#m": 6, "A#m": 7,
  Dm: -1, Gm: -2, Cm: -3, Fm: -4, Bbm: -5, Ebm: -6, Abm: -7,
};
const FIFTHS_KEYS: Record<string, string> = {
  "0:major": "C", "1:major": "G", "2:major": "D", "3:major": "A", "4:major": "E", "5:major": "B", "6:major": "F#", "7:major": "C#",
  "-1:major": "F", "-2:major": "Bb", "-3:major": "Eb", "-4:major": "Ab", "-5:major": "Db", "-6:major": "Gb", "-7:major": "Cb",
  "0:minor": "Am", "1:minor": "Em", "2:minor": "Bm", "3:minor": "F#m", "4:minor": "C#m", "5:minor": "G#m", "6:minor": "D#m", "7:minor": "A#m",
  "-1:minor": "Dm", "-2:minor": "Gm", "-3:minor": "Cm", "-4:minor": "Fm", "-5:minor": "Bbm", "-6:minor": "Ebm", "-7:minor": "Abm",
};

function keyMetadata(value: string) {
  const match = value.trim().replace(/♯/g, "#").replace(/♭/g, "b").match(/^([A-G](?:#|b)?)(?:\s*(m|min|minor|major|maj))?$/i);
  if (!match) return null;
  const minor = /^(m|min|minor)$/i.test(match[2] ?? "");
  const root = `${match[1][0].toUpperCase()}${match[1].slice(1)}`;
  const fifths = KEY_FIFTHS[`${root}${minor ? "m" : ""}`];
  return Number.isInteger(fifths) ? { fifths, mode: minor ? "minor" : "major" } : null;
}

/** Serializes a full chart payload plus readable standard chord/harmony data. */
export function serializeChordChartMusicXml(input: {
  chart: unknown;
  title: string;
  key: string;
  sections?: readonly MusicXmlSection[];
  symbols?: readonly string[];
}) {
  const chartJson = JSON.stringify(input.chart ?? null);
  if (chartJson.length > MAX_EMBEDDED_CHART_CHARS) throw new Error("This chart is too large for the MusicXML round-trip field. Export Chart JSON instead.");
  const suppliedSections = (input.sections ?? []).slice(0, MAX_XML_SECTIONS);
  const sections: MusicXmlSection[] = suppliedSections.length
    ? suppliedSections
    : [{ title: "Progression", meter: "4/4", chords: (input.symbols ?? []).slice(0, MAX_XML_OCCURRENCES) }];
  const keyInfo = keyMetadata(input.key);
  const key = keyInfo ? `<key><fifths>${keyInfo.fifths}</fifths><mode>${keyInfo.mode}</mode></key>` : "";
  let measureNumber = 0;
  const measures = sections.flatMap((section) => {
    const meter = safeMeter(section.meter);
    const occurrences: MusicXmlOccurrence[] = section.occurrences
      ? section.occurrences.slice(0, MAX_XML_OCCURRENCES)
      : (section.chords ?? []).slice(0, MAX_XML_OCCURRENCES).map((chord, index) => ({ chord, beats: section.beatDurations?.[index] }));
    return occurrences.map((occurrence, index) => {
      const chord = occurrence.chord.trim().slice(0, 40);
      const parts = symbolParts(chord);
      if (!parts) return "";
      measureNumber += 1;
      const beats = Math.max(0.125, Math.min(64, Number(occurrence.beats) || meter.numerator));
      const quarterUnits = beats * 4 / meter.denominator;
      const duration = Math.max(1, Math.round(quarterUnits * 16));
      const lyric = occurrence.lyricBefore || occurrence.lyricAfter || (index === 0 ? section.lyrics : "") || "";
      const sectionDirection = index === 0
        ? `<direction><direction-type><rehearsal>${xmlEscape(section.title.slice(0, 80))}</rehearsal></direction-type>${section.bpm ? `<sound tempo="${Math.max(30, Math.min(300, Math.round(section.bpm)))}"/>` : ""}</direction>`
        : "";
      const harmony = `<harmony><root><root-step>${parts.step}</root-step>${parts.alter ? `<root-alter>${parts.alter}</root-alter>` : ""}</root><kind text="${xmlEscape(parts.symbol)}">${parts.kind}</kind>${parts.bass ? `<bass><bass-step>${parts.bass[0]}</bass-step>${parts.bass[1] === "#" ? "<bass-alter>1</bass-alter>" : parts.bass[1] === "b" ? "<bass-alter>-1</bass-alter>" : ""}</bass>` : ""}</harmony>`;
      const note = `<note><rest/><duration>${duration}</duration><voice>1</voice>${lyric ? `<lyric><syllabic>single</syllabic><text>${xmlEscape(lyric)}</text></lyric>` : ""}</note>`;
      return `<measure number="${measureNumber}" implicit="yes">${sectionDirection}<attributes><divisions>16</divisions>${measureNumber === 1 ? key : ""}<time><beats>${meter.numerator}</beats><beat-type>${meter.denominator}</beat-type></time></attributes>${harmony}${note}</measure>`;
    });
  }).filter(Boolean);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work><work-title>${xmlEscape(input.title.slice(0, 120))}</work-title></work><identification><miscellaneous><miscellaneous-field name="chord-hero-chart-v1">${xmlEscape(chartJson)}</miscellaneous-field></miscellaneous></identification><part-list><score-part id="P1"><part-name>Chord chart</part-name></score-part></part-list><part id="P1">${measures.join("")}</part></score-partwise>`;
}

const tagText = (block: string, tag: string) => {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? xmlUnescape(match[1].replace(/<[^>]*>/g, "").trim()) : "";
};

function symbolFromHarmony(block: string) {
  const rootBlock = block.match(/<root\b[^>]*>([\s\S]*?)<\/root>/i)?.[1] ?? "";
  const step = tagText(rootBlock, "root-step").toUpperCase();
  if (!/^[A-G]$/.test(step)) return "";
  const alter = Number(tagText(rootBlock, "root-alter"));
  const kindTag = block.match(/<kind\b([^>]*)>([\s\S]*?)<\/kind>/i);
  const kindText = kindTag?.[1].match(/\btext=["']([^"']+)["']/i)?.[1];
  if (kindText) return xmlUnescape(kindText).slice(0, 40);
  const kind = (kindTag?.[2] ?? "").replace(/<[^>]*>/g, "").trim().toLowerCase();
  const quality = kind.includes("minor") ? kind.includes("seventh") ? "m7" : "m"
    : kind.includes("diminished") ? kind.includes("seventh") ? "dim7" : "dim"
      : kind.includes("augmented") ? "aug"
        : kind.includes("suspended-fourth") ? "sus4"
          : kind.includes("suspended-second") ? "sus2"
            : kind.includes("major-seventh") ? "maj7"
              : kind.includes("seventh") || kind.includes("dominant") ? "7"
                : "";
  const bassBlock = block.match(/<bass\b[^>]*>([\s\S]*?)<\/bass>/i)?.[1] ?? "";
  const bassStep = tagText(bassBlock, "bass-step").toUpperCase();
  const bassAlter = Number(tagText(bassBlock, "bass-alter"));
  const accidental = alter === 1 ? "#" : alter === -1 ? "b" : "";
  const bass = /^[A-G]$/.test(bassStep) ? `/${bassStep}${bassAlter === 1 ? "#" : bassAlter === -1 ? "b" : ""}` : "";
  return `${step}${accidental}${quality}${bass}`;
}

/** Reads our embedded chart exactly, or extracts a conservative harmony draft
 * from ordinary MusicXML. The caller must still show an explicit apply step. */
export function parseChordChartMusicXml(value: string): ParsedChordChartMusicXml {
  const issues: string[] = [];
  const input = value.slice(0, MAX_XML_CHARS);
  if (value.length > MAX_XML_CHARS) issues.push("Only the first 1,000,000 characters were inspected.");
  if (!/<score-(?:partwise|timewise)\b/i.test(input)) issues.push("This file does not look like MusicXML.");
  const field = input.match(/<miscellaneous-field\b[^>]*name=["']chord-hero-chart-v1["'][^>]*>([\s\S]*?)<\/miscellaneous-field>/i);
  let embeddedChart: unknown | null = null;
  if (field) {
    try { embeddedChart = JSON.parse(xmlUnescape(field[1].trim())); }
    catch { issues.push("The embedded Chord Hero round-trip data was malformed; standard harmony symbols will be used if available."); }
  }
  const title = tagText(input.match(/<work\b[^>]*>([\s\S]*?)<\/work>/i)?.[1] ?? input, "work-title") || tagText(input, "movement-title") || "Imported MusicXML chart";
  const fifths = Number(tagText(input.match(/<key\b[^>]*>([\s\S]*?)<\/key>/i)?.[1] ?? "", "fifths"));
  const mode = tagText(input.match(/<key\b[^>]*>([\s\S]*?)<\/key>/i)?.[1] ?? "", "mode").toLowerCase() === "minor" ? "minor" : "major";
  const key = Number.isInteger(fifths) && fifths >= -7 && fifths <= 7 ? FIFTHS_KEYS[`${fifths}:${mode}`] : "C";
  const measures = [...input.matchAll(/<measure\b([^>]*)>([\s\S]*?)<\/measure>/gi)];
  const symbols: string[] = [];
  let activeSection = "Imported progression";
  const sections: MusicXmlSection[] = [];
  for (const measureMatch of measures.slice(0, MAX_XML_OCCURRENCES)) {
    const body = measureMatch[2];
    const rehearsal = tagText(body, "rehearsal");
    if (rehearsal) activeSection = rehearsal.slice(0, 80);
    let section = sections.at(-1);
    if (!section || section.title !== activeSection) {
      section = { title: activeSection, meter: "4/4", occurrences: [] };
      sections.push(section);
    }
    const numerator = Number(tagText(body.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i)?.[1] ?? "", "beats"));
    const denominator = Number(tagText(body.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i)?.[1] ?? "", "beat-type"));
    if (numerator > 0 && denominator > 0) section.meter = safeMeter(`${numerator}/${denominator}`).text;
    const tempo = Number(body.match(/<sound\b[^>]*\btempo=["']([\d.]+)["']/i)?.[1]);
    if (Number.isFinite(tempo) && tempo > 0) section.bpm = Math.max(30, Math.min(300, Math.round(tempo)));
    const harmonies = [...body.matchAll(/<harmony\b[^>]*>[\s\S]*?<\/harmony>/gi)].map((match) => symbolFromHarmony(match[0])).filter(Boolean);
    const lyric = tagText(body.match(/<lyric\b[^>]*>([\s\S]*?)<\/lyric>/i)?.[1] ?? "", "text");
    const divisions = Number(tagText(body.match(/<attributes\b[^>]*>([\s\S]*?)<\/attributes>/i)?.[1] ?? "", "divisions")) || Number(tagText(input, "divisions")) || 1;
    const rawBeats = (Number(tagText(body, "duration")) || 0) / Math.max(1, divisions) * safeMeter(section.meter).denominator / 4;
    const beats = rawBeats > 0 ? Math.min(64, rawBeats) : safeMeter(section.meter).numerator / Math.max(1, harmonies.length);
    harmonies.forEach((symbol) => {
      if (symbols.length >= MAX_XML_OCCURRENCES) return;
      symbols.push(symbol);
      (section!.occurrences as MusicXmlOccurrence[]).push({ chord: symbol, beats: harmonies.length > 1 ? safeMeter(section!.meter).numerator / harmonies.length : beats, ...(lyric ? { lyricBefore: lyric } : {}) });
    });
  }
  if (!symbols.length && !embeddedChart) issues.push("No supported chord symbols were found.");
  return { title: title.slice(0, 120), key, symbols, sections: sections.slice(0, MAX_XML_SECTIONS), embeddedChart, issues };
}
