# battalion-calendar

A calendar app for BattalionOS on `@battalion/crud` as it is (vendored unchanged in `vendor/crud`, the app api in
`vendor/app-api`). Month, week, day and agenda views; create from a click on a day or a time slot; a detail popover with
edit and delete; drag to move and drag the bottom edge to resize (week, day); repeating events (rrule); .ics import and
export (ical.js); a 12h / 24h setting; reminders through the OS's notices while the app runs. Light and dark follow the
OS theme (`os_theme` through `followOsTheme`), or the browser's outside the OS.

On a phone (BattalionOS Android, or any window under 600px wide) the app draws its phone screen (CAL-PHONE-1): Month (a
compact grid with event dots and the picked day's list; swipe for the next month), Day and Agenda tabs, a round add button,
events in a bottom sheet and full-screen forms. The package carries the `android-aarch64` platform; the page is the same
everywhere and `src/layout.ts` picks the screen. On a phone paired with the PC (CAL-SYNC-1, needs a
BattalionOS that serves the paired PC as a file root) the phone shows and edits the PC's own `Collections/events`, so both
show one calendar; events kept on the phone before are copied to the PC once. Without it: Export .ics on the PC, Import
.ics (or open the file with Calendar) on the phone (GAPS.md #13).

    pnpm install
    pnpm test && pnpm typecheck
    pnpm dev        # a browser, on the SDK's local backend (events kept in its app store, i.e. localStorage)
    pnpm build      # dist-app/ (app.json + ui/): install it into BattalionOS like any app

Where things are:

| Path | What |
|---|---|
| `src/ext/calendar-view/` | The grid, generic: any records plus a field mapping (`FieldMap`: start, end, allDay, title, color, rule). No app words inside; it could move into the SDK. `model.ts` (spans, repeat expansion, ranges), `layout.ts` (overlap columns, day lanes), the views and `calendar-view.css` (all `--cv-*` tokens, light and dark). |
| `src/ext/kinds.tsx` | Field kinds added through the SDK's own `kinds` seam: `datetime`, `swatch`, `repeat`. |
| `src/ext/ordered.ts` | A store wrapper: end not before start (refused on the field, as the SDK's forms show it). |
| `src/ext/ics.ts` | .ics in and out for any records through a mapping; loaded only when used (its own chunk). |
| `src/ext/reminders.ts` | Reminder timers while the app is open. |
| `src/calendar.ts` | The calendar's own rules: the `events` definition (`events.collection.json`), the mapping, what a save tidies, the sample month. |
| `src/App.tsx`, `src/ui/` | The app: navigation, popover, dialogs (the SDK's CreateView / EditView / DeleteView), menu, notices. |
| `src/useCalendar.ts` | The one owner of the calendar's state and actions; both screens read it. |
| `src/CalendarScreen.tsx`, `src/CalendarScreen.phone.tsx`, `src/layout.ts` | The desktop screen, its phone sibling (`src/ui/PhoneMonth.tsx`, `src/ui/Sheet.tsx`, `src/phone.css`), and the one place that picks between them. |

Storage: under the OS, `fsStore` (shared `Collections/events`, one JSON file per event, the definition kept beside them).
In a plain browser, `appStore` (the local backend keeps its files only in memory, its app store in localStorage).

Keyboard: `M` `W` `D` `A` switch views, `T` today, `←` `→` step, `N` new event, `Esc` closes a popover or dialog.

The page's hash keeps the place: `#view=week&date=2026-12-01`. `&now=2026-12-01T09:05` fixes the clock (tests, screenshots).

What @battalion/crud does not have yet, and how this app covers it: [GAPS.md](GAPS.md).
