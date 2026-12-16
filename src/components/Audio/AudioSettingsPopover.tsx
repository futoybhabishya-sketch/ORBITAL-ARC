import React from 'react';
import { RotateCcw, Volume2, VolumeX, Waves, Play } from 'lucide-react';
import { useMissionAudio } from '../../hooks/useMissionAudio';

interface AudioSettingsPopoverProps {
  onClose: () => void;
}

export const AudioSettingsPopover: React.FC<AudioSettingsPopoverProps> = ({ onClose }) => {
  const {
    settings,
    runtimeStatus,
    updateSettings,
    toggleEnabled,
    toggleMute,
    toggleAmbient,
    resetAudioDefaults,
    playTestSequence,
  } = useMissionAudio();

  const statusLabel = !settings.enabled
    ? 'OFF'
    : settings.muted
    ? 'MUTED'
    : runtimeStatus === 'unavailable'
    ? 'UNAVAILABLE'
    : runtimeStatus === 'ready'
    ? 'ACTIVE'
    : 'READY ON GESTURE';

  const statusColor = !settings.enabled
    ? 'text-[var(--ink-muted)]'
    : settings.muted
    ? 'text-amber-700 dark:text-amber-300'
    : runtimeStatus === 'ready'
    ? 'text-emerald-700 dark:text-emerald-300'
    : 'text-sky-700 dark:text-sky-300';

  return (
    <div
      role="dialog"
      aria-label="Mission Audio System Settings"
      className="absolute right-0 top-[calc(100%+10px)] w-[min(360px,calc(100vw-24px))] rounded-lg border border-[var(--line-bright)] bg-white/96 dark:bg-[#080e1a]/96 backdrop-blur-xl shadow-2xl p-4 z-50 space-y-4"
    >
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--line-subtle)]">
        <div>
          <h3 className="font-display font-bold text-lg tracking-[0.08em] uppercase text-slate-900 dark:text-white leading-none">
            MISSION AUDIO SYSTEM
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Control the sounds of your orbital command environment.
          </p>
        </div>
        <span
          className={`font-mono-tech text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap shrink-0 ${statusColor}`}
        >
          {statusLabel}
        </span>
      </div>

      {/* Primary Switches */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={toggleEnabled}
          aria-pressed={settings.enabled}
          className={`min-h-[38px] px-3 rounded border text-xs font-label font-semibold tracking-[0.12em] uppercase inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            settings.enabled
              ? 'border-sky-500/60 bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
              : 'border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-900/80 text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5" />
          <span>Sound: {settings.enabled ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={settings.muted}
          disabled={!settings.enabled}
          className={`min-h-[38px] px-3 rounded border text-xs font-label font-semibold tracking-[0.12em] uppercase inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
            settings.muted && settings.enabled
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
              : 'border-[var(--line-subtle)] bg-slate-100 dark:bg-slate-900/80 text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <VolumeX className="w-3.5 h-3.5" />
          <span>{settings.muted ? 'Unmute' : 'Mute'}</span>
        </button>
      </div>

      {/* Ambient Spacecraft Bed Toggle */}
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded border border-[var(--line-subtle)] bg-slate-50 dark:bg-slate-900/60">
        <div className="flex items-center gap-2 min-w-0">
          <Waves className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="font-label font-semibold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Spacecraft Ambience
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] truncate">
              Optional subtle command-deck hum
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleAmbient}
          aria-pressed={settings.ambientEnabled}
          disabled={!settings.enabled}
          className={`min-h-[32px] px-3 rounded border text-[11px] font-label font-semibold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
            settings.ambientEnabled && settings.enabled
              ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'border-[var(--line-subtle)] bg-white dark:bg-slate-950 text-[var(--ink-muted)]'
          }`}
        >
          {settings.ambientEnabled ? 'Active' : 'Off'}
        </button>
      </div>

      {/* Volume Sliders */}
      <div className="space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label
              htmlFor="audio-master-vol"
              className="font-label uppercase tracking-wider text-[var(--ink-secondary)]"
            >
              Master Volume
            </label>
            <span className="font-mono-tech text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
              {Math.round(settings.masterVolume * 100)}%
            </span>
          </div>
          <input
            id="audio-master-vol"
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.masterVolume * 100)}
            disabled={!settings.enabled}
            aria-label="Master Volume"
            onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) / 100 })}
            className="w-full accent-sky-600 dark:accent-sky-400 cursor-pointer disabled:opacity-45"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label
              htmlFor="audio-interface-vol"
              className="font-label uppercase tracking-wider text-[var(--ink-secondary)]"
            >
              Interface Sounds
            </label>
            <span className="font-mono-tech text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
              {Math.round(settings.interfaceVolume * 100)}%
            </span>
          </div>
          <input
            id="audio-interface-vol"
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.interfaceVolume * 100)}
            disabled={!settings.enabled}
            aria-label="Interface Sounds Volume"
            onChange={(e) => updateSettings({ interfaceVolume: Number(e.target.value) / 100 })}
            className="w-full accent-sky-600 dark:accent-sky-400 cursor-pointer disabled:opacity-45"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label
              htmlFor="audio-ambient-vol"
              className="font-label uppercase tracking-wider text-[var(--ink-secondary)]"
            >
              Ambient Deck Volume
            </label>
            <span className="font-mono-tech text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
              {Math.round(settings.ambientVolume * 100)}%
            </span>
          </div>
          <input
            id="audio-ambient-vol"
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.ambientVolume * 100)}
            disabled={!settings.enabled || !settings.ambientEnabled}
            aria-label="Ambient Sound Volume"
            onChange={(e) => updateSettings({ ambientVolume: Number(e.target.value) / 100 })}
            className="w-full accent-emerald-600 dark:accent-emerald-400 cursor-pointer disabled:opacity-45"
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line-subtle)]">
        <button
          type="button"
          onClick={playTestSequence}
          className="min-h-[34px] px-3 rounded border border-sky-500/40 bg-sky-500/12 hover:bg-sky-500/22 text-xs font-label font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Test Sound</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetAudioDefaults}
            aria-label="Reset audio defaults"
            className="min-h-[34px] px-2.5 rounded border border-[var(--line-subtle)] hover:border-sky-500/40 text-[11px] font-label uppercase tracking-wider text-[var(--ink-secondary)] hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] px-2.5 rounded text-[11px] font-label uppercase tracking-wider text-[var(--ink-muted)] hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>
      </div>

      <p className="text-[10px] font-mono-tech text-[var(--ink-muted)] text-center">
        Preferences saved locally · Audio starts only after interaction
      </p>
    </div>
  );
};
