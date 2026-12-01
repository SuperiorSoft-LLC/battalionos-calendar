// SPDX-License-Identifier: Apache-2.0
// The app's three overlays: a modal dialog (forms), a popover next to what was clicked (an event's detail) and a stack
// of short notices. Each closes on Escape, keeps focus inside while open and gives it back on close.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { icons } from "../ext/calendar-view";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
}

function useFocusReturn(ref: React.RefObject<HTMLElement | null>, selector: string) {
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // The first match of the first selector that has one (a form's first field before its close button).
    const first = selector.split(",").map((q) => ref.current?.querySelector<HTMLElement>(q.trim())).find(Boolean) ?? ref.current;
    first?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Tab stays inside `root`. */
function trapTab(e: React.KeyboardEvent, root: HTMLElement | null) {
  if (e.key !== "Tab" || !root) return;
  const f = [...root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.hasAttribute("disabled"));
  if (!f.length) return;
  const first = f[0]!;
  const last = f[f.length - 1]!;
  if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
  else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
}

export function Modal({ title, subtitle, onClose, children, width = 520 }: { title: string; subtitle?: string; onClose(): void; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEscape(onClose);
  useFocusReturn(ref, "input:not([type=hidden]):not([type=checkbox]), select, textarea, button");
  return (
    <div className="cal-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cal-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} style={{ maxWidth: width }} onKeyDown={(e) => trapTab(e, ref.current)}>
        <div className="cal-modal-head">
          <div>
            <h2 className="cal-modal-title" id={titleId}>{title}</h2>
            {subtitle && <p className="cal-modal-sub">{subtitle}</p>}
          </div>
          <button type="button" className="cv-iconbtn" onClick={onClose} aria-label="Close"><icons.Close /></button>
        </div>
        <div className="cal-modal-body">{children}</div>
      </div>
    </div>
  );
}

/** A floating panel beside `anchor` (right of it when there is room, else left; clamped to the window). */
export function Popover({ anchor, onClose, label, children }: { anchor: DOMRect; onClose(): void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>();
  useEscape(onClose);
  useFocusReturn(ref, "button");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 8;
    let left = anchor.right + gap;
    let top = anchor.top;
    if (left + w > vw - gap) left = anchor.left - gap - w;
    if (left < gap) {
      // No room on either side (a narrow window or a wide block): below it, centred.
      left = Math.max(gap, Math.min(vw - w - gap, anchor.left + anchor.width / 2 - w / 2));
      top = anchor.bottom + gap;
      if (top + h > vh - gap) top = anchor.top - gap - h;
    }
    top = Math.max(gap, Math.min(top, vh - h - gap));
    setPos({ left, top });
  }, [anchor]);
  useEffect(() => {
    const off = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    // After the click that opened it.
    const t = setTimeout(() => document.addEventListener("pointerdown", off), 0);
    return () => (clearTimeout(t), document.removeEventListener("pointerdown", off));
  }, [onClose]);
  return (
    <div className="cal-popover" role="dialog" aria-label={label} ref={ref} style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden", left: 0, top: 0 }} onKeyDown={(e) => trapTab(e, ref.current)}>
      {children}
    </div>
  );
}

export interface Toast {
  id: number;
  text: string;
  tone?: "info" | "error";
  action?: { label: string; run(): void };
}

export function Toasts({ items, onDismiss }: { items: Toast[]; onDismiss(id: number): void }) {
  return (
    <div className="cal-toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={"cal-toast" + (t.tone === "error" ? " cal-toast-error" : "")}>
          <span className="cal-toast-text">{t.text}</span>
          {t.action && (
            <button type="button" className="cal-toast-action" onClick={() => (t.action!.run(), onDismiss(t.id))}>{t.action.label}</button>
          )}
          <button type="button" className="cv-iconbtn cal-toast-x" onClick={() => onDismiss(t.id)} aria-label="Dismiss"><icons.Close size={16} /></button>
        </div>
      ))}
    </div>
  );
}

export function useToasts(ttl = 5000) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = (id: number) => setItems((l) => l.filter((t) => t.id !== id));
  const push = (t: Omit<Toast, "id">) => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-3), { ...t, id }]);
    setTimeout(() => dismiss(id), t.tone === "error" ? ttl * 2 : ttl);
  };
  return { items, push, dismiss };
}
