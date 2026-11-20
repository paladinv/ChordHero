import type { LibraryCareEvent } from "./songLibraryCare";

const MAX_ICS_CHARS = 2 * 1024 * 1024;
const unescapeText = (value: string) => value.replace(/\\[nN]/g, "\n").replace(/\\([,;\\])/g, "$1");
const escapeText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
function formatDate(date: Date) { return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"); }
function foldLine(line: string) {
  const result: string[] = []; let current = ""; let byteCount = 0;
  for (const point of line) {
    const code = point.codePointAt(0) ?? 0; const size = code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
    if (byteCount + size > 75) { result.push(current); current = " " + point; byteCount = 1 + size; }
    else { current += point; byteCount += size; }
  }
  result.push(current); return result.join("\r\n");
}
function parseDate(value: string) {
  if (/^\d{8}$/.test(value)) {
    const year = Number(value.slice(0, 4)); const month = Number(value.slice(4, 6)); const day = Number(value.slice(6, 8));
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString() : undefined;
  }
  const match = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s, utc] = match;
  const date = utc ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)) : new Date(+y, +mo - 1, +d, +h, +mi, +s);
  const matches = utc ? date.getUTCFullYear() === +y && date.getUTCMonth() === +mo - 1 && date.getUTCDate() === +d && date.getUTCHours() === +h && date.getUTCMinutes() === +mi : date.getFullYear() === +y && date.getMonth() === +mo - 1 && date.getDate() === +d && date.getHours() === +h && date.getMinutes() === +mi;
  return !Number.isNaN(date.getTime()) && matches ? date.toISOString() : undefined;
}

/** Export local rehearsals/gigs as calendar text; this does not connect or sync an account. */
export function exportSongCalendar(events: LibraryCareEvent[], now = new Date()): string {
  const rows = events.slice(0, 200).flatMap((event) => {
    const date = new Date(event.date); if (Number.isNaN(date.getTime())) return [];
    const uid = event.externalUid || encodeURIComponent(event.id) + "@chordhero.local";
    return ["BEGIN:VEVENT", "UID:" + escapeText(uid), "DTSTAMP:" + formatDate(now), "DTSTART:" + formatDate(date), "SUMMARY:" + escapeText(event.title), "CATEGORIES:" + event.kind.toUpperCase(), ...(event.note ? ["DESCRIPTION:" + escapeText(event.note)] : []), "END:VEVENT"];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chord Hero//Song Library//EN", "CALSCALE:GREGORIAN", ...rows, "END:VCALENDAR", ""].map(foldLine).join("\r\n");
}

/** Parse a bounded subset of VEVENT properties and reject oversized or malformed event framing. */
export function parseSongCalendar(source: string): LibraryCareEvent[] {
  if (source.length > MAX_ICS_CHARS) throw new Error("Calendar files must be 2 MB or smaller.");
  const lines = source.replace(/\r\n[ \t]|\n[ \t]/g, "").split(/\r?\n/);
  const events: LibraryCareEvent[] = []; let current: Record<string, string> | undefined;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { if (current) throw new Error("Calendar contains nested events."); current = {}; continue; }
    if (line === "END:VEVENT") {
      if (!current) throw new Error("Calendar contains an unexpected event end.");
      const date = current.DTSTART ? parseDate(current.DTSTART) : undefined;
      if (date && current.SUMMARY?.trim() && events.length < 250) {
        const kind = /(^|[,;])GIG([,;]|$)/i.test(current.CATEGORIES ?? "") ? "gig" : "rehearsal";
        events.push({ id: "calendar-" + crypto.randomUUID(), externalUid: current.UID?.slice(0, 200), kind, date, title: unescapeText(current.SUMMARY).trim().slice(0, 160), note: current.DESCRIPTION ? unescapeText(current.DESCRIPTION).slice(0, 240) : undefined });
      }
      current = undefined; continue;
    }
    if (!current) continue;
    const separator = line.indexOf(":"); if (separator < 1) continue;
    const rawName = line.slice(0, separator).split(";")[0].toUpperCase();
    if (["UID", "DTSTART", "SUMMARY", "CATEGORIES", "DESCRIPTION"].includes(rawName) && current[rawName] === undefined) current[rawName] = line.slice(separator + 1).slice(0, 4000);
  }
  if (current) throw new Error("Calendar event is incomplete.");
  if (!events.length) throw new Error("No valid dated events were found in this calendar.");
  return events;
}
