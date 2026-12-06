// SPDX-License-Identifier: Apache-2.0
// The layout of overlapping showings: columns within a day, lanes across a row of days, "+N more".
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { columnLayout, hiddenPerColumn, laneLayout } from "../src/ext/calendar-view/layout";
import { occurrences, type AnyRecord, type FieldMap } from "../src/ext/calendar-view/model";

const MAP: FieldMap = { start: "s", end: "e", allDay: "all", title: "t" };
const day = dayjs("2026-12-01");
type Row = [string, string, string, boolean?];
const occ = (rs: Row[]) => occurrences(rs.map(([id, s, e, all]): AnyRecord => ({ id, t: id, s, e, all: !!all })), MAP, dayjs("2026-11-01"), dayjs("2027-02-01"));
const T = (h: string) => `2026-12-01T${h}`;
const byId = <P extends { occ: { key: string } }>(l: P[]) => Object.fromEntries(l.map((p) => [p.occ.key, p])) as Record<string, P>;

describe("columnLayout (one day)", () => {
  it("three showings in the same hour sit side by side, one column each", () => {
    const p = byId(columnLayout(occ([["a", T("10:00"), T("11:00")], ["b", T("10:15"), T("11:45")], ["c", T("10:30"), T("11:15")]]), day));
    expect([p.a!.col, p.b!.col, p.c!.col]).toEqual([0, 1, 2]);
    expect([p.a!.cols, p.b!.cols, p.c!.cols]).toEqual([3, 3, 3]);
    expect(p.a!.top).toBe(600);
    expect(p.b!.height).toBe(90);
  });
  it("a column is reused once free, and the whole cluster shares the column count", () => {
    const p = byId(columnLayout(occ([["a", T("09:00"), T("12:00")], ["b", T("09:00"), T("10:00")], ["c", T("10:00"), T("11:00")]]), day));
    expect([p.a!.col, p.b!.col, p.c!.col]).toEqual([0, 1, 1]);
    expect(p.c!.cols).toBe(2);
  });
  it("showings that only touch do not overlap; separate clusters keep their own count", () => {
    const p = byId(columnLayout(occ([["a", T("09:00"), T("10:00")], ["b", T("10:00"), T("11:00")], ["c", T("13:00"), T("14:00")], ["d", T("13:30"), T("14:30")]]), day));
    expect([p.a!.cols, p.b!.cols]).toEqual([1, 1]);
    expect([p.c!.cols, p.d!.cols, p.d!.col]).toEqual([2, 2, 1]);
  });
  it("a showing widens over free columns to its right", () => {
    const q = byId(columnLayout(occ([["x", T("09:00"), T("12:00")], ["y", T("09:00"), T("10:00")], ["z", T("09:00"), T("09:30")], ["w", T("10:30"), T("11:00")]]), day));
    expect([q.y!.col, q.z!.col, q.w!.col]).toEqual([1, 2, 1]);
    expect([q.x!.span, q.y!.span, q.z!.span]).toEqual([1, 1, 1]);
    expect(q.w!.span).toBe(2); // nothing in column 2 at 10:30
  });
  it("clips a showing that runs past midnight, and keeps a minimum drawn height", () => {
    const p = columnLayout(occ([["late", "2026-11-30T22:00", T("01:30")], ["tiny", T("05:00"), T("05:05")]]), day, 15);
    const late = p.find((x) => x.occ.key === "late")!;
    expect([late.top, late.height, late.clippedStart, late.clippedEnd]).toEqual([0, 90, true, false]);
    expect(p.find((x) => x.occ.key === "tiny")!.height).toBe(15);
  });
});

describe("laneLayout (a row of days)", () => {
  it("multi-day bars take one lane over their days; single days fill in under them", () => {
    const segs = laneLayout(
      occ([["conf", "2026-12-08T00:00", "2026-12-10T00:00", true], ["dentist", "2026-12-09T16:00", "2026-12-09T17:00"], ["birthday", "2026-12-06T00:00", "2026-12-06T00:00", true]]),
      dayjs("2026-12-06"), 7,
    );
    const s = byId(segs);
    expect([s.conf!.col, s.conf!.span, s.conf!.lane]).toEqual([2, 3, 0]);
    expect([s.dentist!.col, s.dentist!.lane]).toEqual([3, 1]);
    expect([s.birthday!.col, s.birthday!.span, s.birthday!.lane]).toEqual([0, 1, 0]);
  });
  it("a bar crossing the row edge is cut and marked", () => {
    const [seg] = laneLayout(occ([["trip", "2026-12-04T00:00", "2026-12-07T00:00", true]]), dayjs("2026-12-06"), 7);
    expect([seg!.col, seg!.span, seg!.continuesBefore, seg!.continuesAfter]).toEqual([0, 2, true, false]);
  });
  it("counts what does not fit as +N more per day", () => {
    const many = occ([1, 2, 3, 4, 5].map((i): Row => [`e${i}`, T(`0${i}:00`), T(`0${i}:30`)]));
    const segs = laneLayout(many, dayjs("2026-11-29"), 7);
    expect(segs.map((s) => s.lane).sort()).toEqual([0, 1, 2, 3, 4]);
    expect(hiddenPerColumn(segs, 7, 3)).toEqual([0, 0, 2, 0, 0, 0, 0]);
  });
});
