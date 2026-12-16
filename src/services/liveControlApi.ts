import { buildFallbackLaunches } from '../data/fallbackData';
import { ApiMonitorEntry, LaunchItem, LiveControlPayload, MissionEventRecord } from '../types/space';

const LIVE_CONTROL_STATE_URL = '/api/live-control/state';
const LIVE_CONTROL_SYNC_URL = '/api/live-control/sync';

function validateLaunchArray(arr: unknown): LaunchItem[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter((item): item is LaunchItem => {
    if (!item || typeof item !== 'object') return false;
    const obj = item as Record<string, unknown>;
    return typeof obj.id === 'string' && typeof obj.name === 'string' && typeof obj.net === 'string';
  });
}

function validateEvents(arr: unknown): MissionEventRecord[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (e): e is MissionEventRecord =>
      Boolean(e) &&
      typeof e === 'object' &&
      typeof (e as Record<string, unknown>).id === 'string' &&
      typeof (e as Record<string, unknown>).summary === 'string'
  );
}

function validateMonitors(arr: unknown): ApiMonitorEntry[] {
  if (!Array.isArray(arr)) return [];
  return arr.filter(
    (m): m is ApiMonitorEntry =>
      Boolean(m) &&
      typeof m === 'object' &&
      typeof (m as Record<string, unknown>).id === 'string' &&
      typeof (m as Record<string, unknown>).name === 'string'
  );
}

export async function fetchLiveControlState(
  forceRefresh = false,
  signal?: AbortSignal
): Promise<LiveControlPayload> {
  try {
    const endpoint = forceRefresh ? LIVE_CONTROL_SYNC_URL : LIVE_CONTROL_STATE_URL;
    const res = await fetch(endpoint, {
      method: forceRefresh ? 'POST' : 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });

    if (!res.ok) {
      throw new Error(`Live Control backend HTTP ${res.status}`);
    }

    const json = (await res.json()) as Partial<LiveControlPayload>;
    const upcoming = validateLaunchArray(json.upcoming);
    const history = validateLaunchArray(json.history);
    const events = validateEvents(json.events);
    const apiMonitors = validateMonitors(json.apiMonitors);

    return {
      upcoming: upcoming.length > 0 ? upcoming : buildFallbackLaunches(),
      history,
      events,
      apiMonitors,
      mode: json.mode || (upcoming.length > 0 ? 'live' : 'fallback'),
      lastSyncedAt: json.lastSyncedAt || null,
      lastSuccessfulSyncAt: json.lastSuccessfulSyncAt || null,
      nextScheduledSyncAt: json.nextScheduledSyncAt || null,
      error: json.error,
    };
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw err;
    }
    return {
      upcoming: buildFallbackLaunches(),
      history: [],
      events: [],
      apiMonitors: [
        {
          id: 'll2-upcoming',
          name: 'Launch Library 2 (Upcoming)',
          endpoint: 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/',
          status: 'PRESERVED FALLBACK',
          lastCheckedAt: new Date().toISOString(),
          lastSuccessAt: null,
          latencyMs: null,
          httpStatus: null,
          recordsCount: 6,
          note: (err as Error).message || 'Live control backend unreachable.',
        },
      ],
      mode: 'fallback',
      lastSyncedAt: new Date().toISOString(),
      lastSuccessfulSyncAt: null,
      nextScheduledSyncAt: null,
      error: (err as Error).message || 'Live Mission Control backend unreachable.',
    };
  }
}
