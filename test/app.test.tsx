// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
// The app on a memory store with a fixed clock: the sample month, the four views, create from a day click (the SDK's
// form, prefilled), the detail popover, edit and delete through the SDK, and the 24-hour setting.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../src/App";
import { sampleEvents } from "../src/calendar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no PointerEvent: a MouseEvent with a pointerId is what React's pointer handlers read.
if (typeof globalThis.PointerEvent === "undefined")
  (globalThis as { PointerEvent?: unknown }).PointerEvent = class extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  };

let root: Root | undefined;
let el: HTMLDivElement | undefined;
const settle = async (n = 6) => {
  for (let i = 0; i < n; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};
const $ = <E extends Element = HTMLElement>(sel: string) => document.querySelector<E>(sel);
const $$ = <E extends Element = HTMLElement>(sel: string) => [...document.querySelectorAll<E>(sel)];
const byText = (sel: string, text: string) => $$(sel).find((e) => e.textContent?.includes(text));
const click = async (e: Element | undefined | null) => {
  expect(e).toBeTruthy();
  await act(async () => void (e as HTMLElement).click());
  await settle();
};
const type = async (input: HTMLInputElement, value: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

async function open(hash: string, demo = true) {
  location.hash = demo ? hash + "&demo=1" : hash;
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(<App bos={undefined} />));
  await settle(10);
}

beforeEach(() => {
  history.replaceState(null, "", "/");
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = undefined;
  document.body.innerHTML = "";
});

describe("calendar app", () => {
  it("a fresh install starts empty: no sample events, an empty state with New event and Import .ics", async () => {
    await open("#view=month&date=2026-12-01&now=2026-12-01T09:05", false);
    expect($$(".cv-chip").length).toBe(0);
    const empty = $(".cal-empty");
    expect(empty?.textContent).toContain("No events yet");
    expect(byText(".cal-empty button", "New event")).toBeTruthy();
    expect(byText(".cal-empty button", "Import .ics")).toBeTruthy();
    // closed and opened again: the first launch must not have seeded anything
    act(() => root!.unmount());
    el!.remove();
    await open("#view=month&date=2026-12-01&now=2026-12-01T09:05", false);
    expect($$(".cv-chip").length).toBe(0);
    expect($(".cal-empty")).toBeTruthy();
  });

  it("seeds a lived-in month: 15+ events of every kind", () => {
    const s = sampleEvents();
    expect(s.length).toBeGreaterThanOrEqual(15);
    expect(s.some((v) => v.rrule)).toBe(true);
    expect(s.some((v) => v.allDay && v.end !== v.start)).toBe(true);
    expect(s.some((v) => v.allDay && v.end === v.start)).toBe(true);
  });

  it("month view: title, chips, a bar across days, '+N more', and a day click opens the prefilled form", async () => {
    await open("#view=month&date=2026-12-01&now=2026-12-01T09:05");
    expect($(".cv-head-title")!.textContent).toBe("December 2026");
    expect($$(".cv-chip").length).toBeGreaterThan(30);
    expect(byText(".cv-chip-bar", "Design conference")).toBeTruthy();
    expect(byText(".cv-more", "more")!.textContent).toMatch(/^\+\d+ more$/);
    // An empty day: the SDK's create form, prefilled with that day, all day.
    const cell = $$(".cv-cell").find((c) => c.getAttribute("aria-label")?.startsWith("Saturday, December 12"));
    await click(cell);
    const dialog = $("[role=dialog]")!;
    expect(dialog.textContent).toContain("New event");
    expect(dialog.textContent).toContain("Saturday, December 12 · all day");
    expect(($('input[name="start"]') as HTMLInputElement).value).toBe("2026-12-12T00:00");
    expect(($('input[name="allDay"]') as HTMLInputElement).checked).toBe(true);
    await type($('input[name="title"]') as HTMLInputElement, "Board games");
    await click(byText("button", "Save event"));
    expect($("[role=dialog]")).toBeNull();
    expect(byText(".cv-chip", "Board games")).toBeTruthy();
  });

  it("the form refuses an end before the start, on the end field", async () => {
    await open("#view=week&date=2026-12-01&now=2026-12-01T09:05");
    await click(byText(".cv-btn-primary", "Add event"));
    await type($('input[name="title"]') as HTMLInputElement, "Backwards");
    await type($('input[name="end"]') as HTMLInputElement, "2026-12-01T08:00");
    await click(byText("button", "Save event"));
    expect($('[data-field="end"] .bcrud-error-line')!.textContent).toMatch(/must not be before/);
  });

  it("event popover: details, then edit and delete through the SDK", async () => {
    await open("#view=week&date=2026-12-01&now=2026-12-01T09:05");
    const block = byText(".cv-block", "Design review")!;
    // A click without a move opens it (pointer down + up on the grid).
    await act(async () => {
      block.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, clientX: 10, clientY: 10 }));
      $(".cv-tg-cols")!.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, clientX: 10, clientY: 10 }));
    });
    await settle();
    const pop = $(".cal-popover")!;
    expect(pop.textContent).toContain("Design review");
    expect(pop.textContent).toContain("10:00 AM – 11:00 AM");
    expect(pop.textContent).toContain("Room 4B");
    expect(pop.textContent).toContain("10 minutes before");
    await click(pop.querySelector('[aria-label="Edit event"]'));
    expect($("[role=dialog]")!.textContent).toContain("Edit event");
    const title = $('input[name="title"]') as HTMLInputElement;
    expect(title.value).toBe("Design review");
    await type(title, "Design review v2");
    await click(byText("button", "Save changes"));
    expect(byText(".cv-block", "Design review v2")).toBeTruthy();
    // Delete from the day view's side panel.
    await click(byText(".cv-btn-select", "Week view"));
    await click(byText(".cv-menu-item", "Day view"));
    await act(async () => {
      const b = byText(".cv-block", "Design review v2")!;
      b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 2, clientX: 5, clientY: 5 }));
      $(".cv-tg-cols")!.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 2, clientX: 5, clientY: 5 }));
    });
    await settle();
    expect($(".cv-aside .cal-detail")!.textContent).toContain("Design review v2");
    await click($(".cv-aside [aria-label='Delete event']"));
    expect($("[role=dialog]")!.textContent).toContain("Delete “Design review v2”?");
    await click(byText("button", "Delete event"));
    expect(byText(".cv-block", "Design review v2")).toBeUndefined();
  });

  it("repeating events show in every view; agenda groups by day; 24-hour time", async () => {
    await open("#view=agenda&date=2026-12-01&now=2026-12-01T09:05");
    const standups = $$(".cv-ag-item").filter((b) => b.textContent?.includes("Daily standup"));
    expect(standups).toHaveLength(23);
    expect(standups[0]!.textContent).toContain("9:00 AM – 9:15 AM");
    await click($("[aria-label='Calendar options']"));
    await click(byText(".cv-menu-item", "24-hour time"));
    expect($$(".cv-ag-item").find((b) => b.textContent?.includes("Daily standup"))!.textContent).toContain("09:00 – 09:15");
    await click(byText(".cv-btn-select", "Agenda view"));
    await click(byText(".cv-menu-item", "Week view"));
    expect($$(".cv-block").filter((b) => b.textContent?.includes("Daily standup"))).toHaveLength(4); // Tue-Fri: the series starts on Dec 1
    expect($(".cv-now-label")!.textContent).toBe("09:05");
  });

  it("week view: the current-time line is on today's grid; prev / next / today move the range", async () => {
    await open("#view=week&date=2026-12-01&now=2026-12-01T09:05");
    expect($(".cv-now")).toBeTruthy();
    expect($(".cv-head-sub")!.textContent).toBe("Nov 29, 2026 – Dec 5, 2026");
    await click($("[aria-label='Next week']"));
    expect($(".cv-head-sub")!.textContent).toBe("Dec 6, 2026 – Dec 12, 2026");
    expect($(".cv-now")).toBeNull();
    await click(byText(".cv-btngroup .cv-btn", "Today"));
    expect($(".cv-head-sub")!.textContent).toBe("Nov 29, 2026 – Dec 5, 2026");
  });
});

describe("CAL-2: prev / next leave today", () => {
  const tile = () => $(".cv-datetile")!.textContent;
  const todayBtn = () => byText(".cv-btngroup .cv-btn", "Today")!;
  it("the date tile, title and Today button follow the shown period in month, week and day", async () => {
    await open("#now=2026-12-01T10:00&view=month");
    expect(tile()).toBe("DEC1");
    expect(todayBtn().getAttribute("aria-pressed")).toBe("true");
    await click($('[aria-label="Next month"]'));
    expect($(".cv-head-title")!.textContent).toBe("January 2027");
    expect(tile()).toBe("JAN1");
    expect(todayBtn().getAttribute("aria-pressed")).toBe("false");
    await click($('[aria-label="Next month"]'));
    expect($(".cv-head-title")!.textContent).toBe("February 2027");
    await click($('[aria-label="Previous month"]'));
    await click($('[aria-label="Previous month"]'));
    expect(todayBtn().getAttribute("aria-pressed")).toBe("true");
    for (const [v, n] of [["week", "Next week"], ["day", "Next day"]] as const) {
      await click(todayBtn());
      await act(async () => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: v[0], bubbles: true })));
      await settle();
      expect(todayBtn().getAttribute("aria-pressed")).toBe("true");
      await click($(`[aria-label="${n}"]`));
      await click($(`[aria-label="${n}"]`));
      expect(todayBtn().getAttribute("aria-pressed")).toBe("false");
      expect(tile()).not.toBe("DEC1");
      expect($(".cv-head-sub")!.textContent).not.toContain("Dec 1,");
    }
    await click($(".cv-datetile"));
    expect(tile()).toBe("DEC1");
  });
});
