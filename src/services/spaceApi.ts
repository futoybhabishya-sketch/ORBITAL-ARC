import { buildFallbackLaunches, FALLBACK_NEWS } from '../data/fallbackData';
import { ApiConnectionMode, LaunchItem, NewsArticle } from '../types/space';
import { safeExternalUrl, sanitizeText } from '../utils/formatters';

const LL2_PRIMARY = 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=20&mode=detailed';
const LL2_DEV = 'https://lldev.thespacedevs.com/2.2.0/launch/upcoming/?limit=20&mode=detailed';
const SNAPI_URL = 'https://api.spaceflightnewsapi.net/v4/articles/?limit=12';

const CACHE_KEY_LL2 = 'orbital_arc_ll2_v2';
const CACHE_KEY_SNAPI = 'orbital_arc_snapi_v2';
const CACHE_TTL_MS = 10 * 60 * 1000;

interface CacheEnvelope<T> {
  ts: number;
  data: T;
}

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > CACHE_TTL_MS) {
      return null;
    }
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore storage quota exceptions
  }
}

function validateLaunchItem(raw: unknown): raw is LaunchItem {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return typeof obj.id === 'string' && typeof obj.name === 'string' && typeof obj.net === 'string';
}

function validateNewsItem(raw: unknown): NewsArticle | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== 'string' || typeof obj.url !== 'string') return null;
  const safeUrl = safeExternalUrl(obj.url);
  if (!safeUrl) return null;
  return {
    id: typeof obj.id === 'number' || typeof obj.id === 'string' ? obj.id : safeUrl,
    title: sanitizeText(obj.title),
    url: safeUrl,
    image_url: safeExternalUrl(typeof obj.image_url === 'string' ? obj.image_url : null) || undefined,
    news_site: sanitizeText(obj.news_site, 'Spaceflight News'),
    summary: sanitizeText(obj.summary, ''),
    published_at: typeof obj.published_at === 'string' ? obj.published_at : new Date().toISOString(),
    featured: Boolean(obj.featured),
    isFallback: false,
  };
}

export async function fetchUpcomingLaunches(
  forceRefresh = false,
  signal?: AbortSignal
): Promise<{
  launches: LaunchItem[];
  mode: ApiConnectionMode;
  error?: string;
}> {
  if (!forceRefresh) {
    const cached = readCache<LaunchItem[]>(CACHE_KEY_LL2);
    if (cached && cached.length > 0) {
      return { launches: cached, mode: 'cached' };
    }
  }

  let lastErr = 'Unable to reach Launch Library 2 API.';
  for (const endpoint of [LL2_PRIMARY, LL2_DEV]) {
    try {
      const res = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        signal,
      });
      if (!res.ok) {
        lastErr = `LL2 responded with HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as { results?: unknown[] };
      if (Array.isArray(json.results)) {
        const validated = json.results.filter(validateLaunchItem);
        if (validated.length > 0) {
          writeCache(CACHE_KEY_LL2, validated);
          return { launches: validated, mode: 'live' };
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        throw err;
      }
      lastErr = (err as Error).message || 'Network request failed';
    }
  }

  return {
    launches: buildFallbackLaunches(),
    mode: 'fallback',
    error: lastErr,
  };
}

export async function fetchSpaceflightNews(
  forceRefresh = false,
  signal?: AbortSignal
): Promise<{
  articles: NewsArticle[];
  mode: ApiConnectionMode;
  error?: string;
}> {
  if (!forceRefresh) {
    const cached = readCache<NewsArticle[]>(CACHE_KEY_SNAPI);
    if (cached && cached.length > 0) {
      return { articles: cached, mode: 'cached' };
    }
  }

  try {
    const res = await fetch(SNAPI_URL, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) {
      return {
        articles: FALLBACK_NEWS,
        mode: 'fallback',
        error: `SNAPI v4 responded with HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as { results?: unknown[] };
    const validated = Array.isArray(json.results)
      ? json.results.map(validateNewsItem).filter((item): item is NewsArticle => item !== null)
      : [];

    if (validated.length > 0) {
      writeCache(CACHE_KEY_SNAPI, validated);
      return { articles: validated, mode: 'live' };
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw err;
    }
    return {
      articles: FALLBACK_NEWS,
      mode: 'fallback',
      error: (err as Error).message || 'SNAPI network error',
    };
  }

  return {
    articles: FALLBACK_NEWS,
    mode: 'fallback',
    error: 'No valid articles returned from SNAPI v4',
  };
}
