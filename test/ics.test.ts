// SPDX-License-Identifier: Apache-2.0
// .ics out and back in: every sample event (timed, all-day, multi-day, repeating, reminders, notes) survives the round
// trip; files from elsewhere (UTC / zoned times, DURATION, a date-only DTEND) read as expected.
import { checkValues, checksOf, type CrudRecord } from "@battalion/crud";
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { events, fitImported, ICS_MAP, kinds, sampleEvents, tidy } from "../src/calendar";
import { fromIcs, toIcs } from "../src/ext/ics";

const FIELDS = ["title", "start", "end", "allDay", "rrule", "color", "reminder", "location", "notes"] as const;
const pick = (v: Record<string, unknown>) => Object.fromEntries(FIELDS.filter((k) => v[k] !== undefined && v[k] !== "").map((k) => [k, v[k]]));

describe("ics round trip", () => {
  it("every sample event comes back with the same values", () => {
    const values = sampleEvents(dayjs("2026-12-01")).map(tidy);
    const records = values.map((v, i) => ({ id: `e${i}`, createdAt: "", updatedAt: "", ...v }) as CrudRecord);
    const text = toIcs(records, ICS_MAP, { now: new Date("2026-12-01T00:00:00Z") });
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(values.length);
    expect(text).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
    expect(text).toContain("DTSTART;VALUE=DATE:20261208");
    expect(text).toContain("DTEND;VALUE=DATE:20261211"); // the conference's last day is the 10th: DTEND is exclusive
    expect(text).toContain("TRIGGER:-PT10M");
    const back = fromIcs(text, ICS_MAP).map(fitImported);
    expect(back.map(pick)).toEqual(values.map(pick));
  });

  it("imported values pass the collection's own checks", () => {
    const values = sampleEvents(dayjs("2026-12-01")).map(tidy);
    const records = values.map((v, i) => ({ id: `e${i}`, createdAt: "", updatedAt: "", ...v }) as CrudRecord);
    for (const v of fromIcs(toIcs(records, ICS_MAP), ICS_MAP).map(fitImported)) expect(checkValues(events, v, checksOf(kinds)).ok).toBe(true);
  });

  it("reads files from other calendars: UTC and zoned times, DURATION, date-only events, alarms", () => {
    const text = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Other//EN",
      "BEGIN:VEVENT", "UID:1", "DTSTAMP:20261201T000000Z", "SUMMARY:Floating", "DTSTART:20261203T140000", "DURATION:PT45M", "END:VEVENT",
      "BEGIN:VEVENT", "UID:2", "DTSTAMP:20261201T000000Z", "SUMMARY:Holiday", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227", "END:VEVENT",
      "BEGIN:VEVENT", "UID:3", "DTSTAMP:20261201T000000Z", "SUMMARY:UTC call", "DTSTART:20261205T150000Z", "DTEND:20261205T160000Z",
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT7M", "END:VALARM", "END:VEVENT",
      "BEGIN:VEVENT", "UID:4", "DTSTAMP:20261201T000000Z", "SUMMARY:One day", "DTSTART;VALUE=DATE:20261231", "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const [floating, holiday, utc, oneDay] = fromIcs(text, ICS_MAP);
    expect(floating).toMatchObject({ title: "Floating", start: "2026-12-03T14:00", end: "2026-12-03T14:45", allDay: false });
    expect(holiday).toMatchObject({ title: "Holiday", start: "2026-12-24T00:00", end: "2026-12-26T00:00", allDay: true });
    const local = dayjs(new Date(Date.UTC(2026, 11, 5, 15, 0)));
    expect(utc).toMatchObject({ title: "UTC call", start: local.format("YYYY-MM-DDTHH:mm"), reminder: "7" });
    expect(fitImported(utc!).reminder).toBe("10"); // snapped to the next choice the form offers
    expect(oneDay).toMatchObject({ start: "2026-12-31T00:00", end: "2026-12-31T00:00", allDay: true });
  });

  it("refuses text that is not iCalendar", () => {
    expect(() => fromIcs("hello world", ICS_MAP)).toThrow();
  });
});
