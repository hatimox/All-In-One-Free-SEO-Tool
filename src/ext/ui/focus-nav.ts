import type { NavGroup, NavItem } from "@/components/shell/nav-items";

export type UiMode = "guided" | "pro" | "focus";

export function parseUiMode(v: unknown): UiMode {
  return v === "pro" || v === "focus" ? v : "guided";
}

/** Focus-mode sidebar items, in display order. */
export const FOCUS_HREFS = [
  "/market-data",
  "/keywords",
  "/audits",
  "/backlinks",
  "/clients",
  "/reports",
  "/tools",
  "/settings",
] as const;

/** Reduces the nav groups to one flat "Focus" group in FOCUS_HREFS order. */
export function focusFilter(groups: NavGroup[]): NavGroup[] {
  const all = groups.flatMap((g) => g.items);
  const items = FOCUS_HREFS.map((h) =>
    all.find((it: NavItem) => it.href === h),
  ).filter((it): it is NavItem => !!it);
  return [{ id: "focus", title: "Focus", pinned: true, items }];
}
