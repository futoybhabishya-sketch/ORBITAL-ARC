import React from 'react';
import { Crosshair, ExternalLink, Radio, Rocket, Satellite, ShieldCheck, X } from 'lucide-react';
import { PropagatedSatellite } from '../../types/satellite';
import { LaunchItem } from '../../types/space';
import {
  formatDateWindow,
  getAgencyDisplay,
  getMissionTitle,
  getRocketShortName,
} from '../../utils/formatters';
import { getStatusBadgeClasses, resolveMissionStatus } from '../../utils/missionStatus';

interface SatelliteInfoPanelProps {
  selectedSat: PropagatedSatellite | null;
  selectedLaunch: LaunchItem | null;
  nowMs?: number;
  activeSelectionKind: 'satellite' | 'pad' | null;
  onClose: () => void;
  onFocusSelected: () => void;
  onInspectLaunch?: (launch: LaunchItem) => void;
}

export const SatelliteInfoPanel: React.FC<SatelliteInfoPanelProps> = ({
  selectedSat,
  selectedLaunch,
  nowMs,
  activeSelectionKind,
  onClose,
  onFocusSelected,
  onInspectLaunch,
}) => {
  if (activeSelectionKind === 'satellite' && selectedSat) {
    const { record, altitudeKm, velocityKmS, latitudeDeg, longitudeDeg } = selectedSat;
    const isLive = record.dataOrigin === 'LIVE_CELESTRAK';

    return (
      <aside
        aria-label="Selected Satellite Telemetry"
        className="w-full sm:w-[330px] rounded-lg border border-sky-400/35 bg-[#060b14]/94 text-slate-100 shadow-2xl p-4"
      >
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-sky-400/15">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-label font-semibold tracking-[0.16em] uppercase text-sky-300">
              <Satellite className="w-3.5 h-3.5 shrink-0" />
              <span>{isLive ? 'Live Cataloged Object' : 'Simulated Node'}</span>
            </div>
            <h4 className="font-display font-bold text-lg tracking-wide uppercase text-white truncate mt-0.5">
              {record.name}
            </h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close satellite info panel"
            className="w-8 h-8 rounded border border-sky-400/20 grid place-items-center text-slate-400 hover:text-white hover:border-sky-400/50 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 pt-3 text-xs">
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Operator / Agency
            </dt>
            <dd className="text-slate-100 font-medium mt-0.5 truncate" title={record.operator}>
              {record.operator}
            </dd>
          </div>
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Orbit Category
            </dt>
            <dd className="font-mono-tech text-sky-300 font-semibold mt-0.5">
              {record.orbitCategory} · {record.inclinationDeg.toFixed(1)}°
            </dd>
          </div>

          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Altitude {isLive ? '(SGP4)' : '(Unverified)'}
            </dt>
            <dd className="font-mono-tech text-white font-semibold mt-0.5">
              {isLive && altitudeKm !== null ? `${altitudeKm.toFixed(1)} km` : 'Not verified'}
            </dd>
          </div>
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Orbital Speed
            </dt>
            <dd className="font-mono-tech text-slate-200 mt-0.5">
              {isLive && velocityKmS !== null ? `${velocityKmS.toFixed(2)} km/s` : 'Not disclosed'}
            </dd>
          </div>

          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Ground Track
            </dt>
            <dd className="font-mono-tech text-slate-300 mt-0.5">
              {latitudeDeg.toFixed(2)}°, {longitudeDeg.toFixed(2)}°
            </dd>
          </div>
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              NORAD / COSPAR
            </dt>
            <dd className="font-mono-tech text-slate-300 mt-0.5 truncate">
              {isLive ? `${record.noradId} · ${record.objectId}` : 'Simulated ID'}
            </dd>
          </div>
        </dl>

        <div className="mt-3 pt-2.5 border-t border-sky-400/15 space-y-2.5">
          <div className="flex items-start gap-2 text-[11px] text-slate-300">
            <ShieldCheck
              className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                isLive ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <div>
              <span className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400 block">
                Status
              </span>
              <span>{record.verifiedStatus}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onFocusSelected}
            className="w-full min-h-[36px] px-3 py-1.5 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-label font-semibold tracking-[0.14em] uppercase text-sky-200 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Focus Camera On Satellite</span>
          </button>
        </div>
      </aside>
    );
  }

  if (activeSelectionKind === 'pad' && selectedLaunch) {
    const lat = selectedLaunch.pad?.latitude;
    const lon = selectedLaunch.pad?.longitude;
    const statusInfo = resolveMissionStatus(selectedLaunch, nowMs ?? Date.now());
    const netFmt = formatDateWindow(selectedLaunch.net);
    return (
      <aside
        aria-label="Selected Launch Complex Telemetry"
        className="w-full sm:w-[330px] rounded-lg border border-emerald-400/35 bg-[#060b14]/94 text-slate-100 shadow-2xl p-4"
      >
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-emerald-400/15">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-label font-semibold tracking-[0.16em] uppercase text-emerald-300">
              <Rocket className="w-3.5 h-3.5 shrink-0" />
              <span>Launch Complex Pin</span>
              <span
                className={`px-1.5 py-0.5 rounded border text-[9px] tracking-[0.12em] ${getStatusBadgeClasses(
                  statusInfo.tone
                )}`}
              >
                {statusInfo.status}
              </span>
            </div>
            <h4 className="font-display font-bold text-lg tracking-wide uppercase text-white truncate mt-1">
              {getMissionTitle(selectedLaunch)}
            </h4>
            <div className="font-mono-tech text-[10px] text-slate-400 mt-0.5">
              {netFmt.utc}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close launch complex panel"
            className="w-8 h-8 rounded border border-emerald-400/20 grid place-items-center text-slate-400 hover:text-white hover:border-emerald-400/50 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 pt-3 text-xs">
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Provider
            </dt>
            <dd className="text-slate-100 font-medium mt-0.5 truncate">
              {getAgencyDisplay(selectedLaunch)}
            </dd>
          </div>
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Target Orbit
            </dt>
            <dd className="font-mono-tech text-emerald-300 font-semibold mt-0.5">
              {selectedLaunch.mission?.orbit?.abbrev || 'Not disclosed'}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Launch Pad
            </dt>
            <dd className="text-slate-200 mt-0.5 truncate">
              {selectedLaunch.pad?.name || 'Launch Complex'}
            </dd>
          </div>
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Vehicle
            </dt>
            <dd className="text-slate-200 mt-0.5 truncate">
              {getRocketShortName(selectedLaunch)}
            </dd>
          </div>
          <div>
            <dt className="font-label text-[10px] tracking-[0.14em] uppercase text-slate-400">
              Coordinates
            </dt>
            <dd className="font-mono-tech text-slate-300 mt-0.5">
              {lat && lon ? `${Number(lat).toFixed(2)}°, ${Number(lon).toFixed(2)}°` : 'Not disclosed'}
            </dd>
          </div>
        </dl>

        <div className="mt-3 pt-2.5 border-t border-emerald-400/15 flex items-center gap-2">
          <button
            type="button"
            onClick={onFocusSelected}
            className="flex-1 min-h-[36px] px-3 py-1.5 rounded border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-label font-semibold tracking-[0.12em] uppercase text-emerald-200 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Focus Pad</span>
          </button>
          {onInspectLaunch && (
            <button
              type="button"
              onClick={() => onInspectLaunch(selectedLaunch)}
              className="flex-1 min-h-[36px] px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-label font-semibold tracking-[0.12em] uppercase inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Dossier</span>
            </button>
          )}
        </div>
      </aside>
    );
  }

  return null;
};
