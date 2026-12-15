import { LaunchItem } from '../types/space';

export const ROCKET_FALLBACKS = {
  spacex:
    'https://upload.wikimedia.org/wikipedia/commons/e/e1/Falcon_9_Demo-2_Launching_6_%283%29.jpg',
  falcon:
    'https://upload.wikimedia.org/wikipedia/commons/8/8f/Falcon_9_launch.jpg',
  isro:
    'https://commons.wikimedia.org/wiki/Special:FilePath/GSLV_Mk_III_Lift_Off_1.jpg?width=1400',
  nasa:
    'https://commons.wikimedia.org/wiki/Special:FilePath/Artemis_I_Launch_(NHQ202211160017).jpg?width=1400',
  rocketlab:
    'https://commons.wikimedia.org/wiki/Special:FilePath/Rocket_Lab_PREFIRE_and_Ice_Launch_(KSC-20240605-PH-RKL01_0005).jpg?width=1400',
  generic:
    'https://upload.wikimedia.org/wikipedia/commons/c/c0/Falcon_9_v1.1.jpg',
} as const;

export const SVG_ROCKET_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='0' y2='1'%3E%3Cstop offset='0%25' stop-color='%2309101d'/%3E%3Cstop offset='100%25' stop-color='%23121c2e'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='800' height='500' fill='url(%23g)'/%3E%3Ccircle cx='400' cy='250' r='140' fill='none' stroke='%2338bdf8' stroke-opacity='0.22' stroke-width='1.5' stroke-dasharray='6 6'/%3E%3Cpath d='M400 105 L425 185 L425 320 L450 360 L425 360 L415 390 L385 390 L375 360 L350 360 L375 320 L375 185 Z' fill='%2317243a' stroke='%237dd3fc' stroke-opacity='0.55' stroke-width='2'/%3E%3C/svg%3E";

export const SVG_PATCH_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 240'%3E%3Ccircle cx='120' cy='120' r='102' fill='%2309101d' stroke='%237dd3fc' stroke-opacity='0.35' stroke-width='3'/%3E%3Ccircle cx='120' cy='120' r='82' fill='none' stroke='%2338bdf8' stroke-opacity='0.4' stroke-width='1.5' stroke-dasharray='4 4'/%3E%3Cpath d='M65 162 Q120 55 175 162' fill='none' stroke='%2310b981' stroke-width='3.5' stroke-linecap='round'/%3E%3Ccircle cx='120' cy='96' r='10' fill='%2338bdf8'/%3E%3C/svg%3E";

export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeText(input: unknown, fallback = ''): string {
  if (typeof input !== 'string') return fallback;
  return input.replace(/[<>]/g, '').trim() || fallback;
}

export function resolveLaunchImage(launch: LaunchItem): string {
  const rawImg =
    typeof launch.image === 'string'
      ? launch.image
      : launch.image && typeof launch.image.image_url === 'string'
      ? launch.image.image_url
      : null;

  const safeRaw = safeExternalUrl(rawImg);
  if (safeRaw) return safeRaw;

  const safeRocket = safeExternalUrl(launch.rocket?.configuration?.image_url);
  if (safeRocket) return safeRocket;

  const provider = (launch.launch_service_provider?.name || '').toLowerCase();
  if (provider.includes('isro') || provider.includes('indian')) return ROCKET_FALLBACKS.isro;
  if (provider.includes('nasa')) return ROCKET_FALLBACKS.nasa;
  if (provider.includes('rocket lab')) return ROCKET_FALLBACKS.rocketlab;
  if (provider.includes('spacex')) return ROCKET_FALLBACKS.spacex;
  return ROCKET_FALLBACKS.falcon;
}

export function resolveVehicleImage(launch: LaunchItem): string {
  return safeExternalUrl(launch.rocket?.configuration?.image_url) || resolveLaunchImage(launch);
}

export function resolvePatchImage(launch: LaunchItem): string {
  const firstPatch = launch.mission_patches?.[0]?.image_url;
  return safeExternalUrl(firstPatch) || SVG_PATCH_FALLBACK;
}

export function getMissionTitle(launch: LaunchItem): string {
  if (launch.mission?.name) return sanitizeText(launch.mission.name);
  if (launch.name && launch.name.includes('|')) {
    return sanitizeText(launch.name.split('|').slice(1).join('|'));
  }
  return sanitizeText(launch.name, 'Orbital Flight');
}

export function getRocketShortName(launch: LaunchItem): string {
  return (
    sanitizeText(launch.rocket?.configuration?.full_name) ||
    sanitizeText(launch.rocket?.configuration?.name) ||
    (launch.name ? sanitizeText(launch.name.split('|')[0]) : 'Orbital Vehicle')
  );
}

export function getAgencyDisplay(launch: LaunchItem): string {
  const lsp = launch.launch_service_provider;
  if (!lsp) return 'ORBITAL PROVIDER';
  const abbr = sanitizeText(lsp.abbrev) || sanitizeText(lsp.name);
  const cc = sanitizeText(lsp.country_code || launch.pad?.location?.country_code || '');
  return cc ? `${abbr} [${cc}]` : abbr;
}

export interface StatusPresentation {
  tone: 'emerald' | 'amber' | 'cyan' | 'red';
  symbol: string;
  label: string;
}

export function getStatusPresentation(launch: LaunchItem): StatusPresentation {
  const raw = (launch.status?.name || launch.status?.abbrev || 'TBD').toLowerCase();
  if (raw.includes('in flight') || raw.includes('flight')) {
    return { tone: 'cyan', symbol: '▲', label: 'IN FLIGHT' };
  }
  if (raw.includes('success')) {
    return { tone: 'emerald', symbol: '✓', label: 'SUCCESS' };
  }
  if (raw.includes('fail') || raw.includes('scrub')) {
    return { tone: 'red', symbol: '✖', label: launch.status.abbrev?.toUpperCase() || 'SCRUB' };
  }
  if (raw.includes('hold') || raw.includes('delay')) {
    return { tone: 'amber', symbol: '▲', label: 'HOLD' };
  }
  if (raw.includes('go')) {
    return { tone: 'emerald', symbol: '●', label: 'GO FOR LAUNCH' };
  }
  return {
    tone: 'cyan',
    symbol: '◆',
    label: (launch.status?.abbrev || 'SCHEDULED').toUpperCase(),
  };
}

export function formatCountdown(isoDate: string, nowMs: number): string {
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return 'T- --:--:--:--';
  const diff = target - nowMs;
  const prefix = diff >= 0 ? 'T-' : 'T+';
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86400000);
  const hrs = Math.floor((abs % 86400000) / 3600000);
  const mins = Math.floor((abs % 3600000) / 60000);
  const secs = Math.floor((abs % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${prefix} ${pad(days)}:${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function formatDateWindow(iso: string | null | undefined): {
  utc: string;
  local: string;
} {
  if (!iso) return { utc: 'Not disclosed', local: 'Not disclosed' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { utc: 'Not disclosed', local: 'Not disclosed' };
  return {
    utc:
      d.toLocaleString('en-US', {
        timeZone: 'UTC',
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) + ' UTC',
    local: d.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
  };
}

export function formatMassMetricImperial(
  kg: number | null | undefined,
  unit: 'metric' | 'imperial'
): string {
  if (typeof kg !== 'number' || Number.isNaN(kg) || kg <= 0) return 'Not disclosed';
  if (unit === 'imperial') {
    return `${Math.round(kg * 2.20462).toLocaleString()} lb`;
  }
  return kg >= 1000
    ? `${(kg / 1000).toFixed(1)} t (${kg.toLocaleString()} kg)`
    : `${kg.toLocaleString()} kg`;
}

export function formatLengthMetricImperial(
  meters: number | null | undefined,
  unit: 'metric' | 'imperial'
): string {
  if (typeof meters !== 'number' || Number.isNaN(meters) || meters <= 0) return 'Not disclosed';
  if (unit === 'imperial') {
    return `${(meters * 3.28084).toFixed(1)} ft`;
  }
  return `${meters.toFixed(1)} m`;
}

export function getYoutubeEmbedUrl(rawUrl: string): string | null {
  const safe = safeExternalUrl(rawUrl);
  if (!safe) return null;
  const match = safe.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  if (!match) return null;
  return `https://www.youtube.com/embed/${match[1]}?autoplay=0&rel=0`;
}

export function getEstimatedInclinationDeg(launch: LaunchItem): number {
  const orb = (launch.mission?.orbit?.abbrev || '').toUpperCase();
  if (orb === 'SSO') return 97.6;
  if (orb === 'GTO' || orb === 'GEO') return 27.0;
  if (orb === 'TLI' || orb === 'HCO') return 28.5;
  const lat = parseFloat(String(launch.pad?.latitude ?? ''));
  if (!Number.isNaN(lat)) return Math.min(98, Math.max(28, Math.abs(lat)));
  return 51.6;
}
