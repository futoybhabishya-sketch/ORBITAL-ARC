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

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      n2yoConfigured: Boolean(process.env.N2YO_API_KEY),
    });
  });

  app.get('/api/satellites', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const rawLayer = typeof req.query.layer === 'string' ? req.query.layer.toUpperCase() : 'ALL';
    const allowedLayers = new Set(['ALL', 'LEO', 'MEO', 'GEO', 'HEO']);
    const layer = allowedLayers.has(rawLayer) ? rawLayer : 'ALL';

    try {
      const entry = await loadLiveSatellites(forceRefresh);
      const filtered =
        layer === 'ALL'
          ? entry.satellites
          : entry.satellites.filter((sat) => sat.orbitCategory === layer);

      res.json({
        status: 'live',
        source: 'CelesTrak GP/OMM',
        fetchedAt: entry.fetchedAt,
        count: filtered.length,
        satellites: filtered,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Satellite telemetry feed unavailable';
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
    try {
      const entry = await loadGitHubRepos(forceRefresh);
      res.json({
        status: 'live',
        username: GITHUB_USERNAME,
        profileUrl: `https://github.com/${GITHUB_USERNAME}`,
        fetchedAt: entry.fetchedAt,
        repos: entry.repos,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'GitHub repository feed unavailable';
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
