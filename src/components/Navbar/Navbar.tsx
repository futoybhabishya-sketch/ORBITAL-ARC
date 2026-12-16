import React, { useEffect, useRef, useState } from 'react';
import { Command, Menu, X, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import {
  AlertPreferences,
  AppNotification,
  LaunchItem,
  WatchlistEntry,
} from '../../types/space';
import { formatCountdown, SVG_ROCKET_FALLBACK } from '../../utils/formatters';
import { AudioSettingsPopover } from '../Audio/AudioSettingsPopover';
import { NotificationCentre } from '../Notifications/NotificationCentre';

interface NavbarProps {
  watchlist: WatchlistEntry[];
  nowMs: number;
  liveLaunches: LaunchItem[];
  notifications: AppNotification[];
  unreadCount: number;
  alertPreferences: AlertPreferences;
  browserPermission: NotificationPermission;
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead: (id: string) => void;
  onClearNotifications: () => void;
  onUpdateAlertPreferences: (patch: Partial<AlertPreferences>) => void;
  onRequestBrowserPermission: () => Promise<NotificationPermission>;
  onSelectLaunchById: (launchId: string) => void;
  onOpenCommandPalette: () => void;
  onInspectWatchlistItem: (id: string) => void;
  onRemoveWatchlistItem: (id: string) => void;
  onClearWatchlist: () => void;
}

const NAV_ITEMS = [
  { href: '#trajectory', label: 'Trajectory' },
  { href: '#live-control', label: 'Live Control' },
  { href: '#dashboard', label: 'Dashboard' },
  { href: '#manifest', label: 'Manifest' },
  { href: '#telemetry', label: 'Telemetry' },
  { href: '#creator', label: 'Creator' },
];

export const Navbar: React.FC<NavbarProps> = ({
  watchlist,
  nowMs,
  liveLaunches,
  notifications,
  unreadCount,
  alertPreferences,
  browserPermission,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onClearNotifications,
  onUpdateAlertPreferences,
  onRequestBrowserPermission,
  onSelectLaunchById,
  onOpenCommandPalette,
  onInspectWatchlistItem,
  onRemoveWatchlistItem,
  onClearWatchlist,
}) => {
  const { settings, playCue } = useMissionAudio();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const audioAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current && !anchorRef.current.contains(target)) {
        setDropdownOpen((prev) => {
          if (prev) playCue('menu-close');
          return false;
        });
        setConfirmClear(false);
      }
      if (audioAnchorRef.current && !audioAnchorRef.current.contains(target)) {
        setAudioOpen((prev) => {
          if (prev) playCue('menu-close');
          return false;
        });
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setAudioOpen(false);
        setMobileMenuOpen(false);
        setConfirmClear(false);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [playCue]);

  const soundActive = settings.enabled && !settings.muted;

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--line-subtle)] bg-white/90 dark:bg-[#050911]/92 backdrop-blur-md">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-7 h-16 flex items-center justify-between gap-8">
        <a
          href="#trajectory"
          onClick={() => playCue('section-switch')}
          className="font-display font-bold text-2xl tracking-[0.1em] uppercase text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          ORBITAL ARC
        </a>

        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => playCue('section-switch')}
              className="font-label font-semibold text-sm tracking-[0.14em] uppercase text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-sky-500 dark:hover:border-sky-400"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={audioAnchorRef}>
            <button
              type="button"
              onClick={() => {
                const next = !audioOpen;
                setAudioOpen(next);
                setDropdownOpen(false);
                playCue(next ? 'menu-open' : 'menu-close');
              }}
              aria-label="Mission Audio System Settings"
              aria-expanded={audioOpen}
              className={`w-9 h-[38px] rounded border grid place-items-center transition-colors shrink-0 ${
                soundActive
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                  : 'border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-900/80 text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white hover:border-sky-500/50'
              }`}
            >
              {soundActive ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {audioOpen && (
              <AudioSettingsPopover
                onClose={() => {
                  setAudioOpen(false);
                  playCue('menu-close');
                }}
              />
            )}
          </div>

          <NotificationCentre
            notifications={notifications}
            unreadCount={unreadCount}
            preferences={alertPreferences}
            browserPermission={browserPermission}
            launches={liveLaunches}
            onMarkAllRead={onMarkAllNotificationsRead}
            onMarkOneRead={onMarkNotificationRead}
            onClearNotifications={onClearNotifications}
            onUpdatePreferences={onUpdateAlertPreferences}
            onRequestBrowserPermission={onRequestBrowserPermission}
            onSelectLaunchById={onSelectLaunchById}
          />

          <button
            type="button"
            onClick={() => {
              playCue('command-palette');
              onOpenCommandPalette();
            }}
            aria-label="Open Command Palette"
            className="hidden sm:inline-flex items-center gap-2 min-h-[38px] px-3 rounded border border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-900/80 hover:border-sky-500/50 text-xs font-label tracking-[0.12em] uppercase text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Command className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Quick Nav</span>
            <kbd className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              ⌘K
            </kbd>
          </button>

          <div className="relative" ref={anchorRef}>
            <button
              type="button"
              onClick={() => {
                const next = !dropdownOpen;
                setDropdownOpen(next);
                setAudioOpen(false);
                playCue(next ? 'menu-open' : 'menu-close');
              }}
              aria-expanded={dropdownOpen}
              className="inline-flex items-center gap-2.5 min-h-[38px] px-4 rounded bg-sky-600 hover:bg-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 font-label font-semibold text-xs tracking-[0.14em] uppercase transition-colors whitespace-nowrap shrink-0"
            >
              <span>Watchlist</span>
              <span className="font-mono-tech font-bold px-1.5 py-0.5 rounded bg-black/15">
                {watchlist.length}
              </span>
            </button>

            {dropdownOpen && (
              <div
                role="region"
                aria-label="Tracked Missions Watchlist"
                className="absolute right-0 top-[calc(100%+10px)] w-[min(410px,calc(100vw-24px))] rounded-lg border border-[var(--line-bright)] bg-white dark:bg-[#09101d] shadow-2xl p-4 z-50"
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--line-subtle)]">
                  <span className="font-label font-semibold text-xs tracking-[0.18em] uppercase text-slate-900 dark:text-white">
                    Tracked Missions ({watchlist.length})
                  </span>
                  {watchlist.length > 0 &&
                    (!confirmClear ? (
                      <button
                        type="button"
                        onClick={() => {
                          playCue('ui-click');
                          setConfirmClear(true);
                        }}
                        className="text-xs font-label tracking-wider uppercase text-[var(--ink-muted)] hover:text-red-600 dark:hover:text-red-300 transition-colors"
                      >
                        Clear All
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onClearWatchlist();
                            setConfirmClear(false);
                          }}
                          className="text-xs font-label tracking-wider uppercase text-red-600 dark:text-red-400"
                        >
                          Confirm Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playCue('ui-click');
                            setConfirmClear(false);
                          }}
                          className="text-xs font-label tracking-wider uppercase text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                </div>

                {watchlist.length === 0 ? (
                  <div className="py-6 text-center text-sm text-[var(--ink-muted)]">
                    No orbital flights pinned. Click Track Mission on any launch to persist
                    countdowns locally.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[340px] overflow-y-auto mc-scroll pr-1">
                    {watchlist.map((entry) => {
                      const isLive = liveLaunches.some((l) => l.id === entry.id);
                      return (
                        <div
                          key={entry.id}
                          className="grid grid-cols-[52px_1fr_auto] gap-3 items-center p-2 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/70 hover:border-sky-500/40 transition-colors"
                        >
                          <img
                            src={entry.image}
                            alt={entry.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = SVG_ROCKET_FALLBACK;
                            }}
                            className="w-[52px] h-[52px] rounded object-cover bg-slate-200 dark:bg-slate-800"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setDropdownOpen(false);
                              if (isLive) onInspectWatchlistItem(entry.id);
                            }}
                            className="text-left min-w-0"
                          >
                            <div className="font-display font-semibold text-base uppercase text-slate-900 dark:text-white truncate">
                              {entry.name}
                            </div>
                            <div className="text-[11px] font-label tracking-wider uppercase text-[var(--ink-muted)] truncate">
                              {entry.agency} · {entry.alertWindow} · {entry.statusAbbrev}
                            </div>
                            <div className="font-mono-tech text-xs text-emerald-700 dark:text-emerald-300">
                              {formatCountdown(entry.net, nowMs)}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveWatchlistItem(entry.id)}
                            aria-label={`Remove ${entry.name} from Watchlist`}
                            className="w-8 h-8 rounded grid place-items-center text-[var(--ink-muted)] hover:text-red-600 dark:hover:text-red-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !mobileMenuOpen;
              setMobileMenuOpen(next);
              playCue(next ? 'menu-open' : 'menu-close');
            }}
            aria-label="Toggle Menu"
            className="lg:hidden w-9 h-9 rounded border border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-900 grid place-items-center text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[var(--line-subtle)] bg-white dark:bg-[#09101d] px-4 py-3 flex flex-wrap gap-3">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => {
                playCue('section-switch');
                setMobileMenuOpen(false);
              }}
              className="font-label font-semibold text-xs tracking-[0.15em] uppercase text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white px-2 py-1.5"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              playCue('command-palette');
              onOpenCommandPalette();
            }}
            className="font-label font-semibold text-xs tracking-[0.15em] uppercase text-sky-600 dark:text-sky-300 px-2 py-1.5"
          >
            Command Palette (⌘K)
          </button>
        </div>
      )}
    </header>
  );
};
