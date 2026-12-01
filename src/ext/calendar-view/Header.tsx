// SPDX-License-Identifier: Apache-2.0
// The bar above the grid: a date tile, the month and year with the week number, the range, then prev / Today / next,
// the view picker and the main action. Every word an app may want to change is a prop.
import type { Dayjs } from "dayjs";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Plus } from "./icons";
import { viewRange, weekOfYear, type ViewKind } from "./model";

export const VIEW_LABELS: Record<ViewKind, string> = { month: "Month view", week: "Week view", day: "Day view", agenda: "Agenda view" };

export interface HeaderProps {
  date: Dayjs;
  today: Dayjs;
  view: ViewKind;
  views?: readonly ViewKind[];
  weekStart?: number;
  onDate(date: Dayjs): void;
  onStep(dir: -1 | 1): void;
  onView(view: ViewKind): void;
  /** The main button ("Add …"); left out, no button. */
  addLabel?: string;
  onAdd?(): void;
  /** More controls, drawn before the navigation (a menu, a search). */
  extra?: ReactNode;
}

function rangeText(view: ViewKind, date: Dayjs, weekStart: number): string {
  if (view === "day") return date.format("dddd");
  const { from, to } = view === "month" || view === "agenda" ? { from: date.startOf("month"), to: date.endOf("month") } : (() => {
    const r = viewRange(view, date, weekStart);
    return { from: r.from, to: r.to.subtract(1, "day") };
  })();
  return `${from.format("MMM D, YYYY")} – ${to.format("MMM D, YYYY")}`;
}

/** Whether the shown period (the month, week or day itself, not a month grid's spill-over days) holds today. */
export function showsToday(view: ViewKind, date: Dayjs, today: Dayjs, weekStart = 0): boolean {
  if (view === "day") return date.isSame(today, "day");
  if (view === "week") {
    const { from, to } = viewRange("week", date, weekStart);
    return !today.isBefore(from) && today.isBefore(to);
  }
  return date.isSame(today, "month");
}

export function CalendarHeader({ date, today, view, views = ["month", "week", "day", "agenda"], weekStart = 0, onDate, onStep, onView, addLabel, onAdd, extra }: HeaderProps) {
  const titleId = useId();
  const onToday = showsToday(view, date, today, weekStart);
  return (
    <header className="cv-header" aria-labelledby={titleId}>
      <div className="cv-head-main">
        <button type="button" className={"cv-datetile" + (onToday ? " cv-datetile-today" : "")} onClick={() => onDate(today)} title={`Go to today, ${today.format("dddd, MMMM D")}`} aria-label={`Showing ${date.format("dddd, MMMM D")}. Go to today, ${today.format("dddd, MMMM D")}`}>
          <span className="cv-datetile-m">{date.format("MMM").toUpperCase()}</span>
          <span className="cv-datetile-d">{date.date()}</span>
        </button>
        <div className="cv-head-text">
          <div className="cv-head-titleline">
            <h2 className="cv-head-title" id={titleId} aria-live="polite">{date.format("MMMM YYYY")}</h2>
            <span className="cv-badge">Week {weekOfYear(date, weekStart)}</span>
          </div>
          <p className="cv-head-sub">{rangeText(view, date, weekStart)}</p>
        </div>
      </div>
      <div className="cv-head-tools">
        {extra}
        <div className="cv-btngroup" role="group" aria-label="Navigate">
          <button type="button" className="cv-btn cv-btn-icon" onClick={() => onStep(-1)} aria-label={`Previous ${view === "agenda" ? "month" : view}`}><ArrowLeft /></button>
          <button type="button" className={"cv-btn" + (onToday ? " cv-btn-on" : "")} aria-pressed={onToday} onClick={() => onDate(today)}>Today</button>
          <button type="button" className="cv-btn cv-btn-icon" onClick={() => onStep(1)} aria-label={`Next ${view === "agenda" ? "month" : view}`}><ArrowRight /></button>
        </div>
        <ViewPicker view={view} views={views} onView={onView} />
        {addLabel && onAdd && (
          <button type="button" className="cv-btn cv-btn-primary" onClick={onAdd}>
            <Plus /> <span className="cv-btn-text">{addLabel}</span>
          </button>
        )}
      </div>
    </header>
  );
}

function ViewPicker({ view, views, onView }: { view: ViewKind; views: readonly ViewKind[]; onView(v: ViewKind): void }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", off);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="cv-menu-root" ref={root}>
      <button type="button" className="cv-btn cv-btn-select" aria-haspopup="menu" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)}>
        <span className="cv-btn-text">{VIEW_LABELS[view]}</span>
        <span className="cv-btn-short" aria-hidden="true">{VIEW_LABELS[view].split(" ")[0]}</span>
        <ChevronDown size={18} />
      </button>
      {open && (
        <div className="cv-menu" role="menu" id={menuId}>
          {views.map((v) => (
            <button key={v} type="button" role="menuitemradio" aria-checked={v === view} className="cv-menu-item" onClick={() => (onView(v), setOpen(false))}>
              <span>{VIEW_LABELS[v]}</span>
              <kbd className="cv-kbd">{v[0]!.toUpperCase()}</kbd>
              {v === view && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
