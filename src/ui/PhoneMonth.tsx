// SPDX-License-Identifier: Apache-2.0
// The phone's month (CAL-PHONE-1): a compact grid of days, each with up to three coloured dots for what it holds; a tap picks
// the day, a horizontal swipe changes the month. Below it the screen lists the picked day (DayList).
import type { Dayjs } from "dayjs";
import { useRef } from "react";
import { daysOf, timeLabel, viewRange, type Occurrence } from "../ext/calendar-view";

/** How far (CSS px) a finger must travel sideways, more than up or down, to count as a swipe. */
const SWIPE_PX = 48;
const DOTS = 3;

export function PhoneMonth({ month, selected, today, occs, weekStart = 0, onPick, onStep }: {
  month: Dayjs;
  selected: Dayjs;
  today: Dayjs;
  occs: readonly Occurrence[];
  weekStart?: number;
  onPick(day: Dayjs): void;
  onStep(dir: -1 | 1): void;
}) {
  const { from, to } = viewRange("month", month, weekStart);
  const days = daysOf(from, to);
  const start = useRef<{ x: number; y: number } | undefined>(undefined);
  const onDay = (d: Dayjs) => occs.filter((o) => o.end.isAfter(d) && o.start.isBefore(d.add(1, "day")));
  return (
    <div
      className="cp-month"
      onPointerDown={(e) => (start.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = undefined;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - s.y)) onStep(dx < 0 ? 1 : -1);
      }}
    >
      <div className="cp-month-grid" role="grid" aria-label={month.format("MMMM YYYY")}>
        {days.slice(0, 7).map((d) => <span key={"h" + d.day()} className="cp-dow" role="columnheader" aria-label={d.format("dddd")}>{d.format("dd")[0]}</span>)}
        {days.map((d) => {
          const items = onDay(d);
          const sel = d.isSame(selected, "day");
          const isToday = d.isSame(today, "day");
          return (
            <button
              key={d.valueOf()}
              type="button"
              role="gridcell"
              className={"cp-day" + (d.month() !== month.month() ? " cp-out" : "") + (sel ? " cp-sel" : "") + (isToday ? " cp-is-today" : "")}
              aria-selected={sel}
              aria-current={isToday ? "date" : undefined}
              aria-label={`${d.format("dddd, MMMM D")}${items.length ? `, ${items.length} event${items.length === 1 ? "" : "s"}` : ""}`}
              onClick={() => onPick(d)}
            >
              <span className="cp-num">{d.date()}</span>
              <span className="cp-dots" aria-hidden="true">
                {items.slice(0, DOTS).map((o) => <span key={o.key} className="cp-dot" data-color={o.color} />)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One day's events as big touch rows, or an empty line with an Add button. */
export function DayList({ day, occs, hour12, now, onOpen, onAdd }: {
  day: Dayjs;
  occs: readonly Occurrence[];
  hour12: boolean;
  now: Dayjs;
  onOpen(occ: Occurrence): void;
  onAdd(): void;
}) {
  const items = occs.filter((o) => o.end.isAfter(day) && o.start.isBefore(day.add(1, "day")));
  return (
    <section className="cp-daylist" aria-label={day.format("dddd, MMMM D")}>
      <h2 className="cp-daylist-title">{day.format("dddd, MMMM D")}</h2>
      {items.length === 0 ? (
        <div className="cp-daylist-empty">
          <p>Nothing planned.</p>
          <button type="button" className="cv-btn" onClick={onAdd}>Add event</button>
        </div>
      ) : (
        <ul className="cp-rows">
          {items.map((o) => {
            const whole = o.allDay || (!o.start.isSame(day, "day") && o.end.isAfter(day.add(1, "day")));
            const where = typeof o.record.location === "string" && o.record.location ? o.record.location : undefined;
            return (
              <li key={o.key}>
                <button type="button" className={"cp-row" + (o.end.isBefore(now) ? " cp-past" : "")} data-color={o.color} data-key={o.key} onClick={() => onOpen(o)}>
                  <span className="cp-row-bar" aria-hidden="true" />
                  <span className="cp-row-main">
                    <span className="cp-row-title">{o.title}</span>
                    {where && <span className="cp-row-sub">{where}</span>}
                  </span>
                  <span className="cp-row-when">{whole ? "All day" : <>{timeLabel(o.start, hour12)}<br />{timeLabel(o.end, hour12)}</>}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
