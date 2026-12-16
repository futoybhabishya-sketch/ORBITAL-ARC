import React, { useMemo, useState } from 'react';
import { Building2, Compass, ExternalLink } from 'lucide-react';
import { HISTORICAL_TIMELINE, SPACE_AGENCIES } from '../../data/fallbackData';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { LaunchItem, TimelineMilestone } from '../../types/space';
import { getAgencyDisplay, getMissionTitle, getRocketShortName } from '../../utils/formatters';

interface ExplorationTimelineProps {
  launches: LaunchItem[];
  onInspectMission: (launch: LaunchItem) => void;
}

export const ExplorationTimeline: React.FC<ExplorationTimelineProps> = ({
  launches,
  onInspectMission,
}) => {
  const { playCue } = useMissionAudio();
  const [timelineFilter, setTimelineFilter] = useState<'ALL' | 'Historic' | 'Upcoming'>('ALL');
  const [selectedAgencyId, setSelectedAgencyId] = useState<string>(SPACE_AGENCIES[0].id);

  const combinedTimeline = useMemo<Array<TimelineMilestone & { launchRef?: LaunchItem }>>(() => {
    const upcomingEntries = launches.slice(0, 4).map((launch) => {
      const year = new Date(launch.net).getUTCFullYear() || new Date().getUTCFullYear();
      return {
        id: `up-${launch.id}`,
        year: String(year),
        title: getMissionTitle(launch),
        agency: getAgencyDisplay(launch),
        category: 'Upcoming' as const,
        orbitRegime: launch.mission?.orbit?.abbrev || 'LEO',
        vehicle: getRocketShortName(launch),
        summary:
          launch.mission?.description ||
          launch.status?.description ||
          'Scheduled orbital launch mission.',
        launchRef: launch,
      };
    });

    const all = [...HISTORICAL_TIMELINE, ...upcomingEntries];
    if (timelineFilter === 'ALL') return all;
    return all.filter((item) => item.category === timelineFilter);
  }, [launches, timelineFilter]);

  const activeAgency =
    SPACE_AGENCIES.find((a) => a.id === selectedAgencyId) || SPACE_AGENCIES[0];

  return (
    <section id="timeline" className="space-y-10">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
              Chronological Trajectory
            </span>
            <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-3">
              <Compass className="w-7 h-7 text-sky-600 dark:text-sky-400" />
              <span>Space Exploration Timeline</span>
            </h2>
          </div>

          <div className="inline-flex rounded border border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-950/90 p-0.5">
            {(['ALL', 'Historic', 'Upcoming'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  playCue('ui-click');
                  setTimelineFilter(tab);
                }}
                className={`px-3 py-1.5 rounded text-xs font-label uppercase tracking-wider transition-colors ${
                  timelineFilter === tab
                    ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                    : 'text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {combinedTimeline.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-mono-tech mb-2">
                  <span className="text-sky-600 dark:text-sky-300 font-semibold">{item.year}</span>
                  <span
                    className={
                      item.category === 'Upcoming'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-[var(--ink-muted)]'
                    }
                  >
                    {item.category.toUpperCase()} · {item.orbitRegime}
                  </span>
                </div>
                <h3 className="font-display font-bold text-xl uppercase text-slate-900 dark:text-white mb-1">
                  {item.title}
                </h3>
                <div className="text-[11px] font-label uppercase tracking-wider text-[var(--ink-secondary)] mb-2">
                  {item.agency} · {item.vehicle}
                </div>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{item.summary}</p>
              </div>

              {item.launchRef && (
                <button
                  type="button"
                  onClick={() => onInspectMission(item.launchRef!)}
                  className="self-start text-xs font-label font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-300 hover:underline underline-offset-4"
                >
                  Open Live Dossier
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-5">
        <div>
          <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
            Global Orbital Operators
          </span>
          <h2 className="font-display font-bold text-3xl uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-3">
            <Building2 className="w-6 h-6 text-sky-600 dark:text-sky-400" />
            <span>Space Agency &amp; Provider Explorer</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
          <div className="flex lg:flex-col gap-2 overflow-x-auto pb-1">
            {SPACE_AGENCIES.map((ag) => (
              <button
                key={ag.id}
                type="button"
                onClick={() => {
                  playCue('ui-click');
                  setSelectedAgencyId(ag.id);
                }}
                className={`text-left px-4 py-3 rounded border transition-colors shrink-0 ${
                  ag.id === activeAgency.id
                    ? 'border-sky-500/60 bg-sky-500/12 text-slate-900 dark:text-white'
                    : 'border-[var(--line-subtle)] bg-white dark:bg-[#09101d] text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-lg uppercase">{ag.abbrev}</span>
                  <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                    {ag.type}
                  </span>
                </div>
                <div className="text-xs text-[var(--ink-muted)] truncate">{ag.country}</div>
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-label text-xs uppercase tracking-[0.18em] text-sky-600 dark:text-sky-300">
                    {activeAgency.type} Operator · Est. {activeAgency.founded}
                  </span>
                  <h3 className="font-display font-bold text-3xl uppercase text-slate-900 dark:text-white">
                    {activeAgency.name}
                  </h3>
                </div>
                <a
                  href={activeAgency.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--line-subtle)] text-xs font-label uppercase tracking-wider text-sky-600 dark:text-sky-300 hover:border-sky-500"
                >
                  <span>Official Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeAgency.focus}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[var(--line-subtle)] text-xs">
              <div>
                <span className="block font-label uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Headquarters
                </span>
                <span className="text-slate-800 dark:text-slate-200">{activeAgency.headquarters}</span>
              </div>
              <div>
                <span className="block font-label uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Flagship Vehicles
                </span>
                <span className="text-slate-800 dark:text-slate-200">
                  {activeAgency.flagshipVehicles.join(', ')}
                </span>
              </div>
              <div>
                <span className="block font-label uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Primary Launch Pads
                </span>
                <span className="text-slate-800 dark:text-slate-200">
                  {activeAgency.primaryPads.join(', ')}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
