/**
 * Exchange rate proxy: JPY against NPR, USD and EUR from Frankfurter
 * (European Central Bank reference rates, free, no key). Cached in
 * memory for 6 hours — ECB rates publish once a day, so this is
 * generous. Rates are per 1 JPY; the card presents them per ¥100,
 * which is the readable unit for NPR.
 */
import { z } from 'zod';
import { exchangeRatesSchema, type ExchangeRates } from '@techshan/contracts/dashboard';

const CACHE_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;

const providerResponseSchema = z.object({
  base: z.string(),
  date: z.string(),
  rates: z.object({
    NPR: z.number().optional(),
    USD: z.number().optional(),
    EUR: z.number().optional(),
  }),
});

export type RateValues = {
  date: string;
  rates: { NPR: number | null; USD: number | null; EUR: number | null };
};

function finiteOrNull(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Extract the widget rates from a Frankfurter payload. Pure. */
export function parseRatesResponse(payload: unknown): RateValues {
  const parsed = providerResponseSchema.parse(payload);
  return {
    date: parsed.date,
    rates: {
      NPR: finiteOrNull(parsed.rates.NPR),
      USD: finiteOrNull(parsed.rates.USD),
      EUR: finiteOrNull(parsed.rates.EUR),
    },
  };
}

let cache: { at: number; value: ExchangeRates } | null = null;

export async function getExchangeRates(): Promise<ExchangeRates> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  try {
    const url = new URL('https://api.frankfurter.dev/v1/latest');
    url.searchParams.set('base', 'JPY');
    url.searchParams.set('symbols', 'NPR,USD,EUR');
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Rates provider returned HTTP ${response.status}`);
    const parsed = parseRatesResponse(await response.json());
    const value = exchangeRatesSchema.parse({
      state: 'ready',
      base: 'JPY',
      date: parsed.date,
      rates: parsed.rates,
      updatedAt: new Date().toISOString(),
    });
    cache = { at: Date.now(), value };
    return value;
  } catch {
    if (cache) return cache.value;
    return exchangeRatesSchema.parse({
      state: 'unavailable',
      base: 'JPY',
      date: null,
      rates: { NPR: null, USD: null, EUR: null },
      updatedAt: null,
    });
  }
}
