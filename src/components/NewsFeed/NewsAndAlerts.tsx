import React, { useMemo, useState } from 'react';
import { BellRing, ExternalLink, Newspaper, Search } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import { AlertWindowOption, ApiSyncMeta, LaunchItem, NewsArticle } from '../../types/space';
import { getMissionTitle, getRocketShortName } from '../../utils/formatters';

interface NewsAndAlertsProps {
  articles: NewsArticle[];
  launches: LaunchItem[];
  apiMeta: ApiSyncMeta;
  onRegisterAlert: (launch: LaunchItem, alertWindow: AlertWindowOption, note: string) => void;
}

export const NewsAndAlerts: React.FC<NewsAndAlertsProps> = ({
  articles,
  launches,
  apiMeta,
  onRegisterAlert,
}) => {
  const { playCue } = useMissionAudio();
  const [newsQuery, setNewsQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [alertProvider, setAlertProvider] = useState('ANY');
  const [alertOrbit, setAlertOrbit] = useState('ANY');
  const [alertWindow, setAlertWindow] = useState<AlertWindowOption>('T-1 Hour');
  const [alertNote, setAlertNote] = useState('');

  const sources = useMemo(() => {
    const s = new Set<string>();
    articles.forEach((a) => {
      if (a.news_site) s.add(a.news_site);
    });
    return ['ALL', ...Array.from(s)];
  }, [articles]);

  const filteredNews = useMemo(() => {
    const q = newsQuery.trim().toLowerCase();
    return articles.filter((a) => {
      if (sourceFilter !== 'ALL' && a.news_site !== sourceFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.news_site.toLowerCase().includes(q)
      );
    });
  }, [articles, sourceFilter, newsQuery]);

  const handleAlertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (launches.length === 0) return;

    let match = launches.find((l) => {
      const lsp = `${l.launch_service_provider?.name || ''} ${l.name}`.toLowerCase();
      const orb = (l.mission?.orbit?.abbrev || '').toUpperCase();
      const okProv = alertProvider === 'ANY' || lsp.includes(alertProvider.toLowerCase());
      const okOrb =
        alertOrbit === 'ANY' ||
        (alertOrbit === 'DEEP' ? ['TLI', 'HCO', 'GEO'].includes(orb) : orb.includes(alertOrbit));
      return okProv && okOrb;
    });

    if (!match) {
      match =
        launches.find((l) => {
          const lsp = `${l.launch_service_provider?.name || ''} ${l.name}`.toLowerCase();
          return alertProvider === 'ANY' || lsp.includes(alertProvider.toLowerCase());
        }) || launches[0];
    }

    if (match) {
      onRegisterAlert(match, alertWindow, alertNote.trim());
      setAlertNote('');
    }
  };

  return (
    <section id="news" className="space-y-8">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="block font-label text-xs tracking-[0.22em] uppercase text-sky-600 dark:text-sky-400 mb-1.5">
              Aerospace Press &amp; Dispatches
            </span>
            <h2 className="font-display font-bold text-3xl sm:text-4xl uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-3">
              <Newspaper className="w-7 h-7 text-sky-600 dark:text-sky-400" />
              <span>Mission Control News Wire</span>
            </h2>
          </div>

          <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
            {apiMeta.newsMode === 'fallback'
              ? 'Offline Backup Dispatches Active'
              : 'Source: Spaceflight News API v4'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {sources.slice(0, 6).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => {
                  playCue('ui-click');
                  setSourceFilter(src);
                }}
                className={`px-3 py-1.5 rounded text-xs font-label uppercase tracking-wider transition-colors ${
                  sourceFilter === src
                    ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                    : 'bg-white dark:bg-slate-900/80 border border-[var(--line-subtle)] text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {src === 'ALL' ? 'All Sources' : src}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={newsQuery}
              onChange={(e) => setNewsQuery(e.target.value)}
              placeholder="Search spaceflight news…"
              aria-label="Search spaceflight news"
              className="w-full h-9 pl-9 pr-3 rounded border border-[var(--line-subtle)] bg-white dark:bg-[#060a12] text-xs text-slate-900 dark:text-white placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {filteredNews.length === 0 ? (
          <div className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-8 text-center text-sm text-[var(--ink-muted)]">
            No news articles match the current search or source filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredNews.slice(0, 6).map((art) => (
              <a
                key={art.id}
                href={art.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-[var(--line-subtle)] mc-carbon-surface p-5 flex flex-col justify-between gap-3 hover:border-sky-500/45 transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tech text-[var(--ink-muted)] mb-2">
                    <span className="text-sky-600 dark:text-sky-300 truncate">{art.news_site}</span>
                    <span>{new Date(art.published_at).toLocaleDateString()}</span>
                  </div>
                  <h3 className="font-display font-bold text-xl uppercase text-slate-900 dark:text-white leading-snug mb-2 group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                    {art.title}
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)] line-clamp-3 leading-relaxed">
                    {art.summary || 'Open full external dispatch for complete mission coverage.'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-label uppercase tracking-wider text-sky-600 dark:text-sky-300">
                  <span>Read Source Dispatch</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
            ))}
          </div>
        )}
      </div>

      <div
        id="alerts"
        className="rounded-lg border border-[var(--line-bright)] mc-carbon-surface p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center"
      >
        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 font-label text-xs tracking-[0.2em] uppercase text-sky-600 dark:text-sky-400">
            <BellRing className="w-4 h-4" />
            <span>Mission Briefing &amp; Schedule Alerts</span>
          </span>
          <h3 className="font-display font-bold text-3xl uppercase text-slate-900 dark:text-white">
            Pin Launch Alerts to Watchlist
          </h3>
          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
            Choose a launch operator, target orbital regime, and alert window. Matching upcoming
            missions are added immediately to your persistent browser Watchlist with live
            status and countdown synchronization.
          </p>
          {launches[0] && (
            <p className="font-mono-tech text-xs text-emerald-700 dark:text-emerald-300">
              Next Window: {getMissionTitle(launches[0])} ({getRocketShortName(launches[0])})
            </p>
          )}
        </div>

        <form onSubmit={handleAlertSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="briefingProvider"
              className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1"
            >
              Launch Provider
            </label>
            <select
              id="briefingProvider"
              value={alertProvider}
              onChange={(e) => setAlertProvider(e.target.value)}
              className="w-full h-10 px-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            >
              <option value="ANY">Next Available Launch</option>
              <option value="SpaceX">SpaceX</option>
              <option value="ISRO">ISRO</option>
              <option value="NASA">NASA</option>
              <option value="Rocket Lab">Rocket Lab</option>
              <option value="ESA">ESA / Arianespace</option>
              <option value="ULA">ULA</option>
              <option value="Blue Origin">Blue Origin</option>
              <option value="CNSA">CNSA / CASC</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="briefingOrbit"
              className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1"
            >
              Target Orbit
            </label>
            <select
              id="briefingOrbit"
              value={alertOrbit}
              onChange={(e) => setAlertOrbit(e.target.value)}
              className="w-full h-10 px-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            >
              <option value="ANY">Any Orbit</option>
              <option value="LEO">Low Earth Orbit (LEO)</option>
              <option value="GTO">Geostationary Transfer (GTO)</option>
              <option value="SSO">Sun-Synchronous (SSO)</option>
              <option value="DEEP">Lunar / Deep Space</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <span className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              Notification Milestone
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['T-1 Hour', 'T-10 Mins', 'Liftoff'] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => {
                    playCue('ui-click');
                    setAlertWindow(win);
                  }}
                  className={`h-10 rounded border text-xs font-label uppercase tracking-wider transition-colors ${
                    alertWindow === win
                      ? 'bg-sky-600 dark:bg-sky-500 text-white dark:text-slate-950 border-sky-500 font-semibold'
                      : 'bg-slate-50 dark:bg-[#060a12] text-[var(--ink-secondary)] border-[var(--line-subtle)] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {win}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="briefingNote"
              className="block font-label text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1"
            >
              Mission Callsign / Note (Optional)
            </label>
            <input
              id="briefingNote"
              type="text"
              value={alertNote}
              onChange={(e) => setAlertNote(e.target.value)}
              placeholder="e.g., Polar insertion pass"
              className="w-full h-10 px-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] text-xs text-slate-900 dark:text-white placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full min-h-[42px] rounded bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 font-label font-semibold text-xs uppercase tracking-[0.16em] transition-colors"
            >
              Add Mission Alert to Watchlist
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};
