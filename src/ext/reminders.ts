// SPDX-License-Identifier: Apache-2.0
// Reminders while the app is open: for every showing whose "minutes before" time falls inside the next window, a timer
// calls `notify`. Each showing fires once per page (keys remembered); a reminder whose time passed less than
// `graceMs` ago still fires (the app was just opened). When the app is closed nothing fires: GAPS.md #7.
import type { Dayjs } from "dayjs";
import dayjs from "dayjs";
import { occurrences, timeLabel, type AnyRecord, type FieldMap } from "./calendar-view/model";

export interface Due {
  key: string;
  at: Dayjs;
  title: string;
  text: string;
}

/** The reminders due in [now - grace, now + horizon), soonest first. `reminder` holds minutes before (string or number). */
export function dueReminders(records: readonly AnyRecord[], map: FieldMap, reminder: string, now: Dayjs, horizonMs: number, graceMs: number, hour12 = true): Due[] {
  const from = now.subtract(graceMs, "millisecond");
  const to = now.add(horizonMs, "millisecond");
  // A showing that starts up to a day after `to` can still remind inside the window.
  const occs = occurrences(records, map, from, to.add(1, "day"));
  const out: Due[] = [];
  for (const o of occs) {
    const raw = o.record[reminder];
    if (raw === undefined || raw === null || raw === "") continue;
    const min = Number(raw);
    if (!Number.isFinite(min) || min < 0) continue;
    const at = o.start.subtract(min, "minute");
    if (at.isBefore(from) || !at.isBefore(to)) continue;
    const when = o.allDay ? o.start.format("dddd, MMM D") : `${timeLabel(o.start, hour12)}${min ? ` (in ${min >= 60 ? `${min / 60} h` : `${min} min`})` : " (now)"}`;
    out.push({ key: `${o.key}#${min}`, at, title: o.title, text: when });
  }
  return out.sort((a, b) => a.at.valueOf() - b.at.valueOf());
}

export interface Scheduler {
  /** Re-plan from these records (call on every change). */
  plan(records: readonly AnyRecord[]): void;
  stop(): void;
}

export function reminderScheduler(opts: {
  map: FieldMap;
  reminder: string;
  notify(title: string, text: string): void;
  hour12?: () => boolean;
  horizonMs?: number;
  graceMs?: number;
  now?: () => Dayjs;
}): Scheduler {
  const horizon = opts.horizonMs ?? 6 * 3600_000;
  const grace = opts.graceMs ?? 5 * 60_000;
  const now = opts.now ?? (() => dayjs());
  const fired = new Set<string>();
  let timers: ReturnType<typeof setTimeout>[] = [];
  let last: readonly AnyRecord[] = [];
  let replan: ReturnType<typeof setInterval> | undefined;
  const clear = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const plan = (records: readonly AnyRecord[]) => {
    last = records;
    clear();
    const n = now();
    for (const d of dueReminders(records, opts.map, opts.reminder, n, horizon, grace, opts.hour12?.() ?? true)) {
      if (fired.has(d.key)) continue;
      timers.push(
        setTimeout(() => {
          if (fired.has(d.key)) return;
          fired.add(d.key);
          opts.notify(d.title, d.text);
        }, Math.max(0, d.at.diff(n))),
      );
    }
  };
  // The window slides: plan again well before it runs out.
  replan = setInterval(() => plan(last), Math.max(60_000, horizon / 2));
  return {
    plan,
    stop() {
      clear();
      if (replan) clearInterval(replan);
      replan = undefined;
    },
  };
}
