// SPDX-License-Identifier: Apache-2.0
// The data side of the time grid: any records, read through a field mapping, become "occurrences" (one per showing of a
// record in a range; a record with a repeat rule shows many times). Times are local wall-clock strings
// ("YYYY-MM-DDTHH:mm", or a bare "YYYY-MM-DD"), never instants, so a 9:00 stays 9:00 whatever the zone.
// Nothing here names what the records are: the app says which fields hold the start, end, title, colour and rule.
import dayjs, { type Dayjs } from "dayjs";
import { RRule } from "rrule";

export type AnyRecord = { id: string; [field: string]: unknown };

/** Which field of a record holds what. Only `start` and `title` are needed. */
export interface FieldMap {
  start: string;
  title: string;
  /** Exclusive end time for timed records; the LAST day (inclusive) for whole-day records. Missing: a default length. */
  end?: string;
  /** A boolean field: the record takes whole days. */
  allDay?: string;
  /** A field with a colour name the theme knows (gray, brand, blue, indigo, pink, orange, yellow, green). */
  color?: string;
  /** A field with an RFC 5545 repeat rule ("FREQ=WEEKLY;BYDAY=MO"), without DTSTART. */
  rule?: string;
}

export interface Occurrence {
  /** Unique per showing: the record id, plus the start for a repeat. */
  key: string;
  record: AnyRecord;
  start: Dayjs;
  /** Exclusive. For whole-day showings: the start of the day after the last day. */
  end: Dayjs;
  allDay: boolean;
  title: string;
  color: string;
  /** The record repeats (this is one showing of it). */
  repeats: boolean;
}

/** The length a timed record without a usable end gets. */
export const DEFAULT_MINUTES = 60;

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** A local time string as a Dayjs, or null. */
export function parseLocal(v: unknown): Dayjs | null {
  if (typeof v !== "string") return null;
  const m = LOCAL.exec(v.trim());
  if (!m) return null;
  const d = dayjs(new Date(+m[1]!, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)));
  // new Date rolls 2026-02-31 over to March: that is not a date.
  return d.isValid() && d.date() === +m[3]! && d.month() === +m[2]! - 1 ? d : null;
}

/** A Dayjs as the local string a record keeps. */
export function formatLocal(d: Dayjs, dateOnly = false): string {
  return d.format(dateOnly ? "YYYY-MM-DD" : "YYYY-MM-DDTHH:mm");
}

/** The span of one record (its first showing), or null when its start is unreadable. */
export function spanOf(r: AnyRecord, map: FieldMap): { start: Dayjs; end: Dayjs; allDay: boolean } | null {
  const s = parseLocal(r[map.start]);
  if (!s) return null;
  const allDay = map.allDay ? r[map.allDay] === true : false;
  const e = map.end ? parseLocal(r[map.end]) : null;
  if (allDay) {
    const first = s.startOf("day");
    const last = e && !e.isBefore(first) ? e.startOf("day") : first;
    return { start: first, end: last.add(1, "day"), allDay };
  }
  return { start: s, end: e && e.isAfter(s) ? e : s.add(DEFAULT_MINUTES, "minute"), allDay };
}

// rrule works in UTC: the wall-clock fields go in as UTC ("floating") and come back the same way.
const floating = (d: Dayjs) => new Date(Date.UTC(d.year(), d.month(), d.date(), d.hour(), d.minute(), d.second()));
const unfloat = (d: Date) => dayjs(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()));

const DAY = "(?:[+-]?\\d{1,2})?(?:MO|TU|WE|TH|FR|SA|SU)";
const NUMS = "[+-]?\\d{1,3}(?:,[+-]?\\d{1,3})*";
const RULE_PARTS: Record<string, RegExp> = {
  FREQ: /^(?:YEARLY|MONTHLY|WEEKLY|DAILY|HOURLY|MINUTELY|SECONDLY)$/,
  INTERVAL: /^\d{1,4}$/,
  COUNT: /^\d{1,5}$/,
  UNTIL: /^\d{8}(?:T\d{6}Z?)?$/,
  WKST: /^(?:MO|TU|WE|TH|FR|SA|SU)$/,
  BYDAY: new RegExp(`^${DAY}(?:,${DAY})*$`),
  BYMONTH: new RegExp(`^${NUMS}$`),
  BYMONTHDAY: new RegExp(`^${NUMS}$`),
  BYYEARDAY: new RegExp(`^${NUMS}$`),
  BYWEEKNO: new RegExp(`^${NUMS}$`),
  BYSETPOS: new RegExp(`^${NUMS}$`),
  BYHOUR: new RegExp(`^${NUMS}$`),
  BYMINUTE: new RegExp(`^${NUMS}$`),
  BYSECOND: new RegExp(`^${NUMS}$`),
};

/** Why a rule text is not a usable repeat rule, or undefined when it is. Each part is checked, then rrule parses it. */
export function ruleProblem(rule: string): string | undefined {
  const body = rule.trim().replace(/^RRULE:/i, "");
  const seen = new Set<string>();
  for (const part of body.split(";")) {
    const [k, v, extra] = part.split("=");
    const key = (k ?? "").toUpperCase();
    if (!RULE_PARTS[key] || v === undefined || extra !== undefined) return `not a repeat rule: "${part}" is not a rule part`;
    if (!RULE_PARTS[key]!.test(v.toUpperCase())) return `not a repeat rule: ${key}=${v} is not a valid value`;
    if (seen.has(key)) return `not a repeat rule: ${key} is given twice`;
    seen.add(key);
  }
  if (!seen.has("FREQ")) return "a repeat rule needs FREQ (e.g. FREQ=WEEKLY)";
  if (seen.has("COUNT") && seen.has("UNTIL")) return "a repeat rule takes COUNT or UNTIL, not both";
  try {
    RRule.parseString(body.toUpperCase());
    return undefined;
  } catch (e) {
    return `not a repeat rule: ${(e as Error).message}`;
  }
}

/** The starts of a repeating span in [from, to) (a showing overlapping `from` counts). At most `limit`. */
export function repeatStarts(start: Dayjs, length: number, rule: string, from: Dayjs, to: Dayjs, limit = 2000): Dayjs[] {
  const opts = RRule.parseString(rule.trim().replace(/^RRULE:/i, "").toUpperCase());
  const rr = new RRule({ ...opts, dtstart: floating(start) });
  const out: Dayjs[] = [];
  rr.between(floating(from.subtract(length, "millisecond")), floating(to), true, (d) => {
    const s = unfloat(d);
    if (s.add(length, "millisecond").isAfter(from) && s.isBefore(to)) out.push(s);
    return out.length < limit;
  });
  return out;
}

/** Every showing of `records` that overlaps [from, to), sorted by start (whole-day first on a tie), then longer first. */
export function occurrences(records: readonly AnyRecord[], map: FieldMap, from: Dayjs, to: Dayjs): Occurrence[] {
  const out: Occurrence[] = [];
  for (const r of records) {
    const span = spanOf(r, map);
    if (!span) continue;
    const title = String(r[map.title] ?? "").trim() || "(untitled)";
    const color = (map.color && typeof r[map.color] === "string" && (r[map.color] as string)) || "brand";
    const rule = map.rule && typeof r[map.rule] === "string" ? (r[map.rule] as string).trim() : "";
    const length = span.end.diff(span.start);
    const base = { record: r, allDay: span.allDay, title, color };
    if (rule && !ruleProblem(rule)) {
      for (const s of repeatStarts(span.start, length, rule, from, to))
        out.push({ ...base, key: `${r.id}@${s.format("YYYYMMDDTHHmm")}`, start: s, end: s.add(length, "millisecond"), repeats: true });
    } else if (span.end.isAfter(from) && span.start.isBefore(to)) {
      out.push({ ...base, key: r.id, start: span.start, end: span.end, repeats: false });
    }
  }
  return out.sort(byStart);
}

export function byStart(a: Occurrence, b: Occurrence): number {
  return a.start.valueOf() - b.start.valueOf() || Number(b.allDay) - Number(a.allDay) || b.end.diff(b.start) - a.end.diff(a.start) || (a.key < b.key ? -1 : 1);
}

/** Shown in the whole-day band (and as a bar in the month): whole-day records and timed ones that cross midnight. */
export function isBanded(o: Occurrence): boolean {
  if (o.allDay) return true;
  return o.end.diff(o.start.startOf("day"), "minute") > 24 * 60;
}

// ---- ranges ----

export type ViewKind = "month" | "week" | "day" | "agenda";

/** The days a view shows around `date`. Week starts on `weekStart` (0 = Sunday). */
export function viewRange(view: ViewKind, date: Dayjs, weekStart = 0): { from: Dayjs; to: Dayjs } {
  const sow = (d: Dayjs) => d.subtract((d.day() - weekStart + 7) % 7, "day").startOf("day");
  if (view === "day") return { from: date.startOf("day"), to: date.startOf("day").add(1, "day") };
  if (view === "week") {
    const from = sow(date);
    return { from, to: from.add(7, "day") };
  }
  if (view === "agenda") return { from: date.startOf("month"), to: date.startOf("month").add(1, "month") };
  const from = sow(date.startOf("month"));
  const lastDay = date.endOf("month").startOf("day");
  const to = sow(lastDay).add(7, "day");
  return { from, to };
}

/** The days in [from, to). */
export function daysOf(from: Dayjs, to: Dayjs): Dayjs[] {
  const out: Dayjs[] = [];
  for (let d = from.startOf("day"); d.isBefore(to); d = d.add(1, "day")) out.push(d);
  return out;
}

/** Move `date` one step of the view: -1 back, +1 on. */
export function step(view: ViewKind, date: Dayjs, dir: -1 | 1): Dayjs {
  return view === "day" ? date.add(dir, "day") : view === "week" ? date.add(dir, "week") : date.add(dir, "month");
}

/** The week of the year (the week holding Jan 1 is week 1, weeks start on `weekStart`). */
export function weekOfYear(date: Dayjs, weekStart = 0): number {
  const sow = (d: Dayjs) => d.subtract((d.day() - weekStart + 7) % 7, "day").startOf("day");
  const first = sow(date.startOf("year"));
  const w = Math.floor(sow(date).diff(first, "day") / 7) + 1;
  // The last days of December may sit in next year's week 1.
  const nextFirst = sow(date.add(1, "year").startOf("year"));
  return sow(date).isSame(nextFirst) ? 1 : w;
}

/** "9:05 AM" / "09:05". On the hour, 12h drops the minutes when `short`. */
export function timeLabel(d: Dayjs, hour12: boolean, short = false): string {
  if (!hour12) return d.format("HH:mm");
  return short && d.minute() === 0 ? d.format("h A") : d.format("h:mm A");
}
