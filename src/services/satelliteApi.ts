import { DataFeedStatus, SatelliteApiResponse, SatelliteRecord } from '../types/satellite';

const CACHE_KEY_SATELLITES = 'orbital_arc_satellites_v1';
const CACHE_TTL_MS = 10 * 60 * 1000;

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
    const url = forceRefresh ? '/api/satellites?refresh=1' : '/api/satellites';
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!res.ok) {
      let msg = `Satellite telemetry endpoint returned HTTP ${res.status}`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) msg = errBody.error;
      } catch {
        // Ignore parse failures
      }
      return {
        satellites: [],
        status: 'DATA UNAVAILABLE',
        fetchedAt: null,
        source: 'CelesTrak GP/OMM',
        error: msg,
      };
    }

    const json = (await res.json()) as SatelliteApiResponse;
    if (json.status !== 'live' || !Array.isArray(json.satellites) || json.satellites.length === 0) {
      return {
        satellites: [],
        status: 'DATA UNAVAILABLE',
        fetchedAt: json.fetchedAt ?? null,
        source: json.source || 'CelesTrak GP/OMM',
        error: json.error || 'Live orbital catalog returned no valid elements.',
      };
    }

    const normalized: SatelliteRecord[] = json.satellites.map((item) => ({
      ...item,
      id: `norad-${item.noradId}`,
    }));

    const fetchedAt = json.fetchedAt || new Date().toISOString();
    const source = json.source || 'CelesTrak GP/OMM';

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
    return {
      satellites: [],
      status: 'DATA UNAVAILABLE',
      fetchedAt: null,
      source: 'CelesTrak GP/OMM',
      error: (err as Error).message || 'Network connection to satellite feed failed.',
    };
  }
}
