// SPDX-License-Identifier: Apache-2.0
// A generic time grid for any records (no app words inside): see CalendarView.tsx. Candidate for the SDK (GAPS.md #1).
export * from "./model";
export * from "./layout";
export { CalendarView, useClock, type CalendarViewProps } from "./CalendarView";
export { CalendarHeader, VIEW_LABELS, type HeaderProps } from "./Header";
export { MiniMonth, AgendaView } from "./Agenda";
export * as icons from "./icons";
