// SPDX-License-Identifier: Apache-2.0
// Recurrence expansion and spans in the generic grid model (src/ext/calendar-view/model.ts).
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { occurrences, parseLocal, ruleProblem, spanOf, viewRange, weekOfYear, type AnyRecord, type FieldMap } from "../src/ext/calendar-view/model";

const MAP: FieldMap = { start: "s", end: "e", allDay: "all", title: "t", color: "c", rule: "r" };
const rec = (id: string, v: Record<string, unknown>): AnyRecord => ({ id, t: id, ...v });
const keys = (list: { start: dayjs.Dayjs }[]) => list.map((o) => o.start.format("YYYY-MM-DD HH:mm"));
const DEC = { from: dayjs("2026-12-01"), to: dayjs("2027-01-01") };

describe("parseLocal", () => {
  it("reads local date-times and days, refuses impossible dates", () => {
    expect(parseLocal("2026-12-01T09:05")!.format("YYYY-MM-DD HH:mm")).toBe("2026-12-01 09:05");
    expect(parseLocal("2026-12-01")!.hour()).toBe(0);
    expect(parseLocal("2026-02-31T10:00")).toBeNull();
    expect(parseLocal("tomorrow")).toBeNull();
    expect(parseLocal(42)).toBeNull();
  });
});

describe("spans", () => {
  it("a timed record without an end lasts an hour; an end before the start is ignored", () => {
    const s = spanOf(rec("a", { s: "2026-12-01T10:00" }), MAP)!;
    expect(s.end.format("HH:mm")).toBe("11:00");
    expect(spanOf(rec("b", { s: "2026-12-01T10:00", e: "2026-12-01T09:00" }), MAP)!.end.format("HH:mm")).toBe("11:00");
  });
  it("an all-day record covers whole days, its end being the last day", () => {
    const s = spanOf(rec("a", { s: "2026-12-08T00:00", e: "2026-12-10T00:00", all: true }), MAP)!;
    expect(s.start.format("YYYY-MM-DD HH:mm")).toBe("2026-12-08 00:00");
    expect(s.end.format("YYYY-MM-DD HH:mm")).toBe("2026-12-11 00:00");
  });
});

describe("recurrence expansion", () => {
  it("weekly on weekdays: every Mon-Fri in December, at the same wall-clock time", () => {
    const occ = occurrences([rec("standup", { s: "2026-12-01T09:00", e: "2026-12-01T09:15", r: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" })], MAP, DEC.from, DEC.to);
    expect(occ).toHaveLength(23);
    expect(occ.every((o) => o.start.hour() === 9 && o.start.minute() === 0 && o.end.diff(o.start, "minute") === 15)).toBe(true);
    expect(occ.every((o) => o.start.day() >= 1 && o.start.day() <= 5)).toBe(true);
    expect(new Set(occ.map((o) => o.key)).size).toBe(23);
    expect(occ.every((o) => o.repeats)).toBe(true);
  });
  it("daily, clipped to the range; nothing before the first showing", () => {
    const occ = occurrences([rec("d", { s: "2026-12-30T07:00", r: "FREQ=DAILY" })], MAP, DEC.from, DEC.to);
    expect(keys(occ)).toEqual(["2026-12-30 07:00", "2026-12-31 07:00"]);
  });
  it("monthly and yearly", () => {
    const monthly = occurrences([rec("m", { s: "2026-01-15T00:00", all: true, r: "FREQ=MONTHLY" })], MAP, dayjs("2026-01-01"), dayjs("2027-01-01"));
    expect(monthly).toHaveLength(12);
    expect(monthly.every((o) => o.start.date() === 15 && o.allDay)).toBe(true);
    const yearly = occurrences([rec("y", { s: "2020-12-06T00:00", all: true, r: "FREQ=YEARLY" })], MAP, DEC.from, DEC.to);
    expect(keys(yearly)).toEqual(["2026-12-06 00:00"]);
  });
  it("custom rules: every 2 weeks on Thursday, and COUNT / UNTIL end a series", () => {
    const two = occurrences([rec("x", { s: "2026-12-03T15:00", r: "FREQ=WEEKLY;INTERVAL=2;BYDAY=TH" })], MAP, DEC.from, DEC.to);
    expect(keys(two)).toEqual(["2026-12-03 15:00", "2026-12-17 15:00", "2026-12-31 15:00"]);
    const count = occurrences([rec("c", { s: "2026-12-01T08:00", r: "FREQ=DAILY;COUNT=3" })], MAP, DEC.from, DEC.to);
    expect(count).toHaveLength(3);
    const until = occurrences([rec("u", { s: "2026-12-01T08:00", r: "FREQ=DAILY;UNTIL=20261204T235959Z" })], MAP, DEC.from, DEC.to);
    expect(until).toHaveLength(4);
  });
  it("a long showing that began before the range still shows", () => {
    const occ = occurrences([rec("trip", { s: "2026-11-28T00:00", e: "2026-12-02T00:00", all: true, r: "FREQ=YEARLY" })], MAP, DEC.from, DEC.to);
    expect(keys(occ)).toEqual(["2026-11-28 00:00"]);
  });
  it("a bad rule is reported, and its record shows once instead of failing the view", () => {
    expect(ruleProblem("FREQ=SOMETIMES")).toBeTruthy();
    expect(ruleProblem("FREQ=WEEKLY;BYDAY=XX")).toMatch(/not a repeat rule/);
    expect(ruleProblem("INTERVAL=2")).toMatch(/FREQ/);
    expect(ruleProblem("FREQ=WEEKLY;BYDAY=MO")).toBeUndefined();
    expect(ruleProblem("FREQ=MONTHLY;BYDAY=-1FR")).toBeUndefined();
    expect(ruleProblem("FREQ=DAILY;COUNT=2;UNTIL=20270101")).toMatch(/COUNT or UNTIL/);
    const occ = occurrences([rec("bad", { s: "2026-12-05T10:00", r: "FREQ=SOMETIMES" })], MAP, DEC.from, DEC.to);
    expect(occ).toHaveLength(1);
    expect(occ[0]!.repeats).toBe(false);
  });
  it("sorts by start, whole-day first, longer first", () => {
    const occ = occurrences(
      [rec("short", { s: "2026-12-01T00:00", e: "2026-12-01T01:00" }), rec("allday", { s: "2026-12-01T00:00", all: true }), rec("long", { s: "2026-12-01T00:00", e: "2026-12-01T05:00" })],
      MAP, DEC.from, DEC.to,
    );
    expect(occ.map((o) => o.key)).toEqual(["allday", "long", "short"]);
  });
});

describe("ranges", () => {
  it("month covers whole weeks; week and day as expected; week numbers", () => {
    const m = viewRange("month", dayjs("2026-12-15"));
    expect([m.from.format("YYYY-MM-DD"), m.to.format("YYYY-MM-DD")]).toEqual(["2026-11-29", "2027-01-03"]);
    const w = viewRange("week", dayjs("2026-12-01"), 1);
    expect(w.from.format("ddd YYYY-MM-DD")).toBe("Mon 2026-11-30");
    expect(weekOfYear(dayjs("2026-01-01"))).toBe(1);
    expect(weekOfYear(dayjs("2026-12-01"))).toBe(49);
    expect(weekOfYear(dayjs("2026-12-29"))).toBe(1);
  });
});
