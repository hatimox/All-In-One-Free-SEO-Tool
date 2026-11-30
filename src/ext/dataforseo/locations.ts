/**
 * Country -> DataForSEO location/language resolution from DataForSEO's own
 * (free) reference lists, cached 30 days in ext_dfs_cache and memoised in
 * process. The lists are public reference data: cache rows are endpoint-keyed
 * and never client-scoped. Fetching needs only configured credentials (no
 * cap, no ledger row: the endpoints are free, see endpoints/locations.ts).
 *
 * Two different APIs, two lists:
 *  - "google_ads": search volume. Locations list + a GLOBAL language list.
 *  - "labs": difficulty, intent, ideas, domain endpoints. Per-location
 *    available_languages. Labs covers fewer countries than Google Ads.
 *
 * When a list cannot be loaded (not configured, network error) callers fall
 * back to the static tables in market.ts; `resolveLocation` then returns
 * `{ unavailable: true }` so they know the answer is not authoritative.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { extDfsCache } from "../db/schema";
import { marketLanguage } from "@/lib/google-ads";
import { cacheKeyFor } from "./cache";
import { isConfigured } from "./config";
import * as api from "./endpoints/locations";
import type { CountryLocation, Language, LabsLocation } from "./endpoints/locations";

export type LocationApi = "google_ads" | "labs";
export type Resolved = { locationCode: number; languageCode: string; countryName: string; languageFallback?: string };
export type Unsupported = { unsupported: true; reason: string };
export type Unavailable = { unavailable: true };

const TTL_MS = 30 * 86_400_000;
const FAIL_MS = 60_000;
const ENDPOINTS = {
  ads_locations: "locations:google_ads",
  ads_languages: "languages:google_ads",
  labs: "locations_and_languages:labs",
} as const;

/** Default (market) language where the dataset's own order would pick badly. */
export const DEFAULT_LANGUAGE: Record<string, string> = { MA: "fr", DZ: "fr", TN: "fr" };

const memo = new Map<string, { value: unknown; until: number }>();
export function resetLocationMemo(): void {
  memo.clear();
}

async function load<T>(name: keyof typeof ENDPOINTS, fetcher: () => Promise<T>, now: number, allowFetch: boolean): Promise<T | null> {
  const m = memo.get(name);
  if (m && m.until > now) return m.value as T | null;
  const key = cacheKeyFor(ENDPOINTS[name], {});
  const row = db.select().from(extDfsCache).where(eq(extDfsCache.cacheKey, key)).get();
  if (row && row.expiresAt.getTime() > now) {
    const value = JSON.parse(row.responseJson) as T;
    memo.set(name, { value, until: row.expiresAt.getTime() });
    return value;
  }
  if (!allowFetch || !(await isConfigured())) return null; // not remembered: configuring later should work at once
  try {
    const value = await fetcher();
    if (!Array.isArray(value) || value.length === 0) throw new Error("empty list");
    const values = {
      cacheKey: key, endpoint: ENDPOINTS[name], responseJson: JSON.stringify(value), costMicros: 0,
      fetchedAt: new Date(now), expiresAt: new Date(now + TTL_MS),
    };
    db.insert(extDfsCache).values(values).onConflictDoUpdate({ target: extDfsCache.cacheKey, set: values }).run();
    memo.set(name, { value, until: now + TTL_MS });
    return value;
  } catch {
    memo.set(name, { value: null, until: now + FAIL_MS });
    return null;
  }
}

export const adsLocations = (now = Date.now(), allowFetch = true) => load<CountryLocation[]>("ads_locations", api.adsLocations, now, allowFetch);
export const adsLanguages = (now = Date.now(), allowFetch = true) => load<Language[]>("ads_languages", api.adsLanguages, now, allowFetch);
export const labsLocations = (now = Date.now(), allowFetch = true) => load<LabsLocation[]>("labs", api.labsLocations, now, allowFetch);

/** Market default language: ext-side overrides first, then google-ads.ts's own table. */
export function marketDefaultLanguage(iso: string): string {
  return DEFAULT_LANGUAGE[iso] ?? marketLanguage(iso, null).split(/[-_]/)[0].toLowerCase();
}

const norm = (c: string) => {
  const u = c.trim().toUpperCase();
  return u === "UK" ? "GB" : u;
};

/**
 * `fetch: false` (cache-only callers) never touches the network: cached lists
 * or `{ unavailable: true }`.
 * `language` is the client's language; "en"/empty counts as "not chosen" (the
 * profile default), so the market default applies, same as marketLanguage().
 */
export async function resolveLocation(
  country: string | null | undefined,
  language: string | null | undefined,
  which: LocationApi,
  { fetch: allowFetch = true, now = Date.now() }: { fetch?: boolean; now?: number } = {},
): Promise<Resolved | Unsupported | Unavailable> {
  const iso = norm(country ?? "US");
  let loc: CountryLocation | undefined;
  let supported: string[];
  if (which === "labs") {
    const list = await labsLocations(now, allowFetch);
    if (!list) return { unavailable: true };
    const hit = list.find((l) => l.countryIso === iso);
    loc = hit;
    supported = hit?.languages ?? [];
  } else {
    const [locs, langs] = await Promise.all([adsLocations(now, allowFetch), adsLanguages(now, allowFetch)]);
    if (!locs || !langs) return { unavailable: true };
    loc = locs.find((l) => l.countryIso === iso);
    supported = langs.map((l) => l.code);
  }
  if (!loc) {
    return {
      unsupported: true,
      reason: which === "labs"
        ? `DataForSEO Labs has no data for ${iso}.`
        : `DataForSEO has no Google Ads location for ${iso}.`,
    };
  }
  const asked = (language ?? "").split(/[-_]/)[0].toLowerCase();
  const chosen = asked && asked !== "en" ? asked : "";
  const marketDefault = marketDefaultLanguage(iso);
  // "en" is last before the arbitrary first language: it is the profile default, not a market.
  const order = [chosen, marketDefault, "en", supported[0]].filter(Boolean) as string[];
  const languageCode = order.find((l) => supported.includes(l)) ?? supported[0];
  if (!languageCode) {
    return { unsupported: true, reason: `No supported language for ${loc.locationName} (${which}).` };
  }
  return {
    locationCode: loc.locationCode,
    languageCode,
    countryName: loc.locationName,
    ...(chosen && chosen !== languageCode ? { languageFallback: chosen } : {}),
  };
}
