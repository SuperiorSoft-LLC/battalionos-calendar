# battalion-calendar

A calendar app for BattalionOS on `@battalion/crud` as it is (vendored unchanged in `vendor/crud`, the app api in
`vendor/app-api`). Month, week, day and agenda views; create from a click on a day or a time slot; a detail popover with
edit and delete; drag to move and drag the bottom edge to resize (week, day); repeating events (rrule); .ics import and
export (ical.js); a 12h / 24h setting; reminders through the OS's notices while the app runs. Light and dark follow the
OS theme (`os_theme` through `followOsTheme`), or the browser's outside the OS.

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

Storage: under the OS, `fsStore` (shared `Collections/events`, one JSON file per event, the definition kept beside them).
In a plain browser, `appStore` (the local backend keeps its files only in memory, its app store in localStorage).

Keyboard: `M` `W` `D` `A` switch views, `T` today, `←` `→` step, `N` new event, `Esc` closes a popover or dialog.

The page's hash keeps the place: `#view=week&date=2026-12-01`. `&now=2026-12-01T09:05` fixes the clock (tests, screenshots).

What @battalion/crud does not have yet, and how this app covers it: [GAPS.md](GAPS.md).
