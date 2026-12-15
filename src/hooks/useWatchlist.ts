import { useCallback, useEffect, useState } from 'react';
import { AlertWindowOption, LaunchItem, WatchlistEntry } from '../types/space';
import {
  getAgencyDisplay,
  getMissionTitle,
  getRocketShortName,
  getStatusPresentation,
  resolveLaunchImage,
} from '../utils/formatters';

const WATCHLIST_STORAGE_KEY = 'orbital_arc_watchlist_v2';

function loadStoredWatchlist(): WatchlistEntry[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WatchlistEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string')
    );
  } catch {
    return [];
  }
}

export function useWatchlist(liveLaunches: LaunchItem[]) {
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>(() => loadStoredWatchlist());

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchlist]);

  // Sync live launch status/NET updates into persisted watchlist entries
  useEffect(() => {
    if (liveLaunches.length === 0) return;
    setWatchlist((prev) => {
      let changed = false;
      const next = prev.map((entry) => {
        const fresh = liveLaunches.find((l) => l.id === entry.id);
        if (!fresh) return entry;
        const statusAbbrev = getStatusPresentation(fresh).label;
        if (fresh.net !== entry.net || statusAbbrev !== entry.statusAbbrev) {
          changed = true;
          return {
            ...entry,
            net: fresh.net,
            statusAbbrev,
          };
        }
        return entry;
      });
      return changed ? next : prev;
    });
  }, [liveLaunches]);

  const isTracked = useCallback(
    (launchId: string) => watchlist.some((item) => item.id === launchId),
    [watchlist]
  );

  const addOrUpdateMission = useCallback(
    (launch: LaunchItem, alertWindow: AlertWindowOption = 'T-1 Hour', note = ''): 'added' | 'updated' => {
      const exists = watchlist.some((item) => item.id === launch.id);
      setWatchlist((prev) => {
        const alreadyInPrev = prev.some((item) => item.id === launch.id);
        if (alreadyInPrev) {
          return prev.map((item) =>
            item.id === launch.id
              ? {
                  ...item,
                  alertWindow,
                  note: note || item.note,
                  net: launch.net,
                  statusAbbrev: getStatusPresentation(launch).label,
                }
              : item
          );
        }
        const entry: WatchlistEntry = {
          id: launch.id,
          name: getMissionTitle(launch),
          rocket: getRocketShortName(launch),
          agency: getAgencyDisplay(launch),
          net: launch.net,
          statusAbbrev: getStatusPresentation(launch).label,
          image: resolveLaunchImage(launch),
          alertWindow,
          note: note || undefined,
          addedAt: new Date().toISOString(),
        };
        return [entry, ...prev];
      });
      return exists ? 'updated' : 'added';
    },
    [watchlist]
  );

  const removeMission = useCallback((launchId: string) => {
    setWatchlist((prev) => prev.filter((item) => item.id !== launchId));
  }, []);

  const clearWatchlist = useCallback(() => {
    setWatchlist([]);
  }, []);

  return {
    watchlist,
    isTracked,
    addOrUpdateMission,
    removeMission,
    clearWatchlist,
  };
}
