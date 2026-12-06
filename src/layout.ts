// SPDX-License-Identifier: Apache-2.0
// CAL-PHONE-1: which screen the calendar draws, decided in this one place. The OS tells an app's page nothing about the
// device (GAPS.md #12), so the rule is the OS shell's own fallback (phone.ts `layoutFor`): an Android or iPhone user agent is
// a phone (a Fold folded or open too); and a desktop window narrower than PHONE_MAX_WIDTH gets the phone screen. The rest of the app holds no device checks: App picks `Calendar` or `CalendarPhone` from this and that is all.
import { useEffect, useState } from "react";

export type Layout = "desktop" | "phone";

/** Below this many CSS pixels wide a desktop window gets the phone screen too (the desktop grid needs more room than that).
 *  A phone or a Fold (about 360 folded, about 840 open) is a phone by its user agent at any width. */
export const PHONE_MAX_WIDTH = 600;

export function layoutFor(userAgent: string, width: number): Layout {
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return "phone";
  return width > 0 && width < PHONE_MAX_WIDTH ? "phone" : "desktop";
}

/** The layout now, and again whenever the window is resized (a Fold opened or closed, a desktop window narrowed). */
export function useLayout(): Layout {
  const read = () => (typeof window === "undefined" ? "desktop" : layoutFor(navigator.userAgent, window.innerWidth));
  const [layout, setLayout] = useState<Layout>(read);
  useEffect(() => {
    const on = () => setLayout(read());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return layout;
}
