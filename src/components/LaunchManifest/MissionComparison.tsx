import React, { useMemo, useState } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { LaunchItem } from '../../types/space';
import {
  formatDateWindow,
  formatLengthMetricImperial,
  formatMassMetricImperial,
  getAgencyDisplay,
  getMissionTitle,
  getRocketShortName,
  getStatusPresentation,
} from '../../utils/formatters';

interface MissionComparisonProps {
  launches: LaunchItem[];
  onInspectMission: (launch: LaunchItem) => void;
}

export const MissionComparison: React.FC<MissionComparisonProps> = ({
  launches,
  onInspectMission,
}) => {
  const { playCue } = useMissionAudio();
  const [slotAId, setSlotAId] = useState<string>('');
  const [slotBId, setSlotBId] = useState<string>('');

  const launchA = useMemo(
    () => launches.find((l) => l.id === slotAId) || launches[0] || null,
    [launches, slotAId]
  );

  const launchB = useMemo(
    () => launches.find((l) => l.id === slotBId) || launches[1] || launches[0] || null,
    [launches, slotBId]
  );

  if (!launchA || !launchB) return null;

  const rows = [
    { label: 'Launch Provider', valA: getAgencyDisplay(launchA), valB: getAgencyDisplay(launchB) },
    { label: 'Launch Vehicle', valA: getRocketShortName(launchA), valB: getRocketShortName(launchB) },
    { label: 'Mission Status', valA: getStatusPresentation(launchA).label, valB: getStatusPresentation(launchB).label },
    {
      label: 'Target Orbit',
      valA: `${launchA.mission?.orbit?.name || 'Not disclosed'} (${launchA.mission?.orbit?.abbrev || 'TBD'})`,
      valB: `${launchB.mission?.orbit?.name || 'Not disclosed'} (${launchB.mission?.orbit?.abbrev || 'TBD'})`,
    },
    {
      label: 'LEO Payload Capacity',
      valA: formatMassMetricImperial(launchA.rocket?.configuration?.leo_capacity, 'metric'),
      valB: formatMassMetricImperial(launchB.rocket?.configuration?.leo_capacity, 'metric'),
    },
    {
      label: 'GTO Payload Capacity',
      valA: formatMassMetricImperial(launchA.rocket?.configuration?.gto_capacity, 'metric'),
      valB: formatMassMetricImperial(launchB.rocket?.configuration?.gto_capacity, 'metric'),
    },
    {
      label: 'Vehicle Height',
      valA: formatLengthMetricImperial(launchA.rocket?.configuration?.length, 'metric'),
      valB: formatLengthMetricImperial(launchB.rocket?.configuration?.length, 'metric'),
    },
    {
      label: 'Launch Pad',
      valA: `${launchA.pad?.name || 'TBD'} · ${launchA.pad?.location?.name || ''}`,
      valB: `${launchB.pad?.name || 'TBD'} · ${launchB.pad?.location?.name || ''}`,
    },
    {
      label: 'Weather % Go',
      valA: typeof launchA.probability === 'number' && launchA.probability >= 0 ? `${launchA.probability}%` : 'Not disclosed',
      valB: typeof launchB.probability === 'number' && launchB.probability >= 0 ? `${launchB.probability}%` : 'Not disclosed',
    },
    { label: 'Scheduled Window (UTC)', valA: formatDateWindow(launchA.net).utc, valB: formatDateWindow(launchB.net).utc },
  ];

  return (
    <section id="comparison" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
            Side-by-Side Analysis
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-3">
            <GitCompareArrows className="w-7 h-7 text-sky-600 dark:text-sky-400" />
            <span>Vehicle &amp; Mission Comparison</span>
          </h2>
        </div>
      </div>

      <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-[220px_1fr_1fr] gap-4 p-4 border-b border-[var(--line-subtle)] bg-slate-50 dark:bg-[#070c16]">
          <div className="hidden md:flex items-center font-label text-xs uppercase tracking-[0.18em] text-[var(--ink-muted)]">
            Select Flights
          </div>
          <select
            value={launchA.id}
            onChange={(e) => {
              playCue('ui-click');
              setSlotAId(e.target.value);
            }}
            aria-label="Select Mission A to Compare"
            className="h-10 px-3 rounded border border-sky-500/35 bg-white dark:bg-[#09101d] text-xs font-label uppercase tracking-wider text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
          >
            {launches.map((l) => (
              <option key={l.id} value={l.id}>
                {getMissionTitle(l)} ({getRocketShortName(l)})
              </option>
            ))}
          </select>

          <select
            value={launchB.id}
            onChange={(e) => {
              playCue('ui-click');
              setSlotBId(e.target.value);
            }}
            aria-label="Select Mission B to Compare"
            className="h-10 px-3 rounded border border-emerald-500/35 bg-white dark:bg-[#09101d] text-xs font-label uppercase tracking-wider text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
          >
            {launches.map((l) => (
              <option key={l.id} value={l.id}>
                {getMissionTitle(l)} ({getRocketShortName(l)})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--line-subtle)] bg-slate-100/70 dark:bg-slate-900/40">
                <th className="w-[220px] px-4 py-3 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                  Parameter
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onInspectMission(launchA)}
                    className="font-display font-bold text-lg uppercase text-sky-600 dark:text-sky-300 hover:underline text-left"
                  >
                    {getMissionTitle(launchA)}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onInspectMission(launchB)}
                    className="font-display font-bold text-lg uppercase text-emerald-700 dark:text-emerald-300 hover:underline text-left"
                  >
                    {getMissionTitle(launchB)}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-subtle)]">
              {rows.map((r) => (
                <tr key={r.label} className="hover:bg-slate-50 dark:hover:bg-slate-900/35">
                  <th className="px-4 py-3 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                    {r.label}
                  </th>
                  <td className="px-4 py-3 font-mono-tech text-slate-800 dark:text-slate-200">{r.valA}</td>
                  <td className="px-4 py-3 font-mono-tech text-slate-800 dark:text-slate-200">{r.valB}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
