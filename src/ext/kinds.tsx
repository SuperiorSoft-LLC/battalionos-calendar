// SPDX-License-Identifier: Apache-2.0
// Field kinds registered through the SDK's own extension point (`kinds={...}`, `checksOf`, `rulesOf`), so the SDK is
// used as it is (GAPS.md #2, #3, #4):
//   datetime  a local date and time, kept as "YYYY-MM-DDTHH:mm" (the SDK's `date` is a day only)
//   swatch    one of the field's `options`, picked from coloured swatches (the select check, a better input)
//   repeat    a repeat rule (RFC 5545 RRULE body): presets from a picker, a custom rule only under "Custom"
import { BUILTIN_KINDS, type FieldCheck, type FieldDisplayProps, type FieldInputProps, type FieldKind } from "@battalion/crud";
import { selectOptions } from "@battalion/crud";
import { parseLocal, ruleProblem } from "./calendar-view/model";

const label = (d: { label?: string; name: string }) => d.label ?? d.name;
const Empty = () => <span className="bcrud-empty">—</span>;
function aria({ def, id, error }: FieldInputProps) {
  return {
    id, name: def.name, required: def.required, "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : def.hint ? `${id}-hint` : undefined,
  } as const;
}
const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

// ---- datetime ----

export const datetimeCheck: FieldCheck = {
  check(def, raw) {
    if (blank(raw)) return def.required ? { error: `${label(def)} is required` } : {};
    const d = parseLocal(raw);
    if (!d) return { error: `${label(def)} must be a date and time` };
    return { value: d.format("YYYY-MM-DDTHH:mm") };
  },
};
export function DatetimeInput(p: FieldInputProps) {
  const v = typeof p.value === "string" ? (p.value.length === 10 ? p.value + "T00:00" : p.value.slice(0, 16)) : "";
  return <input {...aria(p)} className="bcrud-input" type="datetime-local" disabled={p.disabled} value={v} onChange={(e) => p.onChange(e.target.value)} />;
}
export function DatetimeDisplay({ value }: FieldDisplayProps) {
  const d = parseLocal(value);
  return d ? <span>{d.format("ddd, MMM D, YYYY h:mm A")}</span> : <Empty />;
}
export const datetimeKind: FieldKind = { check: datetimeCheck, Input: DatetimeInput, Display: DatetimeDisplay };

// ---- swatch ----

const select = BUILTIN_KINDS.select!;
export function SwatchInput(p: FieldInputProps) {
  const opts = selectOptions(p.def);
  const current = typeof p.value === "string" && p.value ? p.value : undefined;
  return (
    <div className="cal-swatches" role="radiogroup" aria-labelledby={undefined} aria-label={label(p.def)} id={p.id}>
      {opts.map((o) => (
        <label key={o.value} className="cal-swatch" data-color={o.value} title={o.label ?? o.value}>
          <input type="radio" name={`${p.id}-swatch`} value={o.value} checked={current === o.value} disabled={p.disabled} onChange={() => p.onChange(o.value)} />
          <span className="cal-swatch-dot" aria-hidden="true" />
          <span className="cal-sr">{o.label ?? o.value}</span>
        </label>
      ))}
    </div>
  );
}
export function SwatchDisplay({ def, value }: FieldDisplayProps) {
  const o = selectOptions(def).find((x) => x.value === value);
  return o ? <span className="cal-swatch-label" data-color={o.value}><span className="cal-swatch-dot" aria-hidden="true" />{o.label ?? o.value}</span> : <Empty />;
}
export const swatchKind: FieldKind = { check: select.check, Input: SwatchInput, Display: SwatchDisplay, options: select.options };

// ---- repeat ----

export const REPEAT_PRESETS: readonly { value: string; label: string }[] = [
  { value: "", label: "Does not repeat" },
  { value: "FREQ=DAILY", label: "Every day" },
  { value: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", label: "Every weekday (Mon–Fri)" },
  { value: "FREQ=WEEKLY", label: "Every week" },
  { value: "FREQ=WEEKLY;INTERVAL=2", label: "Every 2 weeks" },
  { value: "FREQ=MONTHLY", label: "Every month" },
  { value: "FREQ=YEARLY", label: "Every year" },
];
const CUSTOM = "__custom";

export const repeatCheck: FieldCheck = {
  check(def, raw) {
    if (blank(raw)) return def.required ? { error: `${label(def)} is required` } : {};
    if (typeof raw !== "string") return { error: `${label(def)} must be a repeat rule` };
    const rule = raw.trim().replace(/^RRULE:/i, "").toUpperCase();
    const problem = ruleProblem(rule);
    return problem ? { error: `${label(def)}: ${problem}` } : { value: rule };
  },
};

/** A friendly line for a rule: a preset's label, else the rule itself. */
export function repeatText(rule: unknown): string {
  if (typeof rule !== "string" || !rule) return "Does not repeat";
  return REPEAT_PRESETS.find((p) => p.value === rule)?.label ?? `Custom: ${rule}`;
}

export function RepeatInput(p: FieldInputProps) {
  const v = typeof p.value === "string" ? p.value : "";
  const preset = REPEAT_PRESETS.some((x) => x.value === v);
  const choice = preset ? v : CUSTOM;
  return (
    <div className="cal-repeat">
      <select {...aria(p)} className="bcrud-input" disabled={p.disabled} value={choice} onChange={(e) => p.onChange(e.target.value === CUSTOM ? "FREQ=WEEKLY;BYDAY=MO,WE" : e.target.value)}>
        {REPEAT_PRESETS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
        <option value={CUSTOM}>Custom…</option>
      </select>
      {choice === CUSTOM && (
        <input className="bcrud-input cal-mono" aria-label={`${label(p.def)}, custom rule`} disabled={p.disabled} value={v} spellCheck={false} onChange={(e) => p.onChange(e.target.value)} placeholder="FREQ=WEEKLY;BYDAY=MO,WE" />
      )}
    </div>
  );
}
export function RepeatDisplay({ value }: FieldDisplayProps) {
  return <span>{repeatText(value)}</span>;
}
export const repeatKind: FieldKind = { check: repeatCheck, Input: RepeatInput, Display: RepeatDisplay };

export const EXT_KINDS: Readonly<Record<string, FieldKind>> = { datetime: datetimeKind, swatch: swatchKind, repeat: repeatKind };
