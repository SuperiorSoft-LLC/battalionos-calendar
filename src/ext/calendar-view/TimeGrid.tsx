// SPDX-License-Identifier: Apache-2.0
// The week and day grids: N day columns over 24 hours. Timed showings are blocks (columnLayout); whole-day and
// overnight ones sit in a band above (laneLayout). A click on an empty spot makes a record there; a block is dragged
// to move it (to another day too) and its bottom edge to change its end, with the pointer (mouse, pen or touch),
// snapping to `snapMinutes`. A line marks the current time.
import type { Dayjs } from "dayjs";
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { columnLayout, laneLayout, type Placed } from "./layout";
import { isBanded, timeLabel, type Occurrence } from "./model";
import { MonthChip } from "./MonthView";

export interface TimeGridProps {
  days: readonly Dayjs[];
  today: Dayjs;
  now: Dayjs;
  occs: readonly Occurrence[];
  hour12: boolean;
  hourHeight: number;
  snapMinutes: number;
  /** The hour at the top when the grid opens (the current time wins when it is on screen). */
  scrollToHour: number;
  selectedKey?: string;
  onSlot(start: Dayjs, end: Dayjs, allDay: boolean): void;
  onOpen(occ: Occurrence, anchor: HTMLElement): void;
  onMove?(occ: Occurrence, start: Dayjs, end: Dayjs): void;
  onDayHead?(day: Dayjs): void;
}

type Drag = {
  occ: Occurrence;
  mode: "move" | "end";
  pointerId: number;
  x0: number;
  y0: number;
  day0: number;
  moved: boolean;
  start: Dayjs;
  end: Dayjs;
  el: HTMLElement;
};

export function TimeGrid({ days, today, now, occs, hour12, hourHeight, snapMinutes, scrollToHour, selectedKey, onSlot, onOpen, onMove, onDayHead }: TimeGridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const cols = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const dragRef = useRef<Drag>(undefined);

  const banded = useMemo(() => occs.filter(isBanded), [occs]);
  const timed = useMemo(() => {
    const t = occs.filter((o) => !isBanded(o));
    if (!drag?.moved) return t;
    return t.map((o) => (o.key === drag.occ.key ? { ...o, start: drag.start, end: drag.end } : o));
  }, [occs, drag]);
  const band = useMemo(() => laneLayout(banded, days[0]!, days.length), [banded, days]);
  const bandLanes = band.reduce((m, s) => Math.max(m, s.lane + 1), 0);

  const showsNow = days.some((d) => d.isSame(now, "day"));
  const firstDay = days[0]!.valueOf();
  // Scroll once per range: to a little before now when today is shown, else to `scrollToHour`.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const hour = showsNow ? Math.max(0, now.hour() + now.minute() / 60 - 3) : scrollToHour;
    el.scrollTop = Math.round(hour * hourHeight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay, days.length, hourHeight]);

  const minuteAt = (clientY: number) => {
    const r = cols.current!.getBoundingClientRect();
    return ((clientY - r.top) / hourHeight) * 60;
  };
  const dayAt = (clientX: number) => {
    const r = cols.current!.getBoundingClientRect();
    return Math.min(days.length - 1, Math.max(0, Math.floor(((clientX - r.left) / r.width) * days.length)));
  };
  const snap = (m: number) => Math.round(m / snapMinutes) * snapMinutes;

  function startDrag(e: RPointerEvent<HTMLElement>, occ: Occurrence, mode: Drag["mode"]) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const el = e.currentTarget.closest<HTMLElement>(".cv-block")!;
    // Keep the pointer on the grid while dragging, even outside it.
    cols.current?.setPointerCapture?.(e.pointerId);
    const d: Drag = { occ, mode, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, day0: dayAt(e.clientX), moved: false, start: occ.start, end: occ.end, el };
    // The ref first: a pointerup may come before React draws the drag.
    dragRef.current = d;
    setDrag(d);
  }

  function onPointerMove(e: RPointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const moved = d.moved || Math.abs(e.clientX - d.x0) > 3 || Math.abs(e.clientY - d.y0) > 3;
    if (!moved) return;
    const dm = snap(((e.clientY - d.y0) / hourHeight) * 60);
    let start = d.occ.start;
    let end = d.occ.end;
    if (d.mode === "move") {
      const dd = dayAt(e.clientX) - d.day0;
      start = d.occ.start.add(dd, "day").add(dm, "minute");
      end = d.occ.end.add(dd, "day").add(dm, "minute");
    } else {
      end = d.occ.end.add(dm, "minute");
      const min = d.occ.start.add(snapMinutes, "minute");
      if (end.isBefore(min)) end = min;
    }
    const next = { ...d, moved, start, end };
    dragRef.current = next;
    setDrag(next);
  }

  function onPointerUp(e: RPointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    cols.current?.releasePointerCapture?.(e.pointerId);
    dragRef.current = undefined;
    setDrag(undefined);
    if (!d.moved) onOpen(d.occ, d.el);
    else if (!d.start.isSame(d.occ.start) || !d.end.isSame(d.occ.end)) onMove?.(d.occ, d.start, d.end);
  }

  function onColumnClick(e: React.MouseEvent<HTMLDivElement>, day: Dayjs) {
    if (e.target !== e.currentTarget) return;
    const m = Math.floor(minuteAt(e.clientY) / 30) * 30;
    const start = day.startOf("day").add(Math.max(0, Math.min(m, 23 * 60 + 30)), "minute");
    onSlot(start, start.add(60, "minute"), false);
  }

  const nowTop = ((now.hour() * 60 + now.minute()) / 60) * hourHeight;
  const hours = Array.from({ length: 24 }, (_, h) => h);

  const nowMin = now.hour() * 60 + now.minute();
  return (
    <div className={"cv-tg" + (drag?.moved ? " cv-dragging" : "")} style={{ ["--cv-hour" as string]: `${hourHeight}px`, ["--cv-days" as string]: days.length }}>
      <div className="cv-tg-head" role="row" hidden={days.length === 1}>
        <div className="cv-tg-corner" />
        {days.map((d) => {
          const isToday = d.isSame(today, "day");
          return (
            <div key={d.valueOf()} className={"cv-tg-dayhead" + (isToday ? " cv-today" : "")} role="columnheader">
              <button type="button" className="cv-dayhead-btn" onClick={() => onDayHead?.(d)} disabled={!onDayHead} aria-label={d.format("dddd, MMMM D")} aria-current={isToday ? "date" : undefined}>
                <span className="cv-dayhead-dow">{d.format("ddd")}</span> <span className="cv-dayhead-num">{d.date()}</span>
              </button>
            </div>
          );
        })}
      </div>
      {bandLanes > 0 && (
        <div className="cv-tg-band">
          <div className="cv-tg-bandlabel">All-day</div>
          <div className="cv-tg-bandgrid" style={{ gridTemplateRows: `repeat(${bandLanes}, var(--cv-chip-h))` }}>
            {days.map((d, i) => (
              <div key={d.valueOf()} className="cv-tg-bandcell" style={{ gridColumn: i + 1, gridRow: `1 / span ${bandLanes}` }} onClick={() => onSlot(d.startOf("day"), d.startOf("day"), true)} />
            ))}
            {band.map((s) => (
              <MonthChip key={s.occ.key} seg={{ ...s, lane: s.lane - 1 }} past={s.occ.end.isBefore(now)} hour12={hour12} selected={s.occ.key === selectedKey} onOpen={onOpen} />
            ))}
          </div>
        </div>
      )}
      <div className="cv-tg-scroll" ref={scroller}>
        <div className="cv-tg-body">
          <div className="cv-tg-gutter" aria-hidden="true">
            {hours.map((h) =>
              h === 0 || (showsNow && Math.abs(nowMin - h * 60) < 12) ? null : (
                <span key={h} className="cv-tg-hour" style={{ top: h * hourHeight }}>
                  {timeLabel(today.startOf("day").add(h, "hour"), hour12, true)}
                </span>
              ),
            )}
            {showsNow && (
              <span className="cv-now-label" style={{ top: nowTop }}>
                {timeLabel(now, hour12)}
              </span>
            )}
          </div>
          <div className="cv-tg-cols" ref={cols} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            {days.map((d) => (
              <div key={d.valueOf()} className={"cv-tg-col" + (d.isSame(today, "day") ? " cv-today" : "")} role="gridcell" aria-label={d.format("dddd, MMMM D")} onClick={(e) => onColumnClick(e, d)}>
                {columnLayout(timed, d, snapMinutes).map((p) => {
                  const o = p.occ;
                  const isDragged = drag?.moved && drag.occ.key === o.key;
                  const short = p.height < 45;
                  return (
                    <div
                      key={o.key}
                      className={"cv-block" + (short ? " cv-block-short" : "") + (isDragged ? " cv-block-drag" : "") + (o.key === selectedKey ? " cv-selected" : "") + (p.clippedStart ? " cv-clip-top" : "") + (p.col > 0 ? " cv-block-stacked" : "") + (o.end.isBefore(now) ? " cv-past" : "") + (p.clippedEnd ? " cv-clip-bottom" : "")}
                      data-color={o.color}
                      data-key={o.key}
                      role="button"
                      tabIndex={0}
                      aria-label={`${o.title}, ${timeLabel(o.start, hour12)} to ${timeLabel(o.end, hour12)}${o.repeats ? ", repeats" : ""}`}
                      style={blockBox(p, hourHeight)}
                      onPointerDown={(e) => startDrag(e, o, "move")}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(o, e.currentTarget))}
                    >
                      <span className="cv-block-title">{o.title}</span>
                      <span className="cv-block-time">
                        {timeLabel(o.start, hour12)}
                        {isDragged && ` – ${timeLabel(o.end, hour12)}`}
                      </span>
                      {onMove && !p.clippedEnd && <span className="cv-block-handle" data-handle="end" onPointerDown={(e) => startDrag(e, o, "end")} aria-hidden="true" />}
                    </div>
                  );
                })}
              </div>
            ))}
            {showsNow && (
              <div className="cv-now" style={{ top: nowTop }} aria-label={`Now, ${timeLabel(now, hour12)}`}>
                <span className="cv-now-dot" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


/** Where a placed block is drawn. A block alone in its time takes the free columns to its right; one squeezed between
 *  others takes up to ~1.7 columns and sits over the next one (later columns on top, with a ring), so a title stays readable. */
export function blockBox(p: Placed, hourHeight: number): React.CSSProperties {
  const w = 100 / p.cols;
  const span = p.span > 1 || p.col === p.cols - 1 ? p.span : Math.min(1.7, p.cols - p.col);
  const last = p.col + span >= p.cols;
  return {
    top: (p.top / 60) * hourHeight,
    height: Math.max((p.height / 60) * hourHeight - 3, 14),
    left: `calc(${p.col * w}% + var(--cv-block-inset) * ${p.col === 0 ? 1 : 0.5})`,
    width: `calc(${span * w}% - var(--cv-block-inset) * ${(p.col === 0 ? 1 : 0.5) + (last ? 1 : 0.5)})`,
    zIndex: p.col + 1,
  };
}
