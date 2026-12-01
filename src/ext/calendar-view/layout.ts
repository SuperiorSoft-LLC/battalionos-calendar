// SPDX-License-Identifier: Apache-2.0
// Where each showing goes. Two pure layouts, unit-tested (test/layout.test.ts):
//   columnLayout  timed showings of one day: side by side when they overlap (a cluster shares its column count)
//   laneLayout    showings across a row of days (a month week, the whole-day band): one lane per row, bars span days
import type { Dayjs } from "dayjs";
import type { Occurrence } from "./model";

export interface Placed {
  occ: Occurrence;
  /** Minutes from the start of the day (clipped to the day). */
  top: number;
  /** Minutes long (clipped to the day), at least `minMinutes`. */
  height: number;
  /** Column within its overlap cluster, and how many columns the cluster has. */
  col: number;
  cols: number;
  /** Columns it may take from `col` on: it widens over the columns to its right that hold nothing at its time. */
  span: number;
  /** The showing goes on before / after this day. */
  clippedStart: boolean;
  clippedEnd: boolean;
}

/** Lay out the timed showings that touch `day`. Overlap is by real time; `minMinutes` only sets the drawn height. */
export function columnLayout(occs: readonly Occurrence[], day: Dayjs, minMinutes = 15): Placed[] {
  const d0 = day.startOf("day");
  const d1 = d0.add(1, "day");
  const items = occs
    .filter((o) => o.end.isAfter(d0) && o.start.isBefore(d1))
    .map((o) => {
      const s = o.start.isBefore(d0) ? d0 : o.start;
      const e = o.end.isAfter(d1) ? d1 : o.end;
      return { occ: o, s: s.diff(d0, "minute"), e: Math.max(e.diff(d0, "minute"), s.diff(d0, "minute") + 1), clippedStart: s !== o.start, clippedEnd: e !== o.end };
    })
    .sort((a, b) => a.s - b.s || b.e - a.e || (a.occ.key < b.occ.key ? -1 : 1));

  const out: Placed[] = [];
  let cluster: { item: (typeof items)[number]; col: number }[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = colEnds.length;
    for (const c of cluster) {
      let span = 1;
      while (c.col + span < cols && !cluster.some((o) => o.col === c.col + span && o.item.s < c.item.e && c.item.s < o.item.e)) span++;
      out.push({ occ: c.item.occ, top: c.item.s, height: Math.max(c.item.e - c.item.s, minMinutes), col: c.col, cols, span, clippedStart: c.item.clippedStart, clippedEnd: c.item.clippedEnd });
    }
    cluster = [];
    colEnds = [];
  };
  for (const it of items) {
    if (it.s >= clusterEnd && cluster.length) flush();
    let col = colEnds.findIndex((end) => end <= it.s);
    if (col < 0) {
      col = colEnds.length;
      colEnds.push(it.e);
    } else colEnds[col] = it.e;
    cluster.push({ item: it, col });
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) flush();
  return out;
}

export interface Segment {
  occ: Occurrence;
  /** First column (0-based day of the row) and how many days it covers in this row. */
  col: number;
  span: number;
  lane: number;
  /** The showing goes on before / after this row. */
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/**
 * Lay out showings across the days `[rowStart, rowStart + days)`: each gets the lowest lane free on all its days.
 * Longer showings go first, so bars sit on top and single-day chips fill in under them.
 */
export function laneLayout(occs: readonly Occurrence[], rowStart: Dayjs, days: number): Segment[] {
  const r0 = rowStart.startOf("day");
  const r1 = r0.add(days, "day");
  const segs = occs
    .filter((o) => o.end.isAfter(r0) && o.start.isBefore(r1))
    .map((o) => {
      const first = o.start.isBefore(r0) ? r0 : o.start.startOf("day");
      // An exclusive end at midnight does not cover that day.
      const endDay = o.end.isAfter(r1) ? r1 : o.end.subtract(1, "millisecond").startOf("day").add(1, "day");
      const col = first.diff(r0, "day");
      return { occ: o, col, span: Math.max(1, endDay.diff(first, "day")), continuesBefore: o.start.isBefore(r0), continuesAfter: o.end.isAfter(r1) };
    })
    .sort((a, b) => b.span - a.span || a.col - b.col || Number(b.occ.allDay) - Number(a.occ.allDay) || a.occ.start.valueOf() - b.occ.start.valueOf() || (a.occ.key < b.occ.key ? -1 : 1));

  const used: boolean[][] = []; // used[lane][col]
  return segs.map((s) => {
    let lane = 0;
    for (;; lane++) {
      const row = (used[lane] ??= []);
      let free = true;
      for (let c = s.col; c < s.col + s.span; c++) if (row[c]) free = false;
      if (free) {
        for (let c = s.col; c < s.col + s.span; c++) row[c] = true;
        break;
      }
    }
    return { ...s, lane };
  });
}

/** Per column of a row: how many showings sit in lanes at or past `shown` (the "+N more"). */
export function hiddenPerColumn(segs: readonly Segment[], days: number, shown: number): number[] {
  const n = new Array<number>(days).fill(0);
  for (const s of segs) if (s.lane >= shown) for (let c = s.col; c < s.col + s.span; c++) n[c]!++;
  return n;
}
