export interface ImportedLine {
  at: string;
  sender: string;
  body: string;
  kind: "text" | "media";
}

const STAMP =
  /^(?:\[)?(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APap][Mm])?)(?:\])?(?:\s+-\s+|\s+)(.+)$/;

function parseStamp(date: string, time: string): string | null {
  const parts = date.split(/[./-]/).map((part) => Number(part));
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return null;
  let year: number;
  let month: number;
  let day: number;
  if (parts[0] > 31) {
    year = parts[0];
    month = parts[1];
    day = parts[2];
  } else if (parts[0] > 12) {
    day = parts[0];
    month = parts[1];
    year = parts[2];
  } else if (parts[1] > 12) {
    month = parts[0];
    day = parts[1];
    year = parts[2];
  } else {
    day = parts[0];
    month = parts[1];
    year = parts[2];
  }
  if (year < 100) year += 2000;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s?([APap][Mm]))?$/);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] ? Number(match[3]) : 0;
  const ampm = match[4]?.toLowerCase();
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const local = new Date(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(local.getTime())) return null;
  return local.toISOString();
}

function kindFor(body: string): "text" | "media" {
  return /<\s*(media|image|video|audio|sticker|gif|document) omitted\s*>/i.test(body) ? "media" : "text";
}

export function parseChatExport(raw: string): ImportedLine[] {
  const lines = raw.replace(/^\uFEFF/, "").replace(/[\u200e\u200f]/g, "").split(/\r?\n/);
  const parsed: ImportedLine[] = [];
  for (const line of lines) {
    const match = line.match(STAMP);
    if (!match) {
      if (parsed.length && line.trim()) {
        const last = parsed[parsed.length - 1];
        last.body = `${last.body}\n${line}`;
        last.kind = kindFor(last.body);
      }
      continue;
    }
    const rest = match[3];
    const splitAt = rest.indexOf(": ");
    if (splitAt <= 0) continue;
    const sender = rest.slice(0, splitAt).trim();
    const body = rest.slice(splitAt + 2).trim();
    if (!sender || !body) continue;
    const at = parseStamp(match[1], match[2]);
    if (!at) continue;
    parsed.push({ at, sender, body, kind: kindFor(body) });
  }
  return parsed;
}

export function stampForTest(date: string, time: string): string | null {
  return parseStamp(date, time);
}
