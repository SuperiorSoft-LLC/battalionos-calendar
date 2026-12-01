// SPDX-License-Identifier: Apache-2.0
// <CalendarView>: any records on a month, week, day or agenda grid. The app says which fields hold the start, end,
// title, colour and repeat rule (FieldMap) and what a click, a slot or a drag does; the view keeps no records itself.
import dayjs, { type Dayjs } from "dayjs";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AgendaView } from "./Agenda";
import { occurrences, viewRange, daysOf, type AnyRecord, type FieldMap, type Occurrence, type ViewKind } from "./model";
import { MonthView } from "./MonthView";
import { TimeGrid } from "./TimeGrid";

export interface CalendarViewProps {
  records: readonly AnyRecord[];
  fields: FieldMap;
  view: ViewKind;
  date: Dayjs;
  /** Fixed "now" (tests, screenshots). Left out: the clock, re-read every 30 s. */
  now?: Dayjs;
  hour12?: boolean;
  /** 0 = Sunday. */
  weekStart?: number;
  hourHeight?: number;
  snapMinutes?: number;
  scrollToHour?: number;
  /** Lanes a month cell shows before "+N more". */
  maxLanes?: number;
  selectedKey?: string;
  /** An empty spot was clicked: a day (month, whole-day band) or a time slot. */
  onCreateAt?(start: Dayjs, end: Dayjs, allDay: boolean): void;
  onOpen?(occ: Occurrence, anchor: HTMLElement): void;
  /** A block was dragged or resized (week, day). Left out: blocks do not move. */
  onMove?(occ: Occurrence, start: Dayjs, end: Dayjs): void;
  onNavigate(date: Dayjs, view?: ViewKind): void;
  describe?(occ: Occurrence): string | undefined;
  emptyText?: string;
  /** Drawn beside the day grid (a mini month, a detail panel). */
  aside?: ReactNode;
}

export function useClock(fixed?: Dayjs, ms = 30_000): Dayjs {
  const [now, setNow] = useState(() => fixed ?? dayjs());
  useEffect(() => {
    if (fixed) return setNow(fixed);
    const t = setInterval(() => setNow(dayjs()), ms);
    return () => clearInterval(t);
  }, [fixed, ms]);
  return now;
}

export function CalendarView(p: CalendarViewProps) {
  const { records, fields, view, date, hour12 = true, weekStart = 0, hourHeight = 96, snapMinutes = 15, scrollToHour = 7, maxLanes = 3 } = p;
  const now = useClock(p.now);
  const today = now.startOf("day");
  const { from, to } = viewRange(view, date, weekStart);
  const fromMs = from.valueOf();
  const toMs = to.valueOf();
  const occs = useMemo(() => occurrences(records, fields, dayjs(fromMs), dayjs(toMs)), [records, fields, fromMs, toMs]);
  const days = useMemo(() => daysOf(dayjs(fromMs), dayjs(toMs)), [fromMs, toMs]);
  const open = p.onOpen ?? (() => {});
  const slot = p.onCreateAt ?? (() => {});

  return (
    <div className={`cv-body cv-view-${view}`}>
      {view === "month" && (
        <MonthView date={date} today={today} now={now} occs={occs} weekStart={weekStart} hour12={hour12} maxLanes={maxLanes} selectedKey={p.selectedKey}
          onDay={(d) => slot(d.startOf("day"), d.startOf("day"), true)} onMore={(d) => p.onNavigate(d, "day")} onOpen={open} />
      )}
      {(view === "week" || view === "day") && (
        <div className="cv-split">
          <TimeGrid days={days} today={today} now={now} occs={occs} hour12={hour12} hourHeight={hourHeight} snapMinutes={snapMinutes} scrollToHour={scrollToHour}
            selectedKey={p.selectedKey} onSlot={slot} onOpen={open} onMove={p.onMove} onDayHead={view === "week" ? (d) => p.onNavigate(d, "day") : undefined} />
          {view === "day" && p.aside && <aside className="cv-aside">{p.aside}</aside>}
        </div>
      )}
      {view === "agenda" && (
        <AgendaView from={from} to={to} today={today} now={now} occs={occs} hour12={hour12} selectedKey={p.selectedKey} describe={p.describe} onOpen={open} emptyText={p.emptyText ?? "Nothing this month."} />
      )}
    </div>
  );
}
