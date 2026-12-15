import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { CreatorProfile } from './components/CreatorProfile/CreatorProfile';
import { CommandPalette } from './components/CommandPalette/CommandPalette';
import { MissionDashboard } from './components/Dashboard/MissionDashboard';
import { LaunchManifest } from './components/LaunchManifest/LaunchManifest';
import { MissionComparison } from './components/LaunchManifest/MissionComparison';
import { MissionDetailModal } from './components/MissionDetails/MissionDetailModal';
import { Navbar } from './components/Navbar/Navbar';
import { NewsAndAlerts } from './components/NewsFeed/NewsAndAlerts';
import { AzimuthRingHero } from './components/OrbitalVisualization/AzimuthRingHero';
import { EarthOrbitalGlobe } from './components/OrbitalVisualization/EarthOrbitalGlobe';
import { TelemetryConsole } from './components/Telemetry/TelemetryConsole';
import { ExplorationTimeline } from './components/Timeline/ExplorationTimeline';
import { ToastMessage, ToastStack } from './components/Watchlist/ToastStack';
import { useCountdownTick } from './hooks/useCountdownTick';
import { useWatchlist } from './hooks/useWatchlist';
import { fetchSpaceflightNews, fetchUpcomingLaunches } from './services/spaceApi';
import {
  AlertWindowOption,
  ApiSyncMeta,
  DashboardPanelConfig,
  DashboardPanelId,
  LaunchItem,
  NewsArticle,
} from './types/space';
import { getMissionTitle } from './utils/formatters';

const DEFAULT_PANELS: DashboardPanelConfig[] = [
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

  const [selectedLaunch, setSelectedLaunch] = useState<LaunchItem | null>(null);
  const [drawerLaunch, setDrawerLaunch] = useState<LaunchItem | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [panels, setPanels] = useState<DashboardPanelConfig[]>(() => loadPanels());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const { watchlist, isTracked, addOrUpdateMission, removeMission, clearWatchlist } =
    useWatchlist(launches);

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

  const syncAllApis = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      if (forceRefresh) setIsRefreshing(true);
      else setIsLoading(true);

      try {
        const [lRes, nRes] = await Promise.all([
          fetchUpcomingLaunches(forceRefresh, signal),
          fetchSpaceflightNews(forceRefresh, signal),
        ]);
        setLaunches(lRes.launches);
        setArticles(nRes.articles);
        setSelectedLaunch((prev) => prev || lRes.launches[0] || null);
        setApiMeta({
          launchesMode: lRes.mode,
          newsMode: nRes.mode,
          lastSyncedAt: new Date().toISOString(),
          launchesError: lRes.error,
          newsError: nRes.error,
        });
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          pushToast('Telemetry Sync', 'Fallback data active due to network interruption.');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    const controller = new AbortController();
    syncAllApis(false, controller.signal);
    return () => controller.abort();
  }, [syncAllApis]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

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
        pushToast('Removed', `${getMissionTitle(launch)} removed from Watchlist.`);
      } else {
        const res = addOrUpdateMission(launch, alertWindow, note);
        pushToast(
          alertWindow,
          res === 'updated'
            ? `Updated alert for ${getMissionTitle(launch)}.`
            : `Tracking ${getMissionTitle(launch)} in Watchlist.`
        );
      }
    },
    [isTracked, removeMission, addOrUpdateMission, pushToast]
  );

  const handleTogglePanel = (id: DashboardPanelId) => {
    setPanels((prev) => prev.map((p) => (p.id === id ? { ...p, visible: !p.visible } : p)));
  };

  const handleMovePanel = (id: DashboardPanelId, dir: -1 | 1) => {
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
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-void)] text-[var(--ink-primary)] relative">
      <div className="mc-film-grain" aria-hidden="true" />

      <Navbar
        watchlist={watchlist}
        nowMs={nowMs}
        liveLaunches={launches}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onInspectWatchlistItem={(id) => {
          const found = launches.find((l) => l.id === id);
          if (found) setDrawerLaunch(found);
        }}
        onRemoveWatchlistItem={(id) => {
          removeMission(id);
          pushToast('Watchlist', 'Mission removed from Watchlist.');
        }}
        onClearWatchlist={() => {
          clearWatchlist();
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
          onInspectMission={(launch) => setDrawerLaunch(launch)}
          onToggleTrack={(launch) => handleToggleTrack(launch)}
          apiMeta={apiMeta}
        />

        <div className="max-w-[1360px] mx-auto px-4 sm:px-7 py-14 space-y-16">
          {panels
            .filter((p) => p.visible)
            .map((panel) => {
              switch (panel.id) {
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
                      onResetPanels={() => setPanels(DEFAULT_PANELS)}
                      onInspectMission={(launch) => setDrawerLaunch(launch)}
                    />
                  );
                case 'orbital3d':
                  return (
                    <section key={panel.id} id="orbital-3d">
                      <EarthOrbitalGlobe
                        launches={launches}
                        selectedLaunch={selectedLaunch}
                        onSelectLaunch={(launch) => {
                          setSelectedLaunch(launch);
                        }}
                        onInspectMission={(launch) => setDrawerLaunch(launch)}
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
                      onInspectMission={(launch) => setDrawerLaunch(launch)}
                      onToggleTrack={(launch) => handleToggleTrack(launch)}
                    />
                  );
                case 'comparison':
                  return (
                    <MissionComparison
                      key={panel.id}
                      launches={launches}
                      onInspectMission={(launch) => setDrawerLaunch(launch)}
                    />
                  );
                case 'timeline':
                  return (
                    <ExplorationTimeline
                      key={panel.id}
                      launches={launches}
                      onInspectMission={(launch) => setDrawerLaunch(launch)}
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

      <MissionDetailModal
        launch={drawerLaunch}
        nowMs={nowMs}
        articles={articles}
        isTracked={drawerLaunch ? isTracked(drawerLaunch.id) : false}
        onClose={() => setDrawerLaunch(null)}
        onTrack={(launch, win) => handleToggleTrack(launch, win)}
      />

      <CommandPalette
        open={cmdOpen}
        launches={launches}
        articles={articles}
        onClose={() => setCmdOpen(false)}
        onJumpSection={handleJumpSection}
        onInspectMission={(launch) => setDrawerLaunch(launch)}
      />

      {/* Fixed Bottom-Left Dark / Light Mode Toggle */}
      <div
        className="fixed bottom-4 left-4 z-[85] inline-flex items-center p-1 rounded-lg border border-[var(--line-bright)] bg-white/95 dark:bg-[#09101d]/95 backdrop-blur-md shadow-xl"
        role="group"
        aria-label="Page Color Theme Mode"
      >
        <button
          type="button"
          onClick={() => setTheme('dark')}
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
          onClick={() => setTheme('light')}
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
