import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Compass, Rocket, Search, X } from 'lucide-react';
import { LaunchItem, NewsArticle } from '../../types/space';
import { getAgencyDisplay, getMissionTitle, getRocketShortName } from '../../utils/formatters';

interface CommandPaletteProps {
  open: boolean;
  launches: LaunchItem[];
  articles: NewsArticle[];
  onClose: () => void;
  onJumpSection: (id: string) => void;
  onInspectMission: (launch: LaunchItem) => void;
}

const SECTIONS = [
  { id: 'trajectory', label: 'Trajectory Azimuth Ring' },
  { id: 'live-control', label: 'Live Mission Control & Scheduler' },
  { id: 'dashboard', label: 'Mission Control Dashboard' },
  { id: 'orbital-3d', label: 'Earth Network View (3D)' },
  { id: 'telemetry', label: 'Telemetry & Optical Iris' },
  { id: 'manifest', label: 'Global Launch Manifest' },
  { id: 'comparison', label: 'Vehicle & Mission Comparison' },
  { id: 'timeline', label: 'Space Exploration Timeline & Agencies' },
  { id: 'news', label: 'Spaceflight News & Alerts' },
  { id: 'creator', label: 'About the Creator — Bhabishya Champati' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  launches,
  articles,
  onClose,
  onJumpSection,
  onInspectMission,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedSections = SECTIONS.filter(
      (s) => !q || s.label.toLowerCase().includes(q)
    );
    const matchedLaunches = launches
      .filter((l) => {
        if (!q) return true;
        return `${getMissionTitle(l)} ${getRocketShortName(l)} ${getAgencyDisplay(l)}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 6);
    const matchedNews = articles
      .filter((a) => !q || a.title.toLowerCase().includes(q))
      .slice(0, 3);
    return { matchedSections, matchedLaunches, matchedNews };
  }, [query, launches, articles]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center pt-[12vh] px-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Orbital Arc Command Palette"
        className="relative z-10 w-full max-w-xl rounded-lg border border-[var(--line-bright)] bg-white dark:bg-[#09101d] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--line-subtle)]">
          <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to section, search missions, rockets, or news…"
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="p-1 text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto mc-scroll p-3 space-y-4">
          {results.matchedSections.length > 0 && (
            <div>
              <span className="block px-2 pb-1.5 font-label text-[11px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
                Platform Sections
              </span>
              <div className="space-y-1">
                {results.matchedSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      onJumpSection(sec.id);
                      onClose();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-left text-xs font-label uppercase tracking-wider text-slate-800 dark:text-slate-200 hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-300 transition-colors"
                  >
                    <Compass className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>{sec.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchedLaunches.length > 0 && (
            <div>
              <span className="block px-2 pb-1.5 font-label text-[11px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
                Upcoming Missions
              </span>
              <div className="space-y-1">
                {results.matchedLaunches.map((launch) => (
                  <button
                    key={launch.id}
                    type="button"
                    onClick={() => {
                      onInspectMission(launch);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded text-left hover:bg-sky-500/15 transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Rocket className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {getMissionTitle(launch)}
                      </span>
                    </span>
                    <span className="font-mono-tech text-[11px] text-[var(--ink-muted)] shrink-0">
                      {getRocketShortName(launch)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.matchedNews.length > 0 && (
            <div>
              <span className="block px-2 pb-1.5 font-label text-[11px] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
                News Dispatches
              </span>
              <div className="space-y-1">
                {results.matchedNews.map((art) => (
                  <a
                    key={art.id}
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onClose}
                    className="block px-3 py-2 rounded text-xs text-slate-700 dark:text-slate-300 hover:bg-sky-500/15 hover:text-slate-900 dark:hover:text-white truncate"
                  >
                    {art.title}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--line-subtle)] bg-slate-50 dark:bg-[#060a12] flex items-center justify-between text-[11px] font-mono-tech text-[var(--ink-muted)]">
          <span className="flex items-center gap-1.5">
            <Command className="w-3 h-3 text-sky-600 dark:text-sky-400" />
            <span>Press Ctrl/Cmd + K anytime</span>
          </span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
};
