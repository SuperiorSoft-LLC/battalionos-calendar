// SPDX-License-Identifier: Apache-2.0
// The desktop screen: header, the four views, the mini month and detail panel beside the day view, the popover, drag to
// move and the keyboard. The state is the model's (useCalendar.ts); the phone sibling is CalendarScreen.phone.tsx.
import type { Dayjs } from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { FIELDS } from "./calendar";
import { CalendarHeader, CalendarView, MiniMonth, icons, occurrences, step, viewRange, type Occurrence } from "./ext/calendar-view";
import { EventDetail } from "./ui/EventDetail";
import { EmptyState, ErrorBanner, EventDialogs, IcsInput, MoreMenu } from "./ui/EventDialogs";
import { Popover, Toasts } from "./ui/overlays";
import { useCalendar, VIEWS, type CalendarProps } from "./useCalendar";

export function Calendar(props: CalendarProps) {
  const m = useCalendar(props);
  const { records, view, setView, date, navigate, today, now, hour12, pop, setPop, popOcc, selKey, setSelKey, dialog, store } = m;
  const { settings, onSettings, fixedNow } = props;
  const [miniMonth, setMiniMonth] = useState<Dayjs>(date.startOf("month"));
  useEffect(() => setMiniMonth(date.startOf("month")), [date]);

  const onOpen = (occ: Occurrence, anchor: HTMLElement) => {
    setSelKey(occ.key);
    if (view === "day") setPop(undefined);
    else setPop({ occ, rect: anchor.getBoundingClientRect() });
  };

  // Keyboard: M W D A switch views, T today, arrows step, N new event.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], .cal-popover")) return;
      const k = e.key.toLowerCase();
      const v = VIEWS.find((x) => x[0] === k);
      if (v) setView(v);
      else if (k === "t") navigate(today);
      else if (k === "n") m.addNow();
      else if (e.key === "ArrowLeft" && !t.closest(".cv-tg-cols")) navigate(step(view, date, -1));
      else if (e.key === "ArrowRight" && !t.closest(".cv-tg-cols")) navigate(step(view, date, 1));
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  // The day view's side panel: the chosen event of that day, else its next one.
  const dayOccs = useMemo(() => {
    if (view !== "day") return [];
    const { from, to } = viewRange("day", date);
    return occurrences(records, FIELDS, from, to);
  }, [view, date, records]);
  const marks = useMemo(() => {
    const { from, to } = viewRange("month", miniMonth);
    const s = new Set<string>();
    for (const o of occurrences(records, FIELDS, from, to))
      for (let d = o.start.startOf("day"); d.isBefore(o.end); d = d.add(1, "day")) s.add(d.format("YYYY-MM-DD"));
    return s;
  }, [records, miniMonth]);
  const panelOcc = dayOccs.find((o) => o.key === selKey) ?? dayOccs.find((o) => !o.allDay && o.end.isAfter(now)) ?? dayOccs.find((o) => o.end.isAfter(now)) ?? dayOccs[0];

  return (
    <div className="cv-root cal-app">
      <CalendarHeader
        date={date}
        today={today}
        view={view}
        onDate={(d) => navigate(d)}
        onStep={(dir) => navigate(step(view, date, dir))}
        onView={(v) => navigate(date, v)}
        addLabel="Add event"
        onAdd={m.addNow}
        extra={<MoreMenu hour12={hour12} onHour12={(h) => onSettings({ ...settings, hour12: h })} onImport={() => void m.importIcs()} onExport={() => void m.exportIcs()} count={records.length} />}
      />
      <ErrorBanner m={m} />
      <EmptyState m={m} />
      <CalendarView
        records={records}
        fields={FIELDS}
        view={view}
        date={date}
        now={fixedNow}
        hour12={hour12}
        selectedKey={pop?.occ.key ?? (view === "day" ? panelOcc?.key : selKey)}
        onCreateAt={m.openCreate}
        onOpen={onOpen}
        onMove={store.update ? (o, s, e) => void m.onMove(o, s, e) : undefined}
        onNavigate={navigate}
        describe={(o) => (typeof o.record.location === "string" && o.record.location) || undefined}
        emptyText={`Nothing in ${date.format("MMMM")}. Click "Add event" to plan something.`}
        aside={
          <>
            <MiniMonth month={miniMonth} selected={date} today={today} weekStart={0} marks={marks} onPick={(d) => navigate(d)} onMonth={setMiniMonth} />
            <div className="cal-aside-detail">
              {panelOcc ? (
                <EventDetail occ={panelOcc} hour12={hour12} onEdit={m.editRec} onDelete={m.deleteRec} variant="panel" />
              ) : (
                <div className="cal-aside-empty">
                  <p>Nothing on {date.format("dddd, MMM D")}.</p>
                  <button type="button" className="cv-btn" onClick={() => m.openCreate(date.hour(9), date.hour(10), false)}><icons.Plus size={18} /> Add event</button>
                </div>
              )}
            </div>
          </>
        }
      />
      {popOcc && pop?.rect && (
        <Popover anchor={pop.rect} onClose={() => setPop(undefined)} label={popOcc.title}>
          <EventDetail occ={popOcc} hour12={hour12} onEdit={m.editRec} onDelete={m.deleteRec} onClose={() => setPop(undefined)} variant="popover" />
        </Popover>
      )}
      <EventDialogs m={m} />
      <IcsInput m={m} />
      <Toasts items={m.toasts.items} onDismiss={m.toasts.dismiss} />
    </div>
  );
}
