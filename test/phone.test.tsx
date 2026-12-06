// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
// CAL-PHONE-1: the phone screen. The layout rule, then the app under an Android user agent on a memory store with a fixed
// clock: it starts empty, the month grid with dots and the picked day's list, the add button and the full-screen form, the
// event sheet with edit and delete, the Day and Agenda tabs (a week link shows the day), and a swipe to the next month.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { App } from "../src/App";
import { osHasFiles } from "../src/calendar";
import { layoutFor, PHONE_MAX_WIDTH } from "../src/layout";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
if (typeof globalThis.PointerEvent === "undefined")
  (globalThis as { PointerEvent?: unknown }).PointerEvent = class extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  };

const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36";
const realUa = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(navigator), "userAgent")!;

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
const day = (label: string) => $$(".cp-day").find((c) => c.getAttribute("aria-label")?.startsWith(label));

async function open(hash: string, demo = true) {
  location.hash = demo ? hash + "&demo=1" : hash;
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(<App bos={undefined} />));
  await settle(10);
}

beforeAll(() => Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => ANDROID }));
afterAll(() => Object.defineProperty(Object.getPrototypeOf(navigator), "userAgent", realUa));
beforeEach(() => history.replaceState(null, "", "/"));
afterEach(() => {
  if (root) act(() => root!.unmount());
  el?.remove();
  root = undefined;
  document.body.innerHTML = "";
});

describe("layoutFor", () => {
  it("a phone or Fold user agent is a phone at any width; a desktop is a phone only when narrow", () => {
    expect(layoutFor(ANDROID, 360)).toBe("phone");
    expect(layoutFor(ANDROID, 840)).toBe("phone");
    expect(layoutFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 390)).toBe("phone");
    expect(layoutFor("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0", 1180)).toBe("desktop");
    expect(layoutFor("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0", PHONE_MAX_WIDTH - 1)).toBe("phone");
    expect(layoutFor("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0", 0)).toBe("desktop");
  });
});

describe("calendar on a phone", () => {
  it("starts empty: the phone screen, no sample events, the empty notice", async () => {
    await open("#view=month&date=2026-12-08&now=2026-12-08T09:05", false);
    expect($(".cal-phone")).toBeTruthy();
    expect($(".cv-header")).toBeNull();
    expect($$(".cp-dot")).toHaveLength(0);
    expect($(".cal-empty")!.textContent).toContain("No events yet");
    expect($(".cp-daylist")!.textContent).toContain("Nothing planned.");
  });

  it("month: dots on days with events, the picked day listed; a tap picks another day", async () => {
    await open("#view=month&date=2026-12-08&now=2026-12-08T09:05");
    expect($(".cp-title")!.textContent).toBe("December 2026");
    expect($("[role=tab][aria-selected=true]")!.textContent).toBe("Month");
    expect(day("Tuesday, December 8")!.querySelectorAll(".cp-dot").length).toBeGreaterThan(0);
    expect(day("Tuesday, December 8")!.getAttribute("aria-selected")).toBe("true");
    expect($(".cp-daylist-title")!.textContent).toBe("Tuesday, December 8");
    expect(byText(".cp-row", "Design review")!.textContent).toContain("10:00 AM");
    await click(day("Wednesday, December 9"));
    expect($(".cp-daylist-title")!.textContent).toBe("Wednesday, December 9");
    expect(byText(".cp-row", "Design review")).toBeUndefined();
  });

  it("the add button opens the full-screen form; the saved event shows in the day's list", async () => {
    await open("#view=month&date=2026-12-12&now=2026-12-08T09:05");
    await click($(".cp-fab"));
    const dialog = $("[role=dialog]")!;
    expect(dialog.textContent).toContain("New event");
    expect(dialog.textContent).toContain("Saturday, December 12");
    expect(($('input[name="start"]') as HTMLInputElement).value).toBe("2026-12-12T09:00");
    await type($('input[name="title"]') as HTMLInputElement, "Shift at the store");
    await click(byText("button", "Save event"));
    expect($("[role=dialog]")).toBeNull();
    expect(byText(".cp-row", "Shift at the store")).toBeTruthy();
  });

  it("an event opens in a sheet; edit and delete from it", async () => {
    await open("#view=month&date=2026-12-08&now=2026-12-08T09:05");
    await click(byText(".cp-row", "Design review"));
    const sheet = $(".cp-sheet")!;
    expect(sheet.getAttribute("role")).toBe("dialog");
    expect(sheet.textContent).toContain("10:00 AM – 11:00 AM");
    await click(sheet.querySelector('[aria-label="Edit event"]'));
    expect($(".cp-sheet")).toBeNull();
    await type($('input[name="title"]') as HTMLInputElement, "Design review v2");
    await click(byText("button", "Save changes"));
    expect(byText(".cp-row", "Design review v2")).toBeTruthy();
    await click(byText(".cp-row", "Design review v2"));
    await click($(".cp-sheet [aria-label='Delete event']"));
    expect($("[role=dialog]")!.textContent).toContain("Delete “Design review v2”?");
    await click(byText("button", "Delete event"));
    expect(byText(".cp-row", "Design review v2")).toBeUndefined();
    expect(byText(".cp-row", "Team lunch")).toBeTruthy();
  });

  it("Day and Agenda tabs; a week link shows its day; prev / next step by the tab's period", async () => {
    await open("#view=week&date=2026-12-08&now=2026-12-08T09:05");
    expect($("[role=tab][aria-selected=true]")!.textContent).toBe("Day");
    expect($(".cv-view-day")).toBeTruthy();
    expect($(".cp-title")!.textContent).toBe("Tue, Dec 8");
    expect(byText(".cv-block", "Design review")).toBeTruthy();
    await click($("[aria-label='Next day']"));
    expect($(".cp-title")!.textContent).toBe("Wed, Dec 9");
    await click(byText("[role=tab]", "Agenda"));
    expect($(".cv-agenda")).toBeTruthy();
    expect($$(".cv-ag-item").filter((b) => b.textContent?.includes("Daily standup")).length).toBeGreaterThan(10);
    await click(byText("[role=tab]", "Month"));
    await click($("[aria-label='Next month']"));
    expect($(".cp-title")!.textContent).toBe("January 2027");
    await click(byText(".cp-today", "Today"));
    expect($(".cp-title")!.textContent).toBe("December 2026");
  });

  it("a sideways swipe on the month changes it; an up-down one does not", async () => {
    await open("#view=month&date=2026-12-08&now=2026-12-08T09:05");
    const grid = $(".cp-month")!;
    const swipe = async (x0: number, x1: number, y0 = 100, y1 = 100) =>
      act(async () => {
        grid.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: x0, clientY: y0 }));
        grid.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: x1, clientY: y1 }));
      });
    await swipe(300, 100);
    await settle();
    expect($(".cp-title")!.textContent).toBe("January 2027");
    await swipe(100, 300);
    await settle();
    expect($(".cp-title")!.textContent).toBe("December 2026");
    await swipe(100, 160, 50, 300);
    await settle();
    expect($(".cp-title")!.textContent).toBe("December 2026");
  });
});

describe("osHasFiles", () => {
  it("an OS that answers 'not available' to file calls (the phone OS) has none; any other answer means it has them", async () => {
    const answer = (fn: () => unknown) => (cmd: string) => (expect(cmd).toBe("os_fs_stat"), Promise.resolve().then(fn));
    expect(await osHasFiles(answer(() => ({ kind: "dir" })))).toBe(true);
    expect(await osHasFiles(answer(() => { throw new Error("file calls are not available on this device yet"); }))).toBe(false);
    expect(await osHasFiles(answer(() => { throw Object.assign(new Error("refused"), { code: "not_available" }); }))).toBe(false);
    expect(await osHasFiles(answer(() => { throw Object.assign(new Error("no such folder"), { code: "not_found" }); }))).toBe(true);
  });
});
