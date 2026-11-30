/**
 * Location / language reference lists. All three are FREE ("Your account will
 * not be charged for using this API" on each page), public reference data.
 *
 * - Keywords Data > Google Ads > locations:
 *   GET /v3/keywords_data/google_ads/locations
 *   https://docs.dataforseo.com/v3/keywords_data/google_ads/locations/
 *   items: location_code, location_name, location_code_parent, country_iso_code, location_type
 * - Keywords Data > Google Ads > languages (GLOBAL list, not per location):
 *   GET /v3/keywords_data/google_ads/languages
 *   https://docs.dataforseo.com/v3/keywords_data/google_ads/languages/
 *   items: language_name, language_code (ISO 639-1)
 * - DataForSEO Labs > locations_and_languages (per location languages):
 *   GET /v3/dataforseo_labs/locations_and_languages
 *   https://docs.dataforseo.com/v3/dataforseo_labs/locations_and_languages/
 *   items: location_code, location_name, country_iso_code, location_type,
 *   available_languages[{language_name, language_code, keywords, serps, available_sources}]
 */
import { assertTaskOk, dfsRequest } from "../client";

export type CountryLocation = { locationCode: number; locationName: string; countryIso: string };
export type Language = { code: string; name: string };
export type LabsLocation = CountryLocation & { languages: string[] };

type RawLoc = {
  location_code?: number;
  location_name?: string;
  country_iso_code?: string | null;
  location_type?: string;
  available_languages?: { language_code?: string; language_name?: string }[];
};

const isCountry = (r: RawLoc) =>
  typeof r.location_code === "number" && !!r.country_iso_code && (r.location_type ?? "Country").toLowerCase() === "country";

const base = (r: RawLoc): CountryLocation => ({
  locationCode: r.location_code as number,
  locationName: r.location_name ?? String(r.location_code),
  countryIso: String(r.country_iso_code).toUpperCase(),
});

/** Country-level rows only (cities, regions etc. are dropped). */
export function mapAdsLocations(result: RawLoc[] | null | undefined): CountryLocation[] {
  return (result ?? []).filter(isCountry).map(base);
}

export function mapAdsLanguages(result: { language_code?: string; language_name?: string }[] | null | undefined): Language[] {
  return (result ?? [])
    .filter((r) => !!r.language_code)
    .map((r) => ({ code: String(r.language_code).toLowerCase(), name: r.language_name ?? String(r.language_code) }));
}

export function mapLabsLocations(result: RawLoc[] | null | undefined): LabsLocation[] {
  return (result ?? []).filter(isCountry).map((r) => ({
    ...base(r),
    languages: (r.available_languages ?? []).map((l) => String(l.language_code ?? "").toLowerCase()).filter(Boolean),
  }));
}

async function list<R>(path: string): Promise<R[]> {
  const env = await dfsRequest<R>("GET", path);
  const t = env.tasks?.[0];
  assertTaskOk(t);
  return (t.result ?? []) as R[];
}

export const adsLocations = async () => mapAdsLocations(await list<RawLoc>("/v3/keywords_data/google_ads/locations"));
export const adsLanguages = async () => mapAdsLanguages(await list("/v3/keywords_data/google_ads/languages"));
export const labsLocations = async () => mapLabsLocations(await list<RawLoc>("/v3/dataforseo_labs/locations_and_languages"));
