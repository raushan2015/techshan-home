/**
 * Air quality proxy: European AQI and particulates for the shared
 * weather location, from the Open-Meteo air-quality API (free, no
 * key). Cached in memory for 30 minutes so dashboard screens poll this
 * endpoint, not the provider. The location comes from the weather
 * module's settings — the same place the weather card is configured.
 */
import { z } from 'zod';
import { airQualitySchema, type AirQuality } from '@techshan/contracts/dashboard';
import { getWeatherSettings } from '../weather/service.js';

const CACHE_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;

const providerResponseSchema = z.object({
  current: z.object({
    european_aqi: z.number().nullable().optional(),
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
    ozone: z.number().nullable().optional(),
    nitrogen_dioxide: z.number().nullable().optional(),
  }),
});

export type AirQualityValues = {
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
};

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Extract the widget values from a provider payload. Pure. */
export function parseAirQualityResponse(payload: unknown): AirQualityValues {
  const parsed = providerResponseSchema.parse(payload);
  return {
    europeanAqi: finiteOrNull(parsed.current.european_aqi),
    pm25: finiteOrNull(parsed.current.pm2_5),
    pm10: finiteOrNull(parsed.current.pm10),
    ozone: finiteOrNull(parsed.current.ozone),
    nitrogenDioxide: finiteOrNull(parsed.current.nitrogen_dioxide),
  };
}

const EMPTY_VALUES: AirQualityValues = {
  europeanAqi: null,
  pm25: null,
  pm10: null,
  ozone: null,
  nitrogenDioxide: null,
};

let cache: { key: string; at: number; value: AirQuality } | null = null;

export async function getAirQuality(): Promise<AirQuality> {
  const settings = await getWeatherSettings();
  if (!settings) {
    return airQualitySchema.parse({
      state: 'not-configured',
      location: null,
      ...EMPTY_VALUES,
      updatedAt: null,
    });
  }
  const { location } = settings;
  const key = `${location.latitude},${location.longitude}`;
  if (cache && cache.key === key && Date.now() - cache.at < CACHE_MS) return cache.value;

  try {
    const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
    url.searchParams.set('latitude', String(location.latitude));
    url.searchParams.set('longitude', String(location.longitude));
    url.searchParams.set('current', 'european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide');
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Air quality provider returned HTTP ${response.status}`);
    const values = parseAirQualityResponse(await response.json());
    const value = airQualitySchema.parse({
      state: 'ready',
      location,
      ...values,
      updatedAt: new Date().toISOString(),
    });
    cache = { key, at: Date.now(), value };
    return value;
  } catch {
    // Serve the last good reading when the provider hiccups; only a
    // cold start with no cache at all reports unavailable.
    if (cache && cache.key === key) return cache.value;
    return airQualitySchema.parse({
      state: 'unavailable',
      location,
      ...EMPTY_VALUES,
      updatedAt: null,
    });
  }
}
