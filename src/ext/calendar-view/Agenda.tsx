// SPDX-License-Identifier: Apache-2.0
// The agenda: the range as a list, one group per day that has something, and a mini month for picking a day.
import type { Dayjs } from "dayjs";
import { ChevronLeft, ChevronRight } from "./icons";
import { daysOf, timeLabel, viewRange, type Occurrence } from "./model";

export interface AgendaProps {
  from: Dayjs;
  to: Dayjs;
  today: Dayjs;
  now: Dayjs;
  occs: readonly Occurrence[];
  hour12: boolean;
  selectedKey?: string;
  /** One more line under a row's title (a place, say). */
  describe?(occ: Occurrence): string | undefined;
  onOpen(occ: Occurrence, anchor: HTMLElement): void;
  emptyText: string;
}

export function AgendaView({ from, to, today, now, occs, hour12, selectedKey, describe, onOpen, emptyText }: AgendaProps) {
  const groups = daysOf(from, to)
    .map((d) => ({ d, items: occs.filter((o) => o.end.isAfter(d) && o.start.isBefore(d.add(1, "day"))) }))
    .filter((g) => g.items.length);
  if (!groups.length) return <div className="cv-agenda cv-empty"><p>{emptyText}</p></div>;
  return (
    <div className="cv-agenda" role="list">
      {groups.map(({ d, items }) => {
        const isToday = d.isSame(today, "day");
        return (
          <section key={d.valueOf()} className={"cv-ag-day" + (isToday ? " cv-today" : "")} role="listitem" aria-label={d.format("dddd, MMMM D")}>
            <div className="cv-ag-date">
              <span className="cv-ag-dow">{d.format("ddd")}</span>
              <span className="cv-ag-num" aria-current={isToday ? "date" : undefined}>{d.date()}</span>
            </div>
            <ul className="cv-ag-items">
              {items.map((o) => {
                const whole = o.allDay || (!o.start.isSame(d, "day") && o.end.isAfter(d.add(1, "day")));
                const when = whole ? "All day" : `${timeLabel(o.start, hour12)} – ${timeLabel(o.end, hour12)}`;
                const more = describe?.(o);
                return (
                  <li key={o.key}>
                    <button type="button" className={"cv-ag-item" + (o.key === selectedKey ? " cv-selected" : "") + (o.end.isBefore(now) ? " cv-past" : "")} data-color={o.color} data-key={o.key} onClick={(e) => onOpen(o, e.currentTarget)}>
                      <span className="cv-ag-swatch" aria-hidden="true" />
                      <span className="cv-ag-when">{when}</span>
                      <span className="cv-ag-what">
                        <span className="cv-ag-title">{o.title}</span>
                        {more && <span className="cv-ag-more">{more}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export interface MiniMonthProps {
  month: Dayjs;
  selected: Dayjs;
  today: Dayjs;
  weekStart: number;
  /** Days ("YYYY-MM-DD") that have something: a dot under them. */
  marks: ReadonlySet<string>;
  onPick(day: Dayjs): void;
  onMonth(month: Dayjs): void;
}

export function MiniMonth({ month, selected, today, weekStart, marks, onPick, onMonth }: MiniMonthProps) {
  const { from, to } = viewRange("month", month, weekStart);
  const days = daysOf(from, to);
  return (
    <div className="cv-mini">
      <div className="cv-mini-head">
        <button type="button" className="cv-iconbtn" onClick={() => onMonth(month.subtract(1, "month"))} aria-label="Previous month"><ChevronLeft /></button>
        <span className="cv-mini-title">{month.format("MMMM YYYY")}</span>
        <button type="button" className="cv-iconbtn" onClick={() => onMonth(month.add(1, "month"))} aria-label="Next month"><ChevronRight /></button>
      </div>
      <div className="cv-mini-grid" role="grid" aria-label={month.format("MMMM YYYY")}>
        {days.slice(0, 7).map((d) => <span key={"h" + d.day()} className="cv-mini-dow" role="columnheader">{d.format("dd")}</span>)}
        {days.map((d) => {
          const out = d.month() !== month.month();
          const sel = d.isSame(selected, "day");
          return (
            <button
              key={d.valueOf()}
              type="button"
              className={"cv-mini-day" + (out ? " cv-out" : "") + (sel ? " cv-sel" : "") + (d.isSame(today, "day") ? " cv-today" : "")}
              aria-pressed={sel}
              aria-label={d.format("dddd, MMMM D")}
              onClick={() => onPick(d)}
            >
              {d.date()}
              {marks.has(d.format("YYYY-MM-DD")) && <span className="cv-mini-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
