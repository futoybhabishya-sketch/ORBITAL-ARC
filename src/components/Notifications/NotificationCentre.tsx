import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCheck,
  Clock,
  Rocket,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';
import {
  AlertPreferences,
  AppNotification,
  LaunchItem,
  NotificationCategory,
} from '../../types/space';

interface NotificationCentreProps {
  notifications: AppNotification[];
  unreadCount: number;
  preferences: AlertPreferences;
  browserPermission: NotificationPermission;
  launches: LaunchItem[];
  onMarkAllRead: () => void;
  onMarkOneRead: (id: string) => void;
  onClearNotifications: () => void;
  onUpdatePreferences: (patch: Partial<AlertPreferences>) => void;
  onRequestBrowserPermission: () => Promise<NotificationPermission>;
  onSelectLaunchById: (launchId: string) => void;
}

const PREF_ROWS: Array<{ key: keyof Omit<AlertPreferences, 'browserNotifications'>; label: string }> = [
  { key: 'scheduleChanges', label: 'Schedule Changes' },
  { key: 'delaysAndScrubs', label: 'Delays & Scrubs' },
  { key: 'countdownMilestones', label: 'Countdown Milestones' },
  { key: 'newMissions', label: 'New Missions' },
  { key: 'launchConfirmations', label: 'Launch Confirmations' },
];

function categoryStyle(category: NotificationCategory): {
  badge: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (category) {
    case 'DELAY_ALERT':
      return {
        badge: 'text-amber-600 dark:text-amber-300 border-amber-500/40 bg-amber-500/10',
        label: 'Hold / Delay',
        Icon: AlertTriangle,
      };
    case 'LAUNCH_CONFIRMED':
    case 'MISSION_COMPLETED':
      return {
        badge: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
        label: 'Launch Verified',
        Icon: Rocket,
      };
    case 'COUNTDOWN_MILESTONE':
      return {
        badge: 'text-sky-700 dark:text-sky-300 border-sky-500/40 bg-sky-500/10',
        label: 'Countdown',
        Icon: Clock,
      };
    case 'SCHEDULE_CHANGE':
      return {
        badge: 'text-sky-700 dark:text-sky-300 border-sky-500/40 bg-sky-500/10',
        label: 'Window Shift',
        Icon: Clock,
      };
    case 'NEW_MISSION':
      return {
        badge: 'text-indigo-700 dark:text-indigo-300 border-indigo-500/40 bg-indigo-500/10',
        label: 'New Flight',
        Icon: Sparkles,
      };
    default:
      return {
        badge: 'text-slate-600 dark:text-slate-300 border-slate-500/35 bg-slate-500/10',
        label: 'Intelligence',
        Icon: Bell,
      };
  }
}

export const NotificationCentre: React.FC<NotificationCentreProps> = ({
  notifications,
  unreadCount,
  preferences,
  browserPermission,
  launches,
  onMarkAllRead,
  onMarkOneRead,
  onClearNotifications,
  onUpdatePreferences,
  onRequestBrowserPermission,
  onSelectLaunchById,
}) => {
  const { playCue } = useMissionAudio();
  const [open, setOpen] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        setOpen((prev) => {
          if (prev) playCue('menu-close');
          return false;
        });
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [playCue]);

  const notificationsSupported = typeof window !== 'undefined' && 'Notification' in window;

  return (
    <div className="relative" ref={anchorRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          playCue(next ? 'menu-open' : 'menu-close');
        }}
        aria-label="Open Mission Notification Centre"
        aria-expanded={open}
        className={`relative w-9 h-[38px] rounded border grid place-items-center transition-colors shrink-0 ${
          unreadCount > 0
            ? 'border-sky-500/60 bg-sky-500/15 text-sky-600 dark:text-sky-300'
            : 'border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-900/80 text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white hover:border-sky-500/50'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 font-mono-tech font-bold text-[10px] leading-[18px] text-center shadow">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Mission Notification Centre"
          className="absolute right-0 top-[calc(100%+10px)] w-[min(420px,calc(100vw-24px))] rounded-lg border border-[var(--line-bright)] bg-white dark:bg-[#09101d] shadow-2xl p-4 z-50"
        >
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--line-subtle)]">
            <div>
              <h3 className="font-label font-semibold text-xs tracking-[0.18em] uppercase text-slate-900 dark:text-white">
                Notification Centre ({notifications.length})
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Automated launch window, countdown &amp; schedule intelligence
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  playCue('ui-click');
                  setShowPrefs((prev) => !prev);
                }}
                aria-label="Toggle alert preferences"
                aria-pressed={showPrefs}
                className={`p-1.5 rounded border text-xs transition-colors ${
                  showPrefs
                    ? 'border-sky-500/50 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                    : 'border-[var(--line-subtle)] text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playCue('ui-click');
                    onMarkAllRead();
                  }}
                  title="Mark all as read"
                  aria-label="Mark all notifications read"
                  className="p-1.5 rounded border border-[var(--line-subtle)] text-[var(--ink-muted)] hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playCue('ui-click');
                    onClearNotifications();
                  }}
                  title="Clear feed"
                  aria-label="Clear notifications"
                  className="p-1.5 rounded border border-[var(--line-subtle)] text-[var(--ink-muted)] hover:text-red-600 dark:hover:text-red-300 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {showPrefs && (
            <div className="mb-3 p-3 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/75 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
                <div className="min-w-0">
                  <div className="font-label text-[11px] font-semibold tracking-wider uppercase text-slate-900 dark:text-white">
                    Browser Desktop Alerts
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    {!notificationsSupported
                      ? 'Not supported in this browser'
                      : browserPermission === 'granted'
                      ? 'Permission granted'
                      : browserPermission === 'denied'
                      ? 'Blocked in browser site settings'
                      : 'Permission not requested'}
                  </div>
                </div>
                {notificationsSupported && browserPermission !== 'granted' ? (
                  <button
                    type="button"
                    disabled={browserPermission === 'denied'}
                    onClick={async () => {
                      playCue('ui-click');
                      await onRequestBrowserPermission();
                    }}
                    className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-label font-semibold uppercase tracking-wider disabled:opacity-45 shrink-0"
                  >
                    Enable
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!notificationsSupported || browserPermission !== 'granted'}
                    onClick={() => {
                      playCue('ui-click');
                      onUpdatePreferences({
                        browserNotifications: !preferences.browserNotifications,
                      });
                    }}
                    className={`px-2.5 py-1 rounded border text-[11px] font-label font-semibold uppercase tracking-wider shrink-0 ${
                      preferences.browserNotifications
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--line-subtle)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {preferences.browserNotifications ? 'Active' : 'Muted'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {PREF_ROWS.map((row) => {
                  const active = preferences[row.key];
                  return (
                    <label
                      key={row.key}
                      className="flex items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-200 cursor-pointer py-0.5"
                    >
                      <span>{row.label}</span>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => {
                          playCue('ui-click');
                          onUpdatePreferences({ [row.key]: !active });
                        }}
                        className="accent-sky-500 w-3.5 h-3.5"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {notifications.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <BellOff className="w-6 h-6 text-[var(--ink-muted)] mx-auto" />
              <p className="text-xs text-[var(--ink-muted)] max-w-xs mx-auto">
                No verified alert dispatches yet. Automated sync monitors window shifts, delays,
                and countdown milestones.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto mc-scroll pr-1">
              {notifications.map((n) => {
                const style = categoryStyle(n.category);
                const Icon = style.Icon;
                const canJump =
                  Boolean(n.launchId) && launches.some((l) => l.id === n.launchId);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      playCue('ui-click');
                      onMarkOneRead(n.id);
                      if (canJump && n.launchId) {
                        onSelectLaunchById(n.launchId);
                        setOpen(false);
                      }
                    }}
                    className={`w-full text-left p-2.5 rounded border transition-colors ${
                      n.read
                        ? 'border-[var(--line-subtle)] bg-slate-50/70 dark:bg-slate-900/50 opacity-85'
                        : 'border-sky-500/45 bg-sky-500/5 dark:bg-sky-500/10 hover:border-sky-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-label font-semibold uppercase tracking-wider ${style.badge}`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{style.label}</span>
                      </span>
                      <span className="font-mono-tech text-[10px] text-[var(--ink-muted)]">
                        {new Date(n.timestamp).toLocaleTimeString('en-US', {
                          timeZone: 'UTC',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}{' '}
                        UTC
                      </span>
                    </div>
                    <div className="font-display font-semibold text-sm uppercase text-slate-900 dark:text-white leading-snug">
                      {n.title}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                    <div className="text-[10px] font-mono-tech text-[var(--ink-muted)] mt-1">
                      Source: {n.source}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
