import { describe, expect, it } from 'vitest';
import { parseAirQualityResponse } from '../src/modules/widgets/air-quality';
import { mergeRates, parseFallbackRatesResponse, parseRatesResponse } from '../src/modules/widgets/rates';
import { parseFeed } from '../src/modules/widgets/news';

describe('parseAirQualityResponse', () => {
  it('extracts the Open-Meteo current values', () => {
    const values = parseAirQualityResponse({
      current: { european_aqi: 42, pm2_5: 11.3, pm10: 18.9, ozone: 55.1, nitrogen_dioxide: 9.4 },
    });
    expect(values).toEqual({ europeanAqi: 42, pm25: 11.3, pm10: 18.9, ozone: 55.1, nitrogenDioxide: 9.4 });
  });

  it('maps missing provider fields to null', () => {
    const values = parseAirQualityResponse({ current: { european_aqi: 30 } });
    expect(values.europeanAqi).toBe(30);
    expect(values.pm25).toBeNull();
    expect(values.pm10).toBeNull();
  });

  it('rejects payloads without a current block', () => {
    expect(() => parseAirQualityResponse({ hourly: {} })).toThrow();
  });
});

describe('parseRatesResponse', () => {
  it('extracts the Frankfurter date and per-JPY rates', () => {
    const parsed = parseRatesResponse({
      amount: 1,
      base: 'JPY',
      date: '2026-11-27',
      rates: { EUR: 0.00552, NPR: 0.8691, USD: 0.00641 },
    });
    expect(parsed.date).toBe('2026-11-27');
    expect(parsed.rates).toEqual({ NPR: 0.8691, USD: 0.00641, EUR: 0.00552 });
  });

  it('maps a missing currency to null', () => {
    const parsed = parseRatesResponse({ base: 'JPY', date: '2026-11-27', rates: { USD: 0.00641 } });
    expect(parsed.rates.NPR).toBeNull();
    expect(parsed.rates.USD).toBe(0.00641);
  });
});

describe('parseFallbackRatesResponse and mergeRates', () => {
  it('extracts rates and the update date from an open.er-api payload', () => {
    const parsed = parseFallbackRatesResponse({
      result: 'success',
      time_last_update_utc: 'Sun, 29 Nov 2026 00:02:31 +0000',
      base_code: 'JPY',
      rates: { NPR: 0.931293, USD: 0.006269, EUR: 0.005728 },
    });
    expect(parsed.date).toBe('2026-11-29');
    expect(parsed.rates).toEqual({ NPR: 0.931293, USD: 0.006269, EUR: 0.005728 });
  });

  it('rejects a non-success payload', () => {
    expect(() => parseFallbackRatesResponse({ result: 'error', rates: {} })).toThrow();
  });

  it('fills only the gaps from the fallback source', () => {
    const merged = mergeRates(
      { NPR: null, USD: 0.00641, EUR: 0.00572 },
      { NPR: 0.931293, USD: 0.006269, EUR: 0.005728 },
    );
    expect(merged).toEqual({ NPR: 0.931293, USD: 0.00641, EUR: 0.00572 });
  });
});

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>BBC News - World</title>
  <item>
    <title>First headline</title>
    <link>https://www.bbc.co.uk/news/articles/c1</link>
    <pubDate>Sat, 29 Nov 2026 08:15:00 GMT</pubDate>
  </item>
  <item>
    <title><![CDATA[Second & final headline]]></title>
    <link>https://www.bbc.co.uk/news/articles/c2</link>
    <pubDate>Sat, 29 Nov 2026 09:45:00 GMT</pubDate>
  </item>
  <item>
    <title>Item without a link is skipped</title>
    <pubDate>Sat, 29 Nov 2026 10:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

const ATOM_FIXTURE = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Example Atom</title>
  <entry>
    <title>Atom story one</title>
    <link rel="self" href="https://example.com/feed.atom" />
    <link rel="alternate" href="https://example.com/story-1" />
    <published>2026-11-29T07:30:00Z</published>
  </entry>
  <entry>
    <title>Atom story two</title>
    <link href="https://example.com/story-2" />
    <updated>2026-11-29T08:00:00Z</updated>
  </entry>
</feed>`;

describe('parseFeed', () => {
  it('parses RSS items with channel title as source', () => {
    const items = parseFeed(RSS_FIXTURE);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      title: 'First headline',
      link: 'https://www.bbc.co.uk/news/articles/c1',
      publishedAt: '2026-11-29T08:15:00.000Z',
      source: 'BBC News - World',
    });
    expect(items[1]?.title).toBe('Second & final headline');
    expect(items[1]?.publishedAt).toBe('2026-11-29T09:45:00.000Z');
  });

  it('parses Atom entries, preferring the alternate link', () => {
    const items = parseFeed(ATOM_FIXTURE);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      title: 'Atom story one',
      link: 'https://example.com/story-1',
      publishedAt: '2026-11-29T07:30:00.000Z',
      source: 'Example Atom',
    });
    expect(items[1]?.link).toBe('https://example.com/story-2');
    expect(items[1]?.publishedAt).toBe('2026-11-29T08:00:00.000Z');
  });

  it('returns an empty list for non-feed content', () => {
    expect(parseFeed('<html><body>not a feed</body></html>')).toEqual([]);
    expect(parseFeed('plain text')).toEqual([]);
  });
});
