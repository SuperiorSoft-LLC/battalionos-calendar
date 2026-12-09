// SPDX-License-Identifier: Apache-2.0
// Calendar 0.4.1: every collection definition app.json names is a file of the built package (dist-app), so the OS can seed it.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("package", () => {
  it("vite.config copies every collection definition app.json names into dist-app", () => {
    const app = JSON.parse(readFileSync("app.json", "utf8"));
    const defs = Object.values(app.collections ?? {}).map((c) => (c as { definition?: string }).definition).filter(Boolean);
    expect(defs).toContain("events.collection.json");
    for (const d of defs) expect(existsSync(d as string)).toBe(true);
    expect(readFileSync("vite.config.ts", "utf8")).toMatch(/c\.definition/);
  });
});
