import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Calendar, ExternalLink, Plus, Check, Search } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { LaunchItem } from '../../types/space';
import {
  formatCountdown,
  formatDateWindow,
  getAgencyDisplay,
  getMissionTitle,
  getRocketShortName,
  getStatusPresentation,
  resolveLaunchImage,
  safeExternalUrl,
  SVG_ROCKET_FALLBACK,
} from '../../utils/formatters';

interface LaunchManifestProps {
  launches: LaunchItem[];
  nowMs: number;
  isLoading: boolean;
  isTracked: (id: string) => boolean;
  onInspectMission: (launch: LaunchItem) => void;
  onToggleTrack: (launch: LaunchItem) => void;
}

const PROVIDER_FILTERS = [
  { id: 'ALL', label: 'All Providers' },
  { id: 'SPACEX', label: 'SpaceX' },
  { id: 'ISRO', label: 'ISRO [IND]' },
  { id: 'NASA', label: 'NASA [USA]' },
  { id: 'ROCKETLAB', label: 'Rocket Lab' },
  { id: 'ESA', label: 'ESA [EUR]' },
  { id: 'CNSA', label: 'CNSA [CHN]' },
  { id: 'ULA', label: 'ULA' },
  { id: 'BLUEORIGIN', label: 'Blue Origin' },
  { id: 'ROSCOSMOS', label: 'Roscosmos' },
] as const;

type DateWindowFilter = 'ALL' | '24H' | '7D' | '30D';
type StatusFilter = 'ALL' | 'GO' | 'HOLD' | 'TBD';
type SortOption = 'SOONEST' | 'PROVIDER' | 'PROBABILITY';

export const LaunchManifest: React.FC<LaunchManifestProps> = ({
  launches,
  nowMs,
  isLoading,
  isTracked,
  onInspectMission,
  onToggleTrack,
}) => {
  const { playCue } = useMissionAudio();
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<DateWindowFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('SOONEST');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const set = new Set<string>();
    launches.forEach((l) => {
      if (l.mission?.type) set.add(l.mission.type);
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [launches]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = launches.filter((launch) => {
      if (providerFilter !== 'ALL') {
        const lsp = (launch.launch_service_provider?.name || '').toLowerCase();
        const cc = (
          launch.launch_service_provider?.country_code ||
          launch.pad?.location?.country_code ||
          ''
        ).toUpperCase();
        const hay = `${lsp} ${launch.name || ''}`.toLowerCase();
        const ok =
          (providerFilter === 'ISRO' &&
            (hay.includes('isro') || hay.includes('indian') || cc === 'IND')) ||
          (providerFilter === 'NASA' && (hay.includes('nasa') || hay.includes('sls'))) ||
          (providerFilter === 'CNSA' &&
            (hay.includes('casc') ||
              hay.includes('cnsa') ||
              hay.includes('long march') ||
              cc === 'CHN')) ||
          (providerFilter === 'ESA' &&
            (hay.includes('esa') || hay.includes('ariane') || cc === 'FRA' || cc === 'GUF')) ||
          (providerFilter === 'ROSCOSMOS' &&
            (hay.includes('roscosmos') || hay.includes('soyuz') || cc === 'RUS')) ||
          (providerFilter === 'SPACEX' &&
            (hay.includes('spacex') || hay.includes('falcon') || hay.includes('starship'))) ||
          (providerFilter === 'ROCKETLAB' &&
            (hay.includes('rocket lab') || hay.includes('electron'))) ||
          (providerFilter === 'BLUEORIGIN' &&
            (hay.includes('blue origin') || hay.includes('new glenn'))) ||
          (providerFilter === 'ULA' &&
            (hay.includes('united launch') || hay.includes('ula') || hay.includes('vulcan')));
        if (!ok) return false;
      }

      if (statusFilter !== 'ALL') {
        const st = getStatusPresentation(launch).label;
        if (statusFilter === 'GO' && !st.includes('GO')) return false;
        if (statusFilter === 'HOLD' && !st.includes('HOLD')) return false;
        if (statusFilter === 'TBD' && !st.includes('TBD') && !st.includes('SCHEDULED')) return false;
      }

      if (categoryFilter !== 'ALL' && launch.mission?.type !== categoryFilter) {
        return false;
      }

      if (dateFilter !== 'ALL') {
        const diffHours = (new Date(launch.net).getTime() - nowMs) / 3600000;
        if (dateFilter === '24H' && (diffHours < -2 || diffHours > 24)) return false;
        if (dateFilter === '7D' && (diffHours < -2 || diffHours > 168)) return false;
        if (dateFilter === '30D' && (diffHours < -2 || diffHours > 720)) return false;
      }

      if (q) {
        const searchHay = `${launch.name} ${getMissionTitle(launch)} ${getRocketShortName(
          launch
        )} ${launch.launch_service_provider?.name || ''} ${launch.pad?.name || ''} ${
          launch.pad?.location?.name || ''
        }`.toLowerCase();
        if (!searchHay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'PROVIDER') {
        return (a.launch_service_provider?.name || '').localeCompare(
          b.launch_service_provider?.name || ''
        );
      }
      if (sortBy === 'PROBABILITY') {
        return (b.probability ?? -1) - (a.probability ?? -1);
      }
      return new Date(a.net).getTime() - new Date(b.net).getTime();
    });

    return list;
  }, [launches, providerFilter, statusFilter, categoryFilter, dateFilter, sortBy, query, nowMs]);

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';

  return (
    <section id="manifest" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
            Live Launch Intelligence
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white">
            Global Launch Manifest
          </h2>
        </div>

        <span className="font-mono-tech text-xs text-[var(--ink-secondary)]">
          Showing {filtered.length} of {launches.length} Flights · Timezone: {localTz}
        </span>
      </div>

      <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {PROVIDER_FILTERS.map((pf) => (
            <button
              key={pf.id}
              type="button"
              onClick={() => {
                playCue('ui-click');
                setProviderFilter(pf.id);
              }}
              className={`px-3 py-1.5 rounded text-xs font-label font-semibold tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 ${
                providerFilter === pf.id
                  ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-900/80 text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white border border-[var(--line-subtle)]'
              }`}
            >
              {pf.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search mission, rocket, pad…"
              aria-label="Search launches"
              className="w-full h-10 pl-9 pr-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-sm text-slate-900 dark:text-white placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateWindowFilter)}
              aria-label="Date window filter"
              className="w-full h-10 px-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-xs font-label uppercase tracking-wider text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="ALL">All Dates</option>
              <option value="24H">Next 24 Hours</option>
              <option value="7D">Next 7 Days</option>
              <option value="30D">Next 30 Days</option>
            </select>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Status filter"
            className="w-full h-10 px-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-xs font-label uppercase tracking-wider text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="GO">Go for Launch</option>
            <option value="HOLD">On Hold / Delay</option>
            <option value="TBD">Scheduled / TBD</option>
          </select>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort launches"
              className="w-full h-10 px-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-xs font-label uppercase tracking-wider text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="SOONEST">Sort: Soonest T-0</option>
              <option value="PROVIDER">Sort: Provider A–Z</option>
              <option value="PROBABILITY">Sort: Weather % Go</option>
            </select>
          </div>
        </div>

        {categories.length > 2 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line-subtle)]">
            <span className="font-label text-[11px] tracking-[0.15em] uppercase text-[var(--ink-muted)] mr-1">
              Category:
            </span>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  playCue('ui-click');
                  setCategoryFilter(cat);
                }}
                className={`px-2.5 py-1 rounded text-[11px] font-label uppercase tracking-wider transition-colors ${
                  categoryFilter === cat
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                    : 'text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading && launches.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg border border-[var(--line-subtle)] bg-slate-200 dark:bg-[#0b111c] h-[360px] animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-10 text-center space-y-3">
          <p className="text-slate-800 dark:text-slate-200 font-medium">
            No orbital missions match the active filters or search terms.
          </p>
          <button
            type="button"
            onClick={() => {
              playCue('ui-click');
              setProviderFilter('ALL');
              setDateFilter('ALL');
              setStatusFilter('ALL');
              setCategoryFilter('ALL');
              setQuery('');
            }}
            className="px-4 py-2 rounded border border-sky-500/40 text-xs font-label font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-300 hover:bg-sky-500/10"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((launch) => {
            const win = formatDateWindow(launch.net);
            const statusMeta = getStatusPresentation(launch);
            const tracked = isTracked(launch.id);
            const infoUrl = safeExternalUrl(
              launch.infoURLs?.[0]?.url || launch.launch_service_provider?.info_url || launch.url
            );

            const statusColor =
              statusMeta.tone === 'emerald'
                ? 'text-emerald-700 dark:text-emerald-300'
                : statusMeta.tone === 'amber'
                ? 'text-amber-700 dark:text-amber-300'
                : statusMeta.tone === 'red'
                ? 'text-red-700 dark:text-red-300'
                : 'text-sky-700 dark:text-sky-300';

            return (
              <article
                key={launch.id}
                className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface overflow-hidden flex flex-col justify-between hover:border-sky-500/45 transition-all duration-200 group"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onInspectMission(launch)}
                    className="block w-full text-left"
                  >
                    <div className="relative aspect-[16/10] bg-slate-200 dark:bg-slate-900 overflow-hidden">
                      <img
                        src={resolveLaunchImage(launch)}
                        alt={getMissionTitle(launch)}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = SVG_ROCKET_FALLBACK;
                        }}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                      {launch.isFallback && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-amber-500/90 text-[10px] font-mono-tech text-slate-950 font-semibold">
                          BACKUP RECORD
                        </span>
                      )}
                    </div>

                    <div className="p-5 pb-3">
                      <div className="flex items-center gap-2 text-[11px] font-label font-semibold tracking-[0.14em] uppercase text-[var(--ink-muted)] mb-1.5 truncate">
                        <span>{getAgencyDisplay(launch)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getRocketShortName(launch)}</span>
                        <span aria-hidden="true">·</span>
                        <span className={statusColor}>
                          {statusMeta.symbol} {statusMeta.label}
                        </span>
                      </div>

                      <h3 className="font-display font-bold text-2xl uppercase tracking-wide text-slate-900 dark:text-white leading-tight mb-1.5">
                        {getMissionTitle(launch)}
                      </h3>

                      <p className="text-xs text-[var(--ink-secondary)] truncate mb-2.5">
                        {launch.pad?.name || 'Pad TBD'} —{' '}
                        {launch.pad?.location?.name || 'Location TBD'}
                      </p>

                      <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
                        {launch.mission?.description ||
                          launch.status?.description ||
                          'Mission details pending official agency release.'}
                      </p>
                    </div>
                  </button>
                </div>

                <div className="px-5 py-3.5 border-t border-[var(--line-subtle)] bg-slate-50 dark:bg-[#070c16]/70 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="block text-[11px] font-mono-tech text-[var(--ink-muted)] truncate">
                      {win.local}
                    </span>
                    <span className="font-display font-bold text-xl tabular-nums text-sky-600 dark:text-sky-300">
                      {formatCountdown(launch.net, nowMs)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {infoUrl && (
                      <a
                        href={infoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Official information for ${getMissionTitle(launch)}`}
                        className="w-9 h-9 rounded border border-[var(--line-subtle)] grid place-items-center text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white hover:border-sky-500/50 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleTrack(launch)}
                      className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded border text-xs font-label font-semibold uppercase tracking-wider transition-colors ${
                        tracked
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-white dark:bg-slate-900 border-[var(--line-subtle)] text-slate-800 dark:text-slate-100 hover:border-sky-500/50'
                      }`}
                    >
                      {tracked ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{tracked ? 'Tracked' : 'Track'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
