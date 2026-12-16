export type SoundId =
  | 'ui-click'
  | 'menu-open'
  | 'menu-close'
  | 'section-switch'
  | 'panel-open'
  | 'command-palette'
  | 'satellite-select'
  | 'earth-zoom'
  | 'orbital-toggle'
  | 'fullscreen'
  | 'watchlist-add'
  | 'watchlist-remove'
  | 'data-refresh'
  | 'api-error'
  | 'mission-alert';

export type AudioRuntimeStatus = 'idle' | 'ready' | 'suspended' | 'unavailable';

export interface AudioSettings {
  enabled: boolean;
  ambientEnabled: boolean;
  muted: boolean;
  masterVolume: number;
  interfaceVolume: number;
  ambientVolume: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  enabled: false,
  ambientEnabled: true,
  muted: false,
  masterVolume: 0.72,
  interfaceVolume: 0.78,
  ambientVolume: 0.36,
};
