// SPDX-License-Identifier: Apache-2.0
// Small line icons drawn for this module (24-unit box, round caps, currentColor). Decorative: aria-hidden.
import type { ReactNode } from "react";

function Icon({ size = 20, children }: { size?: number; children: ReactNode }) {
  return (
    <svg className="cv-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}
type P = { size?: number };
export const ArrowLeft = (p: P) => <Icon {...p}><path d="M19 12H5M11 18l-6-6 6-6" /></Icon>;
export const ArrowRight = (p: P) => <Icon {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Icon>;
export const ChevronLeft = (p: P) => <Icon {...p}><path d="M15 18l-6-6 6-6" /></Icon>;
export const ChevronRight = (p: P) => <Icon {...p}><path d="M9 6l6 6-6 6" /></Icon>;
export const ChevronDown = (p: P) => <Icon {...p}><path d="M6 9l6 6 6-6" /></Icon>;
export const Plus = (p: P) => <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>;
export const Close = (p: P) => <Icon {...p}><path d="M17 7L7 17M7 7l10 10" /></Icon>;
export const Dots = (p: P) => <Icon {...p}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Icon>;
export const CalendarIcon = (p: P) => <Icon {...p}><rect x="3.5" y="4.5" width="17" height="16" rx="2.5" /><path d="M3.5 9.5h17M8 2.75v3.5M16 2.75v3.5" /></Icon>;
export const Clock = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Icon>;
export const Bell = (p: P) => <Icon {...p}><path d="M6 16.5V11a6 6 0 1112 0v5.5l1.5 1.5h-15L6 16.5zM10 20.5a2 2 0 004 0" /></Icon>;
export const Repeat = (p: P) => <Icon {...p}><path d="M17 2.5l3 3-3 3M4 11.5v-1a5 5 0 015-5h11M7 21.5l-3-3 3-3M20 12.5v1a5 5 0 01-5 5H4" /></Icon>;
export const Pin = (p: P) => <Icon {...p}><path d="M12 21s-7-5.8-7-11.5a7 7 0 0114 0C19 15.2 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Icon>;
export const Pencil = (p: P) => <Icon {...p}><path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4zM13.5 6.5l4 4" /></Icon>;
export const Trash = (p: P) => <Icon {...p}><path d="M4 6.5h16M9.5 3.5h5M6.5 6.5l.8 12.2a2 2 0 002 1.8h5.4a2 2 0 002-1.8l.8-12.2M10 10.5v6M14 10.5v6" /></Icon>;
export const Notes = (p: P) => <Icon {...p}><path d="M5 6h14M5 10h14M5 14h9M5 18h6" /></Icon>;
export const Upload = (p: P) => <Icon {...p}><path d="M12 15V3.5M7 8.5l5-5 5 5M4 15v3a2.5 2.5 0 002.5 2.5h11A2.5 2.5 0 0020 18v-3" /></Icon>;
export const Download = (p: P) => <Icon {...p}><path d="M12 3.5V15M7 10l5 5 5-5M4 15v3a2.5 2.5 0 002.5 2.5h11A2.5 2.5 0 0020 18v-3" /></Icon>;
export const Check = (p: P) => <Icon {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Icon>;
