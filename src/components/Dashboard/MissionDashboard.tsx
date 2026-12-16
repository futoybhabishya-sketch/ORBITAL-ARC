import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  RefreshCw,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import {
  ApiSyncMeta,
  DashboardPanelConfig,
  DashboardPanelId,
  LaunchItem,
  NewsArticle,
} from '../../types/space';
import { formatCountdown, getMissionTitle, getStatusPresentation } from '../../utils/formatters';

interface MissionDashboardProps {
  launches: LaunchItem[];
  articles: NewsArticle[];
  watchlistCount: number;
  nowMs: number;
  apiMeta: ApiSyncMeta;
  isRefreshing: boolean;
  panels: DashboardPanelConfig[];
  onRefreshApis: () => void;
  onTogglePanel: (id: DashboardPanelId) => void;
  onMovePanel: (id: DashboardPanelId, dir: -1 | 1) => void;
  onResetPanels: () => void;
  onInspectMission: (launch: LaunchItem) => void;
}

export const MissionDashboard: React.FC<MissionDashboardProps> = ({
  launches,
  articles,
  watchlistCount,
  nowMs,
  apiMeta,
  isRefreshing,
  panels,
  onRefreshApis,
  onTogglePanel,
  onMovePanel,
  onResetPanels,
  onInspectMission,
}) => {
  const { playCue } = useMissionAudio();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const metrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const scheduledToday = launches.filter((l) => l.net.slice(0, 10) === todayStr).length;
    const goOrConfirmed = launches.filter((l) => {
      const s = (l.status?.name || l.status?.abbrev || '').toLowerCase();
      return s.includes('go') || s.includes('success');
    }).length;
    const activeInFlight = launches.filter((l) =>
      (l.status?.name || '').toLowerCase().includes('in flight')
    ).length;

    const upcomingSorted = [...launches].sort(
      (a, b) => new Date(a.net).getTime() - new Date(b.net).getTime()
    );
    const nextLaunch =
      upcomingSorted.find((l) => new Date(l.net).getTime() >= nowMs) || upcomingSorted[0] || null;

    const providerCounts = new Map<string, number>();
    launches.forEach((l) => {
      const name = l.launch_service_provider?.abbrev || l.launch_service_provider?.name || 'Other';
      providerCounts.set(name, (providerCounts.get(name) || 0) + 1);
    });
    const topProviders = Array.from(providerCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      totalUpcoming: launches.length,
      scheduledToday,
      goOrConfirmed,
      activeInFlight,
      nextLaunch,
      topProviders,
    };
  }, [launches, nowMs]);

  const ll2Badge =
    apiMeta.launchesMode === 'live'
      ? {
          label: 'LIVE API',
          cls: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
        }
      : apiMeta.launchesMode === 'cached'
      ? {
          label: 'CACHED (10M)',
          cls: 'text-sky-700 dark:text-sky-300 border-sky-500/35 bg-sky-500/10',
        }
      : {
          label: 'OFFLINE BACKUP',
          cls: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/10',
        };

  const snapiBadge =
    apiMeta.newsMode === 'live'
      ? {
          label: 'LIVE WIRE',
          cls: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
        }
      : apiMeta.newsMode === 'cached'
      ? {
          label: 'CACHED',
          cls: 'text-sky-700 dark:text-sky-300 border-sky-500/35 bg-sky-500/10',
        }
      : {
          label: 'BACKUP FEED',
          cls: 'text-amber-700 dark:text-amber-300 border-amber-500/35 bg-amber-500/10',
        };

  return (
    <div id="dashboard" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
            Mission Control Console
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white">
            Orbital Operations Overview
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefreshApis}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900/90 hover:border-sky-500/50 text-xs font-label font-semibold tracking-[0.14em] uppercase text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-sky-600 dark:text-sky-400 ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            />
            <span>{isRefreshing ? 'Syncing…' : 'Sync Live APIs'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playCue('ui-click');
              setCustomizeOpen((v) => !v);
            }}
            className="inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900/90 hover:border-sky-500/50 text-xs font-label font-semibold tracking-[0.14em] uppercase text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Customize Layout</span>
          </button>
        </div>
      </div>

      {customizeOpen && (
        <div className="rounded-lg border border-sky-500/35 bg-white dark:bg-[#09101d] p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
            <span className="font-label text-xs tracking-[0.16em] uppercase text-sky-600 dark:text-sky-300">
              Dashboard Module Visibility &amp; Ordering
            </span>
            <button
              type="button"
              onClick={onResetPanels}
              className="text-xs font-label tracking-wider uppercase text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white"
            >
              Reset Default Layout
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {panels.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/70"
              >
                <span className="text-xs font-label tracking-wider uppercase text-slate-800 dark:text-slate-200 truncate">
                  {p.label}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMovePanel(p.id, -1)}
                    aria-label={`Move ${p.label} up`}
                    className="p-1 rounded text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === panels.length - 1}
                    onClick={() => onMovePanel(p.id, 1)}
                    aria-label={`Move ${p.label} down`}
                    className="p-1 rounded text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePanel(p.id)}
                    aria-label={`${p.visible ? 'Hide' : 'Show'} ${p.label}`}
                    className={`p-1 rounded ${
                      p.visible
                        ? 'text-emerald-600 dark:text-emerald-300'
                        : 'text-[var(--ink-muted)]'
                    } hover:bg-slate-200 dark:hover:bg-slate-800`}
                  >
                    {p.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg p-5 mc-brushed-metal">
          <span className="block font-label text-xs tracking-[0.16em] uppercase text-[var(--ink-muted)] mb-2">
            Upcoming Manifest Queue
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display font-bold text-4xl tabular-nums text-slate-900 dark:text-white">
              {metrics.totalUpcoming}
            </span>
            <span className="font-mono-tech text-xs text-sky-600 dark:text-sky-300">
              {metrics.scheduledToday} Today (UTC)
            </span>
          </div>
        </div>

        <div className="rounded-lg p-5 mc-brushed-metal">
          <span className="block font-label text-xs tracking-[0.16em] uppercase text-[var(--ink-muted)] mb-2">
            Go / Verified Status
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display font-bold text-4xl tabular-nums text-emerald-600 dark:text-emerald-300">
              {metrics.goOrConfirmed}
            </span>
            <span className="font-mono-tech text-xs text-[var(--ink-secondary)]">
              {metrics.activeInFlight > 0 ? `${metrics.activeInFlight} In Flight` : 'Range Nominal'}
            </span>
          </div>
        </div>

        <div className="rounded-lg p-5 mc-brushed-metal">
          <span className="block font-label text-xs tracking-[0.16em] uppercase text-[var(--ink-muted)] mb-2">
            Next Liftoff Countdown
          </span>
          {metrics.nextLaunch ? (
            <button
              type="button"
              onClick={() => onInspectMission(metrics.nextLaunch!)}
              className="text-left w-full group"
            >
              <div className="font-display font-bold text-3xl tabular-nums text-sky-600 dark:text-sky-300 group-hover:text-sky-500">
                {formatCountdown(metrics.nextLaunch.net, nowMs)}
              </div>
              <div className="text-xs text-[var(--ink-secondary)] truncate mt-0.5">
                {getMissionTitle(metrics.nextLaunch)} ·{' '}
                {getStatusPresentation(metrics.nextLaunch).label}
              </div>
            </button>
          ) : (
            <div className="font-mono-tech text-sm text-[var(--ink-muted)]">No launches queued</div>
          )}
        </div>

        <div className="rounded-lg p-5 mc-brushed-metal">
          <span className="block font-label text-xs tracking-[0.16em] uppercase text-[var(--ink-muted)] mb-2">
            Mission Tracking &amp; News
          </span>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display font-bold text-4xl tabular-nums text-slate-900 dark:text-white">
              {watchlistCount}
            </span>
            <span className="font-mono-tech text-xs text-[var(--ink-secondary)]">
              Watchlist · {articles.length} Dispatches
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <span className="font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-secondary)] flex items-center gap-2">
              {apiMeta.launchesMode === 'fallback' ? (
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              ) : (
                <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>API Telemetry Links</span>
            </span>
            {apiMeta.lastSyncedAt && (
              <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                Sync{' '}
                {new Date(apiMeta.lastSyncedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--line-subtle)]">
              <span className="text-[var(--ink-secondary)]">Launch Library 2 (thespacedevs)</span>
              <span className={`px-2 py-0.5 rounded border font-mono-tech ${ll2Badge.cls}`}>
                {ll2Badge.label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-1.5">
              <span className="text-[var(--ink-secondary)]">Spaceflight News API v4</span>
              <span className={`px-2 py-0.5 rounded border font-mono-tech ${snapiBadge.cls}`}>
                {snapiBadge.label}
              </span>
            </div>
          </div>

          {(apiMeta.launchesMode === 'fallback' || apiMeta.newsMode === 'fallback') && (
            <p className="text-[11px] text-amber-700 dark:text-amber-200/90 leading-relaxed">
              Live API rate limit or network block encountered; clearly marked fallback demonstration
              records are active.
            </p>
          )}
        </div>

        <div className="lg:col-span-2 rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="font-label text-xs tracking-[0.18em] uppercase text-[var(--ink-secondary)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Upcoming Manifest Distribution by Provider</span>
            </span>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              Real Manifest Window
            </span>
          </div>

          <div className="space-y-2.5">
            {metrics.topProviders.map(([provider, count]) => {
              const pct = Math.round((count / Math.max(1, metrics.totalUpcoming)) * 100);
              return (
                <div
                  key={provider}
                  className="grid grid-cols-[120px_1fr_64px] items-center gap-3 text-xs"
                >
                  <span className="font-label uppercase tracking-wider text-slate-800 dark:text-slate-200 truncate">
                    {provider}
                  </span>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden border border-[var(--line-subtle)]">
                    <div
                      className="h-full bg-sky-500 dark:bg-sky-400 rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono-tech text-right text-[var(--ink-secondary)]">
                    {count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
