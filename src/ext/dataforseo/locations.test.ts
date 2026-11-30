import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, sqlite } from "@/db/client";
import { clients } from "@/db/schema";
import { keywordIdeas } from "./service";
import { resolveLocation, resetLocationMemo } from "./locations";
import { LabsUnsupportedError, resolveMarketFor } from "./market";
import { mapAdsLocations } from "./endpoints/locations";
import { fixture, mockFetch, resetExtTables, useFakeCreds } from "./test-utils";

const routes = () => ({
  "/google_ads/locations": () => fixture("ads_locations.json"),
  "/google_ads/languages": () => fixture("ads_languages.json"),
  "/dataforseo_labs/locations_and_languages": () => fixture("labs_locations_and_languages.json"),
});

beforeEach(() => {
  resetExtTables();
  resetLocationMemo();
  useFakeCreds();
  vi.unstubAllGlobals();
});

describe("location lists", () => {
  it("maps country rows only", () => {
    const rows = mapAdsLocations(fixture("ads_locations.json").tasks[0].result);
    expect(rows.map((r) => r.countryIso)).toEqual(["US", "FR", "MA", "GB"]);
  });

  it("Morocco resolves to 2504 with French for volume", async () => {
    mockFetch(routes());
    expect(await resolveLocation("MA", null, "google_ads")).toMatchObject({ locationCode: 2504, languageCode: "fr" });
    expect(await resolveLocation("MA", "en", "google_ads")).toMatchObject({ languageCode: "fr" });
  });

  it("uses the client's language when supported, with no fallback flag", async () => {
    mockFetch(routes());
    const r = await resolveLocation("MA", "ar", "google_ads");
    expect(r).toMatchObject({ locationCode: 2504, languageCode: "ar" });
    expect(r).not.toHaveProperty("languageFallback");
  });

  it("falls back and reports it when the language is unsupported", async () => {
    mockFetch(routes());
    expect(await resolveLocation("MA", "xx", "google_ads")).toMatchObject({ languageCode: "fr", languageFallback: "xx" });
    // Labs: France offers only French
    expect(await resolveLocation("FR", "de", "labs")).toMatchObject({ languageCode: "fr", languageFallback: "de" });
  });

  it("Labs has no Morocco: clear error, volume still resolves", async () => {
    mockFetch(routes());
    expect(await resolveLocation("MA", null, "labs")).toMatchObject({ unsupported: true });
    await expect(resolveMarketFor("MA", null, "labs")).rejects.toThrow(
      "DataForSEO Labs has no data for Morocco; search volume still works.",
    );
    await expect(resolveMarketFor("MA", null, "labs")).rejects.toBeInstanceOf(LabsUnsupportedError);
    expect(await resolveMarketFor("MA", null, "google_ads")).toMatchObject({ locationCode: 2504, languageCode: "fr" });
  });

  it("a country neither list knows is null (Unsupported country)", async () => {
    mockFetch(routes());
    expect(await resolveMarketFor("ZZ", null, "google_ads")).toBeNull();
    expect(await resolveMarketFor("ZZ", null, "labs")).toBeNull();
  });

  it("network failure uses the static tables", async () => {
    const { fn } = mockFetch({ "/v3/": () => new Response("boom", { status: 500 }) });
    const m = await resolveMarketFor("MA", null, "google_ads");
    expect(m).toMatchObject({ locationCode: 2504, languageCode: "fr" });
    expect(fn).toHaveBeenCalled();
    // Labs unsupported cannot be known offline: static knows the country, so volume path works.
    expect(await resolveMarketFor("US", null, "labs")).toMatchObject({ locationCode: 2840 });
  });

  it("not configured: static fallback, no fetch", async () => {
    delete process.env.DATAFORSEO_LOGIN;
    delete process.env.DATAFORSEO_PASSWORD;
    const { fn } = mockFetch(routes());
    expect(await resolveMarketFor("MA", null, "google_ads")).toMatchObject({ locationCode: 2504 });
    expect(fn).not.toHaveBeenCalled();
  });

  it("caches 30 days: a second resolve (even after the memo is gone) makes no fetch", async () => {
    const { fn } = mockFetch(routes());
    await resolveLocation("MA", null, "google_ads");
    await resolveLocation("MA", null, "labs");
    const first = fn.mock.calls.length;
    expect(first).toBe(3);
    await resolveLocation("FR", null, "google_ads");
    resetLocationMemo();
    await resolveLocation("FR", null, "labs");
    await resolveLocation("FR", null, "google_ads");
    expect(fn.mock.calls.length).toBe(first);
    const rows = sqlite.prepare("SELECT endpoint, cost_micros FROM ext_dfs_cache").all() as { endpoint: string; cost_micros: number }[];
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.cost_micros === 0)).toBe(true);
  });

  it("cacheOnly never fetches the lists; uses cached lists when present", async () => {
    const { fn } = mockFetch(routes());
    expect(await resolveMarketFor("MA", null, "google_ads", { fetch: false })).toMatchObject({ locationCode: 2504 });
    expect(await resolveMarketFor("MA", null, "labs", { fetch: false })).toMatchObject({ locationCode: 2504 }); // static: unknown offline
    expect(fn).not.toHaveBeenCalled();
    await resolveLocation("MA", null, "labs"); // fills the cache
    resetLocationMemo();
    const n = fn.mock.calls.length;
    await expect(resolveMarketFor("MA", null, "labs", { fetch: false })).rejects.toBeInstanceOf(LabsUnsupportedError);
    expect(fn.mock.calls.length).toBe(n);
  });

  it("service: cached Labs list makes a Labs call fail clearly, without fetching (cacheOnly)", async () => {
    const { fn } = mockFetch(routes());
    await resolveLocation("MA", null, "labs"); // warm the cache (what a guarded UI action does)
    resetLocationMemo();
    const n = fn.mock.calls.length;
    const id = db.insert(clients).values({ name: "ma" + Math.random(), url: "https://example.ma", country: "MA" }).returning().get().id;
    await expect(keywordIdeas({ clientId: id, seeds: ["seo"], cacheOnly: true })).rejects.toThrow(/Labs has no data for Morocco; search volume still works/);
    expect(fn.mock.calls.length).toBe(n);
  });
});
