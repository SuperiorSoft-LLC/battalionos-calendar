// SPDX-License-Identifier: Apache-2.0
// The parts both screens share (CAL-PHONE-1): the create / edit / delete dialogs (the SDK's forms in the app's Modal; on a
// phone the Modal fills the screen by CSS), the "no events yet" notice, the options menu and the page's hidden .ics input.
import { CreateView, DeleteView, EditView, type Values } from "@battalion/crud";
import { useEffect, useRef, useState } from "react";
import { icons, parseLocal } from "../ext/calendar-view";
import type { CalendarModel } from "../useCalendar";
import { Modal } from "./overlays";

export function whenLine(v: Values, hour12: boolean): string {
  const s = parseLocal(v.start);
  if (!s) return "";
  if (v.allDay === true) return `${s.format("dddd, MMMM D")} · all day`;
  const e = parseLocal(v.end);
  const f = hour12 ? "h:mm A" : "HH:mm";
  return `${s.format("dddd, MMMM D")} · ${s.format(f)}${e ? ` – ${e.format(f)}` : ""}`;
}

export function EventDialogs({ m }: { m: CalendarModel }) {
  const { dialog, setDialog, toasts, setSelKey, hour12, store } = m;
  const close = () => setDialog(undefined);
  if (dialog?.kind === "create")
    return (
      <Modal title="New event" subtitle={whenLine(dialog.initial, hour12)} onClose={close}>
        <CreateView key={dialog.n} heading={false} initial={dialog.initial} submitLabel="Save event"
          onCreated={(r) => (close(), toasts.push({ text: `“${String(r.title)}” added.` }), setSelKey(r.id))} />
      </Modal>
    );
  if (dialog?.kind === "edit")
    return (
      <Modal title="Edit event" onClose={close}>
        <EditView record={dialog.id} heading={false} submitLabel="Save changes" onCancel={close}
          onSaved={(r) => (close(), toasts.push({ text: `“${String(r.title)}” saved.` }))} />
      </Modal>
    );
  if (dialog?.kind === "delete")
    return (
      <Modal title="Delete event" onClose={close} width={440}>
        <DeleteView record={dialog.id} onCancel={close} confirmLabel="Delete event"
          renderMessage={(r) => (
            <>
              <p className="cal-confirm-q">Delete “{String(r.title)}”?</p>
              <p className="bcrud-muted">{typeof r.rrule === "string" && r.rrule ? "Every repeat of this event goes. " : ""}{store.where.startsWith("files:") ? "The file goes to the trash." : "This cannot be undone."}</p>
            </>
          )}
          onDeleted={() => (close(), setSelKey(undefined), toasts.push({ text: "Event deleted." }))} />
      </Modal>
    );
  return null;
}

export function EmptyState({ m }: { m: CalendarModel }) {
  if (m.status !== "ready" || m.records.length > 0) return null;
  return (
    <div className="cal-empty" role="status">
      <icons.CalendarIcon size={28} />
      <div className="cal-empty-text">
        <strong>No events yet</strong>
        <span>Add your first event, or bring in a calendar you already have.</span>
      </div>
      <div className="cal-empty-actions">
        <button type="button" className="cv-btn cv-btn-primary" onClick={m.addNow}><icons.Plus size={18} /> New event</button>
        <button type="button" className="cv-btn" onClick={() => void m.importIcs()}><icons.Upload size={18} /> Import .ics</button>
      </div>
    </div>
  );
}

export function ErrorBanner({ m }: { m: CalendarModel }) {
  if (m.status !== "error") return null;
  return (
    <p className="cal-banner" role="alert">
      {m.error} <button type="button" className="cv-btn" onClick={() => void m.reload()}>Try again</button>
    </p>
  );
}

export function IcsInput({ m }: { m: CalendarModel }) {
  return (
    <input ref={m.fileInput} type="file" accept=".ics,text/calendar" hidden onChange={async (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      await m.onFileInput(f);
    }} />
  );
}

export function MoreMenu({ hour12, onHour12, onImport, onExport, count }: { hour12: boolean; onHour12(v: boolean): void; onImport(): void; onExport(): void; count: number }) {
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
