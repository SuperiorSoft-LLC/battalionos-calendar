// SPDX-License-Identifier: Apache-2.0
// The calendar's state and actions, owned here once (CAL-PHONE-1). The desktop screen (CalendarScreen.tsx) and the phone screen
// (CalendarScreen.phone.tsx) only read it and call it: the shown view and date, the open event, the open dialog, drag to move,
// reminders, .ics in and out, files opened with the app, and the notices.
import { useCollection, useLiveRecords, type CrudRecord, type Values } from "@battalion/crud";
import type { Bos } from "@battalionos/app-api";
import dayjs, { type Dayjs } from "dayjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FIELDS, fitImported, ICS_MAP, REMINDER_FIELD, valuesOf } from "./calendar";
import { agentActions } from "./agentActions";
import { formatLocal, parseLocal, spanOf, useClock, type AnyRecord, type Occurrence, type ViewKind } from "./ext/calendar-view";
import { reminderScheduler } from "./ext/reminders";
import { useToasts } from "./ui/overlays";

export const VIEWS: readonly ViewKind[] = ["month", "week", "day", "agenda"];

export interface Settings {
  hour12: boolean;
}

/** View, date and (for tests and screenshots) a fixed clock, from the page's hash: #view=week&date=2026-12-01&now=2026-12-01T09:05 */
export function readHash(): { view?: ViewKind; date?: Dayjs; now?: Dayjs; demo: boolean } {
  const q = new URLSearchParams(typeof location === "undefined" ? "" : location.hash.slice(1));
  const view = q.get("view") as ViewKind | null;
  return { view: view && VIEWS.includes(view) ? view : undefined, date: parseLocal(q.get("date")) ?? undefined, now: parseLocal(q.get("now")) ?? undefined, demo: import.meta.env.DEV && q.get("demo") === "1" };
}

export type Dialog = { kind: "create"; initial: Values; n: number } | { kind: "edit"; id: string } | { kind: "delete"; id: string };

export interface CalendarProps {
  bos: Bos | undefined;
  settings: Settings;
  onSettings(s: Settings): void;
  fixedNow?: Dayjs;
}

export function useCalendar({ bos, settings, fixedNow }: CalendarProps) {
  const { records, store, reload, status, error, create } = useCollection();
  // GAPS.md #14 / COLL-SYNC-10: the store's watch (the OS's folder watch under the OS, polling where there is none) reloads the
  // open view, so a change synced from the phone, or an agent's write, shows without reopening the calendar.
  useLiveRecords(store, reload);
  const now = useClock(fixedNow);
  const today = now.startOf("day");
  const init = useMemo(readHash, []);
  const [view, setView] = useState<ViewKind>(init.view ?? "month");
  const [date, setDate] = useState<Dayjs>(init.date ?? today);
  /** The event shown over the calendar: beside what was clicked (`rect`, desktop) or in a sheet (phone). */
  const [pop, setPop] = useState<{ occ: Occurrence; rect?: DOMRect }>();
  const [selKey, setSelKey] = useState<string>();
  const [dialog, setDialog] = useState<Dialog>();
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

  const navigate = useCallback((d: Dayjs, v?: ViewKind) => {
    setDate(d);
    if (v) setView(v);
    setPop(undefined);
  }, []);

  const openCreate = useCallback((start: Dayjs, end: Dayjs, allDay: boolean) => {
    setPop(undefined);
    setDialog({ kind: "create", n: ++dialogN.current, initial: { allDay, start: formatLocal(start), end: formatLocal(allDay ? start : end), color: "blue" } });
  }, []);
  /** A new event on the shown day: the next whole hour today, else 9:00. */
  const addNow = () => {
    const base = date.isSame(today, "day") ? now.add(1, "hour").startOf("hour") : date.hour(9).minute(0);
    openCreate(base, base.add(1, "hour"), false);
  };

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

  // Reminders: while the app is open, through the OS's notices (or the browser's, when allowed). On the phone OS too: the
  // `notifications` permission shows them as Android notifications.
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

  // .ics in and out. Through the OS files when the events are there (the desktop); else the page's own file input and a
  // download (the phone OS has no file calls yet: GAPS.md #15).
  const onFiles = store.where.startsWith("files:");
  const fileInput = useRef<HTMLInputElement>(null);
  const importText = async (text: string, name: string) => {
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
  };
  const importIcs = async () => {
    if (bos?.backend === "os" && onFiles) {
      try {
        const path = await bos.pickFile("Import a calendar (.ics)");
        if (path) await importText(await bos.fs.readText(path), path.split("/").pop() ?? path);
        return;
      } catch {
        // No picker (permission, older OS): the page's own file input below.
      }
    }
    fileInput.current?.click();
  };
  const exportIcs = async () => {
    const { toIcs } = await import("./ext/ics");
    const text = toIcs(records as AnyRecord[], ICS_MAP);
    const name = `calendar-${dayjs().format("YYYY-MM-DD")}.ics`;
    if (bos?.backend === "os" && onFiles) {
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
  };
  /** The page's own file input changed (outside the OS, or when the OS has no picker). */
  const onFileInput = async (f: File | undefined) => {
    if (f) await importText(await f.text(), f.name);
  };

  // CAL-PHONE-1: an .ics opened with Calendar (app.json `fileTypes`: the OS Files app, "Open with") is imported. This is how
  // a calendar exported on the PC gets onto the phone until the OS syncs collections itself (GAPS.md #13).
  const importRef = useRef(importText);
  importRef.current = importText;
  useEffect(() => {
    if (bos?.backend !== "os") return;
    return bos.onOpenFile((path) => {
      void (async () => {
        try {
          await importRef.current(await bos.fs.readText(path), path.split("/").pop() ?? path);
        } catch (e) {
          toasts.push({ tone: "error", text: `Could not open ${path}: ${(e as Error).message}` });
        }
      })();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bos]);

  const editRec = (r: CrudRecord) => (setPop(undefined), setDialog({ kind: "edit", id: r.id }));
  const deleteRec = (r: CrudRecord) => (setPop(undefined), setDialog({ kind: "delete", id: r.id }));
  // The open event shows the live record (after an edit, the new values).
  const popOcc = pop && (() => {
    const r = records.find((x) => x.id === pop.occ.record.id);
    return r ? { ...pop.occ, record: r as AnyRecord, title: String(r.title ?? pop.occ.title), color: String(r.color ?? pop.occ.color) } : undefined;
  })();

  return {
    records: records as AnyRecord[], store, reload, status, error,
    now, today, view, setView, date, navigate, hour12,
    pop, setPop, popOcc, selKey, setSelKey,
    dialog, setDialog, openCreate, addNow, editRec, deleteRec, onMove,
    toasts, fileInput, onFileInput, importIcs, exportIcs,
  };
}

export type CalendarModel = ReturnType<typeof useCalendar>;
