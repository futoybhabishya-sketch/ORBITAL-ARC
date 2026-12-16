import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15-minute CelesTrak cache

interface CelesTrakOmmRecord {
  OBJECT_NAME: string;
  OBJECT_ID: string;
  EPOCH: string;
  MEAN_MOTION: number;
  ECCENTRICITY: number;
  INCLINATION: number;
  RA_OF_ASC_NODE: number;
  ARG_OF_PERICENTER: number;
  MEAN_ANOMALY: number;
  EPHEMERIS_TYPE?: number;
  CLASSIFICATION_TYPE?: string;
  NORAD_CAT_ID: number;
  ELEMENT_SET_NO?: number;
  REV_AT_EPOCH?: number;
  BSTAR?: number;
  MEAN_MOTION_DOT?: number;
  MEAN_MOTION_DDOT?: number;
}

type OrbitCategory = 'LEO' | 'MEO' | 'GEO' | 'HEO';

interface NormalizedSatelliteRecord {
  noradId: number;
  name: string;
  objectId: string;
  epoch: string;
  orbitCategory: OrbitCategory;
  operator: string;
  verifiedStatus: string;
  inclinationDeg: number;
  meanMotionRevPerDay: number;
  eccentricity: number;
  dataOrigin: 'LIVE_CELESTRAK';
  omm: CelesTrakOmmRecord;
}

interface SatelliteCacheEntry {
  fetchedAt: string;
  expiresAt: number;
  satellites: NormalizedSatelliteRecord[];
}

let satelliteCache: SatelliteCacheEntry | null = null;

interface GitHubRepoSummary {
  id: number;
  name: string;
  description: string | null;
  htmlUrl: string;
  language: string | null;
  stars: number;
  forks: number;
  updatedAt: string;
}

interface GitHubCacheEntry {
  fetchedAt: string;
  expiresAt: number;
  repos: GitHubRepoSummary[];
}

const GITHUB_USERNAME = 'futoybhabishya-sketch';
const GITHUB_REPOS_URL = `https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=updated&per_page=8&type=owner`;
let githubCache: GitHubCacheEntry | null = null;

async function loadGitHubRepos(forceRefresh: boolean): Promise<GitHubCacheEntry> {
  if (!forceRefresh && githubCache && Date.now() < githubCache.expiresAt) {
    return githubCache;
  }

  const res = await fetch(GITHUB_REPOS_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'ORBITAL-ARC-MissionControl/1.0',
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`GitHub API responded with HTTP ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  if (!Array.isArray(json)) {
    throw new Error('Unexpected GitHub API payload');
  }

  const repos: GitHubRepoSummary[] = [];
  for (const item of json) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (
      typeof r.id !== 'number' ||
      typeof r.name !== 'string' ||
      typeof r.html_url !== 'string' ||
      !r.html_url.startsWith('https://github.com/')
    ) {
      continue;
    }
    repos.push({
      id: r.id,
      name: sanitizeLabel(r.name),
      description: typeof r.description === 'string' ? sanitizeLabel(r.description) : null,
      htmlUrl: r.html_url,
      language: typeof r.language === 'string' ? sanitizeLabel(r.language) : null,
      stars: typeof r.stargazers_count === 'number' ? r.stargazers_count : 0,
      forks: typeof r.forks_count === 'number' ? r.forks_count : 0,
      updatedAt: typeof r.updated_at === 'string' ? r.updated_at : new Date().toISOString(),
    });
  }

  const entry: GitHubCacheEntry = {
    fetchedAt: new Date().toISOString(),
    expiresAt: Date.now() + 10 * 60 * 1000,
    repos,
  };
  githubCache = entry;
  return entry;
}

// Strictly allowlisted upstream CelesTrak GP/OMM groups
const CELESTRAK_SOURCES: ReadonlyArray<{
  group: string;
  url: string;
  limit: number;
}> = [
  {
    group: 'stations',
    url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json',
    limit: 10,
  },
  {
    group: 'science',
    url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=science&FORMAT=json',
    limit: 16,
  },
  {
    group: 'weather',
    url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=json',
    limit: 12,
  },
  {
    group: 'gps-ops',
    url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=json',
    limit: 14,
  },
  {
    group: 'galileo',
    url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=galileo&FORMAT=json',
    limit: 8,
  },
  {
    group: 'geo',
    url: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=geo&FORMAT=json',
    limit: 14,
  },
];

function classifyOrbit(meanMotion: number, eccentricity: number): OrbitCategory {
  if (eccentricity >= 0.25) return 'HEO';
  if (meanMotion >= 11.25) return 'LEO';
  if (meanMotion >= 1.4 && meanMotion < 11.25) return 'MEO';
  return 'GEO';
}

// Only return verified operator/agency names for unambiguous cataloged families
function resolveVerifiedOperator(name: string): string {
  const upper = name.toUpperCase();
  if (upper.includes('ISS') || upper.includes('ZARYA')) {
    return 'NASA / Roscosmos / ESA / JAXA / CSA';
  }
  if (upper.includes('CSS') || upper.includes('TIANHE') || upper.includes('SHENZHOU')) {
    return 'CMSA (China Manned Space)';
  }
  if (upper.includes('HST') || upper.includes('HUBBLE')) {
    return 'NASA / ESA';
  }
  if (upper.includes('GPS ')) {
    return 'U.S. Space Force';
  }
  if (upper.includes('GALILEO') || upper.includes('GSAT')) {
    return 'ESA / EUSPA';
  }
  if (upper.includes('NOAA')) {
    return 'NOAA';
  }
  if (upper.includes('GOES')) {
    return 'NOAA / NASA';
  }
  if (upper.includes('METOP') || upper.includes('METEOSAT')) {
    return 'EUMETSAT';
  }
  if (upper.includes('HIMAWARI')) {
    return 'JMA (Japan Meteorological Agency)';
  }
  if (upper.includes('TERRA') || upper.includes('AQUA') || upper.includes('AURA')) {
    return 'NASA Earth Observing System';
  }
  if (upper.includes('SENTINEL')) {
    return 'ESA Copernicus';
  }
  if (upper.includes('STARLINK')) {
    return 'SpaceX';
  }
  if (upper.includes('ONEWEB')) {
    return 'Eutelsat OneWeb';
  }
  if (upper.includes('IRIDIUM')) {
    return 'Iridium Communications';
  }
  if (upper.includes('INTELSAT')) {
    return 'Intelsat';
  }
  if (upper.includes('SES-')) {
    return 'SES';
  }
  return 'Not disclosed in GP catalog';
}

function isValidOmmRecord(raw: unknown): raw is CelesTrakOmmRecord {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.OBJECT_NAME === 'string' &&
    typeof r.OBJECT_ID === 'string' &&
    typeof r.EPOCH === 'string' &&
    typeof r.NORAD_CAT_ID === 'number' &&
    Number.isFinite(r.NORAD_CAT_ID) &&
    typeof r.MEAN_MOTION === 'number' &&
    Number.isFinite(r.MEAN_MOTION) &&
    r.MEAN_MOTION > 0 &&
    typeof r.ECCENTRICITY === 'number' &&
    Number.isFinite(r.ECCENTRICITY) &&
    typeof r.INCLINATION === 'number' &&
    Number.isFinite(r.INCLINATION) &&
    typeof r.RA_OF_ASC_NODE === 'number' &&
    typeof r.ARG_OF_PERICENTER === 'number' &&
    typeof r.MEAN_ANOMALY === 'number'
  );
}

function sanitizeLabel(input: string): string {
  return input.replace(/[<>]/g, '').trim();
}

async function fetchCelesTrakGroup(
  url: string,
  limit: number
): Promise<NormalizedSatelliteRecord[]> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'ORBITAL-ARC-MissionControl/1.0',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`CelesTrak upstream HTTP ${res.status}`);
  }
  const json = (await res.json()) as unknown;
  if (!Array.isArray(json)) return [];

  const records: NormalizedSatelliteRecord[] = [];
  for (const item of json) {
    if (!isValidOmmRecord(item)) continue;
    const cleanName = sanitizeLabel(item.OBJECT_NAME);
    const orbitCategory = classifyOrbit(item.MEAN_MOTION, item.ECCENTRICITY);
    records.push({
      noradId: item.NORAD_CAT_ID,
      name: cleanName,
      objectId: sanitizeLabel(item.OBJECT_ID),
      epoch: item.EPOCH,
      orbitCategory,
      operator: resolveVerifiedOperator(cleanName),
      verifiedStatus: 'Active Cataloged GP Element (CelesTrak)',
      inclinationDeg: item.INCLINATION,
      meanMotionRevPerDay: item.MEAN_MOTION,
      eccentricity: item.ECCENTRICITY,
      dataOrigin: 'LIVE_CELESTRAK',
      omm: {
        ...item,
        OBJECT_NAME: cleanName,
        OBJECT_ID: sanitizeLabel(item.OBJECT_ID),
      },
    });
    if (records.length >= limit) break;
  }
  return records;
}

async function loadLiveSatellites(forceRefresh: boolean): Promise<SatelliteCacheEntry> {
  if (!forceRefresh && satelliteCache && Date.now() < satelliteCache.expiresAt) {
    return satelliteCache;
  }

  const results = await Promise.allSettled(
    CELESTRAK_SOURCES.map((src) => fetchCelesTrakGroup(src.url, src.limit))
  );

  const deduped = new Map<number, NormalizedSatelliteRecord>();
  for (const res of results) {
    if (res.status === 'fulfilled') {
      for (const sat of res.value) {
        if (!deduped.has(sat.noradId)) {
          deduped.set(sat.noradId, sat);
        }
      }
    }
  }

  const satellites = Array.from(deduped.values());
  if (satellites.length === 0) {
    throw new Error('All CelesTrak GP feeds returned empty or failed.');
  }

  const entry: SatelliteCacheEntry = {
    fetchedAt: new Date().toISOString(),
    expiresAt: Date.now() + CACHE_TTL_MS,
    satellites,
  };
  satelliteCache = entry;
  return entry;
}

const DATA_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'launch-intelligence.json');
const LL2_SYNC_INTERVAL_MS = 10 * 60 * 1000; // 10 min cadence (keeps combined LL2 calls safely under 15 req/hr)
const LL2_HISTORY_INTERVAL_MS = 30 * 60 * 1000;
const LL2_MIN_MANUAL_COOLDOWN_MS = 30 * 1000;

interface StoredLaunchRecord {
  id: string;
  name: string;
  net: string;
  window_start?: string | null;
  window_end?: string | null;
  status: {
    id: number;
    name: string;
    abbrev: string;
    description?: string;
  };
  probability?: number | null;
  holdreason?: string | null;
  failreason?: string | null;
  image?: string | { image_url?: string } | null;
  url?: string | null;
  rocket: Record<string, unknown>;
  launch_service_provider: Record<string, unknown>;
  mission?: Record<string, unknown> | null;
  pad?: Record<string, unknown> | null;
  mission_patches?: unknown[];
  vidURLs?: unknown[];
  infoURLs?: unknown[];
}

interface StoredMissionEvent {
  id: string;
  launchId: string;
  missionName: string;
  eventType:
    | 'NEW_MISSION'
    | 'SCHEDULE_CHANGE'
    | 'STATUS_CHANGE'
    | 'DELAY_ALERT'
    | 'LAUNCH_CONFIRMED'
    | 'MISSION_COMPLETED'
    | 'SYNC_VERIFIED';
  summary: string;
  previousValue?: string;
  newValue?: string;
  sourceName: string;
  occurredAt: string;
}

interface ServerApiMonitor {
  id: string;
  name: string;
  endpoint: string;
  status: 'LIVE' | 'CACHED' | 'PRESERVED FALLBACK' | 'UNAVAILABLE';
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  latencyMs: number | null;
  httpStatus: number | null;
  recordsCount: number;
  note?: string;
}

interface PersistedIntelligenceState {
  upcoming: StoredLaunchRecord[];
  history: StoredLaunchRecord[];
  events: StoredMissionEvent[];
  lastSyncedAt: string | null;
  lastSuccessfulSyncAt: string | null;
}

let intelligenceState: PersistedIntelligenceState = {
  upcoming: [],
  history: [],
  events: [],
  lastSyncedAt: null,
  lastSuccessfulSyncAt: null,
};

const apiMonitors = new Map<string, ServerApiMonitor>([
  [
    'll2-upcoming',
    {
      id: 'll2-upcoming',
      name: 'Launch Library 2 (Upcoming)',
      endpoint: 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/',
      status: 'CACHED',
      lastCheckedAt: null,
      lastSuccessAt: null,
      latencyMs: null,
      httpStatus: null,
      recordsCount: 0,
    },
  ],
  [
    'll2-history',
    {
      id: 'll2-history',
      name: 'Launch Library 2 (Previous / History)',
      endpoint: 'https://ll.thespacedevs.com/2.2.0/launch/previous/',
      status: 'CACHED',
      lastCheckedAt: null,
      lastSuccessAt: null,
      latencyMs: null,
      httpStatus: null,
      recordsCount: 0,
    },
  ],
  [
    'celestrak',
    {
      id: 'celestrak',
      name: 'CelesTrak GP/OMM Ephemeris',
      endpoint: 'https://celestrak.org/NORAD/elements/gp.php',
      status: 'CACHED',
      lastCheckedAt: null,
      lastSuccessAt: null,
      latencyMs: null,
      httpStatus: null,
      recordsCount: 0,
    },
  ],
  [
    'github',
    {
      id: 'github',
      name: 'GitHub Repositories API',
      endpoint: GITHUB_REPOS_URL,
      status: 'CACHED',
      lastCheckedAt: null,
      lastSuccessAt: null,
      latencyMs: null,
      httpStatus: null,
      recordsCount: 0,
    },
  ],
]);

let lastLl2FetchMs = 0;
let lastLl2HistoryFetchMs = 0;
let ll2BackoffUntilMs = 0;
let nextScheduledSyncIso: string | null = null;
let ll2SyncInFlight: Promise<void> | null = null;

function loadPersistedIntelligence(): void {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedIntelligenceState>;
    if (Array.isArray(parsed.upcoming)) intelligenceState.upcoming = parsed.upcoming;
    if (Array.isArray(parsed.history)) intelligenceState.history = parsed.history;
    if (Array.isArray(parsed.events)) intelligenceState.events = parsed.events.slice(0, 80);
    if (typeof parsed.lastSyncedAt === 'string') intelligenceState.lastSyncedAt = parsed.lastSyncedAt;
    if (typeof parsed.lastSuccessfulSyncAt === 'string') {
      intelligenceState.lastSuccessfulSyncAt = parsed.lastSuccessfulSyncAt;
    }
  } catch {
    // Ignore corrupted cache file; fresh fetch will rebuild
  }
}

function savePersistedIntelligence(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(intelligenceState, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only filesystems
  }
}

function isValidStoredLaunch(raw: unknown): raw is StoredLaunchRecord {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return typeof r.id === 'string' && typeof r.name === 'string' && typeof r.net === 'string';
}

async function fetchLl2Endpoint(
  monitorId: string,
  primaryUrl: string,
  fallbackUrl: string
): Promise<StoredLaunchRecord[]> {
  const started = Date.now();
  const prevMonitor = apiMonitors.get(monitorId)!;

  for (const url of [primaryUrl, fallbackUrl]) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ORBITAL-ARC-MissionControl/1.0',
        },
        signal: AbortSignal.timeout(9500),
      });

      const latencyMs = Date.now() - started;

      if (res.status === 429) {
        ll2BackoffUntilMs = Date.now() + 15 * 60 * 1000;
        apiMonitors.set(monitorId, {
          ...prevMonitor,
          status: intelligenceState.upcoming.length > 0 ? 'PRESERVED FALLBACK' : 'UNAVAILABLE',
          lastCheckedAt: new Date().toISOString(),
          latencyMs,
          httpStatus: 429,
          note: 'Upstream rate limit (HTTP 429); backing off 15m and preserving last known records.',
        });
        continue;
      }

      if (!res.ok) {
        apiMonitors.set(monitorId, {
          ...prevMonitor,
          status: intelligenceState.upcoming.length > 0 ? 'PRESERVED FALLBACK' : 'UNAVAILABLE',
          lastCheckedAt: new Date().toISOString(),
          latencyMs,
          httpStatus: res.status,
          note: `Upstream HTTP ${res.status}`,
        });
        continue;
      }

      const json = (await res.json()) as { results?: unknown[] };
      const list = Array.isArray(json.results) ? json.results.filter(isValidStoredLaunch) : [];
      const nowIso = new Date().toISOString();

      apiMonitors.set(monitorId, {
        ...prevMonitor,
        status: 'LIVE',
        lastCheckedAt: nowIso,
        lastSuccessAt: nowIso,
        latencyMs,
        httpStatus: res.status,
        recordsCount: list.length,
        note: url.includes('lldev') ? 'Synced via LL2 dev mirror' : 'Live upstream sync nominal',
      });

      return list;
    } catch (err) {
      apiMonitors.set(monitorId, {
        ...prevMonitor,
        status: intelligenceState.upcoming.length > 0 ? 'PRESERVED FALLBACK' : 'UNAVAILABLE',
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - started,
        httpStatus: null,
        note: err instanceof Error ? err.message : 'Network error',
      });
    }
  }

  return [];
}

function detectLaunchDiffs(
  previous: StoredLaunchRecord[],
  next: StoredLaunchRecord[],
  nowIso: string
): StoredMissionEvent[] {
  const prevMap = new Map(previous.map((l) => [l.id, l]));
  const events: StoredMissionEvent[] = [];

  for (const item of next) {
    const old = prevMap.get(item.id);
    if (!old) {
      if (previous.length > 0) {
        events.push({
          id: `evt-new-${item.id}-${Date.now()}`,
          launchId: item.id,
          missionName: item.name,
          eventType: 'NEW_MISSION',
          summary: `New mission added to live manifest: ${item.name}`,
          newValue: item.net,
          sourceName: 'Launch Library 2 (TheSpaceDevs)',
          occurredAt: nowIso,
        });
      }
      continue;
    }

    if (old.net !== item.net) {
      events.push({
        id: `evt-net-${item.id}-${Date.now()}`,
        launchId: item.id,
        missionName: item.name,
        eventType: 'SCHEDULE_CHANGE',
        summary: `Launch window updated for ${item.name}`,
        previousValue: old.net,
        newValue: item.net,
        sourceName: 'Launch Library 2 (TheSpaceDevs)',
        occurredAt: nowIso,
      });
    }

    const oldStatus = old.status?.name || old.status?.abbrev || '';
    const newStatus = item.status?.name || item.status?.abbrev || '';
    if (oldStatus !== newStatus && newStatus) {
      const lower = newStatus.toLowerCase();
      let eventType: StoredMissionEvent['eventType'] = 'STATUS_CHANGE';
      if (lower.includes('hold') || lower.includes('delay') || lower.includes('scrub') || lower.includes('postpon')) {
        eventType = 'DELAY_ALERT';
      } else if (lower.includes('in flight')) {
        eventType = 'LAUNCH_CONFIRMED';
      } else if (lower.includes('success')) {
        eventType = 'MISSION_COMPLETED';
      }

      events.push({
        id: `evt-st-${item.id}-${Date.now()}`,
        launchId: item.id,
        missionName: item.name,
        eventType,
        summary: `${item.name} status changed from "${oldStatus || 'Unknown'}" to "${newStatus}"`,
        previousValue: oldStatus,
        newValue: newStatus,
        sourceName: 'Launch Library 2 (TheSpaceDevs)',
        occurredAt: nowIso,
      });
    }
  }

  return events;
}

async function runLaunchIntelligenceSync(force = false): Promise<void> {
  if (ll2SyncInFlight) return ll2SyncInFlight;

  const nowMs = Date.now();
  if (nowMs < ll2BackoffUntilMs && intelligenceState.upcoming.length > 0) {
    return;
  }
  if (!force && lastLl2FetchMs > 0 && nowMs - lastLl2FetchMs < LL2_SYNC_INTERVAL_MS) {
    return;
  }
  if (force && lastLl2FetchMs > 0 && nowMs - lastLl2FetchMs < LL2_MIN_MANUAL_COOLDOWN_MS && intelligenceState.upcoming.length > 0) {
    return;
  }

  ll2SyncInFlight = (async () => {
    const fetchStartedMs = Date.now();
    lastLl2FetchMs = fetchStartedMs;
    const nowIso = new Date().toISOString();

    const shouldFetchHistory =
      intelligenceState.history.length === 0 ||
      fetchStartedMs - lastLl2HistoryFetchMs >= LL2_HISTORY_INTERVAL_MS ||
      (force && fetchStartedMs - lastLl2HistoryFetchMs >= 5 * 60 * 1000);

    if (shouldFetchHistory) {
      lastLl2HistoryFetchMs = fetchStartedMs;
    }

    const [upcomingList, historyList] = await Promise.all([
      fetchLl2Endpoint(
        'll2-upcoming',
        'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=20&mode=detailed',
        'https://lldev.thespacedevs.com/2.2.0/launch/upcoming/?limit=20&mode=detailed'
      ),
      shouldFetchHistory
        ? fetchLl2Endpoint(
            'll2-history',
            'https://ll.thespacedevs.com/2.2.0/launch/previous/?limit=12&mode=detailed',
            'https://lldev.thespacedevs.com/2.2.0/launch/previous/?limit=12&mode=detailed'
          )
        : Promise.resolve(intelligenceState.history),
    ]);

    intelligenceState.lastSyncedAt = nowIso;

    if (upcomingList.length > 0) {
      const detected = detectLaunchDiffs(intelligenceState.upcoming, upcomingList, nowIso);
      if (detected.length > 0) {
        intelligenceState.events = [...detected, ...intelligenceState.events].slice(0, 80);
      } else if (intelligenceState.events.length === 0) {
        const lead = upcomingList[0];
        intelligenceState.events = [
          {
            id: `evt-init-${lead.id}`,
            launchId: lead.id,
            missionName: lead.name,
            eventType: 'SYNC_VERIFIED',
            summary: `Automated launch intelligence synchronized ${upcomingList.length} upcoming missions.`,
            newValue: lead.status?.name || 'Scheduled',
            sourceName: 'Launch Library 2 (TheSpaceDevs)',
            occurredAt: nowIso,
          },
        ];
      }
      intelligenceState.upcoming = upcomingList;
      intelligenceState.lastSuccessfulSyncAt = nowIso;
    }

    if (historyList.length > 0) {
      intelligenceState.history = historyList;
      intelligenceState.lastSuccessfulSyncAt = nowIso;
    }

    nextScheduledSyncIso = new Date(Date.now() + LL2_SYNC_INTERVAL_MS).toISOString();
    savePersistedIntelligence();
  })().finally(() => {
    ll2SyncInFlight = null;
  });

  return ll2SyncInFlight;
}

async function createServer() {
  loadPersistedIntelligence();
  nextScheduledSyncIso = new Date(Date.now() + LL2_SYNC_INTERVAL_MS).toISOString();

  // Warm cache shortly after boot without blocking server startup, then run scheduled job
  const bootTimer = setTimeout(() => {
    void runLaunchIntelligenceSync(false);
  }, 800);
  const scheduledJob = setInterval(() => {
    void runLaunchIntelligenceSync(false);
  }, LL2_SYNC_INTERVAL_MS);
  bootTimer.unref?.();
  scheduledJob.unref?.();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      n2yoConfigured: Boolean(process.env.N2YO_API_KEY),
      lastLaunchSyncAt: intelligenceState.lastSuccessfulSyncAt,
      nextScheduledSyncAt: nextScheduledSyncIso,
    });
  });

  app.get('/api/live-control/state', async (_req: Request, res: Response) => {
    if (intelligenceState.upcoming.length === 0) {
      await runLaunchIntelligenceSync(false);
    }

    const upMon = apiMonitors.get('ll2-upcoming')!;
    const mode =
      upMon.status === 'LIVE'
        ? 'live'
        : intelligenceState.upcoming.length > 0
        ? 'cached'
        : 'fallback';

    res.json({
      upcoming: intelligenceState.upcoming,
      history: intelligenceState.history,
      events: intelligenceState.events,
      apiMonitors: Array.from(apiMonitors.values()),
      mode,
      lastSyncedAt: intelligenceState.lastSyncedAt,
      lastSuccessfulSyncAt: intelligenceState.lastSuccessfulSyncAt,
      nextScheduledSyncAt: nextScheduledSyncIso,
      error: upMon.status === 'UNAVAILABLE' ? upMon.note : undefined,
    });
  });

  app.post('/api/live-control/sync', async (_req: Request, res: Response) => {
    await runLaunchIntelligenceSync(true);
    const upMon = apiMonitors.get('ll2-upcoming')!;
    const mode =
      upMon.status === 'LIVE'
        ? 'live'
        : intelligenceState.upcoming.length > 0
        ? 'cached'
        : 'fallback';

    res.json({
      upcoming: intelligenceState.upcoming,
      history: intelligenceState.history,
      events: intelligenceState.events,
      apiMonitors: Array.from(apiMonitors.values()),
      mode,
      lastSyncedAt: intelligenceState.lastSyncedAt,
      lastSuccessfulSyncAt: intelligenceState.lastSuccessfulSyncAt,
      nextScheduledSyncAt: nextScheduledSyncIso,
      error: upMon.status === 'UNAVAILABLE' ? upMon.note : undefined,
    });
  });

  app.get('/api/satellites', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const rawLayer = typeof req.query.layer === 'string' ? req.query.layer.toUpperCase() : 'ALL';
    const allowedLayers = new Set(['ALL', 'LEO', 'MEO', 'GEO', 'HEO']);
    const layer = allowedLayers.has(rawLayer) ? rawLayer : 'ALL';
    const started = Date.now();

    try {
      const entry = await loadLiveSatellites(forceRefresh);
      const filtered =
        layer === 'ALL'
          ? entry.satellites
          : entry.satellites.filter((sat) => sat.orbitCategory === layer);

      apiMonitors.set('celestrak', {
        id: 'celestrak',
        name: 'CelesTrak GP/OMM Ephemeris',
        endpoint: 'https://celestrak.org/NORAD/elements/gp.php',
        status: 'LIVE',
        lastCheckedAt: new Date().toISOString(),
        lastSuccessAt: entry.fetchedAt,
        latencyMs: Date.now() - started,
        httpStatus: 200,
        recordsCount: entry.satellites.length,
      });

      res.json({
        status: 'live',
        source: 'CelesTrak GP/OMM',
        fetchedAt: entry.fetchedAt,
        count: filtered.length,
        satellites: filtered,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Satellite telemetry feed unavailable';
      apiMonitors.set('celestrak', {
        id: 'celestrak',
        name: 'CelesTrak GP/OMM Ephemeris',
        endpoint: 'https://celestrak.org/NORAD/elements/gp.php',
        status: 'UNAVAILABLE',
        lastCheckedAt: new Date().toISOString(),
        lastSuccessAt: satelliteCache?.fetchedAt ?? null,
        latencyMs: Date.now() - started,
        httpStatus: 503,
        recordsCount: 0,
        note: message,
      });
      res.status(503).json({
        status: 'unavailable',
        source: 'CelesTrak GP/OMM',
        fetchedAt: satelliteCache?.fetchedAt ?? null,
        error: message,
        satellites: [],
      });
    }
  });

  app.get('/api/github/repos', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const started = Date.now();
    try {
      const entry = await loadGitHubRepos(forceRefresh);
      apiMonitors.set('github', {
        id: 'github',
        name: 'GitHub Repositories API',
        endpoint: GITHUB_REPOS_URL,
        status: 'LIVE',
        lastCheckedAt: new Date().toISOString(),
        lastSuccessAt: entry.fetchedAt,
        latencyMs: Date.now() - started,
        httpStatus: 200,
        recordsCount: entry.repos.length,
      });
      res.json({
        status: 'live',
        username: GITHUB_USERNAME,
        profileUrl: `https://github.com/${GITHUB_USERNAME}`,
        fetchedAt: entry.fetchedAt,
        repos: entry.repos,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'GitHub repository feed unavailable';
      apiMonitors.set('github', {
        id: 'github',
        name: 'GitHub Repositories API',
        endpoint: GITHUB_REPOS_URL,
        status: githubCache?.repos?.length ? 'PRESERVED FALLBACK' : 'UNAVAILABLE',
        lastCheckedAt: new Date().toISOString(),
        lastSuccessAt: githubCache?.fetchedAt ?? null,
        latencyMs: Date.now() - started,
        httpStatus: 503,
        recordsCount: githubCache?.repos?.length ?? 0,
        note: message,
      });
      res.status(503).json({
        status: 'unavailable',
        username: GITHUB_USERNAME,
        profileUrl: `https://github.com/${GITHUB_USERNAME}`,
        fetchedAt: githubCache?.fetchedAt ?? null,
        error: message,
        repos: githubCache?.repos ?? [],
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ORBITAL ARC server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start ORBITAL ARC server:', err);
  process.exit(1);
});
