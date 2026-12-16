import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Clock,
  ExternalLink,
  Globe2,
  History,
  MapPin,
  Radio,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Tv,
} from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import {
  ApiSyncMeta,
  LaunchItem,
  LiveControlPayload,
  MissionEventType,
} from '../../types/space';
import {
  formatCountdown,
  formatDateWindow,
  getAgencyDisplay,
  getMissionTitle,
  getRocketShortName,
  resolvePatchImage,
  safeExternalUrl,
  SVG_PATCH_FALLBACK,
} from '../../utils/formatters';
import {
  getSourceAttribution,
  getStatusBadgeClasses,
  isApproachingLaunchWindow,
  resolveMissionStatus,
} from '../../utils/missionStatus';

interface LiveMissionControlProps {
  launches: LaunchItem[];
  liveControl: LiveControlPayload;
  apiMeta: ApiSyncMeta;
  nowMs: number;
  selectedLaunch: LaunchItem | null;
  isSyncing: boolean;
  isTracked: (id: string) => boolean;
  onSyncNow: () => void;
  onSelectLaunch: (launch: LaunchItem) => void;
  onInspectMission: (launch: LaunchItem) => void;
  onToggleTrack: (launch: LaunchItem) => void;
  onFocusOnGlobe: (launch: LaunchItem) => void;
}

type IntelligenceTab = 'timeline' | 'calendar' | 'history' | 'monitors';

function eventBadgeStyle(type: MissionEventType): string {
  switch (type) {
    case 'DELAY_ALERT':
      return 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300';
    case 'LAUNCH_CONFIRMED':
    case 'MISSION_COMPLETED':
      return 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    case 'SCHEDULE_CHANGE':
    case 'NEW_MISSION':
      return 'border-sky-500/45 bg-sky-500/12 text-sky-700 dark:text-sky-300';
    default:
      return 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';
  }
}

function monitorBadgeStyle(status: string): string {
  switch (status) {
    case 'LIVE':
      return 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
    case 'CACHED':
      return 'border-sky-500/45 bg-sky-500/12 text-sky-700 dark:text-sky-300';
    case 'PRESERVED FALLBACK':
      return 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300';
    default:
      return 'border-red-500/45 bg-red-500/12 text-red-700 dark:text-red-300';
  }
}

function projectLonLat(lon: number, lat: number): { x: number; y: number } {
  const clampedLon = Math.max(-180, Math.min(180, lon));
  const clampedLat = Math.max(-85, Math.min(85, lat));
  return {
    x: ((clampedLon + 180) / 360) * 360,
    y: ((90 - clampedLat) / 180) * 180,
  };
}

export const LiveMissionControl: React.FC<LiveMissionControlProps> = ({
  launches,
  liveControl,
  apiMeta,
  nowMs,
  selectedLaunch,
  isSyncing,
  isTracked,
  onSyncNow,
  onSelectLaunch,
  onInspectMission,
  onToggleTrack,
  onFocusOnGlobe,
}) => {
  const { playCue } = useMissionAudio();
  const [activeTab, setActiveTab] = useState<IntelligenceTab>('timeline');

  const activeLaunch = selectedLaunch || launches[0] || null;

  // Identify upcoming launches entering critical pre-launch windows (< 48h) or with recent schedule changes
  const highlightedLaunches = useMemo(() => {
    const changedIds = new Set(
      liveControl.events
        .filter((e) => e.eventType === 'SCHEDULE_CHANGE' || e.eventType === 'DELAY_ALERT')
        .map((e) => e.launchId)
    );
    const list = launches.filter(
      (l, idx) =>
        idx === 0 || isApproachingLaunchWindow(l, nowMs) || changedIds.has(l.id)
    );
    return list.slice(0, 5);
  }, [launches, liveControl.events, nowMs]);

  const calendarGroups = useMemo(() => {
    const groups = new Map<string, LaunchItem[]>();
    launches.slice(0, 18).forEach((launch) => {
      const d = new Date(launch.net);
      const key = Number.isNaN(d.getTime())
        ? 'Unscheduled Window'
        : d.toLocaleDateString('en-US', {
            timeZone: 'UTC',
            weekday: 'short',
            month: 'short',
            day: '2-digit',
            year: 'numeric',
          }) + ' (UTC)';
      const bucket = groups.get(key) || [];
      bucket.push(launch);
      groups.set(key, bucket);
    });
    return Array.from(groups.entries());
  }, [launches]);

  const padMarkers = useMemo(() => {
    return launches
      .slice(0, 14)
      .map((launch) => {
        const lat = parseFloat(String(launch.pad?.latitude ?? ''));
        const lon = parseFloat(String(launch.pad?.longitude ?? ''));
        if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
        const pt = projectLonLat(lon, lat);
        return {
          launch,
          lat,
          lon,
          x: pt.x,
          y: pt.y,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [launches]);

  if (!activeLaunch) return null;

  const statusInfo = resolveMissionStatus(activeLaunch, nowMs);
  const netDates = formatDateWindow(activeLaunch.net);
  const lastSyncDates = formatDateWindow(liveControl.lastSuccessfulSyncAt || liveControl.lastSyncedAt || apiMeta.lastSyncedAt);
  const nextSyncCountdown = liveControl.nextScheduledSyncAt
    ? Math.max(0, Math.round((new Date(liveControl.nextScheduledSyncAt).getTime() - nowMs) / 1000))
    : null;

  const primaryStream = (activeLaunch.vidURLs || [])
    .map((v) => ({
      ...v,
      safeUrl: safeExternalUrl(v.url),
    }))
    .find((v) => Boolean(v.safeUrl));

  const officialInfoLink = (activeLaunch.infoURLs || [])
    .map((i) => ({ ...i, safeUrl: safeExternalUrl(i.url) }))
    .find((i) => Boolean(i.safeUrl));

  const activeLat = parseFloat(String(activeLaunch.pad?.latitude ?? ''));
  const activeLon = parseFloat(String(activeLaunch.pad?.longitude ?? ''));
  const hasActiveCoords = !Number.isNaN(activeLat) && !Number.isNaN(activeLon);
  const tracked = isTracked(activeLaunch.id);

  const clientNewsMonitorStatus =
    apiMeta.newsMode === 'live'
      ? 'LIVE'
      : apiMeta.newsMode === 'cached'
      ? 'CACHED'
      : 'PRESERVED FALLBACK';

  return (
    <section
      id="live-control"
      aria-labelledby="live-control-heading"
      className="rounded-xl border border-[var(--line-subtle)] mc-carbon-surface overflow-hidden shadow-lg"
    >
      {/* Top Command Banner */}
      <div className="px-5 sm:px-7 py-5 border-b border-[var(--line-subtle)] bg-slate-50/75 dark:bg-[#070d19]/90 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Radio className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2
              id="live-control-heading"
              className="font-display font-bold text-2xl sm:text-3xl tracking-[0.1em] uppercase text-slate-900 dark:text-white"
            >
              LIVE MISSION CONTROL
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded border text-[11px] font-label font-semibold tracking-[0.14em] uppercase ${
                liveControl.mode === 'live'
                  ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : liveControl.mode === 'cached'
                  ? 'border-sky-500/45 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                  : 'border-amber-500/45 bg-amber-500/12 text-amber-800 dark:text-amber-300'
              }`}
            >
              {liveControl.mode === 'live'
                ? 'AUTOMATED SYNC LIVE'
                : liveControl.mode === 'cached'
                ? 'CACHED INTELLIGENCE'
                : 'PRESERVED FALLBACK'}
            </span>
          </div>
          <p className="text-sm italic text-[var(--ink-secondary)] mt-1">
            Real-time intelligence. Every mission. Every launch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right font-mono-tech text-[11px] text-[var(--ink-muted)] leading-tight">
            <div>LAST SYNC: {lastSyncDates.utc}</div>
            {nextSyncCountdown !== null && (
              <div>
                NEXT AUTO SYNC: {Math.floor(nextSyncCountdown / 60)}m{' '}
                {String(nextSyncCountdown % 60).padStart(2, '0')}s
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              playCue('ui-click');
              onSyncNow();
            }}
            disabled={isSyncing}
            className="min-h-[38px] px-3.5 rounded bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 font-label font-semibold text-xs tracking-[0.14em] uppercase inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing…' : 'Sync Intelligence'}</span>
          </button>
        </div>
      </div>

      {/* Automated Approaching Launch Window Strip */}
      <div className="px-5 sm:px-7 py-3 border-b border-[var(--line-subtle)] bg-white/70 dark:bg-[#050a14] flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-label font-semibold tracking-[0.16em] uppercase text-sky-700 dark:text-sky-300 mr-1 shrink-0">
          <Bell className="w-3.5 h-3.5" />
          <span>Priority Windows:</span>
        </span>
        {highlightedLaunches.map((item) => {
          const st = resolveMissionStatus(item, nowMs);
          const isSelected = item.id === activeLaunch.id;
          const approaching = isApproachingLaunchWindow(item, nowMs);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playCue('ui-click');
                onSelectLaunch(item);
              }}
              className={`px-2.5 py-1.5 rounded border text-left transition-colors inline-flex items-center gap-2 text-xs ${
                isSelected
                  ? 'border-sky-500 bg-sky-500/15 text-slate-900 dark:text-white'
                  : 'border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/70 text-[var(--ink-secondary)] hover:border-sky-500/45'
              }`}
            >
              {approaching && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
              )}
              <span className="font-display font-semibold uppercase tracking-wide truncate max-w-[165px]">
                {getMissionTitle(item)}
              </span>
              <span className="font-mono-tech text-[10px] opacity-80 shrink-0">
                {st.status}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Command Workspace */}
      <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Featured Upcoming Mission Card */}
        <div className="lg:col-span-7 rounded-lg border border-[var(--line-subtle)] bg-white/85 dark:bg-[#08101e] p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            {/* Mission Title & Verified Status Badge */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <img
                  src={resolvePatchImage(activeLaunch)}
                  alt={`${getMissionTitle(activeLaunch)} patch`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = SVG_PATCH_FALLBACK;
                  }}
                  className="w-12 h-12 rounded-md border border-[var(--line-subtle)] object-contain bg-slate-950/90 p-1 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-label text-[11px] font-semibold tracking-[0.16em] uppercase text-sky-600 dark:text-sky-400">
                      {getAgencyDisplay(activeLaunch)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-label font-semibold tracking-[0.14em] uppercase ${getStatusBadgeClasses(
                        statusInfo.tone
                      )}`}
                    >
                      {statusInfo.status}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-2xl sm:text-3xl tracking-wide uppercase text-slate-900 dark:text-white mt-0.5 leading-tight">
                    {getMissionTitle(activeLaunch)}
                  </h3>
                  <p className="text-xs font-mono-tech text-[var(--ink-secondary)] mt-0.5">
                    {getRocketShortName(activeLaunch)} ·{' '}
                    {activeLaunch.pad?.name || 'Launch Complex'} (
                    {activeLaunch.pad?.location?.name || 'Site TBD'})
                  </p>
                </div>
              </div>
            </div>

            {/* Honest Verification Banner if T-0 passed without verified liftoff */}
            {statusInfo.awaitingConfirmation && (
              <div className="rounded border border-amber-500/45 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-label uppercase tracking-wider">
                    Awaiting Official Confirmation:
                  </strong>{' '}
                  {statusInfo.note}
                </div>
              </div>
            )}

            {/* Live T-Minus Countdown + Dual Clock Readout */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#050a14]">
              <div className="sm:col-span-1">
                <span className="block font-label text-[10px] tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                  Mission Clock
                </span>
                <div className="font-mono-tech text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-300 mt-1">
                  {formatCountdown(activeLaunch.net, nowMs)}
                </div>
              </div>
              <div>
                <span className="block font-label text-[10px] tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                  Scheduled UTC
                </span>
                <div className="font-mono-tech text-xs text-slate-900 dark:text-slate-100 mt-1.5">
                  {netDates.utc}
                </div>
              </div>
              <div>
                <span className="block font-label text-[10px] tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                  Local Launch Time
                </span>
                <div className="font-mono-tech text-xs text-slate-900 dark:text-slate-100 mt-1.5">
                  {netDates.local}
                </div>
              </div>
            </div>

            {/* Mission Description & Payload Specs */}
            <div className="space-y-3">
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                {activeLaunch.mission?.description ||
                  'Mission payload briefing awaiting full telemetry release from launch service provider.'}
              </p>

              {(activeLaunch.holdreason || activeLaunch.failreason) && (
                <div className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  <strong>Advisory:</strong>{' '}
                  {activeLaunch.holdreason || activeLaunch.failreason}
                </div>
              )}

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--line-subtle)] text-xs">
                <div>
                  <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-[var(--ink-muted)]">
                    Target Orbit
                  </dt>
                  <dd className="font-mono-tech font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeLaunch.mission?.orbit?.abbrev || 'Unconfirmed'}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-[var(--ink-muted)]">
                    Payload Class
                  </dt>
                  <dd className="text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                    {activeLaunch.mission?.type || 'Orbital Payload'}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-[var(--ink-muted)]">
                    Weather Go %
                  </dt>
                  <dd className="font-mono-tech text-slate-800 dark:text-slate-200 mt-0.5">
                    {typeof activeLaunch.probability === 'number' && activeLaunch.probability >= 0
                      ? `${activeLaunch.probability}%`
                      : 'Not issued'}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-[var(--ink-muted)]">
                    Verified State
                  </dt>
                  <dd className="text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                    {statusInfo.sourceText}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Action Bar */}
          <div className="pt-3 border-t border-[var(--line-subtle)] flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onInspectMission(activeLaunch)}
              className="min-h-[38px] px-4 rounded bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 font-label font-semibold text-xs tracking-[0.14em] uppercase inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Mission Dossier</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleTrack(activeLaunch)}
              className={`min-h-[38px] px-3.5 rounded border font-label font-semibold text-xs tracking-[0.12em] uppercase inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                tracked
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--line-subtle)] text-slate-700 dark:text-slate-200 hover:border-sky-500/50'
              }`}
            >
              {tracked ? (
                <>
                  <BookmarkCheck className="w-3.5 h-3.5" />
                  <span>Tracked in Watchlist</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Track Mission</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                playCue('orbital-toggle');
                onFocusOnGlobe(activeLaunch);
              }}
              className="min-h-[38px] px-3.5 rounded border border-[var(--line-subtle)] hover:border-sky-500/50 font-label font-semibold text-xs tracking-[0.12em] uppercase text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Globe2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Show Pad on 3D Earth</span>
            </button>
          </div>
        </div>

        {/* Right Intelligence Column: Broadcast + Launch Complex Map + Attribution */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Official Live Launch Coverage Card */}
          <div className="rounded-lg border border-[var(--line-subtle)] bg-white/85 dark:bg-[#08101e] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-label font-semibold text-xs tracking-[0.16em] uppercase text-slate-900 dark:text-white">
                <Tv className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Live Launch Coverage</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-label font-semibold tracking-wider uppercase ${
                  primaryStream
                    ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                {primaryStream ? 'Stream Published' : 'Not Yet Published'}
              </span>
            </div>

            {primaryStream && primaryStream.safeUrl ? (
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--ink-secondary)]">
                  Official webcast indexed by{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {primaryStream.publisher ||
                      activeLaunch.launch_service_provider?.name ||
                      'Launch Provider'}
                  </strong>
                  {primaryStream.title ? ` — ${primaryStream.title}` : ''}.
                </p>
                <a
                  href={primaryStream.safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => playCue('ui-click')}
                  className="w-full min-h-[38px] px-4 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-label font-semibold text-xs tracking-[0.14em] uppercase inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Tv className="w-4 h-4" />
                  <span>WATCH LIVE</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#050a14] p-3 text-xs text-[var(--ink-secondary)] space-y-2">
                <p>
                  No official livestream URL has been published yet by{' '}
                  <strong>
                    {activeLaunch.launch_service_provider?.name || 'the launch provider'}
                  </strong>
                  . Check back closer to T-1 hour.
                </p>
                {officialInfoLink?.safeUrl && (
                  <a
                    href={officialInfoLink.safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 hover:underline font-label font-semibold text-[11px] uppercase tracking-wider"
                  >
                    <span>Official Mission Reference</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Launch Site World Coordinate Map */}
          <div className="rounded-lg border border-[var(--line-subtle)] bg-white/85 dark:bg-[#08101e] p-4 space-y-2.5 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-label font-semibold text-xs tracking-[0.16em] uppercase text-slate-900 dark:text-white">
                <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Launch Site Coordinate Grid</span>
              </span>
              <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                {hasActiveCoords
                  ? `${activeLat.toFixed(2)}°, ${activeLon.toFixed(2)}°`
                  : 'Coords unconfirmed'}
              </span>
            </div>

            <div className="relative rounded border border-[var(--line-subtle)] bg-[#040914] overflow-hidden">
              <svg
                viewBox="0 0 360 180"
                role="img"
                aria-label="Global Launch Complex Coordinate Projection"
                className="w-full h-36 sm:h-40 block"
              >
                {/* Equirectangular Graticule */}
                {[30, 60, 90, 120, 150].map((y) => (
                  <line
                    key={`lat-${y}`}
                    x1={0}
                    y1={y}
                    x2={360}
                    y2={y}
                    stroke={y === 90 ? 'rgba(56,189,248,0.28)' : 'rgba(148,163,184,0.12)'}
                    strokeWidth={y === 90 ? 0.8 : 0.5}
                  />
                ))}
                {[60, 120, 180, 240, 300].map((x) => (
                  <line
                    key={`lon-${x}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={180}
                    stroke={x === 180 ? 'rgba(56,189,248,0.24)' : 'rgba(148,163,184,0.12)'}
                    strokeWidth={0.5}
                  />
                ))}

                {/* Stylized Continental Outlines for Spatial Reference */}
                <g fill="rgba(56,189,248,0.12)" stroke="rgba(125,211,252,0.28)" strokeWidth="0.6">
                  {/* North America */}
                  <polygon points="35,28 96,24 114,42 102,68 82,78 65,64 46,48" />
                  {/* South America */}
                  <polygon points="98,84 128,94 132,126 114,154 102,128" />
                  {/* Europe & Africa */}
                  <polygon points="168,26 208,24 214,48 198,56 172,50" />
                  <polygon points="168,58 212,62 224,96 204,138 182,122 170,84" />
                  {/* Asia */}
                  <polygon points="212,24 316,28 326,64 294,82 248,84 216,62" />
                  {/* Australia */}
                  <polygon points="282,110 320,114 322,138 286,136" />
                </g>

                {/* Launch Complex Pins */}
                {padMarkers.map((pm) => {
                  const isSel = pm.launch.id === activeLaunch.id;
                  return (
                    <g
                      key={pm.launch.id}
                      onClick={() => {
                        playCue('ui-click');
                        onSelectLaunch(pm.launch);
                      }}
                      className="cursor-pointer"
                    >
                      {isSel && (
                        <circle
                          cx={pm.x}
                          cy={pm.y}
                          r={8}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth="1.2"
                          strokeDasharray="2 2"
                        />
                      )}
                      <circle
                        cx={pm.x}
                        cy={pm.y}
                        r={isSel ? 3.5 : 2.2}
                        fill={isSel ? '#34d399' : '#38bdf8'}
                        opacity={isSel ? 1 : 0.72}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono-tech text-[var(--ink-muted)]">
              <span className="truncate">Source: {getSourceAttribution(activeLaunch)}</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Sub-Module Navigation & Panels */}
      <div className="border-t border-[var(--line-subtle)]">
        <div
          role="tablist"
          aria-label="Live Mission Control Modules"
          className="px-5 sm:px-7 py-2.5 bg-slate-50/70 dark:bg-[#050a14] border-b border-[var(--line-subtle)] flex flex-wrap items-center gap-2"
        >
          {(
            [
              { id: 'timeline', label: 'Mission Event Timeline', Icon: Clock },
              { id: 'calendar', label: 'Global Launch Calendar', Icon: Calendar },
              { id: 'history', label: 'Launch History', Icon: History },
              { id: 'monitors', label: 'API Monitoring Panel', Icon: Activity },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playCue('section-switch');
                  setActiveTab(id);
                }}
                className={`min-h-[34px] px-3 rounded border text-xs font-label font-semibold tracking-[0.12em] uppercase inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-sky-500/60 bg-sky-600 text-white dark:bg-sky-500/20 dark:text-sky-300'
                    : 'border-[var(--line-subtle)] bg-white dark:bg-slate-900/70 text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-7">
          {activeTab === 'timeline' && (
            <div className="space-y-3">
              {liveControl.events.length === 0 ? (
                <div className="py-6 text-center text-sm text-[var(--ink-muted)]">
                  Verified mission status and schedule delta events appear here automatically after synchronization.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto mc-scroll pr-1">
                  {liveControl.events.slice(0, 25).map((evt) => (
                    <div
                      key={evt.id}
                      className="rounded border border-[var(--line-subtle)] bg-white/80 dark:bg-slate-900/60 p-3 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-label font-semibold uppercase tracking-wider ${eventBadgeStyle(
                              evt.eventType
                            )}`}
                          >
                            {evt.eventType.replace(/_/g, ' ')}
                          </span>
                          <span className="font-display font-semibold text-sm uppercase text-slate-900 dark:text-white">
                            {evt.missionName}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-secondary)]">{evt.summary}</p>
                        {(evt.previousValue || evt.newValue) && (
                          <div className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                            {evt.previousValue ? `${evt.previousValue} -> ` : ''}
                            {evt.newValue}
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono-tech text-[11px] text-[var(--ink-muted)] shrink-0">
                        <div>{formatDateWindow(evt.occurredAt).utc}</div>
                        <div className="text-[10px] opacity-80">{evt.sourceName}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="space-y-4 max-h-[380px] overflow-y-auto mc-scroll pr-1">
              {calendarGroups.map(([dateLabel, items]) => (
                <div key={dateLabel} className="space-y-2">
                  <h4 className="font-label font-semibold text-xs tracking-[0.16em] uppercase text-sky-700 dark:text-sky-300 border-b border-[var(--line-subtle)] pb-1">
                    {dateLabel}
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {items.map((launch) => {
                      const st = resolveMissionStatus(launch, nowMs);
                      const win = formatDateWindow(launch.net);
                      return (
                        <button
                          key={launch.id}
                          type="button"
                          onClick={() => {
                            playCue('ui-click');
                            onSelectLaunch(launch);
                          }}
                          className={`text-left p-3 rounded border transition-colors flex items-center justify-between gap-3 ${
                            launch.id === activeLaunch.id
                              ? 'border-sky-500 bg-sky-500/10'
                              : 'border-[var(--line-subtle)] bg-white/80 dark:bg-slate-900/60 hover:border-sky-500/45'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-display font-semibold text-sm uppercase text-slate-900 dark:text-white truncate">
                              {getMissionTitle(launch)}
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] truncate">
                              {getRocketShortName(launch)} · {launch.pad?.location?.name || 'Pad TBD'}
                            </div>
                            <div className="font-mono-tech text-[11px] text-sky-600 dark:text-sky-300 mt-1">
                              {win.local} (Local)
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[10px] font-label font-semibold uppercase tracking-wider ${getStatusBadgeClasses(
                                st.tone
                              )}`}
                            >
                              {st.status}
                            </span>
                            <div className="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
                              {formatCountdown(launch.net, nowMs)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'history' && (
            <div>
              {liveControl.history.length === 0 ? (
                <div className="py-6 text-center text-sm text-[var(--ink-muted)]">
                  Historical launch records load automatically from Launch Library 2 when upstream bandwidth permits. Click Sync Intelligence to retry.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto mc-scroll pr-1">
                  {liveControl.history.map((item) => {
                    const st = resolveMissionStatus(item, nowMs);
                    const win = formatDateWindow(item.net);
                    return (
                      <div
                        key={item.id}
                        className="rounded border border-[var(--line-subtle)] bg-white/80 dark:bg-slate-900/60 p-3.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-[10px] uppercase tracking-wider text-sky-600 dark:text-sky-400 truncate">
                              {getAgencyDisplay(item)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-label font-semibold uppercase tracking-wider shrink-0 ${getStatusBadgeClasses(
                                st.tone
                              )}`}
                            >
                              {st.status}
                            </span>
                          </div>
                          <h4 className="font-display font-semibold text-base uppercase text-slate-900 dark:text-white mt-1 line-clamp-1">
                            {getMissionTitle(item)}
                          </h4>
                          <p className="text-xs text-[var(--ink-secondary)] truncate">
                            {getRocketShortName(item)}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line-subtle)] text-[11px] font-mono-tech text-[var(--ink-muted)]">
                          <span>{win.utc}</span>
                          <button
                            type="button"
                            onClick={() => onInspectMission(item)}
                            className="text-sky-600 dark:text-sky-400 hover:underline font-label font-semibold uppercase tracking-wider"
                          >
                            Dossier
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'monitors' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {liveControl.apiMonitors.map((mon) => (
                <div
                  key={mon.id}
                  className="rounded border border-[var(--line-subtle)] bg-white/80 dark:bg-slate-900/60 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-sm uppercase text-slate-900 dark:text-white truncate">
                      {mon.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-label font-semibold uppercase tracking-wider shrink-0 ${monitorBadgeStyle(
                        mon.status
                      )}`}
                    >
                      {mon.status}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono-tech text-[var(--ink-muted)] truncate">
                    {mon.endpoint}
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-[11px] font-mono-tech pt-1">
                    <div>
                      <dt className="text-[var(--ink-muted)]">HTTP / Latency</dt>
                      <dd className="text-slate-900 dark:text-slate-100">
                        {mon.httpStatus ?? '—'} · {mon.latencyMs ? `${mon.latencyMs}ms` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--ink-muted)]">Records</dt>
                      <dd className="text-slate-900 dark:text-slate-100">{mon.recordsCount}</dd>
                    </div>
                  </dl>
                  {mon.note && (
                    <p className="text-[11px] text-[var(--ink-secondary)] border-t border-[var(--line-subtle)] pt-1.5">
                      {mon.note}
                    </p>
                  )}
                </div>
              ))}

              <div className="rounded border border-[var(--line-subtle)] bg-white/80 dark:bg-slate-900/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm uppercase text-slate-900 dark:text-white">
                    Spaceflight News API v4
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-label font-semibold uppercase tracking-wider ${monitorBadgeStyle(
                      clientNewsMonitorStatus
                    )}`}
                  >
                    {clientNewsMonitorStatus}
                  </span>
                </div>
                <div className="text-[11px] font-mono-tech text-[var(--ink-muted)] truncate">
                  https://api.spaceflightnewsapi.net/v4/articles/
                </div>
                <p className="text-[11px] text-[var(--ink-secondary)] border-t border-[var(--line-subtle)] pt-1.5">
                  {apiMeta.newsError || 'Client news dispatch wire active with session caching.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
