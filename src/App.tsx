import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { CreatorProfile } from './components/CreatorProfile/CreatorProfile';
import { CommandPalette } from './components/CommandPalette/CommandPalette';
import { MissionDashboard } from './components/Dashboard/MissionDashboard';
import { LaunchManifest } from './components/LaunchManifest/LaunchManifest';
import { MissionComparison } from './components/LaunchManifest/MissionComparison';
import { LiveMissionControl } from './components/LiveControl/LiveMissionControl';
import { LoaderMilestoneState, LoadingScreen } from './components/Loading/LoadingScreen';
import { MissionDetailModal } from './components/MissionDetails/MissionDetailModal';
import { Navbar } from './components/Navbar/Navbar';
import { NewsAndAlerts } from './components/NewsFeed/NewsAndAlerts';
import { AzimuthRingHero } from './components/OrbitalVisualization/AzimuthRingHero';
import { EarthOrbitalGlobe } from './components/OrbitalVisualization/EarthOrbitalGlobe';
import { TelemetryConsole } from './components/Telemetry/TelemetryConsole';
import { ExplorationTimeline } from './components/Timeline/ExplorationTimeline';
import { ToastMessage, ToastStack } from './components/Watchlist/ToastStack';
import { buildFallbackLaunches } from './data/fallbackData';
import { useCountdownTick } from './hooks/useCountdownTick';
import { useMissionAudio } from './hooks/useMissionAudio';
import { useNotifications } from './hooks/useNotifications';
import { useWatchlist } from './hooks/useWatchlist';
import { fetchLiveControlState } from './services/liveControlApi';
import { fetchSpaceflightNews, fetchUpcomingLaunches } from './services/spaceApi';
import {
  AlertWindowOption,
  ApiSyncMeta,
  DashboardPanelConfig,
  DashboardPanelId,
  LaunchItem,
  LiveControlPayload,
  NewsArticle,
} from './types/space';
import { getMissionTitle, resolveLaunchImage } from './utils/formatters';

const DEFAULT_PANELS: DashboardPanelConfig[] = [
  { id: 'livecontrol', label: 'Live Mission Control & Intelligence', visible: true },
  { id: 'overview', label: 'Mission Control Dashboard', visible: true },
  { id: 'orbital3d', label: 'Earth Network View (3D)', visible: true },
  { id: 'telemetry', label: 'Telemetry & Aperture Iris', visible: true },
  { id: 'manifest', label: 'Live Launch Manifest', visible: true },
  { id: 'comparison', label: 'Vehicle & Mission Comparison', visible: true },
  { id: 'timeline', label: 'Exploration Timeline & Agencies', visible: true },
  { id: 'news', label: 'News Wire & Schedule Alerts', visible: true },
];

const PANEL_STORAGE_KEY = 'orbital_arc_panels_v1';
const THEME_STORAGE_KEY = 'orbital_arc_theme_v1';

function loadPanels(): DashboardPanelConfig[] {
  try {
    const raw = localStorage.getItem(PANEL_STORAGE_KEY);
    if (!raw) return DEFAULT_PANELS;
    const parsed = JSON.parse(raw) as DashboardPanelConfig[];
    if (!Array.isArray(parsed) || parsed.length !== DEFAULT_PANELS.length) return DEFAULT_PANELS;
    return parsed;
  } catch {
    return DEFAULT_PANELS;
  }
}

function loadTheme(): 'dark' | 'light' {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

export default function App() {
  const nowMs = useCountdownTick(1000);
  const { playCue, fadeOutSfx } = useMissionAudio();

  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadTheme());
  const [launches, setLaunches] = useState<LaunchItem[]>([]);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [apiMeta, setApiMeta] = useState<ApiSyncMeta>({
    launchesMode: 'live',
    newsMode: 'live',
    lastSyncedAt: null,
  });

  // Pre-loading screen lifecycle: active -> exiting -> done (only on initial load / page refresh)
  const [loaderPhase, setLoaderPhase] = useState<'active' | 'exiting' | 'done'>('active');
  const [timedOutWaiting, setTimedOutWaiting] = useState(false);
  const [milestones, setMilestones] = useState<LoaderMilestoneState>({
    fontsReady: false,
    assetsReady: false,
    launchesReady: false,
    newsReady: false,
    errorMessage: null,
  });

  const [selectedLaunch, setSelectedLaunch] = useState<LaunchItem | null>(null);
  const [drawerLaunch, setDrawerLaunch] = useState<LaunchItem | null>(null);
  const [focusPadNonce, setFocusPadNonce] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [panels, setPanels] = useState<DashboardPanelConfig[]>(() => loadPanels());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [liveControl, setLiveControl] = useState<LiveControlPayload>(() => ({
    upcoming: buildFallbackLaunches(),
    history: [],
    events: [],
    apiMonitors: [],
    mode: 'cached',
    lastSyncedAt: null,
    lastSuccessfulSyncAt: null,
    nextScheduledSyncAt: null,
  }));

  const { watchlist, isTracked, addOrUpdateMission, removeMission, clearWatchlist } =
    useWatchlist(launches);

  const {
    notifications,
    unreadCount,
    preferences: alertPreferences,
    browserPermission,
    markAllRead: markAllNotificationsRead,
    markOneRead: markNotificationRead,
    clearNotifications,
    updatePreferences: updateAlertPreferences,
    requestBrowserPermission,
  } = useNotifications({
    launches,
    events: liveControl.events,
    watchlist,
    nowMs,
    playCue,
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const pushToast = useCallback((tag: string, text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, tag, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Track real font readiness & hard safety timeout so the loader can never stall indefinitely
  useEffect(() => {
    let active = true;

    const markFontsReady = () => {
      if (active) setMilestones((prev) => ({ ...prev, fontsReady: true }));
    };

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 1100)),
      ]).then(markFontsReady);
    } else {
      markFontsReady();
    }

    const safetyTimer = window.setTimeout(() => {
      if (active) setTimedOutWaiting(true);
    }, 4200);

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
    };
  }, []);

  const preloadHeroLeadAsset = useCallback((leadLaunch?: LaunchItem) => {
    if (!leadLaunch) {
      setMilestones((prev) => ({ ...prev, assetsReady: true }));
      return;
    }

    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      setMilestones((prev) => ({ ...prev, assetsReady: true }));
    };

    const imgUrl = resolveLaunchImage(leadLaunch);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = done;
    img.onerror = done;
    img.src = imgUrl;

    window.setTimeout(done, 850);
  }, []);

  const syncAllApis = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      if (forceRefresh) {
        setIsRefreshing(true);
        setTimedOutWaiting(false);
      } else {
        setIsLoading(true);
      }

      type FeedMode = 'live' | 'cached' | 'fallback';

      const launchesPromise = fetchLiveControlState(forceRefresh, signal)
        .then(async (ctrl): Promise<{ mode: FeedMode; error?: string }> => {
          setLiveControl(ctrl);
          if (ctrl.upcoming.length > 0 && ctrl.mode !== 'fallback') {
            setLaunches(ctrl.upcoming);
            setSelectedLaunch((prev) => {
              if (!prev) return ctrl.upcoming[0];
              return ctrl.upcoming.find((l) => l.id === prev.id) || prev;
            });
            setMilestones((prev) => ({
              ...prev,
              launchesReady: true,
              launchesMode: ctrl.mode,
              errorMessage: ctrl.error || null,
            }));
            preloadHeroLeadAsset(ctrl.upcoming[0]);
            return { mode: ctrl.mode, error: ctrl.error };
          }
          const lRes = await fetchUpcomingLaunches(forceRefresh, signal);
          setLaunches(lRes.launches);
          setSelectedLaunch((prev) => prev || lRes.launches[0] || null);
          setMilestones((prev) => ({
            ...prev,
            launchesReady: true,
            launchesMode: lRes.mode,
            errorMessage: lRes.error || ctrl.error || null,
          }));
          preloadHeroLeadAsset(lRes.launches[0]);
          return { mode: lRes.mode, error: lRes.error || ctrl.error };
        })
        .catch((err): { mode: FeedMode; error?: string } => {
          if ((err as Error).name === 'AbortError') {
            throw err;
          }
          setMilestones((prev) => ({
            ...prev,
            launchesReady: true,
            launchesMode: 'fallback',
            assetsReady: true,
            errorMessage: 'Launch API unavailable — backup records active.',
          }));
          return { mode: 'fallback', error: 'Launch feed unavailable' };
        });

      const newsPromise = fetchSpaceflightNews(forceRefresh, signal)
        .then((nRes): { mode: FeedMode; error?: string } => {
          setArticles(nRes.articles);
          setMilestones((prev) => ({
            ...prev,
            newsReady: true,
            newsMode: nRes.mode,
          }));
          return { mode: nRes.mode, error: nRes.error };
        })
        .catch((err): { mode: FeedMode; error?: string } => {
          if ((err as Error).name === 'AbortError') {
            throw err;
          }
          setMilestones((prev) => ({
            ...prev,
            newsReady: true,
            newsMode: 'fallback',
          }));
          return { mode: 'fallback', error: 'News feed unavailable' };
        });

      try {
        const [lMeta, nMeta] = await Promise.all([launchesPromise, newsPromise]);
        setApiMeta({
          launchesMode: lMeta.mode,
          newsMode: nMeta.mode,
          lastSyncedAt: new Date().toISOString(),
          launchesError: lMeta.error,
          newsError: nMeta.error,
        });

        if (forceRefresh) {
          if (lMeta.mode === 'fallback' && nMeta.mode === 'fallback') {
            playCue('api-error');
            pushToast('Telemetry Sync', 'Live APIs unreachable — backup records active.');
          } else {
            playCue('data-refresh');
          }
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          if (forceRefresh) playCue('api-error');
          pushToast('Telemetry Sync', 'Fallback data active due to network interruption.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [preloadHeroLeadAsset, pushToast, playCue]
  );

  useEffect(() => {
    const controller = new AbortController();
    syncAllApis(false, controller.signal);

    // Poll server cached launch intelligence every 5m without exhausting upstream API limits
    const pollInterval = window.setInterval(async () => {
      try {
        const latest = await fetchLiveControlState(false);
        setLiveControl(latest);
        if (latest.upcoming.length > 0 && latest.mode !== 'fallback') {
          setLaunches(latest.upcoming);
        }
      } catch {
        // Retain current state gracefully
      }
    }, 5 * 60 * 1000);

    return () => {
      controller.abort();
      window.clearInterval(pollInterval);
    };
  }, [syncAllApis]);

  const beginLoaderExit = useCallback(() => {
    setLoaderPhase((prev) => (prev === 'active' ? 'exiting' : prev));
  }, []);

  useEffect(() => {
    if (loaderPhase !== 'exiting') return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      setLoaderPhase('done');
    }, reduced ? 140 : 660);
    return () => window.clearTimeout(timer);
  }, [loaderPhase]);

  const openMissionDossier = useCallback(
    (launch: LaunchItem) => {
      setDrawerLaunch(launch);
      playCue('panel-open');
    },
    [playCue]
  );

  const closeMissionDossier = useCallback(() => {
    setDrawerLaunch(null);
    fadeOutSfx();
    playCue('menu-close');
  }, [fadeOutSfx, playCue]);

  const openCommandPalette = useCallback(() => {
    setCmdOpen(true);
    playCue('command-palette');
  }, [playCue]);

  const closeCommandPalette = useCallback(() => {
    setCmdOpen(false);
    fadeOutSfx();
    playCue('menu-close');
  }, [fadeOutSfx, playCue]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => {
          const next = !prev;
          if (next) {
            playCue('command-palette');
          } else {
            fadeOutSfx();
            playCue('menu-close');
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [playCue, fadeOutSfx]);

  useEffect(() => {
    try {
      localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(panels));
    } catch {
      // Ignore storage errors
    }
  }, [panels]);

  const handleToggleTrack = useCallback(
    (launch: LaunchItem, alertWindow: AlertWindowOption = 'T-1 Hour', note = '') => {
      if (isTracked(launch.id) && !note) {
        removeMission(launch.id);
        playCue('watchlist-remove');
        pushToast('Removed', `${getMissionTitle(launch)} removed from Watchlist.`);
      } else {
        const res = addOrUpdateMission(launch, alertWindow, note);
        playCue('watchlist-add');
        pushToast(
          alertWindow,
          res === 'updated'
            ? `Updated alert for ${getMissionTitle(launch)}.`
            : `Tracking ${getMissionTitle(launch)} in Watchlist.`
        );
      }
    },
    [isTracked, removeMission, addOrUpdateMission, pushToast, playCue]
  );

  const handleTogglePanel = (id: DashboardPanelId) => {
    playCue(id === 'orbital3d' ? 'orbital-toggle' : 'ui-click');
    setPanels((prev) => prev.map((p) => (p.id === id ? { ...p, visible: !p.visible } : p)));
  };

  const handleMovePanel = (id: DashboardPanelId, dir: -1 | 1) => {
    playCue('ui-click');
    setPanels((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleJumpSection = (sectionId: string) => {
    playCue('section-switch');
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const appRevealed = loaderPhase !== 'active';

  return (
    <div className="min-h-screen bg-[var(--bg-void)] text-[var(--ink-primary)] relative">
      <div className="mc-film-grain" aria-hidden="true" />

      {loaderPhase !== 'done' && (
        <LoadingScreen
          visible
          isExiting={loaderPhase === 'exiting'}
          milestones={milestones}
          timedOutWaiting={timedOutWaiting}
          onSkip={beginLoaderExit}
          onRetrySync={() => syncAllApis(true)}
          onStageReadyComplete={beginLoaderExit}
        />
      )}

      <div
        className={`transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          appRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
        }`}
      >
        <Navbar
          watchlist={watchlist}
          nowMs={nowMs}
          liveLaunches={launches}
          notifications={notifications}
          unreadCount={unreadCount}
          alertPreferences={alertPreferences}
          browserPermission={browserPermission}
          onMarkAllNotificationsRead={markAllNotificationsRead}
          onMarkNotificationRead={markNotificationRead}
          onClearNotifications={clearNotifications}
          onUpdateAlertPreferences={updateAlertPreferences}
          onRequestBrowserPermission={requestBrowserPermission}
          onSelectLaunchById={(id) => {
            const found = launches.find((l) => l.id === id);
            if (found) {
              setSelectedLaunch(found);
              handleJumpSection('live-control');
            }
          }}
          onOpenCommandPalette={openCommandPalette}
          onInspectWatchlistItem={(id) => {
            const found = launches.find((l) => l.id === id);
            if (found) openMissionDossier(found);
          }}
          onRemoveWatchlistItem={(id) => {
            removeMission(id);
            playCue('watchlist-remove');
            pushToast('Watchlist', 'Mission removed from Watchlist.');
          }}
          onClearWatchlist={() => {
            clearWatchlist();
            playCue('watchlist-remove');
            pushToast('Watchlist', 'All tracked missions cleared.');
          }}
        />

        <main>
          <AzimuthRingHero
            launches={launches}
            nowMs={nowMs}
            selectedLaunchId={selectedLaunch?.id || null}
            theme={theme}
            isTracked={isTracked}
            onSelectMission={(launch) => setSelectedLaunch(launch)}
            onInspectMission={openMissionDossier}
            onToggleTrack={(launch) => handleToggleTrack(launch)}
            apiMeta={apiMeta}
          />

          <div className="max-w-[1360px] mx-auto px-4 sm:px-7 py-14 space-y-16">
            {panels
              .filter((p) => p.visible)
              .map((panel) => {
                switch (panel.id) {
                  case 'livecontrol':
                    return (
                      <LiveMissionControl
                        key={panel.id}
                        launches={launches}
                        liveControl={liveControl}
                        apiMeta={apiMeta}
                        nowMs={nowMs}
                        selectedLaunch={selectedLaunch}
                        isSyncing={isRefreshing}
                        isTracked={isTracked}
                        onSyncNow={() => {
                          syncAllApis(true);
                          pushToast(
                            'Live Control Sync',
                            'Synchronizing launch intelligence and event feed.'
                          );
                        }}
                        onSelectLaunch={(launch) => setSelectedLaunch(launch)}
                        onInspectMission={openMissionDossier}
                        onToggleTrack={(launch) => handleToggleTrack(launch)}
                        onFocusOnGlobe={(launch) => {
                          setSelectedLaunch(launch);
                          setFocusPadNonce((n) => n + 1);
                          handleJumpSection('orbital-3d');
                        }}
                      />
                    );
                  case 'overview':
                    return (
                      <MissionDashboard
                        key={panel.id}
                        launches={launches}
                        articles={articles}
                        watchlistCount={watchlist.length}
                        nowMs={nowMs}
                        apiMeta={apiMeta}
                        isRefreshing={isRefreshing}
                        panels={panels}
                        onRefreshApis={() => {
                          syncAllApis(true);
                          pushToast('Telemetry Sync', 'Refreshing live launch and news feeds.');
                        }}
                        onTogglePanel={handleTogglePanel}
                        onMovePanel={handleMovePanel}
                        onResetPanels={() => {
                          playCue('ui-click');
                          setPanels(DEFAULT_PANELS);
                        }}
                        onInspectMission={openMissionDossier}
                      />
                    );
                  case 'orbital3d':
                    return (
                      <section key={panel.id} id="orbital-3d">
                        <EarthOrbitalGlobe
                          launches={launches}
                          selectedLaunch={selectedLaunch}
                          nowMs={nowMs}
                          focusPadNonce={focusPadNonce}
                          onSelectLaunch={(launch) => {
                            setSelectedLaunch(launch);
                          }}
                          onInspectMission={openMissionDossier}
                        />
                      </section>
                    );
                  case 'telemetry':
                    return (
                      <TelemetryConsole
                        key={panel.id}
                        selectedLaunch={selectedLaunch}
                        theme={theme}
                      />
                    );
                  case 'manifest':
                    return (
                      <LaunchManifest
                        key={panel.id}
                        launches={launches}
                        nowMs={nowMs}
                        isLoading={isLoading}
                        isTracked={isTracked}
                        onInspectMission={openMissionDossier}
                        onToggleTrack={(launch) => handleToggleTrack(launch)}
                      />
                    );
                  case 'comparison':
                    return (
                      <MissionComparison
                        key={panel.id}
                        launches={launches}
                        onInspectMission={openMissionDossier}
                      />
                    );
                  case 'timeline':
                    return (
                      <ExplorationTimeline
                        key={panel.id}
                        launches={launches}
                        onInspectMission={openMissionDossier}
                      />
                    );
                  case 'news':
                    return (
                      <NewsAndAlerts
                        key={panel.id}
                        articles={articles}
                        launches={launches}
                        apiMeta={apiMeta}
                        onRegisterAlert={(launch, win, note) => {
                          const res = addOrUpdateMission(launch, win, note);
                          playCue('mission-alert');
                          pushToast(
                            win,
                            res === 'updated'
                              ? `Updated briefing alert for ${getMissionTitle(launch)}.`
                              : `Alert pinned for ${getMissionTitle(launch)} (${win}).`
                          );
                        }}
                      />
                    );
                  default:
                    return null;
                }
              })}

            <CreatorProfile />
          </div>
        </main>
      </div>

      <MissionDetailModal
        launch={drawerLaunch}
        nowMs={nowMs}
        articles={articles}
        isTracked={drawerLaunch ? isTracked(drawerLaunch.id) : false}
        onClose={closeMissionDossier}
        onTrack={(launch, win) => handleToggleTrack(launch, win)}
      />

      <CommandPalette
        open={cmdOpen}
        launches={launches}
        articles={articles}
        onClose={closeCommandPalette}
        onJumpSection={handleJumpSection}
        onInspectMission={openMissionDossier}
      />

      {/* Fixed Bottom-Left Dark / Light Mode Toggle */}
      <div
        className="fixed bottom-4 left-4 z-[85] inline-flex items-center p-1 rounded-lg border border-[var(--line-bright)] bg-white/95 dark:bg-[#09101d]/95 backdrop-blur-md shadow-xl"
        role="group"
        aria-label="Page Color Theme Mode"
      >
        <button
          type="button"
          onClick={() => {
            playCue('ui-click');
            setTheme('dark');
          }}
          aria-pressed={theme === 'dark'}
          className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-xs font-label font-semibold tracking-[0.12em] uppercase whitespace-nowrap shrink-0 transition-colors ${
            theme === 'dark'
              ? 'bg-sky-500 text-slate-950'
              : 'text-slate-600 dark:text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          <span>Dark</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playCue('ui-click');
            setTheme('light');
          }}
          aria-pressed={theme === 'light'}
          className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-md text-xs font-label font-semibold tracking-[0.12em] uppercase whitespace-nowrap shrink-0 transition-colors ${
            theme === 'light'
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 dark:text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
          <span>Light</span>
        </button>
      </div>

      <ToastStack toasts={toasts} />
    </div>
  );
}
