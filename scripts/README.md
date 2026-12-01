# Proof scripts (headless Chromium, playwright-core)

Not part of the app or its build. Run them from a folder that has `playwright-core` and `pngjs` installed
(`npm i playwright-core pngjs`), with the built page served (`pnpm build && npx vite preview --port 5191`):

- `proof-reference.mjs`: the reference screenshots (the public demo page, light; dark through its `dark-mode` class).
- `proof-views.mjs <outdir>`: month, week, day and agenda in light and dark at 1128x912 with a fixed clock, and the
  side-by-side images (reference left, ours right).
- `proof-features.mjs`: slot-click create form, popover, a repeating series, drag move and resize with the pointer,
  .ics export opened as text and re-imported, the 420px month, 24h, delete confirm, the edit form in dark.

They write to `C:\Users\antho\infantry-proof\cal-1\`.
