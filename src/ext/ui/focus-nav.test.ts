import { describe, expect, it } from "vitest";
import { NAV_GROUPS, NAV_ITEMS } from "@/components/shell/nav-items";
import { FOCUS_HREFS, focusFilter, parseUiMode } from "./focus-nav";

describe("focus nav", () => {
  it("shows exactly the focus hrefs in order", () => {
    const out = focusFilter(NAV_GROUPS).flatMap((g) => g.items.map((i) => i.href));
    expect(out).toEqual([...FOCUS_HREFS]);
  });
  it("guided includes keyword research", () => {
    const it = NAV_ITEMS.find((i) => i.href === "/market-data");
    expect(it?.guided).toBe(true);
  });
  it("pro is unfiltered (all items present)", () => {
    expect(NAV_ITEMS.length).toBeGreaterThan(FOCUS_HREFS.length);
  });
  it("parseUiMode falls back to guided", () => {
    expect(parseUiMode("focus")).toBe("focus");
    expect(parseUiMode("pro")).toBe("pro");
    expect(parseUiMode("x")).toBe("guided");
    expect(parseUiMode(undefined)).toBe("guided");
  });
});
