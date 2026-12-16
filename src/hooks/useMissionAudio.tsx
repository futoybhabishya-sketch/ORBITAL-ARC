import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { soundManager } from '../services/soundManager';
import {
  AudioRuntimeStatus,
  AudioSettings,
  DEFAULT_AUDIO_SETTINGS,
  SoundId,
} from '../types/audio';

const AUDIO_STORAGE_KEY = 'orbital_arc_audio_v1';

function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    const clamp01 = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.min(1, Math.max(0, val))
        : fallback;

    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_AUDIO_SETTINGS.enabled,
      ambientEnabled:
        typeof parsed.ambientEnabled === 'boolean'
          ? parsed.ambientEnabled
          : DEFAULT_AUDIO_SETTINGS.ambientEnabled,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_AUDIO_SETTINGS.muted,
      masterVolume: clamp01(parsed.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume),
      interfaceVolume: clamp01(parsed.interfaceVolume, DEFAULT_AUDIO_SETTINGS.interfaceVolume),
      ambientVolume: clamp01(parsed.ambientVolume, DEFAULT_AUDIO_SETTINGS.ambientVolume),
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

interface MissionAudioContextValue {
  settings: AudioSettings;
  runtimeStatus: AudioRuntimeStatus;
  updateSettings: (partial: Partial<AudioSettings>) => void;
  toggleEnabled: () => void;
  toggleMute: () => void;
  toggleAmbient: () => void;
  resetAudioDefaults: () => void;
  playCue: (id: SoundId, bypassCooldown?: boolean) => void;
  fadeOutSfx: () => void;
  playTestSequence: () => void;
}

const MissionAudioContext = createContext<MissionAudioContextValue | null>(null);

export const MissionAudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AudioSettings>(() => loadAudioSettings());
  const [runtimeStatus, setRuntimeStatus] = useState<AudioRuntimeStatus>(() =>
    soundManager.getStatus()
  );
  const testTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = soundManager.onStatusChange(setRuntimeStatus);
    return () => {
      unsub();
      if (testTimerRef.current !== null) {
        window.clearTimeout(testTimerRef.current);
      }
      soundManager.dispose();
    };
  }, []);

  useEffect(() => {
    soundManager.updateSettings(settings);
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // If returning user previously enabled sound, unlock strictly on their first real interaction (never autoplay on load)
  useEffect(() => {
    if (!settings.enabled || runtimeStatus === 'ready') return;

    const unlockOnce = () => {
      void soundManager.unlockFromGesture();
    };

    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, [settings.enabled, runtimeStatus]);

  const updateSettings = useCallback((partial: Partial<AudioSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const playCue = useCallback(
    (id: SoundId, bypassCooldown = false) => {
      if (!settings.enabled || settings.muted) return;
      void soundManager.unlockFromGesture().then((ok) => {
        if (ok) {
          soundManager.play(id, bypassCooldown);
        }
      });
    },
    [settings.enabled, settings.muted]
  );

  const toggleEnabled = useCallback(() => {
    setSettings((prev) => {
      const nextEnabled = !prev.enabled;
      const next: AudioSettings = { ...prev, enabled: nextEnabled };
      soundManager.updateSettings(next);
      if (nextEnabled) {
        void soundManager.unlockFromGesture().then((ok) => {
          if (ok && !next.muted) {
            soundManager.play('orbital-toggle', true);
          }
        });
      } else {
        soundManager.fadeOutAllSfx();
      }
      return next;
    });
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextMuted = !prev.muted;
      const next: AudioSettings = { ...prev, muted: nextMuted };
      soundManager.updateSettings(next);
      if (!nextMuted && next.enabled) {
        void soundManager.unlockFromGesture().then((ok) => {
          if (ok) soundManager.play('ui-click', true);
        });
      } else {
        soundManager.fadeOutAllSfx();
      }
      return next;
    });
  }, []);

  const toggleAmbient = useCallback(() => {
    setSettings((prev) => {
      const nextAmbient = !prev.ambientEnabled;
      const next: AudioSettings = { ...prev, ambientEnabled: nextAmbient };
      soundManager.updateSettings(next);
      if (next.enabled && !next.muted) {
        void soundManager.unlockFromGesture().then((ok) => {
          if (ok) soundManager.play('ui-click', true);
        });
      }
      return next;
    });
  }, []);

  const resetAudioDefaults = useCallback(() => {
    setSettings({ ...DEFAULT_AUDIO_SETTINGS, enabled: settings.enabled });
  }, [settings.enabled]);

  const fadeOutSfx = useCallback(() => {
    soundManager.fadeOutAllSfx();
  }, []);

  const playTestSequence = useCallback(() => {
    if (testTimerRef.current !== null) {
      window.clearTimeout(testTimerRef.current);
      testTimerRef.current = null;
    }

    setSettings((prev) => {
      const next: AudioSettings = { ...prev, enabled: true, muted: false };
      soundManager.updateSettings(next);
      void soundManager.unlockFromGesture().then((ok) => {
        if (!ok) return;
        soundManager.play('satellite-select', true);
        testTimerRef.current = window.setTimeout(() => {
          soundManager.play('mission-alert', true);
          testTimerRef.current = null;
        }, 280);
      });
      return next;
    });
  }, []);

  return (
    <MissionAudioContext.Provider
      value={{
        settings,
        runtimeStatus,
        updateSettings,
        toggleEnabled,
        toggleMute,
        toggleAmbient,
        resetAudioDefaults,
        playCue,
        fadeOutSfx,
        playTestSequence,
      }}
    >
      {children}
    </MissionAudioContext.Provider>
  );
};

export function useMissionAudio(): MissionAudioContextValue {
  const ctx = useContext(MissionAudioContext);
  if (!ctx) {
    throw new Error('useMissionAudio must be used within MissionAudioProvider');
  }
  return ctx;
}
