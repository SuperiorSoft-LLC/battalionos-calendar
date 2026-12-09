// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
// COLL-SYNC-10 / GAPS.md #14: the open calendar follows a write made outside the view (a synced change, an agent's write)
// through the store's watch, without reopening the calendar.
import { CollectionProvider } from "@battalion/crud";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { makeStore, events } from "../src/calendar";
import { EXT_KINDS } from "../src/ext/kinds";
import { useCalendar } from "../src/useCalendar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let el: HTMLDivElement | undefined;

afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = undefined;
  document.body.innerHTML = "";
});

/** The titles of the events the calendar's own hook holds. */
function Probe() {
  const m = useCalendar({ bos: undefined, settings: { hour12: true }, onSettings: () => {}, fixedNow: undefined });
  return <ul data-testid="titles">{m.records.map((r) => <li key={r.id}>{String(r.title)}</li>)}</ul>;
}

const pause = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));

describe("live store watch", () => {
  it("shows a write made outside the view without reopening it", async () => {
    const store = makeStore(undefined, undefined, "files");
    expect(store.watch).toBeTypeOf("function");
    el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () =>
      root!.render(
        <CollectionProvider collection={events} store={store} kinds={EXT_KINDS}>
          <Probe />
        </CollectionProvider>,
      ),
    );
    await pause(50);
    expect(el.querySelector('[data-testid="titles"]')?.textContent ?? "").not.toContain("Written elsewhere");

    // The outside write: the watch fires, the debounce (150 ms) passes, and the list reloads.
    await act(async () => void (await store.create({ title: "Written elsewhere", start: "2026-12-10T09:00", end: "2026-12-10T10:00", allDay: false, color: "blue" })));
    await pause(400);
    expect(el.querySelector('[data-testid="titles"]')?.textContent).toContain("Written elsewhere");
  });
});
