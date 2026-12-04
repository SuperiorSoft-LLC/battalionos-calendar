// SPDX-License-Identifier: Apache-2.0
// One event, read: title, when, repeat, reminder, place and notes, with Edit and Delete. Drawn in the popover and in
// the day view's side panel.
import type { CrudRecord } from "@battalion/crud";
import { selectOptions } from "@battalion/crud";
import { icons, timeLabel, type Occurrence } from "../ext/calendar-view";
import { repeatText } from "../ext/kinds";
import { events } from "../calendar";

function reminderText(v: unknown): string | undefined {
  if (typeof v !== "string" || v === "") return undefined;
  const def = events.fields.find((f) => f.name === "reminder");
  return def ? selectOptions(def).find((o) => o.value === v)?.label : undefined;
}

export function whenText(o: Occurrence, hour12: boolean): { date: string; time: string } {
  const lastDay = o.end.subtract(1, "minute");
  const sameDay = o.start.isSame(lastDay, "day");
  if (o.allDay)
    return { date: sameDay ? o.start.format("dddd, MMM D, YYYY") : `${o.start.format("ddd, MMM D")} – ${lastDay.format("ddd, MMM D, YYYY")}`, time: "All day" };
  if (sameDay) return { date: o.start.format("dddd, MMM D, YYYY"), time: `${timeLabel(o.start, hour12)} – ${timeLabel(o.end, hour12)}` };
  return { date: `${o.start.format("ddd, MMM D")} – ${o.end.format("ddd, MMM D, YYYY")}`, time: `${timeLabel(o.start, hour12)} – ${timeLabel(o.end, hour12)}` };
}

export function EventDetail({ occ, hour12, onEdit, onDelete, onClose, variant }: { occ: Occurrence; hour12: boolean; onEdit(r: CrudRecord): void; onDelete(r: CrudRecord): void; onClose?(): void; variant: "popover" | "panel" | "sheet" }) {
  const r = occ.record as CrudRecord;
  const when = whenText(occ, hour12);
  const reminder = reminderText(r.reminder);
  const location = typeof r.location === "string" && r.location.trim() ? r.location : undefined;
  const notes = typeof r.notes === "string" && r.notes.trim() ? r.notes : undefined;
  return (
    <div className={`cal-detail cal-detail-${variant}`} data-key={occ.key}>
      <div className="cal-detail-head">
        <span className="cal-detail-swatch" data-color={occ.color} aria-hidden="true" />
        <h3 className="cal-detail-title">{occ.title}</h3>
        <div className="cal-detail-actions">
          <button type="button" className="cv-iconbtn" onClick={() => onEdit(r)} aria-label="Edit event" title="Edit"><icons.Pencil size={18} /></button>
          <button type="button" className="cv-iconbtn" onClick={() => onDelete(r)} aria-label="Delete event" title="Delete"><icons.Trash size={18} /></button>
          {onClose && <button type="button" className="cv-iconbtn" onClick={onClose} aria-label="Close" title="Close"><icons.Close size={18} /></button>}
        </div>
      </div>
      <ul className="cal-detail-rows">
        <li><icons.CalendarIcon size={18} /><span>{when.date}</span></li>
        <li><icons.Clock size={18} /><span>{when.time}</span></li>
        {occ.repeats && <li><icons.Repeat size={18} /><span>{repeatText(r.rrule)}</span></li>}
        {reminder && <li><icons.Bell size={18} /><span>{reminder}</span></li>}
        {location && <li><icons.Pin size={18} /><span>{location}</span></li>}
      </ul>
      {notes && (
        <div className="cal-detail-notes">
          <h4>About this event</h4>
          <p>{notes}</p>
        </div>
      )}
      {occ.repeats && <p className="cal-detail-hint">Edit, move and delete apply to every repeat.</p>}
    </div>
  );
}
