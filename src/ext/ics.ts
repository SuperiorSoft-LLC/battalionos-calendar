// SPDX-License-Identifier: Apache-2.0
// iCalendar (.ics, RFC 5545) in and out for any records, through a field mapping, with ical.js (MIT). Times are kept
// floating (no zone), as the records keep them; a file with zoned or UTC times is read in this machine's zone.
// Whole-day records write DTEND as the day after the last day, as the RFC says, and read it back the same way.
import ICAL from "ical.js";
import { parseLocal, type AnyRecord } from "./calendar-view/model";

export interface IcsMap {
  title: string;
  start: string;
  end?: string;
  allDay?: string;
  rule?: string;
  description?: string;
  location?: string;
  /** Minutes before the start (a string or number field), written as a VALARM. */
  reminder?: string;
  color?: string;
}

type Values = Record<string, unknown>;

function timeOf(d: { year(): number; month(): number; date(): number; hour(): number; minute(): number }, isDate: boolean) {
  return ICAL.Time.fromData({ year: d.year(), month: d.month() + 1, day: d.date(), hour: isDate ? 0 : d.hour(), minute: isDate ? 0 : d.minute(), second: 0, isDate });
}

/** One VCALENDAR with a VEVENT per record (records whose start is unreadable are skipped). */
export function toIcs(records: readonly AnyRecord[], map: IcsMap, opts: { prodId?: string; now?: Date } = {}): string {
  const cal = new ICAL.Component(["vcalendar", [], []]);
  cal.addPropertyWithValue("prodid", opts.prodId ?? "-//BattalionOS//Calendar//EN");
  cal.addPropertyWithValue("version", "2.0");
  cal.addPropertyWithValue("calscale", "GREGORIAN");
  const stamp = ICAL.Time.fromJSDate(opts.now ?? new Date(), true);
  for (const r of records) {
    const s = parseLocal(r[map.start]);
    if (!s) continue;
    const allDay = map.allDay ? r[map.allDay] === true : false;
    let e = map.end ? parseLocal(r[map.end]) : null;
    const ev = new ICAL.Component("vevent");
    ev.addPropertyWithValue("uid", `${r.id}@battalionos`);
    ev.addPropertyWithValue("dtstamp", stamp);
    ev.addPropertyWithValue("summary", String(r[map.title] ?? ""));
    if (allDay) {
      const last = e && !e.isBefore(s, "day") ? e : s;
      ev.addPropertyWithValue("dtstart", timeOf(s, true));
      ev.addPropertyWithValue("dtend", timeOf(last.add(1, "day"), true));
    } else {
      if (!e || !e.isAfter(s)) e = s.add(1, "hour");
      ev.addPropertyWithValue("dtstart", timeOf(s, false));
      ev.addPropertyWithValue("dtend", timeOf(e, false));
    }
    const rule = map.rule ? String(r[map.rule] ?? "").trim() : "";
    if (rule) ev.addPropertyWithValue("rrule", ICAL.Recur.fromString(rule.replace(/^RRULE:/i, "")));
    const text = (k?: string) => (k && typeof r[k] === "string" && (r[k] as string).trim() ? (r[k] as string) : undefined);
    const desc = text(map.description);
    if (desc) ev.addPropertyWithValue("description", desc);
    const loc = text(map.location);
    if (loc) ev.addPropertyWithValue("location", loc);
    const color = text(map.color);
    if (color) ev.addPropertyWithValue("x-battalion-color", color);
    const min = map.reminder ? Number(r[map.reminder]) : NaN;
    if (map.reminder && r[map.reminder] !== "" && r[map.reminder] !== undefined && Number.isFinite(min) && min >= 0) {
      const alarm = new ICAL.Component("valarm");
      alarm.addPropertyWithValue("action", "DISPLAY");
      alarm.addPropertyWithValue("description", String(r[map.title] ?? "Reminder"));
      const trigger = ICAL.Duration.fromSeconds(-min * 60);
      alarm.addPropertyWithValue("trigger", trigger);
      ev.addSubcomponent(alarm);
    }
    cal.addSubcomponent(ev);
  }
  return cal.toString();
}

const local = (t: InstanceType<typeof ICAL.Time>) => {
  // A zoned or UTC time becomes this machine's wall clock; a floating one stays as written.
  const floating = !t.zone || t.zone.tzid === "floating";
  const d = floating ? new Date(t.year, t.month - 1, t.day, t.hour, t.minute) : t.toJSDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** The VEVENTs of an .ics text as record values (no ids). Throws on a text that is not iCalendar. */
export function fromIcs(text: string, map: IcsMap): Values[] {
  const root = new ICAL.Component(ICAL.parse(text));
  const cals = root.name === "vcalendar" ? [root] : root.getAllSubcomponents("vcalendar");
  const out: Values[] = [];
  for (const cal of cals)
    for (const ev of cal.getAllSubcomponents("vevent")) {
      if (ev.hasProperty("recurrence-id")) continue; // a changed single showing: not kept (GAPS.md)
      const st = ev.getFirstPropertyValue("dtstart") as InstanceType<typeof ICAL.Time> | null;
      if (!st) continue;
      const en = ev.getFirstPropertyValue("dtend") as InstanceType<typeof ICAL.Time> | null;
      const dur = ev.getFirstPropertyValue("duration") as InstanceType<typeof ICAL.Duration> | null;
      const v: Values = { [map.title]: String(ev.getFirstPropertyValue("summary") ?? "").trim() || "(untitled)" };
      if (st.isDate) {
        v[map.start] = local(st);
        let last = en ? en.clone() : st.clone();
        if (en) last.adjust(-1, 0, 0, 0);
        else if (dur) (last = st.clone()).addDuration(dur), last.adjust(-1, 0, 0, 0);
        if (last.compare(st) < 0) last = st.clone();
        if (map.end) v[map.end] = local(last);
        if (map.allDay) v[map.allDay] = true;
      } else {
        v[map.start] = local(st);
        let end = en;
        if (!end && dur) (end = st.clone()).addDuration(dur);
        if (map.end && end) v[map.end] = local(end);
        if (map.allDay) v[map.allDay] = false;
      }
      const rr = ev.getFirstPropertyValue("rrule");
      if (map.rule && rr) v[map.rule] = rr.toString();
      const desc = ev.getFirstPropertyValue("description");
      if (map.description && desc) v[map.description] = String(desc);
      const loc = ev.getFirstPropertyValue("location");
      if (map.location && loc) v[map.location] = String(loc);
      const color = ev.getFirstPropertyValue("x-battalion-color");
      if (map.color && color) v[map.color] = String(color);
      const alarm = ev.getFirstSubcomponent("valarm");
      const trig = alarm?.getFirstPropertyValue("trigger");
      if (map.reminder && trig instanceof ICAL.Duration) {
        const min = Math.round(-trig.toSeconds() / 60);
        if (min >= 0) v[map.reminder] = String(min);
      }
      out.push(v);
    }
  return out;
}

/** The start of a value as written, for sorting / tests. */
export const startOf = (v: Values, map: IcsMap) => parseLocal(v[map.start]);
