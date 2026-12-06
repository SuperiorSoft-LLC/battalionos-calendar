// SPDX-License-Identifier: Apache-2.0
// @vitest-environment jsdom
// CAL-AGENT-1: the actions an agent asks the calendar for through the OS: add (all or nothing), list a range, update, delete,
// on the calendar's own store rules; and the OPEN calendar shows events an agent adds, without a reopen.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { createBos, localTransport, type ActionCall, type ActionDoneArgs, type Transport } from "@battalionos/app-api";
import { agentActions, overlaps } from "../src/agentActions";
import { App } from "../src/App";
import { makeStore } from "../src/calendar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shifts = [
  { title: "Shift A", start: "2026-12-02T09:00", end: "2026-12-02T17:00" },
  { title: "Shift B", start: "2026-12-03T09:00", end: "2026-12-03T17:00" },
  { title: "Shift C", start: "2026-12-04T13:00", end: "2026-12-04T21:00" },
];

function setup() {
  const store = makeStore(undefined, undefined);
  let changes = 0;
  return { store, h: agentActions(store, () => changes++), changes: () => changes };
}

describe("agent actions", () => {
  it("events.add adds every event of one request and reports them", async () => {
    const { store, h, changes } = setup();
    const r = (await h["events.add"]!({ events: shifts })) as { added: { id: string; title: string }[] };
    expect(r.added.map((e) => e.title)).toEqual(["Shift A", "Shift B", "Shift C"]);
    expect((await store.list()).records).toHaveLength(3);
    expect(changes()).toBe(1);
  });

  it("events.add is all or nothing: one bad event (end before start) leaves none behind", async () => {
    const { store, h } = setup();
    const bad = [...shifts.slice(0, 2), { title: "Wrong", start: "2026-12-05T17:00", end: "2026-12-05T09:00" }];
    await expect(h["events.add"]!({ events: bad })).rejects.toThrow(/event #3 was refused.*nothing was added/);
    expect((await store.list()).records).toHaveLength(0);
    await expect(h["events.add"]!({ events: [] })).rejects.toThrow(/non-empty list/);
    await expect(h["events.add"]!(null)).rejects.toThrow(/object/);
  });

  it("events.list returns the events overlapping a range, by start", async () => {
    const { h } = setup();
    await h["events.add"]!({ events: [...shifts].reverse() });
    const all = (await h["events.list"]!(undefined)) as { title: string }[];
    expect(all.map((e) => e.title)).toEqual(["Shift A", "Shift B", "Shift C"]);
    const two = (await h["events.list"]!({ from: "2026-12-03", to: "2026-12-04" })) as { title: string }[];
    expect(two.map((e) => e.title)).toEqual(["Shift B", "Shift C"]);
    expect(overlaps({ id: "x", start: "2026-12-04T23:00", end: "2026-12-05T01:00" } as never, "2026-12-05")).toBe(true);
  });

  it("events.update merges values into the event; events.delete removes the named events", async () => {
    const { store, h } = setup();
    const { added } = (await h["events.add"]!({ events: shifts })) as { added: { id: string }[] };
    const u = (await h["events.update"]!({ updates: [{ id: added[0]!.id, values: { title: "Shift A (late)", start: "2026-12-02T11:00", end: "2026-12-02T19:00" } }] })) as { updated: { title: string; start: string }[] };
    expect(u.updated[0]).toMatchObject({ title: "Shift A (late)", start: "2026-12-02T11:00" });
    await expect(h["events.update"]!({ updates: [{ id: "nope", values: {} }] })).rejects.toThrow(/no event 'nope'/);
    await expect(h["events.delete"]!({ ids: [added[1]!.id, "nope"] })).rejects.toThrow(/nothing was deleted/);
    expect((await store.list()).records).toHaveLength(3);
    expect(await h["events.delete"]!({ ids: [added[1]!.id] })).toEqual({ deleted: [added[1]!.id] });
    expect((await store.list()).records).toHaveLength(2);
  });
});

describe("the open calendar", () => {
  let root: Root | undefined;
  let el: HTMLDivElement | undefined;
  afterEach(() => {
    if (root) act(() => root!.unmount());
    el?.remove();
    root = undefined;
  });
  const settle = async (n = 10) => {
    for (let i = 0; i < n; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  };

  it("shows the events an agent adds while it is open, without a reopen", async () => {
    // The local backend with a way to raise the OS's `os_app_action` event, as the OS does when a call is approved.
    const queue: ActionCall[] = [];
    const answers: ActionDoneArgs[] = [];
    const base = localTransport({ actions: queue, onActionDone: (d) => answers.push(d) });
    const listeners = new Set<(m: Record<string, unknown>) => void>();
    const t: Transport = { send: (c, a) => base.send(c, a), listen: (fn) => (listeners.add(fn), base.listen(fn), () => void listeners.delete(fn)) };
    const bos = createBos(t, "local");
    location.hash = "#view=month&date=2026-12-01&now=2026-12-01T09:05";
    el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () => root!.render(<App bos={bos} />));
    await settle();
    const chips = () => [...document.querySelectorAll(".cv-chip")].map((c) => c.textContent ?? "");
    expect(chips().some((c) => c.includes("Shift A"))).toBe(false);
    queue.push({ rid: "r1", action: "events.add", args: { events: shifts } });
    await act(async () => listeners.forEach((l) => l({ bos: 1, event: "os_app_action" })));
    await settle();
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({ rid: "r1", ok: true });
    for (const s of ["Shift A", "Shift B", "Shift C"]) expect(chips().some((c) => c.includes(s)), s).toBe(true);
  });
});
