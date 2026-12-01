// SPDX-License-Identifier: Apache-2.0
// The month: one row per week, each day a cell (click to make a record that day). Showings sit in lanes across the row
// (laneLayout): a span of days is one bar, a timed showing a chip with its time. Past `maxLanes` a day says "+N more".
import type { Dayjs } from "dayjs";
import { hiddenPerColumn, laneLayout, type Segment } from "./layout";
import { daysOf, timeLabel, viewRange, type Occurrence } from "./model";

export interface MonthViewProps {
  date: Dayjs;
  today: Dayjs;
  now: Dayjs;
  occs: readonly Occurrence[];
  weekStart: number;
  hour12: boolean;
  maxLanes: number;
  selectedKey?: string;
  onDay(day: Dayjs): void;
  onMore(day: Dayjs): void;
  onOpen(occ: Occurrence, anchor: HTMLElement): void;
}

export function MonthView({ date, today, now, occs, weekStart, hour12, maxLanes, selectedKey, onDay, onMore, onOpen }: MonthViewProps) {
  const { from, to } = viewRange("month", date, weekStart);
  const days = daysOf(from, to);
  const weeks: Dayjs[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return (
    <div className="cv-month" role="grid" aria-label={date.format("MMMM YYYY")} aria-readonly="true">
      <div className="cv-month-head" role="row">
        {weeks[0]!.map((d) => (
          <div key={d.day()} className="cv-month-dow" role="columnheader">
            <span className="cv-long">{d.format("ddd")}</span>
            <span className="cv-short" aria-hidden="true">{d.format("dd")[0]}</span>
          </div>
        ))}
      </div>
      <div className="cv-month-body" style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(min-content, 1fr))` }}>
        {weeks.map((week) => (
          <WeekRow key={week[0]!.valueOf()} week={week} month={date.month()} today={today} now={now} occs={occs} hour12={hour12} maxLanes={maxLanes} selectedKey={selectedKey} onDay={onDay} onMore={onMore} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function WeekRow({ week, month, today, now, occs, hour12, maxLanes, selectedKey, onDay, onMore, onOpen }: Omit<MonthViewProps, "date" | "weekStart"> & { week: Dayjs[]; month: number }) {
  const segs = laneLayout(occs, week[0]!, 7);
  const hidden = hiddenPerColumn(segs, 7, maxLanes);
  return (
    <div className="cv-week-row" role="row">
      <div className="cv-week-bg">
        {week.map((d) => {
          const isToday = d.isSame(today, "day");
          const outside = d.month() !== month;
          const count = segs.filter((s) => d.diff(week[0]!, "day") >= s.col && d.diff(week[0]!, "day") < s.col + s.span).length;
          return (
            <div
              key={d.valueOf()}
              role="gridcell"
              tabIndex={-1}
              className={"cv-cell" + (outside ? " cv-cell-out" : "") + (isToday ? " cv-cell-today" : "") + (d.day() === 0 || d.day() === 6 ? " cv-cell-weekend" : "")}
              aria-label={`${d.format("dddd, MMMM D")}${count ? `, ${count} item${count > 1 ? "s" : ""}` : ""}`}
              onClick={() => onDay(d)}
            >
              <span className="cv-cell-num" aria-current={isToday ? "date" : undefined}>{d.date()}</span>
            </div>
          );
        })}
      </div>
      <div className="cv-week-fg" style={{ gridTemplateRows: `var(--cv-cell-head) repeat(${maxLanes}, var(--cv-chip-h)) auto` }}>
        {segs.filter((s) => s.lane < maxLanes).map((s) => (
          <Chip key={s.occ.key + "/" + s.col} seg={s} past={s.occ.end.isBefore(now)} hour12={hour12} selected={s.occ.key === selectedKey} onOpen={onOpen} />
        ))}
        {hidden.map((n, c) =>
          n > 0 ? (
            <button key={"more" + c} type="button" className="cv-more" style={{ gridColumn: c + 1, gridRow: maxLanes + 2 }} onClick={() => onMore(week[c]!)} aria-label={`${n} more on ${week[c]!.format("MMMM D")}`}>
              +{n} more
            </button>
          ) : null,
        )}
      </div>
    </div>
  );
}

function Chip({ seg, hour12, selected, onOpen, past }: { seg: Segment; past?: boolean; hour12: boolean; selected: boolean; onOpen: MonthViewProps["onOpen"] }) {
  const o = seg.occ;
  const bar = o.allDay || seg.span > 1;
  const time = bar ? "" : timeLabel(o.start, hour12);
  return (
    <button
      type="button"
      className={"cv-chip" + (bar ? " cv-chip-bar" : "") + (seg.continuesBefore ? " cv-cont-before" : "") + (seg.continuesAfter ? " cv-cont-after" : "") + (selected ? " cv-selected" : "") + (past ? " cv-past" : "")}
      data-color={o.color}
      data-key={o.key}
      style={{ gridColumn: `${seg.col + 1} / span ${seg.span}`, gridRow: seg.lane + 2 }}
      onClick={(e) => onOpen(o, e.currentTarget)}
      aria-label={`${o.title}, ${bar ? "all day" : time}${o.repeats ? ", repeats" : ""}`}
    >
      {!bar && <span className="cv-chip-dot" aria-hidden="true" />}
      <span className="cv-chip-title">{o.title}</span>
      {time && <span className="cv-chip-time">{time}</span>}
    </button>
  );
}

export { Chip as MonthChip };
