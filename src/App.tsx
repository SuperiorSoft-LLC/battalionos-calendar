// SPDX-License-Identifier: Apache-2.0
// The calendar app: the `events` collection (@battalion/crud) drawn by the generic grid (src/ext/calendar-view).
// The SDK does the forms (create, edit), the delete confirm, the field checks and the storage; this file joins them:
// navigation, the detail popover, drag to move, .ics in and out, the 12h/24h setting and reminders.
import { CollectionProvider, CreateView, DeleteView, EditView, useCollection, type CrudRecord, type Values } from "@battalion/crud";
import type { Bos } from "@battalionos/app-api";
import dayjs, { type Dayjs } from "dayjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { events, FIELDS, fitImported, ICS_MAP, keepDefinition, makeStore, REMINDER_FIELD, seedIfEmpty, valuesOf } from "./calendar";
import { agentActions } from "./agentActions";
import {
  CalendarHeader, CalendarView, MiniMonth, formatLocal, icons, occurrences, parseLocal, spanOf, step, useClock, viewRange,
  type AnyRecord, type Occurrence, type ViewKind,
} from "./ext/calendar-view";
import { EXT_KINDS } from "./ext/kinds";
import { reminderScheduler } from "./ext/reminders";
import { EventDetail } from "./ui/EventDetail";
import { Modal, Popover, Toasts, useToasts } from "./ui/overlays";

const VIEWS: readonly ViewKind[] = ["month", "week", "day", "agenda"];

/** View, date and (for tests and screenshots) a fixed clock, from the page's hash: #view=week&date=2026-12-01&now=2026-12-01T09:05 */
function readHash(): { view?: ViewKind; date?: Dayjs; now?: Dayjs; demo: boolean } {
  const q = new URLSearchParams(typeof location === "undefined" ? "" : location.hash.slice(1));
  const view = q.get("view") as ViewKind | null;
  return { view: view && VIEWS.includes(view) ? view : undefined, date: parseLocal(q.get("date")) ?? undefined, now: parseLocal(q.get("now")) ?? undefined, demo: import.meta.env.DEV && q.get("demo") === "1" };
}

export interface Settings {
  hour12: boolean;
}
const SETTINGS_KEY = "settings";
const defaultHour12 = () => {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 !== false;
  } catch {
    return true;
  }
};

export function App({ bos }: { bos: Bos | undefined }) {
  const store = useMemo(() => makeStore(bos ? (c, a) => bos.call(c, a) : undefined, bos ? (fn) => bos.onEvent(fn) : undefined, bos?.backend === "os" ? "files" : "app"), [bos]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [settings, setSettings] = useState<Settings>({ hour12: defaultHour12() });
  const fixedNow = useMemo(() => readHash().now, []);
  // A fresh install starts empty. The sample month is only for a dev build with #demo=1 (never in the shipped dist).
  const demo = useMemo(() => readHash().demo, []);

  useEffect(() => {
    let live = true;
    (async () => {
      if (bos?.backend === "os") await keepDefinition((c, a) => bos.call(c, a));
      if (demo) await seedIfEmpty(store, fixedNow);
      const saved = await bos?.store.get<Partial<Settings>>(SETTINGS_KEY).catch(() => undefined);
      if (!live) return;
      if (saved && typeof saved.hour12 === "boolean") setSettings((s) => ({ ...s, hour12: saved.hour12! }));
      setReady(true);
    })().catch((e: Error) => live && setFailed(e.message));
    return () => {
      live = false;
    };
  }, [bos, store, fixedNow, demo]);

  const changeSettings = useCallback(
    (s: Settings) => {
      setSettings(s);
      void bos?.store.set(SETTINGS_KEY, s).catch(() => {});
    },
    [bos],
  );

  if (failed) return <div className="cal-state" role="alert"><icons.CalendarIcon size={28} /><p>The calendar could not open: {failed}</p></div>;
  if (!ready) return <div className="cal-state" aria-busy="true"><span className="cal-spinner" aria-hidden="true" /><p>Loading your calendar…</p></div>;
  return (
    <CollectionProvider collection={events} store={store} kinds={EXT_KINDS}>
      <Calendar bos={bos} settings={settings} onSettings={changeSettings} fixedNow={fixedNow} />
    </CollectionProvider>
  );
}

type Dialog = { kind: "create"; initial: Values; n: number } | { kind: "edit"; id: string } | { kind: "delete"; id: string };

function Calendar({ bos, settings, onSettings, fixedNow }: { bos: Bos | undefined; settings: Settings; onSettings(s: Settings): void; fixedNow?: Dayjs }) {
  const { records, store, reload, status, error, create } = useCollection();
  const now = useClock(fixedNow);
  const today = now.startOf("day");
  const init = useMemo(readHash, []);
  const [view, setView] = useState<ViewKind>(init.view ?? "month");
  const [date, setDate] = useState<Dayjs>(init.date ?? today);
  const [pop, setPop] = useState<{ occ: Occurrence; rect: DOMRect }>();
  const [selKey, setSelKey] = useState<string>();
  const [dialog, setDialog] = useState<Dialog>();
  const [miniMonth, setMiniMonth] = useState<Dayjs>(date.startOf("month"));
  const toasts = useToasts();
  const dialogN = useRef(0);
  const { hour12 } = settings;

  // CAL-AGENT-1: an agent's events.add / list / update / delete, through the OS (it asked the person for every write). They write
  // through this same store and reload the view, so the open calendar shows the change at once.
  useEffect(() => (bos ? bos.onAction(agentActions(store, () => void reload())) : undefined), [bos, store, reload]);

  // Keep the hash in step, so a reload (or a link) opens the same place.
  useEffect(() => {
    const q = new URLSearchParams(location.hash.slice(1));
    q.set("view", view);
    q.set("date", date.format("YYYY-MM-DD"));
    history.replaceState(null, "", "#" + q.toString());
  }, [view, date]);
  useEffect(() => setMiniMonth(date.startOf("month")), [date]);

  const navigate = useCallback((d: Dayjs, v?: ViewKind) => {
    setDate(d);
    if (v) setView(v);
    setPop(undefined);
  }, []);

  const openCreate = useCallback((start: Dayjs, end: Dayjs, allDay: boolean) => {
    setPop(undefined);
    setDialog({ kind: "create", n: ++dialogN.current, initial: { allDay, start: formatLocal(start), end: formatLocal(allDay ? start : end), color: "blue" } });
  }, []);
  const addNow = () => {
    const base = date.isSame(today, "day") ? now.add(1, "hour").startOf("hour") : date.hour(9).minute(0);
    openCreate(base, base.add(1, "hour"), false);
  };

  const onOpen = useCallback((occ: Occurrence, anchor: HTMLElement) => {
    setSelKey(occ.key);
    if (view === "day") setPop(undefined);
    else setPop({ occ, rect: anchor.getBoundingClientRect() });
  }, [view]);

  // Drag or resize: the record moves by the same amount (a repeating one moves every repeat).
  const onMove = useCallback(
    async (occ: Occurrence, start: Dayjs, end: Dayjs) => {
      const r = records.find((x) => x.id === occ.record.id);
      const span = r && spanOf(r as AnyRecord, FIELDS);
      if (!r || !span || !store.update) return;
      const ds = start.diff(occ.start, "minute");
      const de = end.diff(occ.end, "minute");
      const values = { ...valuesOf(r), start: formatLocal(span.start.add(ds, "minute")), end: formatLocal(span.end.add(de, "minute")) };
      try {
        await store.update(r.id, values, { expectUpdatedAt: r.updatedAt });
        await reload();
        setSelKey(occ.repeats ? `${r.id}@${start.format("YYYYMMDDTHHmm")}` : r.id);
        const prev = valuesOf(r);
        toasts.push({
          text: ds !== 0 ? `“${occ.title}” moved to ${start.format("ddd, MMM D")} ${start.format(hour12 ? "h:mm A" : "HH:mm")}` : `“${occ.title}” now ends ${end.format(hour12 ? "h:mm A" : "HH:mm")}`,
          action: { label: "Undo", run: () => void store.update!(r.id, prev).then(() => reload()) },
        });
      } catch (e) {
        await reload();
        toasts.push({ tone: "error", text: `Could not move “${occ.title}”: ${(e as Error).message}` });
      }
    },
    [records, store, reload, toasts, hour12],
  );

  // Reminders: while the app is open, through the OS's notices (or the browser's, when allowed).
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const hour12Ref = useRef(hour12);
  hour12Ref.current = hour12;
  const sched = useMemo(
    () =>
      reminderScheduler({
        map: FIELDS,
        reminder: REMINDER_FIELD,
        hour12: () => hour12Ref.current,
        notify: (title, text) => {
          toasts.push({ text: `Reminder: ${title} · ${text}` });
          if (bos?.backend === "os") void bos.notify(title, text, { tag: "reminder" }).catch(() => {});
          else if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(title, { body: text });
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bos],
  );
  useEffect(() => () => sched.stop(), [sched]);
  useEffect(() => sched.plan(records as AnyRecord[]), [sched, records]);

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
      else if (k === "n") addNow();
      else if (e.key === "ArrowLeft" && !t.closest(".cv-tg-cols")) navigate(step(view, date, -1));
      else if (e.key === "ArrowRight" && !t.closest(".cv-tg-cols")) navigate(step(view, date, 1));
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  // .ics
  const fileInput = useRef<HTMLInputElement>(null);
  async function importText(text: string, name: string) {
    try {
      const { fromIcs } = await import("./ext/ics");
      const list = fromIcs(text, ICS_MAP).map(fitImported);
      let ok = 0;
      const bad: string[] = [];
      for (const v of list) {
        try {
          await create(v);
          ok++;
        } catch (e) {
          bad.push(`${String(v.title)}: ${(e as Error).message}`);
        }
      }
      await reload();
      toasts.push({ tone: bad.length && !ok ? "error" : "info", text: `Imported ${ok} event${ok === 1 ? "" : "s"} from ${name}${bad.length ? `; ${bad.length} skipped (${bad[0]})` : ""}.` });
      const first = list.map((v) => parseLocal(v.start)).filter(Boolean).sort((a, b) => a!.valueOf() - b!.valueOf())[0];
      if (first && ok) navigate(first);
    } catch (e) {
      toasts.push({ tone: "error", text: `${name} is not a calendar file (.ics): ${(e as Error).message.split("\n")[0]}` });
    }
  }
  async function importIcs() {
    if (bos?.backend === "os") {
      try {
        const path = await bos.pickFile("Import a calendar (.ics)");
        if (path) await importText(await bos.fs.readText(path), path.split("/").pop() ?? path);
        return;
      } catch {
        // No picker (permission, older OS): the page's own file input below.
      }
    }
    fileInput.current?.click();
  }
  async function exportIcs() {
    const { toIcs } = await import("./ext/ics");
    const text = toIcs(records as AnyRecord[], ICS_MAP);
    const name = `calendar-${dayjs().format("YYYY-MM-DD")}.ics`;
    if (bos?.backend === "os") {
      try {
        await bos.fs.mkdir("Calendar").catch(() => {});
        await bos.fs.writeText(`Calendar/${name}`, text, { overwrite: true });
        toasts.push({ text: `Exported ${records.length} events to Calendar/${name}.` });
        return;
      } catch (e) {
        toasts.push({ tone: "error", text: `Could not save Calendar/${name}: ${(e as Error).message}; downloading instead.` });
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    toasts.push({ text: `Exported ${records.length} events as ${name}.` });
  }

  // The day view's side panel: the chosen event of that day, else its next one.
  const dayOccs = useMemo(() => {
    if (view !== "day") return [];
    const { from, to } = viewRange("day", date);
    return occurrences(records as AnyRecord[], FIELDS, from, to);
  }, [view, date, records]);
  const marks = useMemo(() => {
    const { from, to } = viewRange("month", miniMonth);
    const s = new Set<string>();
    for (const o of occurrences(records as AnyRecord[], FIELDS, from, to))
      for (let d = o.start.startOf("day"); d.isBefore(o.end); d = d.add(1, "day")) s.add(d.format("YYYY-MM-DD"));
    return s;
  }, [records, miniMonth]);
  const panelOcc = dayOccs.find((o) => o.key === selKey) ?? dayOccs.find((o) => !o.allDay && o.end.isAfter(now)) ?? dayOccs.find((o) => o.end.isAfter(now)) ?? dayOccs[0];

  const editRec = (r: CrudRecord) => (setPop(undefined), setDialog({ kind: "edit", id: r.id }));
  const deleteRec = (r: CrudRecord) => (setPop(undefined), setDialog({ kind: "delete", id: r.id }));
  // Popover shows the live record (after an edit, the new values).
  const popOcc = pop && (() => {
    const r = records.find((x) => x.id === pop.occ.record.id);
    return r ? { ...pop.occ, record: r as AnyRecord, title: String(r.title ?? pop.occ.title), color: String(r.color ?? pop.occ.color) } : undefined;
  })();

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
        onAdd={addNow}
        extra={<MoreMenu hour12={hour12} onHour12={(h) => onSettings({ ...settings, hour12: h })} onImport={() => void importIcs()} onExport={() => void exportIcs()} count={records.length} />}
      />
      {status === "error" && (
        <p className="cal-banner" role="alert">
          {error} <button type="button" className="cv-btn" onClick={() => void reload()}>Try again</button>
        </p>
      )}
      {status === "ready" && records.length === 0 && (
        <div className="cal-empty" role="status">
          <icons.CalendarIcon size={28} />
          <div className="cal-empty-text">
            <strong>No events yet</strong>
            <span>Add your first event, or bring in a calendar you already have.</span>
          </div>
          <div className="cal-empty-actions">
            <button type="button" className="cv-btn cv-btn-primary" onClick={addNow}><icons.Plus size={18} /> New event</button>
            <button type="button" className="cv-btn" onClick={() => void importIcs()}><icons.Upload size={18} /> Import .ics</button>
          </div>
        </div>
      )}
      <CalendarView
        records={records as AnyRecord[]}
        fields={FIELDS}
        view={view}
        date={date}
        now={fixedNow}
        hour12={hour12}
        selectedKey={pop?.occ.key ?? (view === "day" ? panelOcc?.key : selKey)}
        onCreateAt={openCreate}
        onOpen={onOpen}
        onMove={store.update ? (o, s, e) => void onMove(o, s, e) : undefined}
        onNavigate={navigate}
        describe={(o) => (typeof o.record.location === "string" && o.record.location) || undefined}
        emptyText={`Nothing in ${date.format("MMMM")}. Click "Add event" to plan something.`}
        aside={
          <>
            <MiniMonth month={miniMonth} selected={date} today={today} weekStart={0} marks={marks} onPick={(d) => navigate(d)} onMonth={setMiniMonth} />
            <div className="cal-aside-detail">
              {panelOcc ? (
                <EventDetail occ={panelOcc} hour12={hour12} onEdit={editRec} onDelete={deleteRec} variant="panel" />
              ) : (
                <div className="cal-aside-empty">
                  <p>Nothing on {date.format("dddd, MMM D")}.</p>
                  <button type="button" className="cv-btn" onClick={() => openCreate(date.hour(9), date.hour(10), false)}><icons.Plus size={18} /> Add event</button>
                </div>
              )}
            </div>
          </>
        }
      />
      {popOcc && pop && (
        <Popover anchor={pop.rect} onClose={() => setPop(undefined)} label={popOcc.title}>
          <EventDetail occ={popOcc} hour12={hour12} onEdit={editRec} onDelete={deleteRec} onClose={() => setPop(undefined)} variant="popover" />
        </Popover>
      )}
      {dialog?.kind === "create" && (
        <Modal title="New event" subtitle={whenLine(dialog.initial, hour12)} onClose={() => setDialog(undefined)}>
          <CreateView key={dialog.n} heading={false} initial={dialog.initial} submitLabel="Save event"
            onCreated={(r) => (setDialog(undefined), toasts.push({ text: `“${String(r.title)}” added.` }), setSelKey(r.id))} />
        </Modal>
      )}
      {dialog?.kind === "edit" && (
        <Modal title="Edit event" onClose={() => setDialog(undefined)}>
          <EditView record={dialog.id} heading={false} submitLabel="Save changes" onCancel={() => setDialog(undefined)}
            onSaved={(r) => (setDialog(undefined), toasts.push({ text: `“${String(r.title)}” saved.` }))} />
        </Modal>
      )}
      {dialog?.kind === "delete" && (
        <Modal title="Delete event" onClose={() => setDialog(undefined)} width={440}>
          <DeleteView record={dialog.id} onCancel={() => setDialog(undefined)} confirmLabel="Delete event"
            renderMessage={(r) => (
              <>
                <p className="cal-confirm-q">Delete “{String(r.title)}”?</p>
                <p className="bcrud-muted">{typeof r.rrule === "string" && r.rrule ? "Every repeat of this event goes. " : ""}{store.where.startsWith("files:") ? "The file goes to the trash." : "This cannot be undone."}</p>
              </>
            )}
            onDeleted={() => (setDialog(undefined), setSelKey(undefined), toasts.push({ text: "Event deleted." }))} />
        </Modal>
      )}
      <input ref={fileInput} type="file" accept=".ics,text/calendar" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) await importText(await f.text(), f.name);
      }} />
      <Toasts items={toasts.items} onDismiss={toasts.dismiss} />
    </div>
  );
}

function whenLine(v: Values, hour12: boolean): string {
  const s = parseLocal(v.start);
  if (!s) return "";
  if (v.allDay === true) return `${s.format("dddd, MMMM D")} · all day`;
  const e = parseLocal(v.end);
  const f = hour12 ? "h:mm A" : "HH:mm";
  return `${s.format("dddd, MMMM D")} · ${s.format(f)}${e ? ` – ${e.format(f)}` : ""}`;
}

function MoreMenu({ hour12, onHour12, onImport, onExport, count }: { hour12: boolean; onHour12(v: boolean): void; onImport(): void; onExport(): void; count: number }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", key);
    return () => (document.removeEventListener("pointerdown", off), document.removeEventListener("keydown", key));
  }, [open]);
  const run = (fn: () => void) => () => (setOpen(false), fn());
  return (
    <div className="cv-menu-root" ref={root}>
      <button type="button" className="cv-iconbtn cal-more" aria-haspopup="menu" aria-expanded={open} aria-label="Calendar options" title="Options" onClick={() => setOpen((o) => !o)}>
        <icons.Dots />
      </button>
      {open && (
        <div className="cv-menu" role="menu">
          <button type="button" role="menuitemcheckbox" aria-checked={!hour12} className="cv-menu-item" onClick={run(() => onHour12(!hour12))}>
            <span>24-hour time</span>
            <span className={"cal-switch" + (!hour12 ? " cal-switch-on" : "")} aria-hidden="true" />
          </button>
          <div className="cv-menu-sep" role="separator" />
          <button type="button" role="menuitem" className="cv-menu-item" onClick={run(onImport)}>
            <span>Import .ics…</span><icons.Upload size={18} />
          </button>
          <button type="button" role="menuitem" className="cv-menu-item" onClick={run(onExport)} disabled={!count}>
            <span>Export .ics</span><icons.Download size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
