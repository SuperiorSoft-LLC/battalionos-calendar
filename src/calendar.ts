// SPDX-License-Identifier: Apache-2.0
// The calendar's own rules, kept out of @battalion/crud and out of the generic grid: the `events` definition, how the
// grid reads an event (FIELDS), what a save tidies (an all-day event keeps whole days; a missing end gets one), the
// .ics mapping, and the sample month a fresh install starts with.
import {
  appStore, BUILTIN_KINDS, checksOf, fsStore, memoryStore, parseCollection, rulesOf, writeDefinitionIfMissing,
  type Collection, type CrudRecord, type OsCall, type OsEvents, type RecordStore, type Values,
} from "@battalion/crud";
import dayjs, { type Dayjs } from "dayjs";
import eventsDef from "../events.collection.json";
import { formatLocal, parseLocal, type FieldMap } from "./ext/calendar-view/model";
import type { IcsMap } from "./ext/ics";
import { EXT_KINDS } from "./ext/kinds";
import { withOrder } from "./ext/ordered";

export const kinds = { ...BUILTIN_KINDS, ...EXT_KINDS };
const checks = checksOf(kinds);

function load(doc: unknown): Collection {
  const r = parseCollection(doc, Object.keys(kinds), rulesOf(kinds));
  if (!r.ok) throw new Error("bad bundled definition: " + r.problems.map((p) => `${p.path}: ${p.message}`).join("; "));
  return r.value;
}
export const events = load(eventsDef);

/** How the grid reads an event. */
export const FIELDS: FieldMap = { start: "start", end: "end", allDay: "allDay", title: "title", color: "color", rule: "rrule" };
export const ICS_MAP: IcsMap = { ...FIELDS, description: "notes", location: "location", reminder: "reminder" };
export const REMINDER_FIELD = "reminder";

/** A save: an all-day event runs midnight to midnight of its days; a timed one without an end lasts an hour. */
export function tidy(values: Values): Values {
  const v = { ...values };
  const s = parseLocal(v.start);
  if (!s) return v;
  const e = parseLocal(v.end);
  if (v.allDay === true) {
    v.start = formatLocal(s.startOf("day"));
    v.end = formatLocal((e && !e.isBefore(s, "day") ? e : s).startOf("day"));
  } else if (!e) v.end = formatLocal(s.add(1, "hour"));
  return v;
}

/**
 * The store: under the OS, its files (shared `Collections/events`, any app or agent can read them); in a plain browser,
 * the app's own key-value store (the local backend keeps that in localStorage, but its files only in memory); with
 * nothing (tests), memory.
 */
export function makeStore(os: OsCall | undefined, onEvent: OsEvents | undefined, where: "files" | "app" = "files"): RecordStore {
  const base = !os ? memoryStore(events, { checks }) : where === "files" ? fsStore(os, events, { checks, onEvent }) : appStore(os, events, { checks });
  return withOrder(base, events, { pairs: [["start", "end"]], beforeWrite: tidy });
}

/**
 * CAL-PHONE-1: whether the OS serves file calls to this page. The phone OS has none yet (it answers "not available": GAPS.md
 * #15); the events are then kept in the app's own store instead of the shared `Collections/events`. Any other answer (a
 * refusal of the path, a missing folder) means the calls are there.
 */
export async function osHasFiles(os: OsCall): Promise<boolean> {
  try {
    await os("os_fs_stat", {});
    return true;
  } catch (e) {
    const err = e as { code?: string; message?: string } | undefined;
    return !(err?.code === "not_available" || /not available/i.test(String(err?.message ?? e)));
  }
}

export async function keepDefinition(os: OsCall): Promise<void> {
  await writeDefinitionIfMissing(os, events).catch(() => false);
}

/** The values of a record's fields (for an update, which replaces them all). */
export function valuesOf(r: CrudRecord): Values {
  const v: Values = {};
  for (const f of events.fields) if (r[f.name] !== undefined) v[f.name] = r[f.name];
  return v;
}

/** Imported values made to fit the definition: an unknown colour is dropped, a reminder snaps to the next choice. */
export function fitImported(v: Values): Values {
  const out = { ...v };
  const opts = (name: string) => (events.fields.find((f) => f.name === name)?.options as { value: string }[] | undefined)?.map((o) => o.value) ?? [];
  if (typeof out.color === "string" && !opts("color").includes(out.color)) delete out.color;
  if (out.reminder !== undefined) {
    const n = Number(out.reminder);
    const choice = opts("reminder").map(Number).sort((a, b) => a - b).find((m) => m >= n);
    if (choice === undefined || !Number.isFinite(n)) delete out.reminder;
    else out.reminder = String(choice);
  }
  if (typeof out.title === "string") out.title = out.title.slice(0, 160);
  return out;
}

type Seed = { title: string; day: number; at?: string; until?: string; lastDay?: number; color: string; rrule?: string; location?: string; notes?: string; reminder?: string };

/**
 * Sample events across the month of `today` (days past its end are clamped): timed, all-day, multi-day, repeating,
 * and three that overlap in the same hour on `today`, so every view starts out looking like a lived-in calendar.
 */
export function sampleEvents(today: Dayjs = dayjs()): Values[] {
  const m0 = today.startOf("month");
  const last = m0.daysInMonth();
  const day = (n: number) => m0.date(Math.min(Math.max(1, n), last));
  const t = today.date();
  const seeds: Seed[] = [
    { title: "Design review", day: t, at: "10:00", until: "11:00", color: "blue", location: "Room 4B", notes: "Walk through the new onboarding screens.", reminder: "10" },
    { title: "Catch up w/ Alex", day: t, at: "10:30", until: "11:15", color: "pink", location: "Video call" },
    { title: "Product demo", day: t, at: "10:15", until: "11:45", color: "orange", notes: "Demo for the new dashboard and Q&A.", reminder: "15" },
    { title: "Team lunch", day: t, at: "12:30", until: "13:30", color: "green", location: "Cafe Lumen" },
    { title: "Daily standup", day: 1, at: "09:00", until: "09:15", color: "gray", rrule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", location: "Video call" },
    { title: "Yoga", day: 1, at: "07:00", until: "08:00", color: "green", rrule: "FREQ=WEEKLY;BYDAY=TU,TH" },
    { title: "Deep work", day: 2, at: "14:00", until: "16:30", color: "indigo", rrule: "FREQ=WEEKLY" },
    { title: "Pay rent", day: 1, color: "yellow", rrule: "FREQ=MONTHLY", reminder: "1440" },
    { title: "1:1 with Sam", day: t + 2, at: "15:00", until: "15:30", color: "purple", rrule: "FREQ=WEEKLY;INTERVAL=2" },
    { title: "Lunch with Olivia", day: t + 2, at: "12:00", until: "13:00", color: "green", location: "Noma Bistro" },
    { title: "House inspection", day: t + 4, at: "08:00", until: "10:30", color: "orange", location: "12 Elm Street" },
    { title: "SEO planning", day: t + 1, at: "13:00", until: "14:00", color: "blue" },
    { title: "Ava's birthday", day: 6, color: "pink", rrule: "FREQ=YEARLY" },
    { title: "Design conference", day: 8, lastDay: 10, color: "purple", location: "Lisbon" },
    { title: "Dentist", day: 11, at: "16:00", until: "17:00", color: "yellow", location: "Smile Clinic", reminder: "60" },
    { title: "Quarterly planning", day: 15, at: "13:00", until: "15:00", color: "orange" },
    { title: "Coffee with Ali", day: 16, at: "08:30", until: "09:15", color: "gray" },
    { title: "Release day", day: 17, color: "brand" },
    { title: "Team dinner", day: 18, at: "19:00", until: "21:30", color: "pink", location: "Osteria Vino" },
    { title: "Team offsite", day: 21, lastDay: 22, color: "green", location: "Lake House" },
    { title: "Holiday party", day: 23, at: "18:00", until: "22:00", color: "brand" },
    { title: "Accountant", day: 24, at: "11:00", until: "12:00", color: "yellow" },
    { title: "Trip to the coast", day: 27, lastDay: 30, color: "blue" },
  ];
  return seeds.map((s) => {
    const d = day(s.day);
    const v: Values = { title: s.title, color: s.color };
    if (s.at) {
      v.allDay = false;
      v.start = `${d.format("YYYY-MM-DD")}T${s.at}`;
      v.end = `${d.format("YYYY-MM-DD")}T${s.until}`;
    } else {
      v.allDay = true;
      v.start = `${d.format("YYYY-MM-DD")}T00:00`;
      v.end = `${day(s.lastDay ?? s.day).format("YYYY-MM-DD")}T00:00`;
    }
    for (const k of ["rrule", "location", "notes", "reminder"] as const) if (s[k]) v[k] = s[k];
    return v;
  });
}

/** A fresh install: the sample month. */
export async function seedIfEmpty(store: RecordStore, today?: Dayjs): Promise<boolean> {
  if ((await store.list()).records.length > 0) return false;
  for (const v of sampleEvents(today)) await store.create(v);
  return true;
}
