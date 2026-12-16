import { LaunchItem, UnifiedMissionStatus } from '../types/space';

export interface StatusDetails {
  status: UnifiedMissionStatus;
  verifiedConfirmed: boolean;
  awaitingConfirmation: boolean;
  sourceText: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'red' | 'slate';
  note: string;
}

/**
 * Strictly maps official Launch Library 2 status codes and known hold/failure descriptions
 * into the 10 standardized ORBITAL ARC mission statuses.
 * Never fabricates "LAUNCHED" simply because the scheduled T-0 clock elapsed.
 */
export function resolveMissionStatus(launch: LaunchItem, nowMs: number): StatusDetails {
  const id = launch.status?.id;
  const rawName = (launch.status?.name || '').toLowerCase();
  const rawAbbrev = (launch.status?.abbrev || '').toLowerCase();
  const holdReason = (launch.holdreason || '').toLowerCase();
  const failReason = (launch.failreason || '').toLowerCase();
  const netMs = new Date(launch.net).getTime();
  const hoursToNet = Number.isFinite(netMs) ? (netMs - nowMs) / 3600000 : Infinity;

  // 1. Official terminal & active flight states from LL2
  if (id === 3 || rawName.includes('success') || rawAbbrev === 'success') {
    return {
      status: 'COMPLETED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'Launch Successful',
      tone: 'emerald',
      note: 'Confirmed mission completion reported by launch provider / LL2.',
    };
  }

  if (id === 4 || id === 7 || rawName.includes('failure') || failReason.length > 0) {
    return {
      status: 'FAILED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'Launch Failure',
      tone: 'red',
      note: launch.failreason || 'Anomaly or failure reported in official launch feed.',
    };
  }

  if (id === 6 || rawName.includes('in flight')) {
    return {
      status: 'LAUNCHED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'In Flight',
      tone: 'emerald',
      note: 'Official liftoff / in-flight state verified in upstream launch feed.',
    };
  }

  // 2. Scrub / Hold / Delay / Postponement
  if (rawName.includes('scrub') || holdReason.includes('scrub')) {
    return {
      status: 'SCRUBBED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'Scrubbed',
      tone: 'red',
      note: launch.holdreason || 'Attempt scrubbed; awaiting new launch target.',
    };
  }

  if (rawName.includes('postpon')) {
    return {
      status: 'POSTPONED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'Postponed',
      tone: 'amber',
      note: launch.holdreason || 'Launch postponed pending rescheduled window.',
    };
  }

  if (id === 5 || rawName.includes('hold') || rawName.includes('delay')) {
    return {
      status: 'DELAYED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'On Hold / Delayed',
      tone: 'amber',
      note: launch.holdreason || launch.status?.description || 'Countdown hold or range delay reported.',
    };
  }

  // 3. Do NOT claim launch occurred simply because scheduled time arrived
  if (Number.isFinite(netMs) && nowMs > netMs + 90_000) {
    return {
      status: 'STATUS UNKNOWN',
      verifiedConfirmed: false,
      awaitingConfirmation: true,
      sourceText: launch.status?.name || 'Awaiting Official Confirmation',
      tone: 'amber',
      note: 'Scheduled T-0 has passed without an official liftoff or completion update from the provider.',
    };
  }

  // 4. Verified Go for Launch within T-24h -> COUNTDOWN ACTIVE, else SCHEDULED
  if (id === 1 || rawName.includes('go')) {
    if (hoursToNet <= 24 && hoursToNet >= -0.03) {
      return {
        status: 'COUNTDOWN ACTIVE',
        verifiedConfirmed: true,
        awaitingConfirmation: false,
        sourceText: launch.status?.name || 'Go for Launch',
        tone: 'cyan',
        note: 'Verified Go for Launch inside the 24-hour pre-launch window.',
      };
    }
    return {
      status: 'SCHEDULED',
      verifiedConfirmed: true,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'Go for Launch',
      tone: 'emerald',
      note: 'Confirmed Go for Launch; scheduled target window.',
    };
  }

  // 5. To Be Confirmed (8) or To Be Determined (2)
  if (id === 8 || rawName.includes('to be confirmed') || rawAbbrev === 'tbc') {
    return {
      status: 'UPCOMING',
      verifiedConfirmed: false,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'To Be Confirmed',
      tone: 'cyan',
      note: 'Estimated target date awaiting formal range confirmation.',
    };
  }

  if (id === 2 || rawName.includes('tbd') || rawName.includes('to be determined')) {
    return {
      status: 'UPCOMING',
      verifiedConfirmed: false,
      awaitingConfirmation: false,
      sourceText: launch.status?.name || 'To Be Determined',
      tone: 'slate',
      note: 'Tentative schedule window subject to final confirmation.',
    };
  }

  return {
    status: 'STATUS UNKNOWN',
    verifiedConfirmed: false,
    awaitingConfirmation: false,
    sourceText: launch.status?.name || 'Unverified Status',
    tone: 'slate',
    note: 'Current status unconfirmed by upstream telemetry.',
  };
}

export function isApproachingLaunchWindow(launch: LaunchItem, nowMs: number): boolean {
  const netMs = new Date(launch.net).getTime();
  if (!Number.isFinite(netMs)) return false;
  const diffHours = (netMs - nowMs) / 3600000;
  return diffHours >= -0.25 && diffHours <= 48;
}

export function getStatusBadgeClasses(tone: StatusDetails['tone']): string {
  switch (tone) {
    case 'cyan':
      return 'border-sky-500/45 bg-sky-500/12 text-sky-700 dark:text-sky-300';
    case 'emerald':
      return 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    case 'amber':
      return 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300';
    case 'red':
      return 'border-red-500/45 bg-red-500/12 text-red-700 dark:text-red-300';
    default:
      return 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }
}

export function getSourceAttribution(launch: LaunchItem): string {
  if (launch.isFallback) return 'ORBITAL ARC Preserved Demonstration Catalog';
  return launch.launch_service_provider?.name
    ? `Launch Library 2 (TheSpaceDevs) · ${launch.launch_service_provider.name}`
    : 'Launch Library 2 (TheSpaceDevs)';
}
