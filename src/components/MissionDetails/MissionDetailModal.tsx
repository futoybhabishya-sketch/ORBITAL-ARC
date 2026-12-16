import React, { useEffect, useState } from 'react';
import { X, ExternalLink, Video, Plus, Check, MapPin } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { AlertWindowOption, LaunchItem, NewsArticle, UnitSystem } from '../../types/space';
import {
  formatCountdown,
  formatDateWindow,
  formatLengthMetricImperial,
  formatMassMetricImperial,
  getAgencyDisplay,
  getEstimatedInclinationDeg,
  getMissionTitle,
  getRocketShortName,
  getStatusPresentation,
  getYoutubeEmbedUrl,
  resolveLaunchImage,
  resolvePatchImage,
  resolveVehicleImage,
  safeExternalUrl,
  SVG_PATCH_FALLBACK,
  SVG_ROCKET_FALLBACK,
} from '../../utils/formatters';

interface MissionDetailModalProps {
  launch: LaunchItem | null;
  nowMs: number;
  articles: NewsArticle[];
  isTracked: boolean;
  onClose: () => void;
  onTrack: (launch: LaunchItem, alertWindow: AlertWindowOption) => void;
}

export const MissionDetailModal: React.FC<MissionDetailModalProps> = ({
  launch,
  nowMs,
  articles,
  isTracked,
  onClose,
  onTrack,
}) => {
  const { playCue } = useMissionAudio();
  const [unit, setUnit] = useState<UnitSystem>('metric');
  const [alertWindow, setAlertWindow] = useState<AlertWindowOption>('T-1 Hour');
  const [streamLoaded, setStreamLoaded] = useState(false);

  useEffect(() => {
    setStreamLoaded(false);
  }, [launch?.id]);

  useEffect(() => {
    if (!launch) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [launch, onClose]);

  if (!launch) return null;

  const statusMeta = getStatusPresentation(launch);
  const winStart = formatDateWindow(launch.window_start || launch.net);
  const winEnd = formatDateWindow(launch.window_end || launch.net);
  const cfg = launch.rocket?.configuration;
  const provider = launch.launch_service_provider;

  const padLat = launch.pad?.latitude;
  const padLon = launch.pad?.longitude;
  const coordsStr =
    padLat != null && padLon != null && !Number.isNaN(Number(padLat))
      ? `${Number(padLat).toFixed(4)}°, ${Number(padLon).toFixed(4)}°`
      : 'Not disclosed';

  const officialInfoUrl = safeExternalUrl(
    launch.infoURLs?.[0]?.url || cfg?.info_url || provider?.info_url || launch.url
  );
  const wikiUrl = safeExternalUrl(cfg?.wiki_url || provider?.wiki_url || launch.pad?.wiki_url);
  const webcastUrl = safeExternalUrl(launch.vidURLs?.[0]?.url);
  const youtubeEmbed = webcastUrl ? getYoutubeEmbedUrl(webcastUrl) : null;

  const providerKeyword = (provider?.name || '').split(' ')[0].toLowerCase();
  const relatedNews = articles.filter((a) =>
    a.title.toLowerCase().includes(providerKeyword)
  );
  const dispatches = (relatedNews.length > 0 ? relatedNews : articles).slice(0, 3);

  const logoUrl = safeExternalUrl(provider?.logo_url);

  return (
    <div className="fixed inset-0 z-[75] flex justify-end">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Mission Dossier: ${getMissionTitle(launch)}`}
        className="relative z-10 w-full max-w-[660px] h-full bg-white dark:bg-[#09101d] border-l border-[var(--line-bright)] shadow-2xl flex flex-col"
      >
        <div className="flex-1 overflow-y-auto mc-scroll">
          <div className="relative h-64 sm:h-72 bg-slate-900 overflow-hidden">
            <img
              src={resolveLaunchImage(launch)}
              alt={getMissionTitle(launch)}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = SVG_ROCKET_FALLBACK;
              }}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/45 to-transparent" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Mission Dossier"
              className="absolute top-4 right-4 w-10 h-10 rounded bg-slate-950/85 border border-white/20 grid place-items-center text-white hover:border-sky-400"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="absolute left-6 right-6 bottom-5">
              <div className="flex items-center gap-2.5 mb-2">
                {logoUrl && (
                  <img
                    src={logoUrl}
                    alt={provider?.name || 'Agency'}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-7 h-7 rounded bg-white/95 p-0.5 object-contain"
                  />
                )}
                <span className="font-label text-xs tracking-[0.18em] uppercase text-sky-300">
                  {getAgencyDisplay(launch)} · {getRocketShortName(launch)}
                </span>
              </div>
              <h2 className="font-display font-bold text-3xl uppercase text-white leading-tight">
                {getMissionTitle(launch)}
              </h2>
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div className="rounded-lg border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#050911] p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-display font-bold text-3xl tabular-nums text-slate-900 dark:text-white">
                  {formatCountdown(launch.net, nowMs)}
                </div>
                <div className="text-xs text-[var(--ink-secondary)] mt-1">
                  Weather Probability:{' '}
                  {typeof launch.probability === 'number' && launch.probability >= 0
                    ? `${launch.probability}% Favorable`
                    : 'Not disclosed'}
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <span className="font-label text-xs font-semibold tracking-[0.16em] uppercase text-emerald-700 dark:text-emerald-300">
                  {statusMeta.symbol} {statusMeta.label}
                </span>
                <div className="inline-flex rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900 p-0.5">
                  {(['metric', 'imperial'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => {
                        playCue('ui-click');
                        setUnit(u);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-label uppercase tracking-wider ${
                        unit === u
                          ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-label text-xs tracking-[0.18em] uppercase text-sky-600 dark:text-sky-400">
                Mission Overview &amp; Objectives
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {launch.mission?.description ||
                  launch.status?.description ||
                  'Official mission objectives not yet released by the launch provider.'}
              </p>
              {launch.holdreason && (
                <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2">
                  Hold Note: {launch.holdreason}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="font-label text-xs tracking-[0.18em] uppercase text-sky-600 dark:text-sky-400">
                Verified Vehicle &amp; Schedule Specifications
              </h3>
              <div className="rounded-lg border border-[var(--line-subtle)] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-[var(--line-subtle)]">
                    <tr>
                      <th className="w-2/5 px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/70 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                        Launch Provider
                      </th>
                      <td className="px-3.5 py-2.5 text-slate-800 dark:text-slate-200">
                        {provider?.name || 'Not disclosed'} ({provider?.country_code || 'N/A'})
                      </td>
                    </tr>
                    <tr>
                      <th className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/70 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                        Vehicle Dimensions
                      </th>
                      <td className="px-3.5 py-2.5 font-mono-tech text-slate-800 dark:text-slate-200">
                        Length: {formatLengthMetricImperial(cfg?.length, unit)} · Diameter:{' '}
                        {formatLengthMetricImperial(cfg?.diameter, unit)}
                      </td>
                    </tr>
                    <tr>
                      <th className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/70 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                        Payload Capacity
                      </th>
                      <td className="px-3.5 py-2.5 font-mono-tech text-slate-800 dark:text-slate-200">
                        LEO: {formatMassMetricImperial(cfg?.leo_capacity, unit)} · GTO:{' '}
                        {formatMassMetricImperial(cfg?.gto_capacity, unit)}
                      </td>
                    </tr>
                    <tr>
                      <th className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/70 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                        Launch Location
                      </th>
                      <td className="px-3.5 py-2.5 text-slate-800 dark:text-slate-200">
                        <div>
                          {launch.pad?.name || 'Not disclosed'},{' '}
                          {launch.pad?.location?.name || ''}
                        </div>
                        <div className="font-mono-tech text-[11px] text-[var(--ink-muted)] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                          <span>{coordsStr}</span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <th className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/70 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                        Target Orbit
                      </th>
                      <td className="px-3.5 py-2.5 text-slate-800 dark:text-slate-200">
                        {launch.mission?.orbit?.name || 'Not disclosed'} (
                        {launch.mission?.orbit?.abbrev || 'TBD'}) · Est. Inclination{' '}
                        {getEstimatedInclinationDeg(launch).toFixed(1)}°
                      </td>
                    </tr>
                    <tr>
                      <th className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/70 font-label uppercase tracking-wider text-[var(--ink-muted)]">
                        Launch Window
                      </th>
                      <td className="px-3.5 py-2.5 font-mono-tech text-slate-800 dark:text-slate-200">
                        <div>
                          {winStart.utc} → {winEnd.utc}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)]">
                          Local: {winStart.local} → {winEnd.local}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-label text-xs tracking-[0.18em] uppercase text-sky-600 dark:text-sky-400">
                Flight Schedule Milestones
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60 p-3">
                  <span className="block font-label uppercase tracking-wider text-[var(--ink-muted)]">
                    Window Open
                  </span>
                  <span className="font-mono-tech text-slate-800 dark:text-slate-200">
                    {winStart.utc}
                  </span>
                </div>
                <div className="rounded border border-sky-500/35 bg-sky-500/10 p-3">
                  <span className="block font-label uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    Target T-0 (NET)
                  </span>
                  <span className="font-mono-tech text-slate-900 dark:text-white">
                    {formatDateWindow(launch.net).utc}
                  </span>
                </div>
                <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60 p-3">
                  <span className="block font-label uppercase tracking-wider text-[var(--ink-muted)]">
                    Window Close
                  </span>
                  <span className="font-mono-tech text-slate-800 dark:text-slate-200">
                    {winEnd.utc}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-label text-xs tracking-[0.18em] uppercase text-sky-600 dark:text-sky-400">
                Vehicle Gallery &amp; Mission Patch
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60 p-2.5">
                  <span className="block text-[11px] font-label uppercase tracking-wider text-[var(--ink-muted)] mb-2">
                    Rocket Vehicle
                  </span>
                  <img
                    src={resolveVehicleImage(launch)}
                    alt={getRocketShortName(launch)}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = SVG_ROCKET_FALLBACK;
                    }}
                    className="w-full h-36 object-cover rounded"
                  />
                </div>
                <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60 p-2.5">
                  <span className="block text-[11px] font-label uppercase tracking-wider text-[var(--ink-muted)] mb-2">
                    Mission Patch
                  </span>
                  <img
                    src={resolvePatchImage(launch)}
                    alt={`${getMissionTitle(launch)} patch`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = SVG_PATCH_FALLBACK;
                    }}
                    className="w-full h-36 object-contain rounded bg-slate-100 dark:bg-slate-950/80 p-2"
                  />
                </div>
              </div>
            </div>

            <div className="rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-xs uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Video className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>Official Live Webcast</span>
                </span>
                {webcastUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      playCue('ui-click');
                      setStreamLoaded((v) => !v);
                    }}
                    className="px-3 py-1 rounded border border-sky-500/40 text-xs font-label uppercase tracking-wider text-sky-700 dark:text-sky-300 hover:bg-sky-500/10"
                  >
                    {streamLoaded ? 'Hide Stream' : 'Load Stream'}
                  </button>
                ) : (
                  <span className="text-xs text-[var(--ink-muted)]">Stream link pending</span>
                )}
              </div>

              {streamLoaded && youtubeEmbed && (
                <iframe
                  src={youtubeEmbed}
                  title="Official Launch Stream"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                  className="w-full aspect-video rounded border-0 bg-black"
                />
              )}
              {streamLoaded && !youtubeEmbed && webcastUrl && (
                <a
                  href={webcastUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-sky-600 dark:text-sky-300 underline"
                >
                  <span>Open Official Webcast Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {(officialInfoUrl || wikiUrl) && (
              <div className="flex flex-wrap gap-2.5">
                {officialInfoUrl && (
                  <a
                    href={officialInfoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--line-subtle)] text-xs font-label uppercase tracking-wider text-sky-700 dark:text-sky-300 hover:border-sky-500"
                  >
                    <span>Official Mission Link</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {wikiUrl && (
                  <a
                    href={wikiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[var(--line-subtle)] text-xs font-label uppercase tracking-wider text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>Reference Documentation</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="font-label text-xs tracking-[0.18em] uppercase text-sky-600 dark:text-sky-400">
                Related Spaceflight Dispatches
              </h3>
              <div className="space-y-2">
                {dispatches.map((art) => (
                  <a
                    key={art.id}
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60 p-3 hover:border-sky-500/40 transition-colors"
                  >
                    <div className="text-[11px] font-label uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                      {art.news_site}
                    </div>
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {art.title}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded border border-[var(--line-subtle)] bg-white dark:bg-slate-900 p-0.5">
            {(['T-1 Hour', 'T-10 Mins', 'Liftoff'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  playCue('ui-click');
                  setAlertWindow(w);
                }}
                className={`px-2.5 py-1.5 rounded text-xs font-label uppercase tracking-wider ${
                  alertWindow === w
                    ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                    : 'text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {w}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onTrack(launch, alertWindow)}
            className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-5 rounded font-label font-semibold text-xs uppercase tracking-[0.14em] transition-colors ${
              isTracked
                ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30'
                : 'bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950'
            }`}
          >
            {isTracked ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{isTracked ? 'Remove from Watchlist' : 'Track in Watchlist'}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
