// SPDX-License-Identifier: Apache-2.0
// A store wrapper on @battalion/crud as it is: a pair of fields must be in order (the second not before the first), and
// a `beforeWrite` hook may change values first. A refusal is a StoreError `invalid` naming the second field, so the
// SDK's forms show it on that field. Candidate for the SDK as a collection rule (GAPS.md #5).
import { fieldLabel, StoreError, type Collection, type CrudRecord, type RecordStore, type Values } from "@battalion/crud";

export interface OrderedOptions {
  /** [first, second]: values compared as strings (ISO dates and times sort as text). */
  pairs: readonly [string, string][];
  beforeWrite?(values: Values, current: CrudRecord | undefined): Values;
}

export function orderErrors(c: Collection, values: Values, pairs: OrderedOptions["pairs"]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [a, b] of pairs) {
    const x = values[a];
    const y = values[b];
    if (typeof x === "string" && typeof y === "string" && x && y && y < x) {
      const fa = c.fields.find((f) => f.name === a);
      const fb = c.fields.find((f) => f.name === b);
      errors[b] = `${fb ? fieldLabel(fb) : b} must not be before ${fa ? fieldLabel(fa).toLowerCase() : a}`;
    }
  }
  return errors;
}

export function withOrder(store: RecordStore, c: Collection, opts: OrderedOptions): RecordStore {
  const prepare = (values: Values, current: CrudRecord | undefined) => {
    const v = opts.beforeWrite ? opts.beforeWrite(values, current) : values;
    const errors = orderErrors(c, v, opts.pairs);
    if (Object.keys(errors).length) throw new StoreError("the record was not saved: " + Object.values(errors).join("; "), "invalid", errors);
    return v;
  };
  const w: RecordStore = {
    where: store.where,
    list: () => store.list(),
    get: (id) => store.get(id),
    create: async (values) => store.create(prepare(values, undefined)),
  };
  if (store.update) {
    const update = store.update.bind(store);
    w.update = async (id, values, o) => update(id, prepare(values, await store.get(id)), o);
  }
  if (store.remove) w.remove = store.remove.bind(store);
  if (store.watch) w.watch = store.watch.bind(store);
  return w;
}
