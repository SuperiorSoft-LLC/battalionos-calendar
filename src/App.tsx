// SPDX-License-Identifier: Apache-2.0
// The calendar app: the `events` collection (@battalion/crud) drawn by the generic grid (src/ext/calendar-view).
// The SDK does the forms (create, edit), the delete confirm, the field checks and the storage. This file opens the store and
// the settings, then draws one screen: the desktop one (CalendarScreen.tsx) or its phone sibling (CalendarScreen.phone.tsx), picked
// once here from the layout (layout.ts). Both read the same state (useCalendar.ts).
import { CollectionProvider } from "@battalion/crud";
import type { Bos } from "@battalionos/app-api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar } from "./CalendarScreen";
import { CalendarPhone } from "./CalendarScreen.phone";
import { events, keepDefinition, makeStore, seedIfEmpty } from "./calendar";
import { icons } from "./ext/calendar-view";
import { EXT_KINDS } from "./ext/kinds";
import { useLayout } from "./layout";
import { readHash, type Settings } from "./useCalendar";

export type { Settings } from "./useCalendar";

const SETTINGS_KEY = "settings";
const defaultHour12 = () => {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 !== false;
  } catch {
    return true;
  }
};

export function App({ bos }: { bos: Bos | undefined }) {
  const store = useMemo(() => makeStore(bos ? (c, a) => bos.call(c, a) : undefined, bos ? (fn) => bos.onEvent(fn) : undefined, bos?.backend === "os" ? "files" : "app"), [bos]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [settings, setSettings] = useState<Settings>({ hour12: defaultHour12() });
  const fixedNow = useMemo(() => readHash().now, []);
  // A fresh install starts empty. The sample month is only for a dev build with #demo=1 (never in the shipped dist).
  const demo = useMemo(() => readHash().demo, []);
  const layout = useLayout();

  useEffect(() => {
    let live = true;
    (async () => {
      if (bos?.backend === "os") await keepDefinition((c, a) => bos.call(c, a));
      if (demo) await seedIfEmpty(store, fixedNow);
      const saved = await bos?.store.get<Partial<Settings>>(SETTINGS_KEY).catch(() => undefined);
      if (!live) return;
      if (saved && typeof saved.hour12 === "boolean") setSettings((s) => ({ ...s, hour12: saved.hour12! }));
      setReady(true);
    })().catch((e: Error) => live && setFailed(e.message));
    return () => {
      live = false;
    };
  }, [bos, store, fixedNow, demo]);

  const changeSettings = useCallback(
    (s: Settings) => {
      setSettings(s);
      void bos?.store.set(SETTINGS_KEY, s).catch(() => {});
    },
    [bos],
  );

  if (failed) return <div className="cal-state" role="alert"><icons.CalendarIcon size={28} /><p>The calendar could not open: {failed}</p></div>;
  if (!ready) return <div className="cal-state" aria-busy="true"><span className="cal-spinner" aria-hidden="true" /><p>Loading your calendar…</p></div>;
  const Screen = layout === "phone" ? CalendarPhone : Calendar;
  return (
    <CollectionProvider collection={events} store={store} kinds={EXT_KINDS}>
      <Screen bos={bos} settings={settings} onSettings={changeSettings} fixedNow={fixedNow} />
    </CollectionProvider>
  );
}
