/**
 * Exchange rate proxy: JPY against NPR, USD and EUR. Primary source
 * is Frankfurter (European Central Bank reference rates, free, no
 * key) — but the ECB does not publish a Nepalese rupee rate, so NPR
 * (and any other gap) is filled from the open.er-api.com mirror
 * (also free, no key). Cached in memory for 6 hours; both providers
 * update about once a day. Rates are per 1 JPY; the card presents
 * them per ¥100, which is the readable unit for NPR.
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

const fallbackResponseSchema = z.object({
  result: z.string(),
  time_last_update_utc: z.string().optional(),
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

type PartialRates = { NPR: number | null; USD: number | null; EUR: number | null };

function finiteOrNull(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function partialRates(rates: { NPR?: number; USD?: number; EUR?: number }): PartialRates {
  return {
    NPR: finiteOrNull(rates.NPR),
    USD: finiteOrNull(rates.USD),
    EUR: finiteOrNull(rates.EUR),
  };
}

/** Extract the widget rates from a Frankfurter payload. Pure. */
export function parseRatesResponse(payload: unknown): RateValues {
  const parsed = providerResponseSchema.parse(payload);
  return { date: parsed.date, rates: partialRates(parsed.rates) };
}

/** Extract rates from an open.er-api payload (the NPR source). Pure. */
export function parseFallbackRatesResponse(payload: unknown): RateValues {
  const parsed = fallbackResponseSchema.parse(payload);
  if (parsed.result !== 'success') throw new Error('Fallback rates provider did not succeed.');
  const updated = parsed.time_last_update_utc ? Date.parse(parsed.time_last_update_utc) : Number.NaN;
  return {
    date: Number.isFinite(updated) ? new Date(updated).toISOString().slice(0, 10) : '',
    rates: partialRates(parsed.rates),
  };
}

/** Fill any null rate in `base` from `fill`. Pure. */
export function mergeRates(base: PartialRates, fill: PartialRates): PartialRates {
  return {
    NPR: base.NPR ?? fill.NPR,
    USD: base.USD ?? fill.USD,
    EUR: base.EUR ?? fill.EUR,
  };
}

async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Rates provider returned HTTP ${response.status}`);
  return response.json();
}

let cache: { at: number; value: ExchangeRates } | null = null;

export async function getExchangeRates(): Promise<ExchangeRates> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;

  const frankfurterUrl = new URL('https://api.frankfurter.dev/v1/latest');
  frankfurterUrl.searchParams.set('base', 'JPY');
  frankfurterUrl.searchParams.set('symbols', 'NPR,USD,EUR');
  const fallbackUrl = new URL('https://open.er-api.com/v6/latest/JPY');

  const [primary, fallback] = await Promise.allSettled([
    fetchJson(frankfurterUrl).then(parseRatesResponse),
    fetchJson(fallbackUrl).then(parseFallbackRatesResponse),
  ]);

  const primaryRates = primary.status === 'fulfilled' ? primary.value : null;
  const fallbackRates = fallback.status === 'fulfilled' ? fallback.value : null;

  if (primaryRates || fallbackRates) {
    const rates = primaryRates && fallbackRates
      ? mergeRates(primaryRates.rates, fallbackRates.rates)
      : (primaryRates ?? fallbackRates)!.rates;
    const value = exchangeRatesSchema.parse({
      state: 'ready',
      base: 'JPY',
      date: primaryRates?.date || fallbackRates?.date || null,
      rates,
      updatedAt: new Date().toISOString(),
    });
    cache = { at: Date.now(), value };
    return value;
  }

  if (cache) return cache.value;
  return exchangeRatesSchema.parse({
    state: 'unavailable',
    base: 'JPY',
    date: null,
    rates: { NPR: null, USD: null, EUR: null },
    updatedAt: null,
  });
}
