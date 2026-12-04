# What a calendar needs that @battalion/crud does not have (CAL-1)

The SDK source is vendored unchanged (`vendor/crud`, sha256 of every file in `vendor/crud/VENDORED.md`, checked at
vendoring: all OK). Every missing piece is built here, in `src/ext/` with no calendar words in the generic parts, so it
can move into the SDK later.

| # | Gap | How the app covers it | SDK later? |
|---|---|---|---|
| 1 | **A calendar / time-grid view** of a collection | `src/ext/calendar-view`: `<CalendarView records fields={FieldMap}>` with month, week, day and agenda, a header, a mini month; pure layout (`columnLayout`, `laneLayout`) unit-tested. Drag and resize call back `onMove(occ, start, end)`; the app decides what that writes. | **Yes**: a `CalendarView` beside `TableView`, driven by the same `FieldMap`. |
| 2 | **Date and time field** (`date` is a day only) | `datetime` kind: `"YYYY-MM-DDTHH:mm"`, local wall-clock (floating) time, a `datetime-local` input. | **Yes**, a built-in kind. Zoned times (an instant plus a zone) are a separate decision. |
| 3 | **Colour picker** | `swatch` kind: the `select` check and options, drawn as coloured swatches. | Yes, as a select `display: "swatches"` option. |
| 4 | **Repeat rule** | `repeat` kind: presets in a picker, a custom RRULE only under "Custom…"; each rule part is checked before rrule parses it. Expansion is in `model.ts` (`occurrences`). | Yes, with the grid. |
| 5 | **Cross-field rule** (end not before start) | `withOrder(store, c, {pairs})` refuses with `StoreError("invalid", fields)`, so the SDK's forms show it on the field; `beforeWrite` tidies all-day events. | **Yes**: a collection-level `rules` / `beforeWrite` (BLOG-1 GAPS #7 asked for the same hook). |
| 6 | **Select's empty choice label** is fixed ("(none)") | Left as it is: the Reminder field shows "(none)". | Yes: a `placeholder` / `emptyLabel` option on select. |
| 7 | **Reminders when the app is closed** | **Not available.** Reminders fire through `bos.notify` (`notifications` permission) only while the app's page is open (timers in `src/ext/reminders.ts`, a 5-minute grace on open). The OS has no scheduled-notification call, and an app has no background part. Outside the OS: the browser's `Notification` when already allowed, and an in-app notice. | Needs an OS call (`os_notify_at` or a background task); not an SDK change. |
| 8 | **Editing one showing of a repeating event** | Edit, drag and delete apply to the whole series (the popover says so). .ics import skips `RECURRENCE-ID` overrides; `EXDATE` is not kept. | With #4: exceptions as a list field. |
| 9 | **Plain-browser persistence over files** | The local backend of `@battalionos/app-api` keeps its file tree in memory (only its app store goes to `localStorage`), so outside the OS the app uses `appStore`; under the OS, `fsStore` (shared files). | App-api: persist the local file tree too, so one store works in both. |
| 10 | **A form inside a dialog** | The SDK views are cards; the app draws its own dialog and popover (`src/ui/overlays.tsx`) and skins the SDK classes through its `--bcrud-*` variables plus a few `.cal-modal .bcrud-*` rules. | Maybe: a `layout="dialog"` or a `columns` option on CreateView / EditView. |
| 12 | **A page cannot ask the OS what device it is on** (CAL-PHONE-1) | The OS shell picks its phone views from the host's platform (`os_window_info`), but an app's page gets no platform or form factor. `src/layout.ts` uses the shell's own fallback (an Android / iPhone user agent is a phone) plus a narrow-window rule, in that one file; `App.tsx` picks `CalendarScreen` or `CalendarScreen.phone` from it. One package serves every platform (`bos-pack` writes the same zip for each), so the choice cannot be made at build time. | OS: expose the platform or form factor to pages (app-api), or let a manifest name a per-platform `ui.entry`. |
| 13 | **Moving events between the PC and the phone** (CAL-PHONE-1) | Not live. Export .ics on the PC (Options > Export .ics: `Calendar/calendar-<date>.ics` in the OS files), get the file to the phone, then Import .ics in the phone's Calendar, or open the file with Calendar (app.json `fileTypes` declares `.ics`; `onOpenFile` imports it). .ics keeps title, times, all day, repeat, place, notes, colour and reminder (`test/ics.test.ts`), so no separate JSON bundle is needed. | OS gap, planned: DEVICE-LINK-1, or the abstract collection sync of BLOG-SYNC-1 (ticket c0fc7ac7), which would serve `Collections/events` too. Not built into the OS here. |
| 14 | **Reminders on the phone when Calendar is closed** (CAL-PHONE-1) | Same as #7: on the phone OS a reminder is an Android notification (`notifications` permission, `bos.notify`) only while the app's page is open. | Same OS call as #7 (`os_notify_at` or a background task), which on Android maps to an alarm. |
| 11 | **Using the prebuilt bundle from React code** | Same as BLOG-1 #12: the source is vendored and compiled with the app's React. | Same decision as BLOG-1. |

Tests: `test/recurrence.test.ts` (spans, repeat expansion, rule checks, ranges), `test/layout.test.ts` (overlapping
events in a day, lanes across days, "+N more"), `test/ics.test.ts` (round trip of every sample event, files from other
calendars), `test/app.test.tsx` (the app on a memory store: views, prefilled create, the end-before-start refusal,
popover, edit, delete, 24h, prev/next/today).
