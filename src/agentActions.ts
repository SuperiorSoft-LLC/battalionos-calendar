// SPDX-License-Identifier: Apache-2.0
// CAL-AGENT-1: the actions an agent may ask the calendar for, through the OS (app.json `actions`, `bos.onAction`). They write
// through the calendar's own store (the same rules as the forms: end not before start, all-day tidy, field checks), so the
// open calendar shows the change at once. The OS has already asked the person for every write (one approval per request).
//
//   events.add    {events: [values...]}                          -> {added: [record...]}      all or nothing
//   events.list   {from?: "YYYY-MM-DD[THH:mm]", to?: ...}        -> [record...]              overlapping the range
//   events.update {updates: [{id, values}]}                       -> {updated: [record...]}    values are merged into the event
//   events.delete {ids: [id...]}                                  -> {deleted: [id...]}
import type { CrudRecord, RecordStore, Values } from "@battalion/crud";
import { fitImported, valuesOf } from "./calendar";

export type Handlers = Record<string, (args: unknown) => Promise<unknown>>;

const obj = (v: unknown, what: string): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${what} must be an object`);
  return v as Record<string, unknown>;
};
const list = (v: unknown, what: string): unknown[] => {
  if (!Array.isArray(v) || v.length === 0) throw new Error(`${what} must be a non-empty list`);
  return v;
};
const MAX = 500;

/** Does event `r` overlap [from, to] (text compare: local ISO times sort as text; a day bound covers the whole day)? */
export function overlaps(r: CrudRecord, from?: string, to?: string): boolean {
  const s = typeof r.start === "string" ? r.start : "";
  const e = typeof r.end === "string" && r.end ? r.end : s;
  if (from && e < from) return false;
  if (to && s > (to.length === 10 ? `${to}T23:59` : to)) return false;
  return true;
}

/** The handlers on `store`; `changed()` runs after every write that changed something (the open view reloads). */
export function agentActions(store: RecordStore, changed: () => void): Handlers {
  return {
    async "events.add"(args) {
      const items = list(obj(args, "the arguments").events, "events");
      if (items.length > MAX) throw new Error(`at most ${MAX} events at once`);
      const values = items.map((v, i) => fitImported(obj(v, `events #${i + 1}`) as Values));
      const added: CrudRecord[] = [];
      try {
        for (const v of values) added.push(await store.create(v));
      } catch (e) {
        // All or nothing: one approval covered the whole list, so a refusal leaves none of it behind.
        for (const r of added) await store.remove?.(r.id).catch(() => undefined);
        const i = added.length + 1;
        throw new Error(`event #${i} was refused (${e instanceof Error ? e.message : String(e)}); nothing was added`);
      } finally {
        if (added.length) changed();
      }
      return { added };
    },
    async "events.list"(args) {
      const a = args == null ? {} : obj(args, "the arguments");
      const from = typeof a.from === "string" ? a.from : undefined;
      const to = typeof a.to === "string" ? a.to : undefined;
      const { records } = await store.list();
      return records.filter((r) => overlaps(r, from, to)).sort((x, y) => String(x.start).localeCompare(String(y.start)));
    },
    async "events.update"(args) {
      if (!store.update) throw new Error("this store cannot change events");
      const ups = list(obj(args, "the arguments").updates, "updates").map((u, i) => obj(u, `updates #${i + 1}`));
      const updated: CrudRecord[] = [];
      try {
        for (const u of ups) {
          if (typeof u.id !== "string") throw new Error("each update names the event (id)");
          const cur = await store.get(u.id);
          if (!cur) throw new Error(`no event '${u.id}'`);
          updated.push(await store.update(u.id, fitImported({ ...valuesOf(cur), ...(obj(u.values, "values") as Values) })));
        }
      } finally {
        if (updated.length) changed();
      }
      return { updated };
    },
    async "events.delete"(args) {
      if (!store.remove) throw new Error("this store cannot delete events");
      const ids = list(obj(args, "the arguments").ids, "ids");
      if (ids.some((id) => typeof id !== "string")) throw new Error("ids are event ids (text)");
      for (const id of ids as string[]) if (!(await store.get(id))) throw new Error(`no event '${id}'; nothing was deleted`);
      const deleted: string[] = [];
      try {
        for (const id of ids as string[]) {
          await store.remove(id);
          deleted.push(id);
        }
      } finally {
        if (deleted.length) changed();
      }
      return { deleted };
    },
  };
}
