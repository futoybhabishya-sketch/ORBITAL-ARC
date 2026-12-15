import { DataFeedStatus, SatelliteRecord } from '../types/satellite';

const CACHE_KEY_SATELLITES = 'orbital_arc_satellites_v2';
const CACHE_TTL_MS = 10 * 60 * 1000;
const CELESTRAK_URL = 'https://celestrak.org';

interface SatelliteCacheEnvelope {
  ts: number;
  fetchedAt: string;
  source: string;
  satellites: SatelliteRecord[];
}

function readCache(): SatelliteCacheEnvelope | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY_SATELLITES);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SatelliteCacheEnvelope;
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > CACHE_TTL_MS) {
      return null;
    }
    if (!Array.isArray(parsed.satellites) || parsed.satellites.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(envelope: SatelliteCacheEnvelope): void {
  try {
    sessionStorage.setItem(CACHE_KEY_SATELLITES, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota errors
  }
}

export interface FetchSatellitesResult {
  satellites: SatelliteRecord[];
  status: DataFeedStatus;
  fetchedAt: string | null;
  source: string;
  error?: string;
}

export async function fetchLiveSatellites(
  forceRefresh = false,
  signal?: AbortSignal
): Promise<FetchSatellitesResult> {
  if (!forceRefresh) {
    const cached = readCache();
    if (cached) {
      return {
        satellites: cached.satellites,
        status: 'LIVE DATA',
        fetchedAt: cached.fetchedAt,
        source: cached.source,
      };
    }
  }

  try {
    const res = await fetch(CELESTRAK_URL, {
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!res.ok) {
      return {
        satellites: [],
        status: 'DATA UNAVAILABLE',
        fetchedAt: null,
        source: 'CelesTrak GP/OMM',
        error: `CelesTrak telemetry returned HTTP ${res.status}`,
      };
    }

    const rawList = (await res.json()) as Record<string, unknown>[];
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return {
        satellites: [],
        status: 'DATA UNAVAILABLE',
        fetchedAt: null,
        source: 'CelesTrak GP/OMM',
        error: 'Live orbital catalog returned no valid elements.',
      };
    }

    const normalized: SatelliteRecord[] = rawList.slice(0, 40).map((item, idx) => {
      const noradId = Number(item.NORAD_CAT_ID) || 90000 + idx;
      const meanMotion = Number(item.MEAN_MOTION) || 15.5;
      const category = meanMotion > 11.25 ? 'LEO' : meanMotion > 1.5 ? 'MEO' : 'GEO';
      return {
        id: `norad-${noradId}`,
        noradId,
        name: String(item.OBJECT_NAME || `SAT-${noradId}`),
        category,
        omm: item,
      } as unknown as SatelliteRecord;
    });

    const fetchedAt = new Date().toISOString();
    const source = 'CelesTrak GP/OMM';

    writeCache({
      ts: Date.now(),
      fetchedAt,
      source,
      satellites: normalized,
    });

    return {
      satellites: normalized,
      status: 'LIVE DATA',
      fetchedAt,
      source,
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw err;
    }
    const safeMsg = err instanceof Error ? err.message : 'Network connection to satellite feed failed.';
    return {
      satellites: [],
      status: 'DATA UNAVAILABLE',
      fetchedAt: null,
      source: 'CelesTrak GP/OMM',
      error: String(safeMsg),
    };
  }
}
