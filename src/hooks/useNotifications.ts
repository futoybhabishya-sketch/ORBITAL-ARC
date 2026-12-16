import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertPreferences,
  AppNotification,
  LaunchItem,
  MissionEventRecord,
  NotificationCategory,
  WatchlistEntry,
} from '../types/space';
import { getAgencyDisplay, getMissionTitle } from '../utils/formatters';
import { resolveMissionStatus } from '../utils/missionStatus';
import { SoundId } from '../types/audio';

const NOTIF_STORAGE_KEY = 'orbital_arc_notifications_v1';
const PREFS_STORAGE_KEY = 'orbital_arc_alert_prefs_v1';
const SEEN_EVENTS_KEY = 'orbital_arc_seen_events_v1';
const SEEN_MILESTONES_KEY = 'orbital_arc_seen_milestones_v1';

const DEFAULT_PREFERENCES: AlertPreferences = {
  scheduleChanges: true,
  delaysAndScrubs: true,
  countdownMilestones: true,
  newMissions: true,
  launchConfirmations: true,
  browserNotifications: false,
};

function loadPreferences(): AlertPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AlertPreferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function loadNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppNotification[]).slice(0, 60) : [];
  } catch {
    return [];
  }
}

function loadStringSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveStringSet(key: string, set: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-180)));
  } catch {
    // Ignore storage quota errors
  }
}

function mapEventCategory(type: MissionEventRecord['eventType']): NotificationCategory {
  switch (type) {
    case 'NEW_MISSION':
      return 'NEW_MISSION';
    case 'SCHEDULE_CHANGE':
      return 'SCHEDULE_CHANGE';
    case 'DELAY_ALERT':
      return 'DELAY_ALERT';
    case 'LAUNCH_CONFIRMED':
      return 'LAUNCH_CONFIRMED';
    case 'MISSION_COMPLETED':
      return 'MISSION_COMPLETED';
    default:
      return 'SYSTEM';
  }
}

export function useNotifications(params: {
  launches: LaunchItem[];
  events: MissionEventRecord[];
  watchlist: WatchlistEntry[];
  nowMs: number;
  playCue: (cue: SoundId) => void;
}) {
  const { launches, events, watchlist, nowMs, playCue } = params;

  const [notifications, setNotifications] = useState<AppNotification[]>(() => loadNotifications());
  const [preferences, setPreferences] = useState<AlertPreferences>(() => loadPreferences());
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'default'
  );

  const seenEventsRef = useRef<Set<string>>(loadStringSet(SEEN_EVENTS_KEY));
  const seenMilestonesRef = useRef<Set<string>>(loadStringSet(SEEN_MILESTONES_KEY));
  const playCueRef = useRef(playCue);
  playCueRef.current = playCue;

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications.slice(0, 60)));
    } catch {
      // Ignore storage errors
    }
  }, [notifications]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage errors
    }
  }, [preferences]);

  const isCategoryEnabled = useCallback(
    (category: NotificationCategory, prefs: AlertPreferences): boolean => {
      switch (category) {
        case 'NEW_MISSION':
          return prefs.newMissions;
        case 'SCHEDULE_CHANGE':
          return prefs.scheduleChanges;
        case 'DELAY_ALERT':
          return prefs.delaysAndScrubs;
        case 'COUNTDOWN_MILESTONE':
          return prefs.countdownMilestones;
        case 'LAUNCH_CONFIRMED':
        case 'MISSION_COMPLETED':
          return prefs.launchConfirmations;
        default:
          return true;
      }
    },
    []
  );

  const dispatchBrowserAlert = useCallback(
    (title: string, body: string) => {
      if (
        !preferences.browserNotifications ||
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        window.Notification.permission !== 'granted'
      ) {
        return;
      }
      try {
        new window.Notification(`ORBITAL ARC · ${title}`, {
          body,
          tag: `orbital-arc-${title}`,
        });
      } catch {
        // Browser blocked notification creation
      }
    },
    [preferences.browserNotifications]
  );

  // Sync verified backend intelligence events into Notification Centre
  useEffect(() => {
    if (events.length === 0) return;
    const incoming: AppNotification[] = [];

    for (const evt of events) {
      if (seenEventsRef.current.has(evt.id)) continue;
      seenEventsRef.current.add(evt.id);

      const category = mapEventCategory(evt.eventType);
      if (!isCategoryEnabled(category, preferences)) continue;

      const labelMap: Record<MissionEventRecord['eventType'], string> = {
        NEW_MISSION: 'New Mission Scheduled',
        SCHEDULE_CHANGE: 'Schedule Updated',
        STATUS_CHANGE: 'Mission Status Update',
        DELAY_ALERT: 'Delay / Hold / Scrub Alert',
        LAUNCH_CONFIRMED: 'Official Launch Active',
        MISSION_COMPLETED: 'Mission Outcome Confirmed',
        SYNC_VERIFIED: 'Live Intelligence Synchronized',
      };

      incoming.push({
        id: `notif-${evt.id}`,
        category,
        title: `${labelMap[evt.eventType]} · ${evt.missionName}`,
        message: evt.summary,
        source: evt.sourceName,
        launchId: evt.launchId,
        timestamp: evt.occurredAt,
        read: evt.eventType === 'SYNC_VERIFIED',
      });
    }

    if (incoming.length > 0) {
      saveStringSet(SEEN_EVENTS_KEY, seenEventsRef.current);
      setNotifications((prev) => [...incoming, ...prev].slice(0, 60));

      const highPriority = incoming.find((n) => n.category !== 'SYSTEM');
      if (highPriority) {
        playCueRef.current('mission-alert');
        dispatchBrowserAlert(highPriority.title, highPriority.message);
      }
    }
  }, [events, preferences, isCategoryEnabled, dispatchBrowserAlert]);

  // Monitor countdown milestones (T-1 Hour, T-10 Mins, T-0 Status Notice) on lead + watchlisted missions
  useEffect(() => {
    if (!preferences.countdownMilestones || launches.length === 0) return;

    const watchlistMap = new Map(watchlist.map((w) => [w.id, w]));
    const candidates = launches.filter(
      (l, index) => index < 3 || watchlistMap.has(l.id)
    );

    const added: AppNotification[] = [];

    for (const launch of candidates) {
      const netMs = new Date(launch.net).getTime();
      if (!Number.isFinite(netMs)) continue;

      const diffSec = (netMs - nowMs) / 1000;
      const statusInfo = resolveMissionStatus(launch, nowMs);
      const missionTitle = getMissionTitle(launch);
      const agency = getAgencyDisplay(launch);

      // T-1 Hour window (55m - 60m remaining)
      if (diffSec <= 3600 && diffSec > 3300) {
        const key = `${launch.id}:T-60M`;
        if (!seenMilestonesRef.current.has(key)) {
          seenMilestonesRef.current.add(key);
          added.push({
            id: `ms-${key}-${Math.floor(nowMs / 1000)}`,
            category: 'COUNTDOWN_MILESTONE',
            title: `T-1 Hour Approaching · ${missionTitle}`,
            message: `${agency} enters final 60-minute launch readiness window (${statusInfo.status}).`,
            source: statusInfo.sourceText,
            launchId: launch.id,
            timestamp: new Date(nowMs).toISOString(),
            read: false,
          });
        }
      }

      // T-10 Mins window (8m - 10m remaining)
      if (diffSec <= 600 && diffSec > 480) {
        const key = `${launch.id}:T-10M`;
        if (!seenMilestonesRef.current.has(key)) {
          seenMilestonesRef.current.add(key);
          added.push({
            id: `ms-${key}-${Math.floor(nowMs / 1000)}`,
            category: 'COUNTDOWN_MILESTONE',
            title: `T-10 Minutes · ${missionTitle}`,
            message: `Terminal countdown window for ${missionTitle}. Verified state: ${statusInfo.status}.`,
            source: statusInfo.sourceText,
            launchId: launch.id,
            timestamp: new Date(nowMs).toISOString(),
            read: false,
          });
        }
      }

      // Scheduled T-0 elapsed without confirmed In Flight
      if (statusInfo.awaitingConfirmation) {
        const key = `${launch.id}:AWAIT_CONFIRM`;
        if (!seenMilestonesRef.current.has(key)) {
          seenMilestonesRef.current.add(key);
          added.push({
            id: `ms-${key}-${Math.floor(nowMs / 1000)}`,
            category: 'COUNTDOWN_MILESTONE',
            title: `Awaiting Confirmation · ${missionTitle}`,
            message: `Scheduled T-0 passed. Waiting for verified provider liftoff or scrub status.`,
            source: 'Verified Mission Tracker',
            launchId: launch.id,
            timestamp: new Date(nowMs).toISOString(),
            read: false,
          });
        }
      }
    }

    if (added.length > 0) {
      saveStringSet(SEEN_MILESTONES_KEY, seenMilestonesRef.current);
      setNotifications((prev) => [...added, ...prev].slice(0, 60));
      playCueRef.current('mission-alert');
      dispatchBrowserAlert(added[0].title, added[0].message);
    }
  }, [launches, watchlist, nowMs, preferences.countdownMilestones, dispatchBrowserAlert]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const markOneRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const updatePreferences = useCallback((patch: Partial<AlertPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const requestBrowserPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'denied' as NotificationPermission;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === 'granted') {
        setPreferences((prev) => ({ ...prev, browserNotifications: true }));
      }
      return perm;
    } catch {
      return browserPermission;
    }
  }, [browserPermission]);

  return {
    notifications,
    unreadCount,
    preferences,
    browserPermission,
    markAllRead,
    markOneRead,
    clearNotifications,
    updatePreferences,
    requestBrowserPermission,
  };
}
