/**
 * News proxy: headlines from a configurable RSS/Atom feed (the URL
 * lives in the widget prefs, default BBC World) plus the Hacker News
 * front page via the official HN API. Cached in memory for 15
 * minutes. Feed parsing uses fast-xml-parser; `parseFeed` is a pure
 * function over the XML text so it can be fixture-tested.
 */
import { XMLParser } from 'fast-xml-parser';
import { widgetNewsSchema, type NewsItem, type WidgetNews } from '@techshan/contracts/dashboard';
import { plannerStore } from './planner-store.js';

const CACHE_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_FEED_ITEMS = 8;
const MAX_HN_ITEMS = 5;

type XmlNode = Record<string, unknown>;

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/** Read a text node that may be a string, number, or `{ '#text': … }`. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && '#text' in value) {
    return textOf((value as XmlNode)['#text']);
  }
  return '';
}

function toIso(value: unknown): string | null {
  const text = textOf(value);
  if (!text) return null;
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/** Atom links are attribute-carrying elements; prefer rel="alternate". */
function atomLink(value: unknown): string {
  const links = asArray(value) as XmlNode[];
  const chosen = links.find((link) => link['@_rel'] === 'alternate') ?? links[0];
  const href = chosen?.['@_href'];
  return typeof href === 'string' ? href : '';
}

/**
 * Parse an RSS or Atom document into news items, newest first as
 * published. Returns [] for anything that is neither. Pure.
 */
export function parseFeed(xml: string): NewsItem[] {
  let doc: XmlNode;
  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      textNodeName: '#text',
    });
    doc = parser.parse(xml) as XmlNode;
  } catch {
    return [];
  }

  const channel = (doc?.rss as XmlNode | undefined)?.channel as XmlNode | undefined;
  if (channel) {
    const source = textOf(channel.title) || null;
    const items: NewsItem[] = [];
    for (const raw of asArray(channel.item) as XmlNode[]) {
      const title = textOf(raw.title);
      const link = textOf(raw.link);
      if (!title || !link) continue;
      items.push({ title, link, publishedAt: toIso(raw.pubDate ?? raw['dc:date']), source });
    }
    return items;
  }

  const feed = doc?.feed as XmlNode | undefined;
  if (feed) {
    const source = textOf(feed.title) || null;
    const items: NewsItem[] = [];
    for (const raw of asArray(feed.entry) as XmlNode[]) {
      const title = textOf(raw.title);
      const link = atomLink(raw.link);
      if (!title || !link) continue;
      items.push({ title, link, publishedAt: toIso(raw.published ?? raw.updated), source });
    }
    return items;
  }

  return [];
}

async function fetchHackerNews(): Promise<NewsItem[]> {
  const idsResponse = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!idsResponse.ok) throw new Error(`Hacker News returned HTTP ${idsResponse.status}`);
  const ids = (await idsResponse.json()) as unknown;
  if (!Array.isArray(ids)) return [];
  const items = await Promise.all(
    ids.slice(0, MAX_HN_ITEMS).map(async (id): Promise<NewsItem | null> => {
      try {
        const response = await fetch(`https://hacker-news.firebaseio.com/v0/item/${String(id)}.json`, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!response.ok) return null;
        const item = (await response.json()) as { title?: unknown; url?: unknown; time?: unknown } | null;
        if (!item || typeof item.title !== 'string') return null;
        return {
          title: item.title,
          link: typeof item.url === 'string' ? item.url : `https://news.ycombinator.com/item?id=${String(id)}`,
          publishedAt: typeof item.time === 'number' ? new Date(item.time * 1000).toISOString() : null,
          source: 'Hacker News',
        };
      } catch {
        return null;
      }
    }),
  );
  return items.filter((item): item is NewsItem => item !== null);
}

let cache: { feedUrl: string; at: number; value: WidgetNews } | null = null;

export async function getNews(): Promise<WidgetNews> {
  const { prefs } = await plannerStore.get();
  const feedUrl = prefs.newsFeedUrl;
  if (cache && cache.feedUrl === feedUrl && Date.now() - cache.at < CACHE_MS) return cache.value;

  const hackerNews = await fetchHackerNews().catch(() => [] as NewsItem[]);
  try {
    const response = await fetch(feedUrl, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'user-agent': 'techshan-home dashboard (news widget)' },
    });
    if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
    const items = parseFeed(await response.text()).slice(0, MAX_FEED_ITEMS);
    if (items.length === 0) throw new Error('Feed contained no readable items.');
    const value = widgetNewsSchema.parse({
      state: 'ready',
      feedUrl,
      items,
      hackerNews,
      updatedAt: new Date().toISOString(),
    });
    cache = { feedUrl, at: Date.now(), value };
    return value;
  } catch {
    if (cache && cache.feedUrl === feedUrl) return cache.value;
    return widgetNewsSchema.parse({
      state: 'unavailable',
      feedUrl,
      items: [],
      hackerNews,
      updatedAt: null,
    });
  }
}
