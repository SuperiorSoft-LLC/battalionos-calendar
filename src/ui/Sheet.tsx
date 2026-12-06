// SPDX-License-Identifier: Apache-2.0
// A bottom sheet (CAL-PHONE-1): the phone's place for one event's detail, where the desktop uses a popover. A tap on the
// scrim or Escape closes it; focus goes in and comes back like the app's other overlays.
import { useEffect, useRef, type ReactNode } from "react";

export function Sheet({ label, onClose, children }: { label: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), onClose());
    document.addEventListener("keydown", key);
    return () => (document.removeEventListener("keydown", key), before?.focus?.({ preventScroll: true }));
  }, [onClose]);
  return (
    <div className="cp-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cp-sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref}>
        <span className="cp-sheet-grip" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
