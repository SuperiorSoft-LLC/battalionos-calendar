// SPDX-License-Identifier: Apache-2.0
// @vitest-environment jsdom
// CAL-SYNC-1: on a phone paired with a PC the calendar is the PC's (`Collections/events` on the PC, through the OS's `pc-<id>`
// root), so the PC's events show on the phone and an event made on the phone is a file on the PC. Events the phone kept in its
// own store before are copied to the PC once, with their ids, and one deleted on the PC later is not copied back. A PC that
// cannot be reached leaves the phone on its own store with a notice. The desktop (files of its own) is unchanged.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createBos, localTransport, type Transport } from "@battalionos/app-api";
import { App } from "../src/App";
import { movedKey, moveToPc } from "../src/calendar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";
const realUa = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(navigator), "userAgent")!;
const PC = "pc-abc123def456";
const DIR = "Collections/events/records";

const rec = (id: string, title: string, start: string, end: string) => ({ id, title, start, end, allDay: false, color: "indigo", createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z" });

/** A phone OS: no files of its own, its app store, and the paired PC's files as root `PC` (down when `pcDown`). */
function phoneOs(opts: { pcFiles: Map<string, string>; phoneStore: Map<string, unknown>; pcDown?: boolean; desktop?: boolean; calls?: string[] }) {
  const { pcFiles, phoneStore } = opts;
  const fail = (text: string, code: string) => Promise.reject(Object.assign(new Error(`${text} [${code}]`), { code }));
  const base = localTransport({});
  const send = async (cmd: string, a: Record<string, unknown> = {}): Promise<unknown> => {
    opts.calls?.push(`${cmd} ${String(a.root ?? "")} ${String(a.path ?? a.key ?? "")}`);
    if (cmd.startsWith("os_store_")) {
      if (cmd === "os_store_get") return phoneStore.get(a.key as string) ?? null;
      if (cmd === "os_store_set") return void phoneStore.set(a.key as string, a.value);
      if (cmd === "os_store_delete") return void phoneStore.delete(a.key as string);
      if (cmd === "os_store_list") return [...phoneStore.keys()].filter((k) => k.startsWith((a.prefix as string) ?? ""));
    }
    if (cmd === "os_fs_roots") return opts.desktop ? [{ id: "local", kind: "local" }] : [{ id: "local", label: "This device", kind: "local" }, { id: PC, label: "Desk PC", kind: "pc", writable: true, trash: false }];
    if (cmd.startsWith("os_fs_")) {
      if (a.root !== PC) return opts.desktop ? base.send(cmd, a) : fail("file calls are not available on this device yet", "not_available");
      if (opts.pcDown) return fail("Your PC (Desk PC) is offline", "unreachable");
      const path = String(a.path ?? "");
      switch (cmd) {
        case "os_fs_stat":
          return { path, kind: "dir" };
        case "os_fs_mkdir":
          return null;
        case "os_fs_list": {
          const names = [...pcFiles.keys()].filter((p) => p.startsWith(path + "/")).map((p) => p.slice(path.length + 1)).filter((n) => !n.includes("/"));
          if (names.length === 0 && ![...pcFiles.keys()].some((p) => p.startsWith(path))) return fail("not found", "not_found");
          return { entries: names.map((name) => ({ name, kind: "file", size: 1, modified: 0 })), cursor: null };
        }
        case "os_fs_read": {
          const t = pcFiles.get(path);
          return t === undefined ? fail("not found", "not_found") : { data: t, length: t.length, eof: true };
        }
        case "os_fs_write":
          if (a.overwrite === false && pcFiles.has(path)) return fail("exists", "exists");
          pcFiles.set(path, String(a.data));
          return null;
        case "os_fs_trash":
        case "os_fs_delete":
          if (!pcFiles.delete(path)) return fail("not found", "not_found");
          return null;
      }
    }
    return base.send(cmd, a);
  };
  const t: Transport = { send, listen: (fn) => base.listen(fn) };
  return createBos(t, "os");
}

let root: Root | undefined;
let el: HTMLDivElement | undefined;
const settle = async (n = 12) => {
  for (let i = 0; i < n; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};
const text = () => document.body.textContent ?? "";
async function open(bos: ReturnType<typeof createBos>) {
  location.hash = "#view=agenda&date=2026-12-14&now=2026-12-14T08:00";
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(<App bos={bos} />));
  await settle();
}

beforeAll(() => Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => ANDROID }));
afterAll(() => Object.defineProperty(Object.getPrototypeOf(navigator), "userAgent", realUa));
afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = undefined;
  document.body.innerHTML = "";
});

describe("calendar on a phone paired with a PC", () => {
  it("shows the PC's events, and copies the phone's own events to the PC once with their ids", async () => {
    const pcFiles = new Map([[`${DIR}/w1.json`, JSON.stringify(rec("w1", "Staples Work", "2026-12-14T10:00", "2026-12-14T14:00"))]]);
    const phoneStore = new Map<string, unknown>([["crud/events/p1", rec("p1", "Dentist", "2026-12-15T09:00", "2026-12-15T10:00")]]);
    await open(phoneOs({ pcFiles, phoneStore }));
    expect(text()).toContain("Staples Work");
    expect(text()).toContain("Dentist");
    expect(JSON.parse(pcFiles.get(`${DIR}/p1.json`)!)).toMatchObject({ id: "p1", title: "Dentist" });
    expect(pcFiles.has("Collections/events/collection.json")).toBe(true);
    expect(phoneStore.get(movedKey(PC))).toEqual(["p1"]);
    expect(phoneStore.has("crud/events/p1")).toBe(true);
    expect(text()).toContain("1 event from this phone copied to Desk PC");
  });

  it("an event deleted on the PC after the copy is not copied back", async () => {
    const pcFiles = new Map<string, string>();
    const phoneStore = new Map<string, unknown>([["crud/events/p1", rec("p1", "Dentist", "2026-12-15T09:00", "2026-12-15T10:00")]]);
    const bos = phoneOs({ pcFiles, phoneStore });
    expect(await moveToPc((c, a) => bos.call(c, a), { id: PC, label: "Desk PC" })).toBe(1);
    pcFiles.delete(`${DIR}/p1.json`);
    expect(await moveToPc((c, a) => bos.call(c, a), { id: PC, label: "Desk PC" })).toBe(0);
    expect(pcFiles.has(`${DIR}/p1.json`)).toBe(false);
  });

  it("a file already on the PC is left as it is", async () => {
    const pcFiles = new Map([[`${DIR}/p1.json`, JSON.stringify(rec("p1", "Edited on the PC", "2026-12-15T09:00", "2026-12-15T10:00"))]]);
    const phoneStore = new Map<string, unknown>([["crud/events/p1", rec("p1", "Dentist", "2026-12-15T09:00", "2026-12-15T10:00")]]);
    const bos = phoneOs({ pcFiles, phoneStore });
    expect(await moveToPc((c, a) => bos.call(c, a), { id: PC, label: "Desk PC" })).toBe(0);
    expect(pcFiles.get(`${DIR}/p1.json`)).toContain("Edited on the PC");
  });

  it("an event added on the phone is written on the PC", async () => {
    const pcFiles = new Map<string, string>();
    const bos = phoneOs({ pcFiles, phoneStore: new Map() });
    await open(bos);
    const { makeStore } = await import("../src/calendar");
    const store = makeStore((c, a) => bos.call(c, a), undefined, { pc: { id: PC, label: "Desk PC" } });
    const r = await store.create({ title: "Lunch", start: "2026-12-16T12:00", end: "2026-12-16T13:00" });
    expect(JSON.parse(pcFiles.get(`${DIR}/${r.id}.json`)!)).toMatchObject({ title: "Lunch" });
    expect(store.where).toBe("files: Collections/events");
  });

  it("a PC that cannot be reached leaves the phone on its own store, with a notice, and copies nothing", async () => {
    const pcFiles = new Map<string, string>();
    const phoneStore = new Map<string, unknown>([["crud/events/p1", rec("p1", "Dentist", "2026-12-15T09:00", "2026-12-15T10:00")]]);
    await open(phoneOs({ pcFiles, phoneStore, pcDown: true }));
    expect(text()).toContain("Dentist");
    expect(text()).toContain("Desk PC cannot be reached");
    expect(pcFiles.size).toBe(0);
    expect(phoneStore.has(movedKey(PC))).toBe(false);
  });

  it("a desktop with files of its own never asks for the PC root", async () => {
    const calls: string[] = [];
    await open(phoneOs({ pcFiles: new Map(), phoneStore: new Map(), desktop: true, calls }));
    expect(calls.some((c) => c.startsWith("os_fs_roots"))).toBe(false);
    expect(calls.some((c) => c.includes(PC))).toBe(false);
  });
});
