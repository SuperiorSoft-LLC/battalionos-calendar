// SPDX-License-Identifier: Apache-2.0
// CAL-PHONE-1: the phone screen, the sibling of CalendarScreen.tsx. Same state (useCalendar.ts), drawn for a finger: a top bar with
// the period, Today and the options; Month (a compact grid and the picked day's list), Day (the time grid) and Agenda tabs;
// a round add button; an event opens in a bottom sheet; the forms fill the screen. No week view (seven columns do not fit a
// phone) and no drag to move (a finger scrolls): a week asked for by the hash or a link shows that day.
import { useCallback, useMemo } from "react";
import { FIELDS } from "./calendar";
import { CalendarView, icons, occurrences, step, viewRange, type Occurrence, type ViewKind } from "./ext/calendar-view";
import { EventDetail } from "./ui/EventDetail";
import { EmptyState, ErrorBanner, EventDialogs, IcsInput, MoreMenu } from "./ui/EventDialogs";
import { Toasts } from "./ui/overlays";
import { DayList, PhoneMonth } from "./ui/PhoneMonth";
import { Sheet } from "./ui/Sheet";
import { useCalendar, type CalendarProps } from "./useCalendar";

type PhoneView = "month" | "day" | "agenda";
const TABS: readonly { view: PhoneView; label: string }[] = [
  { view: "month", label: "Month" },
  { view: "day", label: "Day" },
  { view: "agenda", label: "Agenda" },
];
const phoneView = (v: ViewKind): PhoneView => (v === "week" ? "day" : v);

export function CalendarPhone(props: CalendarProps) {
  const m = useCalendar(props);
  const { records, view, date, navigate, today, now, hour12, popOcc, setPop } = m;
  const { settings, onSettings, fixedNow } = props;
  const pv = phoneView(view);
  const open = useCallback((occ: Occurrence) => (m.setSelKey(occ.key), setPop({ occ })), [m.setSelKey, setPop]);
  const closeSheet = useCallback(() => setPop(undefined), [setPop]);

  const monthOccs = useMemo(() => {
    if (pv !== "month") return [];
    const { from, to } = viewRange("month", date);
    return occurrences(records, FIELDS, from, to);
  }, [pv, date, records]);

  const title = pv === "day" ? date.format("ddd, MMM D") : date.format("MMMM YYYY");
  const period = pv === "day" ? "day" : "month";
  const onToday = date.isSame(today, "day");

  return (
    <div className="cv-root cal-app cal-phone">
      <header className="cp-bar">
        <button type="button" className="cv-iconbtn cp-step" aria-label={`Previous ${period}`} onClick={() => navigate(step(pv, date, -1))}><icons.ChevronLeft /></button>
        <h1 className="cp-title" aria-live="polite">{title}</h1>
        <button type="button" className="cv-iconbtn cp-step" aria-label={`Next ${period}`} onClick={() => navigate(step(pv, date, 1))}><icons.ChevronRight /></button>
        <span className="cp-bar-gap" />
        <button type="button" className={"cv-btn cp-today" + (onToday ? " cp-today-on" : "")} onClick={() => navigate(today)}>Today</button>
        <MoreMenu hour12={hour12} onHour12={(h) => onSettings({ ...settings, hour12: h })} onImport={() => void m.importIcs()} onExport={() => void m.exportIcs()} count={records.length} />
      </header>
      <div className="cp-tabs" role="tablist" aria-label="View">
        {TABS.map((t) => (
          <button key={t.view} type="button" role="tab" aria-selected={pv === t.view} className={"cp-tab" + (pv === t.view ? " cp-tab-on" : "")} onClick={() => navigate(date, t.view)}>
            {t.label}
          </button>
        ))}
      </div>
      <ErrorBanner m={m} />
      <EmptyState m={m} />
      <main className="cp-body">
        {pv === "month" ? (
          <>
            <PhoneMonth month={date} selected={date} today={today} occs={monthOccs} onPick={(d) => navigate(d)} onStep={(dir) => navigate(step("month", date, dir))} />
            <DayList day={date.startOf("day")} occs={monthOccs} hour12={hour12} now={now} onOpen={open} onAdd={m.addNow} />
          </>
        ) : (
          <CalendarView
            records={records}
            fields={FIELDS}
            view={pv}
            date={date}
            now={fixedNow}
            hour12={hour12}
            hourHeight={56}
            selectedKey={m.pop?.occ.key ?? m.selKey}
            onCreateAt={m.openCreate}
            onOpen={(o) => open(o)}
            onNavigate={navigate}
            describe={(o) => (typeof o.record.location === "string" && o.record.location) || undefined}
            emptyText={`Nothing in ${date.format("MMMM")}. Tap + to plan something.`}
          />
        )}
      </main>
      <button type="button" className="cp-fab" aria-label="Add event" onClick={m.addNow}><icons.Plus size={26} /></button>
      {popOcc && (
        <Sheet label={popOcc.title} onClose={closeSheet}>
          <EventDetail occ={popOcc} hour12={hour12} onEdit={m.editRec} onDelete={m.deleteRec} onClose={closeSheet} variant="sheet" />
        </Sheet>
      )}
      <EventDialogs m={m} />
      <IcsInput m={m} />
      <Toasts items={m.toasts.items} onDismiss={m.toasts.dismiss} />
    </div>
  );
}

