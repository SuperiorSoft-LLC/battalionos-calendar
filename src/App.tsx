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
import { events, keepDefinition, makeStore, moveToPc, osHasFiles, pcReachable, pcRoot, seedIfEmpty, type Where } from "./calendar";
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
  // Where the events live: the shared files under the OS (Collections/events), else the app's own store. CAL-PHONE-1: an OS
  // that serves no file calls to pages (the phone OS today) gets the app store too; decided once, before the store opens.
  // CAL-SYNC-1: a phone paired with a PC uses the PC's files (one calendar on both); events kept on the phone before go there.
  const [where, setWhere] = useState<Where>();
  const [notice, setNotice] = useState<string>();
  const store = useMemo(() => where && makeStore(bos ? (c, a) => bos.call(c, a) : undefined, bos ? (fn) => bos.onEvent(fn) : undefined, where), [bos, where]);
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
      const call = bos ? (c: string, a?: Record<string, unknown>) => bos.call(c, a) : undefined;
      const files = !!call && bos?.backend === "os" && (await osHasFiles(call));
      if (files) await keepDefinition(call);
      // CAL-SYNC-1: no files here, but the OS offers a paired PC's: use them when the PC answers, else this phone's own store.
      const pc = !files && call && bos?.backend === "os" ? await pcRoot(call) : undefined;
      let at: Where = files ? "files" : "app";
      if (pc && call) {
        if (await pcReachable(call, pc)) {
          await keepDefinition(call, pc.id);
          const moved = await moveToPc(call, pc).catch(() => 0);
          at = { pc };
          if (live) setNotice(moved > 0 ? `${moved} event${moved === 1 ? "" : "s"} from this phone copied to ${pc.label}` : undefined);
        } else if (live) setNotice(`${pc.label} cannot be reached: showing the events kept on this phone (they go to the PC when it is back)`);
      }
      if (live) setWhere(at);
    })().catch((e: Error) => live && setFailed(e.message));
    return () => {
      live = false;
    };
  }, [bos]);

  useEffect(() => {
    if (!store) return;
    let live = true;
    (async () => {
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
  if (!ready || !store) return <div className="cal-state" aria-busy="true"><span className="cal-spinner" aria-hidden="true" /><p>Loading your calendar…</p></div>;
  const Screen = layout === "phone" ? CalendarPhone : Calendar;
  return (
    <CollectionProvider collection={events} store={store} kinds={EXT_KINDS}>
      <Screen bos={bos} settings={settings} onSettings={changeSettings} fixedNow={fixedNow} notice={notice} live={where && typeof where === "object" ? "poll" : "watch"} />
    </CollectionProvider>
  );
}
